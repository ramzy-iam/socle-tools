use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::{env, fs, io};

fn main() -> io::Result<()> {
    write_locales()?;
    link_compiler_runtime_on_intel_macs()?;
    tauri_build::build();
    Ok(())
}

/// libheif's SSE code asks the processor what it supports (`__builtin_cpu_supports`), which needs
/// `___cpu_model` from clang's runtime library. rustc links with `-nodefaultlibs`, so on Intel
/// Macs that library is left out and the link fails; it is added here by its full path.
fn link_compiler_runtime_on_intel_macs() -> io::Result<()> {
    if env::var("TARGET").as_deref() != Ok("x86_64-apple-darwin") {
        return Ok(());
    }
    let output = Command::new("xcrun")
        .args(["clang", "-print-resource-dir"])
        .output()?;
    if !output.status.success() {
        return Err(io::Error::other(format!(
            "xcrun clang -print-resource-dir failed: {}",
            String::from_utf8_lossy(&output.stderr)
        )));
    }
    let resource_dir = String::from_utf8_lossy(&output.stdout).trim().to_owned();
    let runtime = Path::new(&resource_dir).join("lib/darwin/libclang_rt.osx.a");
    if !runtime.is_file() {
        return Err(io::Error::other(format!(
            "clang's runtime library is missing: {}",
            runtime.display()
        )));
    }
    println!("cargo::rustc-link-arg={}", runtime.display());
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
