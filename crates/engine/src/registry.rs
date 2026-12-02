use std::collections::HashSet;

use crate::operation::Operation;

/// The single list of operations that the interface, the MCP server and the tests read.
pub struct Registry {
    operations: Vec<Box<dyn Operation>>,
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
        Ok(Self { operations })
    }

    /// The one place where the app's operations are listed.
    pub fn builtin() -> Result<Self, RegistryError> {
        Self::new(Vec::new())
    }

    pub fn operations(&self) -> impl Iterator<Item = &dyn Operation> {
        self.operations.iter().map(Box::as_ref)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::FileKind;
    use crate::operation::Resource;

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

        fn resource(&self) -> Resource {
            Resource::Cpu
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
}
