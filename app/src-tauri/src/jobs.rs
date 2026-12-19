use std::path::{Path, PathBuf};
use std::sync::Arc;

use socle_engine::job::{EventSink, Job, JobEvent, JobOrigin};
use socle_engine::output::FOLDER_UNAVAILABLE;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use tauri::{App, AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::allowed::{AllowedPaths, PATH_NOT_ALLOWED};
use crate::bindings;
use crate::settings::SettingsState;

const OUTPUT_MISSING: &str = "output-missing";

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
/// chosen on the tool screen for this job, else to the one chosen in Settings, else next to each
/// original. Every file must have been given by the user, and a folder chosen on the tool screen
/// picked with the folder dialog; the Settings folder was checked when it was saved. A download
/// is given links instead of files, which the engine checks as links; with no folder chosen it
/// goes to the Downloads folder, since a link has no original to sit next to.
#[tauri::command]
pub async fn start_job(
    app: AppHandle,
    queue: State<'_, Queue>,
    tool: String,
    files: Vec<PathBuf>,
    options: serde_json::Value,
    output_folder: Option<PathBuf>,
) -> Result<String, String> {
    let takes_links = app
        .state::<Arc<Registry>>()
        .find(&tool)
        .is_some_and(|operation| operation.takes_links());
    let given_files: &[PathBuf] = if takes_links { &[] } else { &files };
    check_given(
        &app.state::<AllowedPaths>(),
        given_files,
        output_folder.as_deref(),
    )?;
    let output_folder = match output_folder {
        Some(folder) => Some(folder),
        None => app.state::<SettingsState>().output_folder()?,
    };
    let output_folder = match output_folder {
        None if takes_links => Some(downloads_folder(&app)?),
        chosen => chosen,
    };
    submit(&queue, &tool, files, options, output_folder).await
}

fn downloads_folder(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().download_dir().map_err(|error| {
        tracing::warn!(error = %error, "no Downloads folder");
        FOLDER_UNAVAILABLE.to_owned()
    })
}

fn check_given(
    allowed: &AllowedPaths,
    files: &[PathBuf],
    output_folder: Option<&Path>,
) -> Result<(), String> {
    allowed.check_files(files)?;
    match output_folder {
        Some(folder) => allowed.check_folder(folder),
        None => Ok(()),
    }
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

/// Runs the chosen failed items of a job again as a new job, with the same tool, options and
/// destination; returns the new job id.
#[tauri::command]
pub async fn retry_items(
    queue: State<'_, Queue>,
    job_id: String,
    paths: Vec<PathBuf>,
) -> Result<String, String> {
    retry(&queue, &job_id, &paths).await
}

async fn retry(queue: &Queue, job_id: &str, paths: &[PathBuf]) -> Result<String, String> {
    queue
        .retry(job_id, paths, JobOrigin::User)
        .await
        .map_err(|error| {
            tracing::warn!(job = %job_id, code = error.code, "retry refused");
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

/// Opens the file manager with the output selected. The path comes from the interface, so only a
/// file a job still in the queue produced is accepted (ARCHITECTURE §12).
#[tauri::command]
pub fn reveal_in_folder(
    app: AppHandle,
    queue: State<'_, Queue>,
    path: PathBuf,
) -> Result<(), String> {
    check_revealable(&queue, &path)?;
    app.opener().reveal_item_in_dir(&path).map_err(|error| {
        // The opener's message can name the file, so it stays at debug level.
        tracing::debug!(error = %error, "output not revealed");
        tracing::warn!("output not revealed");
        OUTPUT_MISSING.to_owned()
    })
}

fn check_revealable(queue: &Queue, path: &Path) -> Result<(), String> {
    if !queue.is_output(path) {
        tracing::warn!("reveal refused: not an output of a job in the queue");
        return Err(PATH_NOT_ALLOWED.to_owned());
    }
    if !path.is_file() {
        return Err(OUTPUT_MISSING.to_owned());
    }
    Ok(())
}

#[tauri::command]
pub fn remove_job(queue: State<'_, Queue>, job_id: String) -> Result<(), String> {
    queue
        .remove_finished(&job_id)
        .map_err(|error| error.code.to_owned())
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
    fn dl_01_a_download_is_given_an_http_link_and_a_folder() {
        let folder = tempfile::tempdir().unwrap();
        let queue = queue();
        let submit_link = |link: &str, output_folder: Option<PathBuf>| {
            tauri::async_runtime::block_on(submit(
                &queue,
                "media_download",
                vec![PathBuf::from(link)],
                json!({}),
                output_folder,
            ))
        };

        let refused = submit_link("file:///C:/Windows/win.ini", Some(folder.path().into()));
        assert_eq!(refused.unwrap_err(), "link-unsupported");
        let refused = submit_link("https://example.org/watch?v=1", None);
        assert_eq!(refused.unwrap_err(), "folder-unavailable");
    }

    #[cfg(debug_assertions)]
    fn finished_test_job(queue: &Queue, folder: &Path, output_folder: Option<PathBuf>) -> PathBuf {
        let file = folder.join("notes.txt");
        std::fs::write(&file, "plain text").unwrap();
        let job_id = tauri::async_runtime::block_on(submit(
            queue,
            "test_wait",
            vec![file],
            json!({ "seconds": 1 }),
            output_folder,
        ))
        .unwrap();
        loop {
            let job = queue
                .list()
                .into_iter()
                .find(|job| job.id == job_id)
                .unwrap();
            if job.state.is_finished() {
                return job.items[0].outputs[0].path.clone();
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
    }

    #[cfg(debug_assertions)]
    #[test]
    fn show_in_folder_accepts_the_output_of_a_finished_job() {
        let folder = tempfile::tempdir().unwrap();
        let queue = queue();
        let output = finished_test_job(&queue, folder.path(), None);

        assert_eq!(check_revealable(&queue, &output), Ok(()));
    }

    #[cfg(debug_assertions)]
    #[test]
    fn show_in_folder_refuses_a_path_no_job_produced() {
        let folder = tempfile::tempdir().unwrap();
        let queue = queue();
        finished_test_job(&queue, folder.path(), None);

        let original = folder.path().join("notes.txt");
        assert_eq!(
            check_revealable(&queue, &original).unwrap_err(),
            "path-not-allowed"
        );
    }

    #[cfg(debug_assertions)]
    #[test]
    fn show_in_folder_says_when_the_output_was_deleted() {
        let folder = tempfile::tempdir().unwrap();
        let queue = queue();
        let output = finished_test_job(&queue, folder.path(), None);
        std::fs::remove_file(&output).unwrap();

        assert_eq!(
            check_revealable(&queue, &output).unwrap_err(),
            "output-missing"
        );
    }

    #[cfg(debug_assertions)]
    #[test]
    fn outputs_go_next_to_their_originals_by_default() {
        let folder = tempfile::tempdir().unwrap();
        let queue = queue();

        let output = finished_test_job(&queue, folder.path(), None);

        assert_eq!(output, folder.path().join("notes-waited.txt"));
    }

    #[cfg(debug_assertions)]
    #[test]
    fn outputs_go_to_the_chosen_folder_without_overwriting_anything() {
        let folder = tempfile::tempdir().unwrap();
        let chosen = tempfile::tempdir().unwrap();
        let existing = chosen.path().join("notes-waited.txt");
        std::fs::write(&existing, "already there").unwrap();
        let queue = queue();

        let output = finished_test_job(&queue, folder.path(), Some(chosen.path().to_path_buf()));

        assert_eq!(output.parent(), Some(chosen.path()));
        assert_ne!(output, existing);
        assert_eq!(std::fs::read_to_string(&existing).unwrap(), "already there");
        assert_eq!(std::fs::read_to_string(&output).unwrap(), "plain text");
    }

    #[test]
    fn start_job_refuses_a_file_or_a_folder_the_user_did_not_give() {
        let allowed = AllowedPaths::default();
        let scan = PathBuf::from("/home/amina/scan.pdf");
        let results = PathBuf::from("/home/amina/Results");
        allowed.add_files([scan.clone()]);
        allowed.add_folder(results.clone());
        let files = std::slice::from_ref(&scan);

        assert_eq!(check_given(&allowed, files, None), Ok(()));
        assert_eq!(check_given(&allowed, files, Some(&results)), Ok(()));
        let other_file = [scan.clone(), PathBuf::from("/etc/passwd")];
        assert_eq!(
            check_given(&allowed, &other_file, None).unwrap_err(),
            "path-not-allowed"
        );
        let other_folder = Path::new("/home/amina/Documents");
        assert_eq!(
            check_given(&allowed, files, Some(other_folder)).unwrap_err(),
            "path-not-allowed"
        );
    }

    #[test]
    fn cancel_job_refuses_an_unknown_job_with_its_code() {
        assert_eq!(cancel(&queue(), "42").unwrap_err(), "job-unknown");
    }
}
