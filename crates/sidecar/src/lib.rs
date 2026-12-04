mod error;
mod guard;
mod invocation;
mod pins;
mod progress;
mod runner;
mod tool;

pub use error::{LinkProblem, SidecarError};
pub use invocation::Invocation;
pub use pins::Pins;
pub use runner::Runner;
pub use tool::Tool;

/// The target the app was built for (`x86_64-pc-windows-msvc`), whose binaries the pins and the
/// component manifest name.
pub const TARGET: &str = env!("SOCLE_SIDECAR_TARGET");

/// The null device a run writes to when its output is discarded (a two-pass first pass): `NUL` on Windows, `/dev/null` elsewhere. Passed as a plain argument, never as
/// a job's output, so the guard does not check it like a file.
pub const NULL_DEVICE: &str = if cfg!(windows) { "NUL" } else { "/dev/null" };
