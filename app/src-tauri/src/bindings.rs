use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use anyhow::Context;
use socle_engine::image_convert::ConvertOptions;
use socle_store::settings::SettingsChanges;
use ts_rs::{Config, TS, TypeVisitor};

use crate::files::ClassifiedFile;
use crate::settings::SettingsView;
use crate::tools::ToolInfo;

const BINDINGS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/lib/bindings.ts");

const HEADER: &str = "// Generated from the Rust commands and types by `pnpm bindings`. Do not edit by hand.\n\n\
import { invoke } from '@tauri-apps/api/core';\n";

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
    };
}

commands! {
    files::classify_files(paths: Vec<PathBuf>) -> Vec<ClassifiedFile>;
    logs::open_logs_folder() -> ();
    settings::get_settings() -> SettingsView;
    settings::set_settings(changes: SettingsChanges) -> SettingsView;
    tools::list_tools() -> Vec<ToolInfo>;
}

/// Options travel as JSON inside commands, so no command signature names their types.
fn visit_option_types(visitor: &mut impl TypeVisitor) {
    visitor.visit::<ConvertOptions>();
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
        // types they hold are their generics (`Vec<ToolInfo>`), not their dependencies.
        if T::output_path().is_none() {
            T::visit_generics(self);
            T::visit_dependencies(self);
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

fn render(commands: &[Command], declarations: &BTreeMap<String, String>) -> String {
    let mut out = String::from(HEADER);
    out.push_str("\nexport const commands = {\n");
    for command in commands {
        out.push_str(&render_command(command));
    }
    out.push_str("};\n");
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

fn generate() -> String {
    let config = Config::new();
    let mut declarations = Declarations {
        config: &config,
        by_name: BTreeMap::new(),
    };
    visit_command_types(&mut declarations);
    visit_option_types(&mut declarations);
    render(&command_descriptions(&config), &declarations.by_name)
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
    let bindings = generate();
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
    use super::*;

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

        let bindings = render(&[command], &BTreeMap::new());

        assert!(bindings.contains(
            "  sample_command: (filePaths: Array<string>) => invoke<number>('sample_command', { filePaths }),\n"
        ));
    }

    #[test]
    fn bindings_out_of_date_fail_the_check() {
        let committed = fs::read_to_string(BINDINGS_PATH).unwrap();

        assert!(
            committed == generate(),
            "app/ui/src/lib/bindings.ts is out of date: run `pnpm bindings` and commit the result"
        );
    }

    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let bindings = generate();

        assert!(bindings.contains("export type Format = \"jpeg\" | \"png\";"));
        assert!(bindings.contains(
            "export type ConvertOptions = { quality?: number, keep_metadata?: boolean, format?: Format, };"
        ));
    }
}
