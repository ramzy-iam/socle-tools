use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use anyhow::Context;
use socle_engine::audio_convert::AudioConvertOptions;
use socle_engine::image_compress::CompressOptions;
use socle_engine::image_convert::ConvertOptions;
use socle_engine::image_resize::ResizeOptions;
use socle_engine::images_to_pdf::ImagesToPdfOptions;
use socle_engine::job::{Job, JobDone, JobFailed, JobItemState, JobProgress};
use socle_engine::media_convert::MediaConvertOptions;
use socle_engine::media_download::{DownloadInfo, MediaDownloadOptions};
use socle_engine::media_extract_audio::ExtractAudioOptions;
use socle_engine::pdf_compress::PdfCompressOptions;
use socle_engine::pdf_merge::MergeOptions;
use socle_engine::pdf_split::SplitOptions;
use socle_engine::pdf_to_images::PdfToImagesOptions;
use socle_engine::video_compress::VideoCompressOptions;
use socle_store::settings::SettingsChanges;
use tauri::{AppHandle, Emitter};
use ts_rs::{Config, TS, TypeVisitor};

use crate::app_update::{AppUpdate, AppUpdateProgress};
use crate::files::ClassifiedFile;
use crate::js_runtime::{JsRuntimeProgress, JsRuntimeStatus};
use crate::settings::SettingsView;
use crate::storage::{StorageCategoryId, StorageUsage};
use crate::tools::ToolInfo;

const BINDINGS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/lib/bindings.ts");

const HEADER: &str = "// Generated from the Rust commands and types by `pnpm bindings`. Do not edit by hand.\n\n\
import { invoke } from '@tauri-apps/api/core';\n\
import { listen } from '@tauri-apps/api/event';\n";

/// The one list of commands: it gives both the invoke handler and the typed functions of the
/// interface. Each entry repeats the command's arguments and its success type; a command that
/// fails rejects with its error code, a string.
macro_rules! commands {
    ($($module:ident::$name:ident($($arg:ident: $arg_type:ty),*) -> $returns:ty;)*) => {
        pub fn handler() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
            tauri::generate_handler![$(crate::$module::$name),*]
        }

        fn command_descriptions(config: &Config) -> Vec<Command> {
            vec![$(
                Command::new::<$returns>(
                    config,
                    stringify!($name),
                    vec![$(Argument::new::<$arg_type>(config, stringify!($arg))),*],
                )
            ),*]
        }

        fn visit_command_types(visitor: &mut impl TypeVisitor) {
            $(
                $(visitor.visit::<$arg_type>();)*
                visitor.visit::<$returns>();
            )*
        }

        #[cfg(test)]
        fn declared_signatures() -> Vec<tests::DeclaredSignature> {
            vec![$(
                tests::DeclaredSignature {
                    module: stringify!($module),
                    name: stringify!($name),
                    arguments: vec![$((stringify!($arg), stringify!($arg_type))),*],
                    returns: stringify!($returns),
                }
            ),*]
        }
    };
}

commands! {
    app_version::app_version() -> String;
    app_version::system_info() -> String;
    app_version::download_support_version() -> String;
    app_update::check_app_update() -> Option<AppUpdate>;
    app_update::download_app_update() -> ();
    app_update::install_app_update() -> ();
    clipboard::read_clipboard_text() -> String;
    dialogs::pick_files() -> Vec<PathBuf>;
    dialogs::pick_folder() -> Option<PathBuf>;
    files::classify_files(paths: Vec<PathBuf>) -> Vec<ClassifiedFile>;
    files::count_pdf_pages(path: PathBuf) -> u32;
    licenses::open_third_party_licenses() -> ();
    logs::open_logs_folder() -> ();
    logs::recent_logs() -> String;
    settings::get_settings() -> SettingsView;
    settings::set_settings(changes: SettingsChanges) -> SettingsView;
    jobs::start_job(tool: String, files: Vec<PathBuf>, options: serde_json::Value, output_folder: Option<PathBuf>) -> String;
    jobs::retry_items(job_id: String, paths: Vec<PathBuf>) -> String;
    jobs::cancel_job(job_id: String) -> ();
    jobs::list_jobs() -> Vec<Job>;
    jobs::remove_job(job_id: String) -> ();
    jobs::clear_finished() -> ();
    jobs::reveal_in_folder(path: PathBuf) -> ();
    links::analyze_link(url: String) -> DownloadInfo;
    js_runtime::get_js_runtime() -> JsRuntimeStatus;
    js_runtime::install_js_runtime() -> JsRuntimeStatus;
    js_runtime::cancel_js_runtime_install() -> ();
    tools::list_tools() -> Vec<ToolInfo>;
    storage::get_storage_usage() -> StorageUsage;
    storage::clear_storage(category: StorageCategoryId) -> StorageUsage;
    storage::free_up_space() -> StorageUsage;
    web_pages::open_project_page(url: String) -> ();
    web_pages::open_email_report(subject: String, body: String) -> ();
}

