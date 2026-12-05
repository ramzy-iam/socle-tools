use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::ops::ControlFlow;
use std::path::Path;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use ureq::Agent;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

use crate::error::NetError;

// A release build must never accept plain http, even from a local address.
#[cfg(all(feature = "loopback-http", not(debug_assertions)))]
compile_error!("the loopback-http feature is for tests only");

/// Tries per address before the next mirror; the delay doubles after each try.
const ATTEMPTS: u32 = 3;
const FIRST_RETRY_DELAY: Duration = Duration::from_secs(2);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(30);
/// A connection that sends nothing for this long is dropped and tried again.
const READ_TIMEOUT: Duration = Duration::from_secs(60);
const CHUNK_BYTES: usize = 64 * 1024;

/// Told the bytes in the partial file after each chunk; `Break` stops the download, which keeps
/// what it received so that the next one resumes.
pub(crate) type OnProgress<'a> = &'a mut dyn FnMut(u64) -> ControlFlow<()>;

/// Fetches over HTTPS only (ARCHITECTURE §12): every address, and every redirect, must be
/// `https`. Certificates are checked against the system's own store, so that a computer whose
/// administrator added a certificate (a company proxy) still connects.
pub(crate) struct Client {
    agent: Agent,
    loopback_http: bool,
}

impl Client {
    pub(crate) fn new() -> Self {
        Self::build(false)
    }

    /// For the tests: also accepts `http://127.0.0.1`, where they serve the manifest.
    #[cfg(feature = "loopback-http")]
    pub(crate) fn loopback() -> Self {
        Self::build(true)
    }

    fn build(loopback_http: bool) -> Self {
        // ring has no post-quantum key exchange, hence the deprecation; aws-lc-rs, which has it,
        // carries the OpenSSL licence, outside the list in deny.toml. What is fetched is public
        // and signed, so its secrecy against a future quantum computer is not at stake.
        #[allow(deprecated)]
        let provider = rustls::crypto::ring::default_provider();
        let tls = TlsConfig::builder()
            .provider(TlsProvider::Rustls)
            .root_certs(RootCerts::PlatformVerifier)
            .unversioned_rustls_crypto_provider(Arc::new(provider))
            .build();
        let agent = Agent::config_builder()
            .https_only(!loopback_http)
            .tls_config(tls)
            .timeout_connect(Some(CONNECT_TIMEOUT))
            .timeout_per_read(Some(READ_TIMEOUT))
            .build()
            .new_agent();
        Self {
            agent,
            loopback_http,
        }
    }

    /// A small text file, refused when it is larger than `limit` bytes.
    pub(crate) fn text(&self, url: &str, limit: u64) -> Result<String, NetError> {
        self.check_url(url)?;
        let mut response = self.agent.get(url).call().map_err(request_error(url))?;
        response
            .body_mut()
            .with_config()
            .limit(limit)
            .read_to_string()
            .map_err(|error| match error {
                ureq::Error::BodyExceedsLimit(_) => NetError::TooLarge {
                    url: url.to_owned(),
                    limit,
                },
                other => request_error(url)(other),
            })
    }

    /// Downloads `size` bytes into `part`, resuming what an earlier try left there (ARCHITECTURE
    /// §10.2). Each address is tried a few times with growing delays, then the next one.
    pub(crate) fn download(
        &self,
        urls: &[String],
        part: &Path,
        size: u64,
        on_progress: OnProgress<'_>,
    ) -> Result<(), NetError> {
        let mut last_error = NetError::NoUrl;
        for url in urls {
            for attempt in 0..ATTEMPTS {
                if attempt > 0 {
                    thread::sleep(FIRST_RETRY_DELAY * 2_u32.pow(attempt - 1));
                }
                match self.download_from(url, part, size, on_progress) {
                    Ok(()) => return Ok(()),
                    Err(NetError::Cancelled) => return Err(NetError::Cancelled),
                    // Asking again will not make the address https.
                    Err(error @ NetError::InsecureUrl { .. }) => {
                        tracing::warn!(error = %error, "download address refused");
                        last_error = error;
                        break;
                    }
                    Err(error) => {
                        tracing::info!(url, attempt, error = %error, "download interrupted");
                        last_error = error;
                    }
                }
            }
        }
        Err(last_error)
    }

