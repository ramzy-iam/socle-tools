use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The options of a future operation; no real operation is registered yet. It is the example that
/// one struct with defaults gives both the JSON Schema and the TypeScript type.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default)]
// The TypeScript type describes what the interface sends, where every field may be left out.
// `optional = nullable` marks a field optional without wrapping a non-`Option` type in `| null`.
pub struct ConvertOptions {
    #[schemars(range(min = 1, max = 100))]
    #[ts(optional = nullable)]
    pub quality: u8,
    #[ts(optional = nullable)]
    pub keep_metadata: bool,
    #[ts(optional = nullable)]
    pub format: Format,
}

impl Default for ConvertOptions {
    fn default() -> Self {
        Self {
            quality: 85,
            keep_metadata: false,
            format: Format::default(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    #[default]
    Jpeg,
    Png,
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(ConvertOptions).to_value();
        let properties = &schema["properties"];

        assert_eq!(properties["quality"]["default"], json!(85));
        assert_eq!(properties["quality"]["minimum"], json!(1));
        assert_eq!(properties["quality"]["maximum"], json!(100));
        assert_eq!(properties["keep_metadata"]["default"], json!(false));
        assert_eq!(properties["format"]["default"], json!("jpeg"));
        assert!(schema.get("required").is_none());

        let options: ConvertOptions = serde_json::from_value(json!({ "format": "png" })).unwrap();
        assert_eq!(
            options,
            ConvertOptions {
                format: Format::Png,
                ..ConvertOptions::default()
            }
        );
    }
}