/// The one list of events Rust sends to the interface: each payload type under its name. It gives
/// both [`emit`] and the typed listeners of the interface.
macro_rules! events {
    ($($payload:ty => $name:literal;)*) => {
        /// A payload the interface listens to; only the types listed have a name to be sent under.
        pub trait Event: serde::Serialize + Clone {
            const NAME: &'static str;
        }

        $(impl Event for $payload {
            const NAME: &'static str = $name;
        })*

        fn event_descriptions(config: &Config) -> Vec<EventDescription> {
            vec![$(EventDescription::new::<$payload>(config, $name)),*]
        }

        fn visit_event_types(visitor: &mut impl TypeVisitor) {
            $(visitor.visit::<$payload>();)*
        }
    };
}

events! {
    JobProgress => "job-progress";
    JobItemState => "job-item-state";
    JobDone => "job-done";
    JobFailed => "job-failed";
    JsRuntimeProgress => "js-runtime-progress";
    AppUpdateProgress => "app-update-progress";
    AppUpdate => "app-update-available";
}

pub fn emit<E: Event>(app: &AppHandle, payload: E) -> tauri::Result<()> {
    app.emit(E::NAME, payload)
}

/// Options travel as JSON inside commands, so no command signature names their types.
fn visit_option_types(visitor: &mut impl TypeVisitor) {
    visitor.visit::<ConvertOptions>();
    visitor.visit::<CompressOptions>();
    visitor.visit::<ResizeOptions>();
    visitor.visit::<ImagesToPdfOptions>();
    visitor.visit::<MergeOptions>();
    visitor.visit::<PdfCompressOptions>();
    visitor.visit::<SplitOptions>();
    visitor.visit::<PdfToImagesOptions>();
    visitor.visit::<MediaConvertOptions>();
    visitor.visit::<ExtractAudioOptions>();
    visitor.visit::<AudioConvertOptions>();
    visitor.visit::<VideoCompressOptions>();
    visitor.visit::<MediaDownloadOptions>();
}

/// The default of every option type, serialized to JSON under its type name, for the interface's
/// `optionDefaults`. Types without a `Default` (such as `SplitOptions`, whose pages are always
/// chosen) are left out; none gets a `Default` only for this.
macro_rules! option_defaults {
    ($($ty:ident),* $(,)?) => {
        fn option_defaults() -> anyhow::Result<Vec<(&'static str, String)>> {
            Ok(vec![$(
                (
                    stringify!($ty),
                    serde_json::to_string(&<$ty>::default())
                        .with_context(|| format!("cannot serialize the default of {}", stringify!($ty)))?,
                ),
            )*])
        }
    };
}

option_defaults! {
    ConvertOptions,
    CompressOptions,
    ResizeOptions,
    ImagesToPdfOptions,
    MergeOptions,
    PdfCompressOptions,
    PdfToImagesOptions,
    MediaConvertOptions,
    ExtractAudioOptions,
    AudioConvertOptions,
    VideoCompressOptions,
    MediaDownloadOptions,
}

struct Command {
    name: &'static str,
    arguments: Vec<Argument>,
    returns: String,
}

impl Command {
    fn new<R: TS + ?Sized>(config: &Config, name: &'static str, arguments: Vec<Argument>) -> Self {
        Self {
            name,
            arguments,
            returns: R::name(config),
        }
    }
}

struct Argument {
    name: String,
    type_name: String,
}

impl Argument {
    /// Tauri reads the arguments of a command from camelCase keys.
    fn new<T: TS + ?Sized>(config: &Config, rust_name: &str) -> Self {
        Self {
            name: camel_case(rust_name),
            type_name: T::name(config),
        }
    }
}

