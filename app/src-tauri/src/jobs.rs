use std::path::PathBuf;
use std::sync::Arc;

use socle_engine::job::{EventSink, Job, JobEvent, JobOrigin};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use tauri::{App, AppHandle, Manager, State};

use crate::bindings;
use crate::settings::SettingsState;

/// One queue for the whole app, over the registry `tools::start` manages; its events go to the
/// interface.
pub fn start(app: &App) {
    let registry = Arc::clone(app.state::<Arc<Registry>>().inner());
    let handle = app.handle().clone();
    let events: EventSink = Arc::new(move |event| send(&handle, event));
    app.manage(Queue::new(registry, events));
}

fn send(app: &AppHandle, event: JobEvent) {
    let sent = match event {
        JobEvent::Progress(payload) => bindings::emit(app, payload),
        JobEvent::ItemState(payload) => bindings::emit(app, payload),
        JobEvent::Done(payload) => bindings::emit(app, payload),
        JobEvent::Failed(payload) => bindings::emit(app, payload),
    };
    if let Err(error) = sent {
        tracing::warn!(error = %error, "job event not sent to the interface");
    }
}

/// Returns the job id as soon as the tool, the options, every file and the free space are
/// checked; the job runs in the background and reports through events. Outputs go to the folder
/// chosen in Settings, or next to each original.
#[tauri::command]
pub async fn start_job(
    queue: State<'_, Queue>,
    settings: State<'_, SettingsState>,
    tool: String,
    files: Vec<PathBuf>,
    options: serde_json::Value,
) -> Result<String, String> {
    let output_folder = settings.output_folder()?;
    submit(&queue, &tool, files, options, output_folder).await
}

async fn submit(
    queue: &Queue,
    tool: &str,
    files: Vec<PathBuf>,
    options: serde_json::Value,
    output_folder: Option<PathBuf>,
) -> Result<String, String> {
    queue
        .submit(tool, JobOrigin::User, files, options, output_folder)
        .await
        .map_err(|error| {
            tracing::warn!(tool = %tool, code = error.code, "job refused");
            error.code.to_owned()
        })
}

#[tauri::command]
pub fn cancel_job(queue: State<'_, Queue>, job_id: String) -> Result<(), String> {
    cancel(&queue, &job_id)
}

fn cancel(queue: &Queue, job_id: &str) -> Result<(), String> {
    queue.cancel(job_id).map_err(|error| error.code.to_owned())
}

#[tauri::command]
pub fn list_jobs(queue: State<'_, Queue>) -> Vec<Job> {
    queue.list()
}

#[tauri::command]
pub fn clear_finished(queue: State<'_, Queue>) {
    queue.clear_finished();
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn queue() -> Queue {
        Queue::new(
            Arc::new(Registry::builtin().unwrap()),
            Arc::new(|_event| {}),
        )
    }

    fn submit_to_a_new_queue(
        tool: &str,
        files: Vec<PathBuf>,
        options: serde_json::Value,
    ) -> Result<String, String> {
        tauri::async_runtime::block_on(submit(&queue(), tool, files, options, None))
    }

    #[test]
    fn start_job_refuses_an_unknown_tool_with_its_code() {
        let refused =
            submit_to_a_new_queue("pdf_missing", vec![PathBuf::from("/report.pdf")], json!({}));

        assert_eq!(refused.unwrap_err(), "unknown-tool");
    }

    // The test operation exists in debug builds only.
    #[cfg(debug_assertions)]
    #[test]
    fn start_job_refuses_a_file_it_cannot_read_with_its_code() {
        let folder = tempfile::tempdir().unwrap();

        let refused = submit_to_a_new_queue(
            "test_wait",
            vec![folder.path().join("missing.pdf")],
            json!({}),
        );

        assert_eq!(refused.unwrap_err(), "file-unreadable");
    }

    #[cfg(debug_assertions)]
    #[test]
    fn start_job_refuses_options_that_do_not_match_the_operation() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("notes.txt");
        std::fs::write(&file, "plain text").unwrap();

        let refused = submit_to_a_new_queue("test_wait", vec![file], json!({ "seconds": "soon" }));

        assert_eq!(refused.unwrap_err(), "options-invalid");
    }

    #[cfg(debug_assertions)]
    #[test]
    fn start_job_returns_the_id_that_list_jobs_shows() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("notes.txt");
        std::fs::write(&file, "plain text").unwrap();
        let queue = queue();

        let job_id = tauri::async_runtime::block_on(submit(
            &queue,
            "test_wait",
            vec![file],
            json!({ "seconds": 1 }),
            None,
        ))
        .unwrap();

        let listed: Vec<String> = queue.list().into_iter().map(|job| job.id).collect();
        assert_eq!(listed, std::slice::from_ref(&job_id));
        assert_eq!(cancel(&queue, &job_id), Ok(()));
    }

    #[cfg(debug_assertions)]
    #[test]
    fn start_job_lists_the_job_as_started_by_the_user() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("notes.txt");
        std::fs::write(&file, "plain text").unwrap();
        let queue = queue();

        let job_id = tauri::async_runtime::block_on(submit(
            &queue,
            "test_wait",
            vec![file],
            json!({ "seconds": 1 }),
            None,
        ))
        .unwrap();

        let job = queue
            .list()
            .into_iter()
            .find(|job| job.id == job_id)
            .unwrap();
        assert_eq!(job.origin, JobOrigin::User);
        assert_eq!(cancel(&queue, &job_id), Ok(()));
    }

    #[test]
    fn cancel_job_refuses_an_unknown_job_with_its_code() {
        assert_eq!(cancel(&queue(), "42").unwrap_err(), "job-unknown");
    }
}
