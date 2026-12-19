use std::collections::HashSet;
use std::sync::Arc;

use crate::operation::Operation;

/// The single list of operations that the interface, the MCP server and the tests read.
pub struct Registry {
    // Shared with the jobs that run them, which outlive the call that queued them.
    operations: Vec<Arc<dyn Operation>>,
}

#[derive(Debug, thiserror::Error)]
pub enum RegistryError {
    #[error("operation {0:?} is registered twice")]
    Duplicate(&'static str),
}

impl RegistryError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Duplicate(_) => "operation-duplicate",
        }
    }
}

impl Registry {
    /// Refuses two operations with the same id: the id is also the MCP tool name.
    pub fn new(operations: Vec<Box<dyn Operation>>) -> Result<Self, RegistryError> {
        let mut ids = HashSet::new();
        for operation in &operations {
            if !ids.insert(operation.id()) {
                return Err(RegistryError::Duplicate(operation.id()));
            }
        }
        Ok(Self {
            operations: operations.into_iter().map(Arc::from).collect(),
        })
    }

    /// The one place where the app's operations are listed.
    pub fn builtin() -> Result<Self, RegistryError> {
        Self::new(builtin_operations())
    }

    pub fn operations(&self) -> impl Iterator<Item = &dyn Operation> {
        self.operations.iter().map(Arc::as_ref)
    }

    pub fn find(&self, id: &str) -> Option<Arc<dyn Operation>> {
        self.operations
            .iter()
            .find(|operation| operation.id() == id)
            .map(Arc::clone)
    }
}

// The test operation lets the queue be tried in the app before any real operation exists; it is
// compiled out of release builds.
#[cfg(debug_assertions)]
fn builtin_operations() -> Vec<Box<dyn Operation>> {
    vec![
        Box::new(crate::image_convert::ImageConvert),
        Box::new(crate::image_compress::ImageCompress),
        Box::new(crate::image_resize::ImageResize),
        Box::new(crate::images_to_pdf::ImagesToPdf),
        Box::new(crate::pdf_merge::PdfMerge),
        Box::new(crate::pdf_compress::PdfCompress),
        Box::new(crate::pdf_split::PdfSplit),
        Box::new(crate::pdf_to_images::PdfToImages),
        Box::new(crate::media_convert::MediaConvert),
        Box::new(crate::media_extract_audio::MediaExtractAudio),
        Box::new(crate::audio_convert::AudioConvert),
        Box::new(crate::video_compress::VideoCompress),
        Box::new(crate::media_download::MediaDownload),
        Box::new(crate::test_wait::TestWait),
    ]
}

#[cfg(not(debug_assertions))]
fn builtin_operations() -> Vec<Box<dyn Operation>> {
    vec![
        Box::new(crate::image_convert::ImageConvert),
        Box::new(crate::image_compress::ImageCompress),
        Box::new(crate::image_resize::ImageResize),
        Box::new(crate::images_to_pdf::ImagesToPdf),
        Box::new(crate::pdf_merge::PdfMerge),
        Box::new(crate::pdf_compress::PdfCompress),
        Box::new(crate::pdf_split::PdfSplit),
        Box::new(crate::pdf_to_images::PdfToImages),
        Box::new(crate::media_convert::MediaConvert),
        Box::new(crate::media_extract_audio::MediaExtractAudio),
        Box::new(crate::audio_convert::AudioConvert),
        Box::new(crate::video_compress::VideoCompress),
        Box::new(crate::media_download::MediaDownload),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::FileKind;
    use crate::job::JobContext;
    use crate::operation::{Item, OpError, Resource, RunFuture};

    struct Sample;

    impl Operation for Sample {
        fn id(&self) -> &'static str {
            "sample_run"
        }

        fn accepts(&self) -> &'static [FileKind] {
            &[FileKind::Pdf]
        }

        fn options_schema(&self) -> schemars::Schema {
            schemars::json_schema!({ "type": "object" })
        }

        fn check_options(&self, _options: &serde_json::Value) -> Result<(), OpError> {
            Ok(())
        }

        fn resource(&self) -> Resource {
            Resource::Cpu
        }

        fn run<'a>(
            &'a self,
            _item: Item,
            _options: serde_json::Value,
            _ctx: &'a JobContext,
        ) -> RunFuture<'a> {
            Box::pin(async { Ok(Vec::new()) })
        }
    }

    #[test]
    fn operation_registered_twice_is_refused() {
        let Err(error) = Registry::new(vec![Box::new(Sample), Box::new(Sample)]) else {
            panic!("a duplicate id was accepted");
        };

        assert_eq!(error.code(), "operation-duplicate");
    }

    #[test]
    fn builtin_operations_have_distinct_ids() {
        assert!(Registry::builtin().is_ok());
    }

    #[test]
    fn operation_is_found_by_its_id() {
        let registry = Registry::new(vec![Box::new(Sample)]).unwrap();

        assert_eq!(registry.find("sample_run").unwrap().id(), "sample_run");
        assert!(registry.find("sample_missing").is_none());
    }

    #[test]
    fn test_operation_is_registered_in_debug_builds_only() {
        let registry = Registry::builtin().unwrap();

        assert_eq!(registry.find("test_wait").is_some(), cfg!(debug_assertions));
    }
}