    fn download_from(
        &self,
        url: &str,
        part: &Path,
        size: u64,
        on_progress: OnProgress<'_>,
    ) -> Result<(), NetError> {
        self.check_url(url)?;
        let mut offset = partial_length(part)?;
        if offset > size {
            fs::remove_file(part).map_err(NetError::file("remove a partial download"))?;
            offset = 0;
        }
        if offset == size {
            return Ok(());
        }

        let mut request = self.agent.get(url);
        if offset > 0 {
            request = request.header("Range", format!("bytes={offset}-"));
        }
        let response = request.call().map_err(request_error(url))?;
        let resumed = match response.status().as_u16() {
            206 if starts_at(response.headers(), offset) => true,
            206 => {
                return Err(NetError::WrongRange {
                    url: url.to_owned(),
                    offset,
                });
            }
            // The server sent the whole file: start again from the first byte.
            200 => false,
            status => {
                return Err(NetError::Status {
                    url: url.to_owned(),
                    status,
                });
            }
        };
        if !resumed {
            offset = 0;
        }

        let mut file = open_part(part, resumed)?;
        let expected = size - offset;
        // One byte more than expected is read, so that a longer answer is noticed.
        let mut body = response.into_body().into_reader().take(expected + 1);
        let copied = copy(&mut body, &mut file, |received| {
            on_progress(offset + received.min(expected))
        });
        file.sync_all()
            .map_err(NetError::file("write a partial download"))?;
        let received = match copied {
            Ok(received) => received,
            Err(CopyError::Read(source)) => {
                return Err(NetError::Transfer {
                    url: url.to_owned(),
                    source,
                });
            }
            Err(CopyError::Write(source)) => {
                return Err(NetError::file("write a partial download")(source));
            }
            Err(CopyError::Stopped) => return Err(NetError::Cancelled),
        };
        if received > expected {
            fs::remove_file(part).map_err(NetError::file("remove a partial download"))?;
            return Err(NetError::TooLarge {
                url: url.to_owned(),
                limit: size,
            });
        }
        if received < expected {
            return Err(NetError::Incomplete {
                url: url.to_owned(),
                received: offset + received,
                expected: size,
            });
        }
        Ok(())
    }

    fn check_url(&self, url: &str) -> Result<(), NetError> {
        let lowercase = url.to_ascii_lowercase();
        let loopback = self.loopback_http && lowercase.starts_with("http://127.0.0.1:");
        if lowercase.starts_with("https://") || loopback {
            return Ok(());
        }
        Err(NetError::InsecureUrl {
            url: url.to_owned(),
        })
    }
}

/// Why [`copy`] stopped before the end of the answer.
enum CopyError {
    Read(io::Error),
    Write(io::Error),
    Stopped,
}

/// Copies the answer into the partial file chunk by chunk, telling `on_progress` the bytes
/// copied so far. Returns how many were copied.
fn copy(
    body: &mut impl Read,
    file: &mut File,
    mut on_progress: impl FnMut(u64) -> ControlFlow<()>,
) -> Result<u64, CopyError> {
    let mut buffer = vec![0; CHUNK_BYTES];
    let mut received = 0;
    loop {
        let read = match body.read(&mut buffer) {
            Ok(0) => return Ok(received),
            Ok(read) => read,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(error) => return Err(CopyError::Read(error)),
        };
        file.write_all(&buffer[..read]).map_err(CopyError::Write)?;
        received += read as u64;
        if on_progress(received).is_break() {
            return Err(CopyError::Stopped);
        }
    }
}

fn request_error(url: &str) -> impl FnOnce(ureq::Error) -> NetError {
    let url = url.to_owned();
    move |error| match error {
        ureq::Error::StatusCode(status) => NetError::Status { url, status },
        ureq::Error::RequireHttpsOnly(_) => NetError::InsecureUrl { url },
        other => NetError::Request {
            url,
            source: Box::new(other),
        },
    }
}

/// The bytes already downloaded; 0 when nothing was.
fn partial_length(part: &Path) -> Result<u64, NetError> {
    match fs::metadata(part) {
        Ok(metadata) => Ok(metadata.len()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(0),
        Err(error) => Err(NetError::file("read a partial download")(error)),
    }
}

/// A resumed answer must start exactly where the partial file ends: `Content-Range: bytes
/// <offset>-…`.
fn starts_at(headers: &ureq::http::HeaderMap, offset: u64) -> bool {
    headers
        .get("Content-Range")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("bytes "))
        .and_then(|range| range.split_once('-'))
        .is_some_and(|(start, _)| start.trim().parse() == Ok(offset))
}

fn open_part(part: &Path, append: bool) -> Result<File, NetError> {
    let mut options = OpenOptions::new();
    if append {
        options.append(true);
    } else {
        options.write(true).create(true).truncate(true);
    }
    options
        .open(part)
        .map_err(NetError::file("write a partial download"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_https_addresses_are_fetched() {
        let client = Client::new();
        assert!(client.check_url("https://github.com/a").is_ok());
        for url in [
            "http://github.com/a",
            "http://127.0.0.1:80/a",
            "file:///etc/passwd",
            "ftp://a",
        ] {
            assert!(
                matches!(client.check_url(url), Err(NetError::InsecureUrl { .. })),
                "{url}"
            );
        }
    }

    #[test]
    fn a_resumed_answer_must_start_where_the_partial_file_ends() {
        let mut headers = ureq::http::HeaderMap::new();
        headers.insert("Content-Range", "bytes 100-199/200".parse().unwrap());
        assert!(starts_at(&headers, 100));
        assert!(!starts_at(&headers, 50));
        assert!(!starts_at(&ureq::http::HeaderMap::new(), 100));
    }
}
