use serde::Serialize;
use ts_rs::TS;

use crate::files::FileKind;

/// One feature of the engine, registered once in the [`Registry`](crate::registry::Registry).
/// Running an operation is added with the job queue (FND-03).
pub trait Operation: Send + Sync {
    /// Stable identifier, also the MCP tool name: "pdf_merge", "image_convert"...
    fn id(&self) -> &'static str;
    /// File kinds accepted as input (detected from content, not the extension).
    fn accepts(&self) -> &'static [FileKind];
    /// JSON Schema of the options, generated with `schemars` from a Rust struct.
    fn options_schema(&self) -> schemars::Schema;
    /// How the work is scheduled.
    fn resource(&self) -> Resource;
}

/// How the job queue schedules an operation (ARCHITECTURE section 5.3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Resource {
    Cpu,
    Media,
    Network,
    Ai,
}
