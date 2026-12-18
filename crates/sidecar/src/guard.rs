use std::ffi::OsString;
use std::fs::File;
use std::io::{self, ErrorKind, Read};
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

use crate::error::SidecarError;
use crate::invocation::{Arg, Invocation};
use crate::tool::Tool;

/// Refuses arguments that could reach an original before the tool starts (ARCHITECTURE §6.1):
/// a relative path, an output that already exists, an option that overwrites a file. An output
/// that does not exist yet cannot be an original, so no original is ever written.
pub(crate) fn check_arguments(invocation: &Invocation) -> Result<(), SidecarError> {
    let tool = invocation.tool();
    let refuse = |reason| Err(SidecarError::UnsafeArguments { tool, reason });
    let args = invocation.args();
    for (index, arg) in args.iter().enumerate() {
        if let Some(path) = arg.path()
            && !path.is_absolute()
        {
            return refuse("a file path is not absolute");
        }
        match arg {
            Arg::Text(text) if tool.forbidden_args().contains(&text.as_str()) => {
                return refuse("an option writes over a file");
            }
            Arg::Output(path) if exists(path) => return refuse("an output already exists"),
            Arg::Folder(path) if !path.is_dir() => return refuse("a folder does not exist"),
            Arg::PrefixedFolder { prefix, path } if prefix != "temp:" => {
                return refuse("a folder prefix is not the working folder's");
            }
            Arg::PrefixedFolder { path, .. } if !path.is_dir() => {
                return refuse("a folder does not exist");
            }
            Arg::Link(url) => check_link(tool, url, index, args).or_else(refuse)?,
            _ => {}
        }
    }
    if tool == Tool::YtDlp {
        check_yt_dlp_options(args).or_else(refuse)?;
    }
    Ok(())
}

/// Only yt-dlp downloads, from an `http` or `https` address given last, after `--`.
fn check_link(tool: Tool, url: &str, index: usize, args: &[Arg]) -> Result<(), &'static str> {
    if tool != Tool::YtDlp {
        return Err("only yt-dlp is given a link");
    }
    let after_dashes = index > 0 && matches!(&args[index - 1], Arg::Text(text) if text == "--");
    if index + 1 != args.len() || !after_dashes {
        return Err("a link is not the last argument, after --");
    }
    let lowercase = url.to_ascii_lowercase();
    if !(lowercase.starts_with("https://") || lowercase.starts_with("http://")) {
        return Err("a link is not an http or https address");
    }
    Ok(())
}

/// What follows one of the options yt-dlp may receive.
#[derive(Clone, Copy)]
enum Takes {
    Nothing,
    Text,
    /// One of the values the app uses, and no other.
    Fixed(&'static str),
    /// An existing folder, given as [`Arg::Folder`], or the working folder given as a
    /// `temp:`-prefixed [`Arg::PrefixedFolder`].
    Folder,
    /// A file name template inside that folder: never `-` (standard output) and no folder of its
    /// own, so that every file stays where the folder says.
    FileName,
}

/// The only `--format-sort` the guard lets through: among the formats a download allows, H.264
/// picture and AAC sound first, which every player opens, QuickTime included. The engine passes
/// this constant, so the two cannot drift apart.
pub const YT_DLP_FORMAT_SORT: &str = "vcodec:h264,acodec:aac";

/// yt-dlp can run commands (`--exec`), read configuration and URL lists from files, write over
/// files and accepts shortened option names, so it gets only the options the app uses, written
/// in full, instead of a list of forbidden ones.
const YT_DLP_OPTIONS: &[(&str, Takes)] = &[
    ("--dump-single-json", Takes::Nothing),
    ("--no-simulate", Takes::Nothing),
    ("--skip-download", Takes::Nothing),
    ("--write-thumbnail", Takes::Nothing),
    ("--no-mtime", Takes::Nothing),
    ("--extract-audio", Takes::Nothing),
    ("--audio-format", Takes::Fixed("mp3")),
    ("--audio-quality", Takes::Fixed("192K")),
    ("--format", Takes::Text),
    ("--format-sort", Takes::Fixed(YT_DLP_FORMAT_SORT)),
    ("--merge-output-format", Takes::Text),
    ("--remux-video", Takes::Text),
    ("--print", Takes::Text),
    ("--paths", Takes::Folder),
    ("--output", Takes::FileName),
];

/// The operation's options, up to the `--` before the link.
fn check_yt_dlp_options(args: &[Arg]) -> Result<(), &'static str> {
    let mut args = args.iter();
    while let Some(arg) = args.next() {
        let option = match arg {
            Arg::Text(text) if text == "--" => return Ok(()),
            Arg::Text(text) => text.as_str(),
            _ => return Err("a file is not the value of an option"),
        };
        let Some((_, takes)) = YT_DLP_OPTIONS.iter().find(|(name, _)| *name == option) else {
            return Err("an option is not one the app uses");
        };
        let valid = match takes {
            Takes::Nothing => true,
            Takes::Text => matches!(args.next(), Some(Arg::Text(_))),
            Takes::Fixed(expected) => {
                matches!(args.next(), Some(Arg::Text(value)) if value.as_str() == *expected)
            }
            Takes::Folder => {
                matches!(
                    args.next(),
                    Some(Arg::Folder(_) | Arg::PrefixedFolder { .. })
                )
            }
            Takes::FileName => {
                matches!(args.next(), Some(Arg::Text(name)) if is_plain_file_name(name))
            }
        };
        if !valid {
            return Err("an option has a value it may not have");
        }
    }
    Ok(())
}

