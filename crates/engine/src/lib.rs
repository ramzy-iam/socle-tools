//! Operations, job queue, file types and output rules. Knows nothing of Tauri or the interface (ARCHITECTURE §5).

pub mod files;
pub mod image_convert;
pub mod operation;
pub mod registry;
