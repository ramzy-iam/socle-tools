use std::fs::File;
use std::io::{self, ErrorKind, Read};
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

use crate::error::SidecarError;
use crate::invocation::{Arg, Invocation};
use crate::pins::Pins;
use crate::tool::Tool;

/// Refuses arguments that could reach an original before the tool starts (ARCHITECTURE §6.1):
/// a relative path, an output that already exists, an option that overwrites a file. An output
/// that does not exist yet cannot be an original, so no original is ever written.
pub(crate) fn check_arguments(invocation: &Invocation) -> Result<(), SidecarError> {
    let tool = invocation.tool();
    let refuse = |reason| Err(SidecarError::UnsafeArguments { tool, reason });
    for arg in invocation.args() {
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
            _ => {}
        }
    }
    Ok(())
}

/// An error other than "not found" (a folder that cannot be read) counts as existing, so that
/// the doubt goes to refusing.
fn exists(path: &Path) -> bool {
    !matches!(path.symlink_metadata(), Err(error) if error.kind() == ErrorKind::NotFound)
}

/// `program`, once its SHA-256 matches its pin. Checked before every start, off the async
/// runtime; a binary replaced after the check runs only if it was replaced by someone who can
/// already write in the app's folder.
pub(crate) async fn verified_program(
    program: PathBuf,
    pins: &Pins,
    tool: Tool,
) -> Result<PathBuf, SidecarError> {
    let expected = pins
        .sha256(tool)
        .ok_or(SidecarError::NotPinned { tool })?
        .to_owned();
    let path = program.clone();
    let actual = tokio::task::spawn_blocking(move || sha256(&path))
        .await
        .map_err(|error| SidecarError::Io {
            tool,
            source: io::Error::other(error),
        })?
        .map_err(|source| SidecarError::Missing { tool, source })?;
    if actual != expected {
        tracing::warn!(%tool, "sidecar refused: SHA-256 does not match its pin");
        return Err(SidecarError::Unverified { tool });
    }
    Ok(program)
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