fn is_plain_file_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && !name.contains(['/', '\\', ':'])
        && !name.contains("..")
}

/// An error other than "not found" (a folder that cannot be read) counts as existing, so that
/// the doubt goes to refusing.
fn exists(path: &Path) -> bool {
    !matches!(path.symlink_metadata(), Err(error) if error.kind() == ErrorKind::NotFound)
}

/// `program`, once its SHA-256 is `expected`: its pin, or the signed manifest's for a
/// downloaded version. Checked before every start, off the async runtime; a binary replaced
/// after the check runs only if it was replaced by someone who can already write in the app's
/// folder.
pub(crate) async fn verified_program(
    program: PathBuf,
    expected: &str,
    tool: Tool,
) -> Result<PathBuf, SidecarError> {
    let actual = sha256_of(program.clone())
        .await
        .map_err(|source| SidecarError::Missing { tool, source })?;
    if actual != expected {
        tracing::warn!(%tool, "sidecar refused: SHA-256 does not match its pin");
        return Err(SidecarError::Unverified { tool });
    }
    Ok(program)
}

/// The SHA-256 of a file, read off the async runtime.
pub(crate) async fn sha256_of(path: PathBuf) -> io::Result<String> {
    tokio::task::spawn_blocking(move || sha256(&path))
        .await
        .map_err(io::Error::other)?
}

/// The value of yt-dlp's `--js-runtimes`, which only the runner sets, never an operation (it is
/// not in [`YT_DLP_OPTIONS`]): `deno:` and the absolute path of the verified program, which
/// yt-dlp splits at the first colon. Anything else is refused.
pub(crate) fn js_runtime_value(program: &Path) -> Result<OsString, SidecarError> {
    let refuse = |reason| SidecarError::UnsafeArguments {
        tool: Tool::YtDlp,
        reason,
    };
    if !program.is_absolute() {
        return Err(refuse("the JavaScript runtime path is not absolute"));
    }
    let deno = format!("deno{}", std::env::consts::EXE_SUFFIX);
    if program.file_name() != Some(deno.as_ref()) {
        return Err(refuse("the JavaScript runtime is not Deno"));
    }
    let mut value = OsString::from("deno:");
    value.push(program.as_os_str());
    Ok(value)
}

