use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// The options of a future operation; no real operation is registered yet. It is the example that
/// one struct with defaults gives both the JSON Schema and the TypeScript type.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct ConvertOptions {
    #[schemars(range(min = 1, max = 100))]
    pub quality: u8,
    pub keep_metadata: bool,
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema)]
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

    // The TypeScript half of this criterion is checked once the bindings are generated (FND-06).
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
