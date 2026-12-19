//! Operations, job queue, file types and output rules. Knows nothing of Tauri or the interface (ARCHITECTURE §5).

use std::sync::{Mutex, MutexGuard, PoisonError};

pub mod audio_convert;
pub mod files;
pub mod image_compress;
pub mod image_convert;
pub mod image_resize;
pub mod images_to_pdf;
pub mod job;
pub mod media;
pub mod media_convert;
pub mod media_download;
pub mod media_extract_audio;
pub mod operation;
pub mod output;
pub mod pdf;
pub mod pdf_compress;
pub mod pdf_merge;
pub mod pdf_split;
pub mod pdf_to_images;
pub mod pdfium;
mod picture;
mod progress;
pub mod queue;
pub mod registry;
pub mod sidecar;
#[cfg(debug_assertions)]
pub mod test_wait;
pub mod video_compress;

/// The engine never panics while it holds one of its locks, so a poisoned lock still holds
/// consistent data: it is used rather than turned into a second failure.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
