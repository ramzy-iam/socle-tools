use std::ffi::OsStr;
use std::io;
use std::time::Duration;

use schemars::JsonSchema;
use serde::Deserialize;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::output::{OutputFile, output_error};
use crate::queue::JOB_FAILED;

pub const TEST_WAIT_FAILED: &str = "test-wait-failed";

const STEP: Duration = Duration::from_millis(100);
const MAX_SECONDS: u32 = 60;

const EVERY_KIND: &[FileKind] = &[
    FileKind::Pdf,
    FileKind::Jpeg,
    FileKind::Png,
    FileKind::Webp,
    FileKind::Heic,
    FileKind::Avif,
    FileKind::Gif,
    FileKind::Tiff,
    FileKind::Bmp,
    FileKind::Mp4,
    FileKind::Mov,
    FileKind::Mkv,
    FileKind::Webm,
    FileKind::Mp3,
    FileKind::M4a,
    FileKind::Wav,
    FileKind::Zip,
    FileKind::Unknown,
];

/// Debug builds only: waits on any file, reporting progress and checking cancellation every
/// step, then copies it to `<name>-waited.<ext>` through the output rules, so that the queue
/// and the output rules can be tried in the app before a real operation exists. A file whose
/// name contains "fail" fails with `test-wait-failed` after its copy is written.
pub struct TestWait;

#[derive(Debug, Deserialize, JsonSchema)]
#[serde(default, deny_unknown_fields)]
struct TestWaitOptions {
    #[schemars(range(min = 1, max = MAX_SECONDS))]
    seconds: u32,
}

impl Default for TestWaitOptions {
    fn default() -> Self {
        Self { seconds: 5 }
    }
}

fn options(options: &serde_json::Value) -> Result<TestWaitOptions, OpError> {
    let options: TestWaitOptions = parse_options(options)?;
    if !(1..=MAX_SECONDS).contains(&options.seconds) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    Ok(options)
}

impl Operation for TestWait {
    fn id(&self) -> &'static str {
        "test_wait"
    }

    fn accepts(&self) -> &'static [FileKind] {
        EVERY_KIND
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(TestWaitOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        self::options(options).map(drop)
    }

    fn resource(&self) -> Resource {
        Resource::Cpu
    }

    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            let steps = self::options(&options)?.seconds * 10;
            let extension = item
                .path
                .extension()
                .and_then(OsStr::to_str)
                .unwrap_or_default();
            // Created first, so that cancelling while waiting also has a partial file to remove.
            let output = ctx.create_output("waited", extension)?;
            for step in 1..=steps {
                ctx.check_cancelled()?;
                tokio::time::sleep(STEP).await;
                let percent = u8::try_from(step * 100 / steps).unwrap_or(100);
                ctx.report(Progress::Percent(percent));
            }
            let fails = item
                .path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .contains("fail");
            let output = copy(item, output).await?;
            if fails {
                return Err(OpError::new(TEST_WAIT_FAILED));
            }
            Ok(vec![output])
        })
    }
}

async fn copy(item: Item, mut output: OutputFile) -> Result<OutputFile, OpError> {
    tokio::task::spawn_blocking(move || {
        let mut original = item.open()?;
        io::copy(&mut original, &mut output).map_err(|error| output_error(&error))?;
        Ok(output)
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "copy stopped");
        OpError::new(JOB_FAILED)
    })?
}
