use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::{env, fs, io};

fn main() -> io::Result<()> {
    write_locales()?;
    tauri_build::build();
    Ok(())
}

/// The languages are the folders of `locales/`, so adding one never needs a code change. Each
/// `main.ftl` is embedded, for the texts Rust shows itself.
fn write_locales() -> io::Result<()> {
    let locales = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../locales")
        .canonicalize()?;
    println!("cargo::rerun-if-changed={}", locales.display());

    let mut codes = Vec::new();
    for entry in fs::read_dir(&locales)? {
        let entry = entry?;
        if entry.file_type()?.is_dir() {
            codes.push(entry.file_name().to_string_lossy().into_owned());
        }
    }
    codes.sort();

    let mut source = format!("pub const LANGUAGES: &[&str] = &{codes:?};\n");
    source.push_str("pub const LOCALES: &[(&str, &str)] = &[\n");
    for code in &codes {
        let file = locales.join(code).join("main.ftl");
        writeln!(
            source,
            "    ({code:?}, include_str!({:?})),",
            file.display().to_string()
        )
        .map_err(io::Error::other)?;
    }
    source.push_str("];\n");

    let out_dir = env::var_os("OUT_DIR").ok_or_else(|| io::Error::other("OUT_DIR is not set"))?;
    fs::write(PathBuf::from(out_dir).join("locales.rs"), source)
}
