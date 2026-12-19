use std::env;

// The runner checks each sidecar against the SHA-256 that deps/sidecars.json pins for the target
// the app is built for; the manifest itself is embedded with `include_str!`.
fn main() {
    println!("cargo::rerun-if-changed=../../deps/sidecars.json");
    println!("cargo::rerun-if-env-changed=TARGET");
    let target = env::var("TARGET").unwrap_or_default();
    println!("cargo::rustc-env=SOCLE_SIDECAR_TARGET={target}");
}
