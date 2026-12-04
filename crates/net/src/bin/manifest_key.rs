// Makes a new key pair for signing the component manifest (DECISIONS, DL-02). The public key
// replaces deps/manifest.pub, which the app compiles in; the secret key is written to the path
// given, which must be outside the repository and must not exist yet. Nothing secret is printed.
//
//   cargo run -p socle-net --features keygen --bin manifest-key -- <secret key file>
//
// The secret key is not encrypted, so that the yt-dlp-watch workflow can sign with it from the
// MANIFEST_SIGNING_KEY secret without a password prompt.

use std::fs::OpenOptions;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use minisign::KeyPair;

const PUBLIC_KEY_COMMENT: &str = "Socle Tools component manifest";

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<(), String> {
    let mut args = std::env::args_os().skip(1);
    let (Some(secret_path), None) = (args.next(), args.next()) else {
        return Err("Usage: manifest-key <secret key file outside the repository>".to_owned());
    };
    let secret_path = PathBuf::from(secret_path);
    let repository = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .map_err(|error| format!("cannot find the repository: {error}"))?;
    check_outside(&secret_path, &repository)?;

    let keys = KeyPair::generate_unencrypted_keypair()
        .map_err(|error| format!("cannot make a key pair: {error}"))?;
    let public = keys
        .pk
        .to_box()
        .map_err(|error| format!("cannot encode the public key: {error}"))?;
    let secret = keys
        .sk
        .to_box(None)
        .map_err(|error| format!("cannot encode the secret key: {error}"))?;

    // The secret first: if it cannot be written, the committed public key stays as it was.
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&secret_path)
        .map_err(|error| format!("cannot create {}: {error}", secret_path.display()))?;
    file.write_all(secret.to_string().as_bytes())
        .map_err(|error| format!("cannot write {}: {error}", secret_path.display()))?;

    let public_text = public
        .to_string()
        .replacen("minisign public key", PUBLIC_KEY_COMMENT, 1);
    let public_path = repository.join("deps").join("manifest.pub");
    std::fs::write(&public_path, &public_text)
        .map_err(|error| format!("cannot write {}: {error}", public_path.display()))?;

    println!("Public key written to deps/manifest.pub:\n{public_text}");
    println!("Secret key written to {}.", secret_path.display());
    println!(
        "Store it as the MANIFEST_SIGNING_KEY repository secret, keep a copy offline, then delete this file."
    );
    Ok(())
}

/// The secret key must never land where `git add` could pick it up.
fn check_outside(secret_path: &Path, repository: &Path) -> Result<(), String> {
    let folder = match secret_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.to_path_buf(),
        _ => std::env::current_dir().map_err(|error| format!("no current folder: {error}"))?,
    };
    let folder = folder
        .canonicalize()
        .map_err(|error| format!("cannot find {}: {error}", folder.display()))?;
    if folder.starts_with(repository) {
        return Err("The secret key must be written outside the repository.".to_owned());
    }
    Ok(())
}