fn sha256(path: &Path) -> io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; 64 * 1024];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn absolute(name: &str) -> PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn a_relative_input_is_refused() {
        let invocation = Invocation::new(Tool::Ffmpeg).arg("-i").input("-input.mp4");
        assert!(matches!(
            check_arguments(&invocation),
            Err(SidecarError::UnsafeArguments { .. })
        ));
    }

    #[test]
    fn a_relative_path_argument_is_refused() {
        let invocation = Invocation::new(Tool::Ffmpeg)
            .arg("-passlogfile")
            .path_arg("ffmpeg2pass");
        assert!(matches!(
            check_arguments(&invocation),
            Err(SidecarError::UnsafeArguments { .. })
        ));
    }

    #[test]
    fn an_existing_output_is_refused() {
        let existing = tempfile::NamedTempFile::new().unwrap();
        let invocation = Invocation::new(Tool::Qpdf).output(existing.path());
        assert!(matches!(
            check_arguments(&invocation),
            Err(SidecarError::UnsafeArguments { .. })
        ));
    }

    #[test]
    fn options_that_overwrite_are_refused() {
        let ffmpeg = Invocation::new(Tool::Ffmpeg).arg("-y");
        let qpdf = Invocation::new(Tool::Qpdf)
            .input(absolute("a.pdf"))
            .arg("--replace-input");
        for invocation in [ffmpeg, qpdf] {
            assert!(matches!(
                check_arguments(&invocation),
                Err(SidecarError::UnsafeArguments { .. })
            ));
        }
    }

    #[test]
    fn absolute_files_and_a_fresh_output_are_accepted() {
        let invocation = Invocation::new(Tool::Ffmpeg)
            .arg("-i")
            .input(absolute("-input.mp4"))
            .arg("-c")
            .arg("copy")
            .output(absolute(".socle-not-created-yet.part"));
        assert!(check_arguments(&invocation).is_ok());
    }

    fn refused(invocation: &Invocation) -> bool {
        matches!(
            check_arguments(invocation),
            Err(SidecarError::UnsafeArguments { .. })
        )
    }

    fn yt_dlp(options: &[&str]) -> Invocation {
        options
            .iter()
            .fold(Invocation::new(Tool::YtDlp), |invocation, option| {
                invocation.arg(*option)
            })
    }

    #[test]
    fn yt_dlp_accepts_the_options_of_a_download_into_an_existing_folder() {
        let folder = tempfile::tempdir().unwrap();
        let invocation = yt_dlp(&["--format", "bv*+ba/b", "--no-mtime", "--paths"])
            .folder(folder.path())
            .arg("--output")
            .arg(".socle-download-0123.%(ext)s")
            .link("https://www.example.org/watch?v=1");
        assert!(check_arguments(&invocation).is_ok());
    }

    #[test]
    fn yt_dlp_accepts_the_options_of_an_audio_only_download() {
        let folder = tempfile::tempdir().unwrap();
        let invocation = yt_dlp(&[
            "--format",
            "ba/b",
            "--extract-audio",
            "--audio-format",
            "mp3",
            "--audio-quality",
            "192K",
            "--no-mtime",
            "--paths",
        ])
        .folder(folder.path())
        .arg("--output")
        .arg(".socle-download-0123.%(ext)s")
        .link("https://www.example.org/watch?v=1");
        assert!(check_arguments(&invocation).is_ok());
    }

    #[test]
    fn yt_dlp_accepts_a_temp_folder_for_the_unfinished_pieces() {
        let home = tempfile::tempdir().unwrap();
        let working = tempfile::tempdir().unwrap();
        let invocation = yt_dlp(&["--format", "bv*+ba/b", "--no-mtime", "--paths"])
            .folder(home.path())
            .arg("--paths")
            .folder_with_prefix("temp:", working.path())
            .arg("--output")
            .arg(".socle-download-0123.%(ext)s")
            .link("https://www.example.org/watch?v=1");
        assert!(check_arguments(&invocation).is_ok());
    }

    #[test]
    fn yt_dlp_refuses_a_relative_missing_or_other_prefixed_working_folder() {
        let working = tempfile::tempdir().unwrap();
        let with = |prefix: &str, path: &Path| {
            yt_dlp(&["--format", "bv*+ba/b", "--paths"])
                .folder(working.path())
                .arg("--paths")
                .folder_with_prefix(prefix, path)
                .arg("--output")
                .arg(".socle-download-0123.%(ext)s")
                .link("https://www.example.org/watch?v=1")
        };
        assert!(refused(&with("temp:", Path::new("relative"))));
        assert!(refused(&with("temp:", &working.path().join("missing"))));
        for prefix in ["home:", "foo:"] {
            assert!(
                refused(&with(prefix, working.path())),
                "{prefix} was accepted"
            );
        }
    }

    #[test]
    fn yt_dlp_accepts_only_the_format_sort_the_app_uses() {
        let folder = tempfile::tempdir().unwrap();
        let download = |sort: &str| {
            yt_dlp(&["--format", "bv*+ba/b", "--format-sort", sort, "--paths"])
                .folder(folder.path())
                .arg("--output")
                .arg(".socle-download-0123.%(ext)s")
                .link("https://www.example.org/watch?v=1")
        };
        assert!(check_arguments(&download(YT_DLP_FORMAT_SORT)).is_ok());
        assert!(refused(&download("vcodec:av01")));
    }

    #[test]
    fn yt_dlp_refuses_an_audio_format_or_quality_the_app_does_not_use() {
        let link = "https://www.example.org/watch?v=1";
        for options in [
            &["--extract-audio", "--audio-format", "m4a"][..],
            &[
                "--extract-audio",
                "--audio-format",
                "mp3",
                "--audio-quality",
                "320K",
            ],
        ] {
            let invocation = yt_dlp(options).link(link);
            assert!(refused(&invocation), "{options:?} was accepted");
        }
    }

    #[test]
    fn yt_dlp_refuses_options_that_run_commands_read_files_or_write_elsewhere() {
        let folder = tempfile::tempdir().unwrap();
        let link = "https://www.example.org/watch?v=1";
        for options in [
            &["--exec", "calc.exe"][..],
            &["--exe", "calc.exe"],
            &["--exec=calc.exe"],
            &["--config-locations", "config.txt"],
            &["--batch-file", "links.txt"],
            &["-a", "links.txt"],
            &["--netrc-cmd", "calc.exe"],
            &["--cookies-from-browser", "firefox"],
            &["--force-overwrites"],
            &["--ffmpeg-location", "ffmpeg.exe"],
            &["-o", "-"],
            &["--output", "-"],
            &["--output", "../escape.%(ext)s"],
            &["--output", "C:/Windows/escape.%(ext)s"],
            &["--paths", "C:/Windows"],
        ] {
            let invocation = yt_dlp(options).link(link);
            assert!(refused(&invocation), "{options:?} was accepted");
        }
        let missing_folder = yt_dlp(&["--paths"]).folder(folder.path().join("missing"));
        assert!(refused(&missing_folder.link(link)));
    }

    #[test]
    fn a_link_is_an_http_address_given_last_to_yt_dlp_only() {
        let link = "https://www.example.org/watch?v=1";
        assert!(check_arguments(&yt_dlp(&[]).link(link)).is_ok());
        assert!(check_arguments(&yt_dlp(&[]).link("HTTP://example.org/a")).is_ok());
        for url in ["file:///C:/Windows/win.ini", "-o", "ftp://example.org/a"] {
            assert!(refused(&yt_dlp(&[]).link(url)), "{url} was accepted");
        }
        assert!(refused(&yt_dlp(&[]).link(link).arg("--exec")));
        assert!(refused(&Invocation::new(Tool::Ffmpeg).arg("-i").link(link)));
    }

    #[test]
    fn only_the_runner_gives_yt_dlp_a_javascript_runtime_and_only_deno_by_its_absolute_path() {
        let link = "https://www.example.org/watch?v=1";
        let deno = absolute(&format!("deno{}", std::env::consts::EXE_SUFFIX));
        let from_operation = yt_dlp(&["--js-runtimes", "node"]).link(link);
        assert!(refused(&from_operation), "an operation may not choose one");

        let mut expected = OsString::from("deno:");
        expected.push(deno.as_os_str());
        assert_eq!(js_runtime_value(&deno).unwrap(), expected);
        for program in [
            PathBuf::from(format!("deno{}", std::env::consts::EXE_SUFFIX)),
            absolute("node"),
            absolute("deno.cmd"),
        ] {
            assert!(
                matches!(
                    js_runtime_value(&program),
                    Err(SidecarError::UnsafeArguments { .. })
                ),
                "{program:?} was accepted"
            );
        }
    }

    #[test]
    fn sha256_is_lowercase_hex() {
        let mut file = tempfile::NamedTempFile::new().unwrap();
        io::Write::write_all(&mut file, b"abc").unwrap();
        assert_eq!(
            sha256(file.path()).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
