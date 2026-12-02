use std::sync::Arc;

use anyhow::Context;
use serde::Serialize;
use socle_engine::files::FileKind;
use socle_engine::operation::{Operation, Resource};
use socle_engine::registry::Registry;
use tauri::{App, Manager, State};
use ts_rs::TS;

#[derive(Debug, Serialize, TS)]
pub struct ToolInfo {
    id: &'static str,
    accepts: &'static [FileKind],
    #[ts(type = "unknown")]
    options_schema: serde_json::Value,
    resource: Resource,
}

impl ToolInfo {
    fn new(operation: &dyn Operation) -> Self {
        Self {
            id: operation.id(),
            accepts: operation.accepts(),
            options_schema: operation.options_schema().to_value(),
            resource: operation.resource(),
        }
    }
}

/// A duplicate operation id stops the start-up: the id is also the MCP tool name.
pub fn start(app: &App) -> anyhow::Result<()> {
    let registry = Registry::builtin().context("cannot list the operations")?;
    // Shared with the job queue (`jobs::start`).
    app.manage(Arc::new(registry));
    Ok(())
}

#[tauri::command]
pub fn list_tools(registry: State<'_, Arc<Registry>>) -> Vec<ToolInfo> {
    tool_infos(&registry)
}

fn tool_infos(registry: &Registry) -> Vec<ToolInfo> {
    registry.operations().map(ToolInfo::new).collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use socle_engine::job::JobContext;
    use socle_engine::operation::{Item, OpError, RunFuture};

    use super::*;

    struct Sample;

    impl Operation for Sample {
        fn id(&self) -> &'static str {
            "sample_convert"
        }

        fn accepts(&self) -> &'static [FileKind] {
            &[FileKind::Jpeg, FileKind::Heic]
        }

        fn options_schema(&self) -> schemars::Schema {
            schemars::json_schema!({
                "type": "object",
                "properties": { "quality": { "type": "integer", "default": 85 } }
            })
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
    fn registered_operation_is_listed_with_its_id_kinds_and_options_schema() {
        let registry = Registry::new(vec![Box::new(Sample)]).unwrap();

        let listed = serde_json::to_value(tool_infos(&registry)).unwrap();

        assert_eq!(
            listed,
            json!([{
                "id": "sample_convert",
                "accepts": ["jpeg", "heic"],
                "options_schema": {
                    "type": "object",
                    "properties": { "quality": { "type": "integer", "default": 85 } }
                },
                "resource": "cpu"
            }])
        );
    }
}
