use std::path::{Path, PathBuf};
use std::{env, fs, io};

fn main() -> io::Result<()> {
    write_languages()?;
    tauri_build::build();
    Ok(())
}

/// The languages are the folders of `locales/`, so adding one never needs a code change.
fn write_languages() -> io::Result<()> {
    let locales = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../locales");
    println!("cargo::rerun-if-changed={}", locales.display());

    let mut codes = Vec::new();
    for entry in fs::read_dir(&locales)? {
        let entry = entry?;
        if entry.file_type()?.is_dir() {
            codes.push(entry.file_name().to_string_lossy().into_owned());
        }
    }
    codes.sort();

    let out_dir = env::var_os("OUT_DIR").ok_or_else(|| io::Error::other("OUT_DIR is not set"))?;
    let source = format!("pub const LANGUAGES: &[&str] = &{codes:?};\n");
    fs::write(PathBuf::from(out_dir).join("languages.rs"), source)
}