struct EventDescription {
    name: &'static str,
    payload: String,
}

impl EventDescription {
    fn new<P: TS + ?Sized>(config: &Config, name: &'static str) -> Self {
        Self {
            name,
            payload: P::name(config),
        }
    }
}

fn camel_case(snake_case: &str) -> String {
    let mut words = snake_case.split('_');
    let mut camel = words.next().unwrap_or_default().to_owned();
    for word in words {
        let mut letters = word.chars();
        camel.extend(letters.next().map(|first| first.to_ascii_uppercase()));
        camel.push_str(letters.as_str());
    }
    camel
}

/// Collects the declaration of every named type reached, keyed and so sorted by name.
struct Declarations<'a> {
    config: &'a Config,
    by_name: BTreeMap<String, String>,
}

impl TypeVisitor for Declarations<'_> {
    fn visit<T: TS + 'static + ?Sized>(&mut self) {
        // Built-in types (`Vec`, `Option`, `String`...) have no declaration of their own; the
        // types they hold are their generics (`Vec<ToolInfo>`), not their dependencies. Following
        // their dependencies too would never end on a recursive type such as `JsonValue`.
        if T::output_path().is_none() {
            T::visit_generics(self);
            return;
        }
        let name = T::ident(self.config);
        if self.by_name.contains_key(&name) {
            return;
        }
        let docs = T::docs().unwrap_or_default();
        let declaration = format!("{docs}export {}", T::decl(self.config));
        self.by_name.insert(name, declaration);
        T::visit_dependencies(self);
    }
}

fn render(
    commands: &[Command],
    events: &[EventDescription],
    declarations: &BTreeMap<String, String>,
    option_defaults: &[(&str, String)],
) -> String {
    let mut out = String::from(HEADER);
    out.push_str("\nexport const commands = {\n");
    for command in commands {
        out.push_str(&render_command(command));
    }
    out.push_str("};\n");
    out.push_str("\nexport const events = {\n");
    for event in events {
        out.push_str(&render_event(event));
    }
    out.push_str("};\n");
    out.push_str("\nexport const optionDefaults = {\n");
    for (name, json) in option_defaults {
        out.push_str(&format!("  {name}: {json},\n"));
    }
    out.push_str("} as const;\n");
    for declaration in declarations.values() {
        out.push('\n');
        out.push_str(declaration);
        out.push('\n');
    }
    out
}

fn render_command(command: &Command) -> String {
    let parameters: Vec<String> = command
        .arguments
        .iter()
        .map(|argument| format!("{}: {}", argument.name, argument.type_name))
        .collect();
    let mut line = format!(
        "  {}: ({}) => invoke<{}>('{}'",
        command.name,
        parameters.join(", "),
        command.returns,
        command.name
    );
    if !command.arguments.is_empty() {
        let keys: Vec<&str> = command
            .arguments
            .iter()
            .map(|argument| argument.name.as_str())
            .collect();
        line.push_str(&format!(", {{ {} }}", keys.join(", ")));
    }
    line.push_str("),\n");
    line
}

/// Each listener resolves to the function that stops listening.
fn render_event(event: &EventDescription) -> String {
    format!(
        "  {}: (handler: (payload: {payload}) => void) => listen<{payload}>('{}', (event) => handler(event.payload)),\n",
        event.name.replace('-', "_"),
        event.name,
        payload = event.payload,
    )
}

fn generate() -> anyhow::Result<String> {
    let config = Config::new();
    let mut declarations = Declarations {
        config: &config,
        by_name: BTreeMap::new(),
    };
    visit_command_types(&mut declarations);
    visit_event_types(&mut declarations);
    visit_option_types(&mut declarations);
    Ok(render(
        &command_descriptions(&config),
        &event_descriptions(&config),
        &declarations.by_name,
        &option_defaults()?,
    ))
}

/// In development, keeps the interface's bindings in step with the commands at each start.
pub fn start() -> anyhow::Result<()> {
    if !cfg!(debug_assertions) {
        return Ok(());
    }
    write_if_changed(Path::new(BINDINGS_PATH))
}

