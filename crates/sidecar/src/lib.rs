mod error;
mod guard;
mod invocation;
mod pins;
mod progress;
mod runner;
mod tool;

pub use error::{LinkProblem, SidecarError};
pub use guard::YT_DLP_FORMAT_SORT;
pub use invocation::Invocation;
pub use pins::Pins;
pub use progress::Step;
pub use progress::YT_DLP_TOTAL_PREFIX;
pub use runner::Runner;
pub use tool::Tool;

/// The target the app was built for (`x86_64-pc-windows-msvc`), whose binaries the pins and the
/// component manifest name.
pub const TARGET: &str = env!("SOCLE_SIDECAR_TARGET");