/// An unchanged file is left alone, so the interface's dev server does not reload for nothing.
fn write_if_changed(path: &Path) -> anyhow::Result<()> {
    let bindings = generate()?;
    match fs::read_to_string(path) {
        Ok(current) if current == bindings => return Ok(()),
        Ok(_) => {}
        Err(error) if error.kind() == io::ErrorKind::NotFound => {}
        Err(error) => {
            return Err(error).with_context(|| format!("cannot read {}", path.display()));
        }
    }
    fs::write(path, bindings).with_context(|| format!("cannot write {}", path.display()))
}

#[cfg(test)]
mod tests {
    use quote::ToTokens;

    use super::*;

    pub struct DeclaredSignature {
        pub module: &'static str,
        pub name: &'static str,
        pub arguments: Vec<(&'static str, &'static str)>,
        pub returns: &'static str,
    }

    /// Arguments Tauri fills in itself: they are not sent by the interface.
    const INJECTED: &[&str] = &["State", "AppHandle", "Window", "WebviewWindow"];

    fn without_spaces(tokens: &str) -> String {
        tokens.split_whitespace().collect()
    }

    fn command_function(module: &str, name: &str) -> syn::ItemFn {
        let path = format!("{}/src/{module}.rs", env!("CARGO_MANIFEST_DIR"));
        let source = syn::parse_file(&fs::read_to_string(path).unwrap()).unwrap();
        source
            .items
            .into_iter()
            .find_map(|item| match item {
                syn::Item::Fn(function) if function.sig.ident == name => Some(function),
                _ => None,
            })
            .unwrap_or_else(|| panic!("{module}::{name} not found"))
    }

    fn sent_arguments(function: &syn::ItemFn) -> Vec<(String, String)> {
        function
            .sig
            .inputs
            .iter()
            .filter_map(|input| match input {
                syn::FnArg::Typed(typed) => Some(typed),
                syn::FnArg::Receiver(_) => None,
            })
            .filter(|typed| {
                let type_text = typed.ty.to_token_stream().to_string();
                !INJECTED
                    .iter()
                    .any(|injected| type_text.starts_with(injected))
            })
            .map(|typed| {
                (
                    typed.pat.to_token_stream().to_string(),
                    without_spaces(&typed.ty.to_token_stream().to_string()),
                )
            })
            .collect()
    }

    /// A command returning `Result<T, String>` succeeds with `T`; the error is its code.
    fn success_type(function: &syn::ItemFn) -> String {
        let returns = match &function.sig.output {
            syn::ReturnType::Default => return "()".to_owned(),
            syn::ReturnType::Type(_, returns) => {
                without_spaces(&returns.to_token_stream().to_string())
            }
        };
        returns
            .strip_prefix("Result<")
            .and_then(|rest| rest.strip_suffix(",String>"))
            .map_or(returns.clone(), str::to_owned)
    }

    /// The command list repeats each command's types for the bindings: they must be the
    /// function's own, or the interface would get wrong types without any other check failing.
    #[test]
    fn command_list_matches_the_command_functions() {
        for declared in declared_signatures() {
            let function = command_function(declared.module, declared.name);
            let label = format!("{}::{}", declared.module, declared.name);

            let expected: Vec<(String, String)> = declared
                .arguments
                .iter()
                .map(|(name, type_text)| ((*name).to_owned(), without_spaces(type_text)))
                .collect();
            assert_eq!(sent_arguments(&function), expected, "{label}: arguments");
            assert_eq!(
                success_type(&function),
                without_spaces(declared.returns),
                "{label}: success type"
            );
        }
    }

    /// Run by `pnpm bindings`.
    #[test]
    #[ignore = "writes app/ui/src/lib/bindings.ts; run it with `pnpm bindings`"]
    fn export_bindings() {
        write_if_changed(Path::new(BINDINGS_PATH)).unwrap();
    }

    #[test]
    fn new_command_gets_its_typed_function_in_the_bindings() {
        let config = Config::new();
        let command = Command::new::<u32>(
            &config,
            "sample_command",
            vec![Argument::new::<Vec<PathBuf>>(&config, "file_paths")],
        );

        let bindings = render(&[command], &[], &BTreeMap::new(), &[]);

        assert!(bindings.contains(
            "  sample_command: (filePaths: Array<string>) => invoke<number>('sample_command', { filePaths }),\n"
        ));
    }

    #[test]
    fn new_event_gets_its_typed_listener_in_the_bindings() {
        let config = Config::new();
        let event = EventDescription::new::<JobDone>(&config, "job-done");

        let bindings = render(&[], &[event], &BTreeMap::new(), &[]);

        assert!(bindings.contains(
            "  job_done: (handler: (payload: JobDone) => void) => listen<JobDone>('job-done', (event) => handler(event.payload)),\n"
        ));
    }

    /// The interface finds a listener by the event name with `-` turned into `_`.
    #[test]
    fn each_event_has_its_own_name() {
        let config = Config::new();
        let mut keys: Vec<String> = event_descriptions(&config)
            .iter()
            .map(|event| event.name.replace('-', "_"))
            .collect();
        let count = keys.len();
        keys.sort();
        keys.dedup();

        assert_eq!(keys.len(), count);
    }

    #[test]
    fn bindings_out_of_date_fail_the_check() {
        let committed = fs::read_to_string(BINDINGS_PATH).unwrap();

        assert!(
            committed == generate().unwrap(),
            "app/ui/src/lib/bindings.ts is out of date: run `pnpm bindings` and commit the result"
        );
    }

    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let bindings = generate().unwrap();

        assert!(bindings.contains(
            "export type Format = \"jpg\" | \"png\" | \"webp\" | \"avif\" | \"tiff\" | \"bmp\";"
        ));
        assert!(
            bindings.contains("export type ConvertOptions = { format?: Format, quality?: number, ")
        );
        assert!(bindings.contains("background?: string, keep_metadata?: boolean, };"));
        assert!(bindings.contains("export type ResizeOptions = { mode?: Mode, "));
        assert!(bindings.contains("format?: Format | null, quality?: number, };"));
        assert!(bindings.contains("export type MergeOptions = {"));
        assert!(bindings.contains("bookmarks?: boolean, };"));
        assert!(bindings.contains("export type SplitOptions = "));
        assert!(bindings.contains("\"mode\": \"every-page\""));
        assert!(bindings.contains("\"mode\": \"pages\""));
        assert!(bindings.contains("pages: Array<number>, };"));
        assert!(bindings.contains("export type PageSize = \"a4\" | \"letter\" | \"fit\";"));
        assert!(bindings.contains(
            "export type ImagesToPdfOptions = { page_size?: PageSize, margin_mm?: number, };"
        ));
        assert!(bindings.contains("export type PageImageFormat = \"png\" | \"jpg\" | \"webp\";"));
        assert!(bindings.contains("export type PdfToImagesOptions = { format?: PageImageFormat, "));
        assert!(bindings.contains("dpi?: number, "));
        assert!(bindings.contains("quality?: number, };"));
        assert!(
            bindings.contains(
                "export type PdfCompressLevel = \"light\" | \"recommended\" | \"strong\";"
            )
        );
        assert!(
            bindings.contains("export type PdfCompressOptions = { level?: PdfCompressLevel, };")
        );
        assert!(bindings.contains(
            "export type VideoFormat = \"mp4\" | \"mov\" | \"mkv\" | \"avi\" | \"webm\";"
        ));
        assert!(bindings.contains("export type MediaConvertOptions = { format?: VideoFormat, };"));
        assert!(bindings.contains("export type AudioFormat = \"mp3\" | \"m4a\" | \"wav\";"));
        assert!(bindings.contains("export type ExtractAudioOptions = { format?: AudioFormat, };"));
        assert!(bindings.contains(
            "export type AudioTarget = \"mp3\" | \"wav\" | \"flac\" | \"aac\" | \"ogg\" | \"m4a\";"
        ));
        assert!(bindings.contains("export type AudioConvertOptions = { format?: AudioTarget, };"));
        assert!(bindings.contains(
            "export type VideoPreset = \"message\" | \"email\" | \"size\" | \"lighter\";"
        ));
        assert!(bindings.contains("export type VideoCompressOptions = { preset?: VideoPreset, "));
        assert!(bindings.contains("size_mb?: number, };"));
        assert!(bindings.contains("export type MediaDownloadOptions = {"));
        assert!(bindings.contains("quality?: string, };"));
    }

    #[test]
    fn option_defaults_expose_the_video_compress_default() {
        let bindings = generate().unwrap();

        assert!(bindings.contains("export const optionDefaults = {"));
        assert!(
            bindings.contains("VideoCompressOptions: {\"preset\":\"message\",\"size_mb\":10},")
        );
        assert!(bindings.contains("} as const;"));
    }
}
