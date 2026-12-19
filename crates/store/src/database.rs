use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use rusqlite::Connection;

/// One step per entry; SQLite's `user_version` counts the steps applied. Only ever append: a
/// released step never changes.
const MIGRATIONS: &[&str] = &[];

#[derive(Debug, thiserror::Error)]
pub enum DatabaseError {
    #[error("cannot open the database")]
    Open(#[source] rusqlite::Error),
    #[error("database migration {step} failed")]
    Migration {
        step: usize,
        #[source]
        source: rusqlite::Error,
    },
    #[error("the database has schema {0}, newer than this app")]
    NewerVersion(usize),
    #[error("cannot keep the newer database aside")]
    KeepAside(#[source] io::Error),
}

/// SQLite keeps a database's recent writes in these files next to it; they move with it.
const COMPANION_SUFFIXES: [&str; 3] = ["", "-wal", "-shm"];

pub fn open(path: &Path) -> Result<Connection, DatabaseError> {
    open_with(path, MIGRATIONS)
}

/// A database written by a newer app is never changed: it is kept aside as `<name>.newer.db`,
/// so going back to that version finds it, and this app starts with a new one.
fn open_with(path: &Path, migrations: &[&str]) -> Result<Connection, DatabaseError> {
    match open_and_migrate(path, migrations) {
        Err(DatabaseError::NewerVersion(version)) => {
            keep_aside(path)?;
            tracing::warn!(
                version,
                "newer database kept aside; starting with a new one"
            );
            open_and_migrate(path, migrations)
        }
        result => result,
    }
}

fn open_and_migrate(path: &Path, migrations: &[&str]) -> Result<Connection, DatabaseError> {
    let mut connection = Connection::open(path).map_err(DatabaseError::Open)?;
    migrate(&mut connection, migrations)?;
    Ok(connection)
}

fn keep_aside(path: &Path) -> Result<(), DatabaseError> {
    let aside = path.with_extension("newer.db");
    for suffix in COMPANION_SUFFIXES {
        let from = with_suffix(path, suffix);
        if !from.exists() {
            continue;
        }
        fs::rename(&from, with_suffix(&aside, suffix)).map_err(DatabaseError::KeepAside)?;
    }
    Ok(())
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

fn migrate(connection: &mut Connection, migrations: &[&str]) -> Result<(), DatabaseError> {
    let applied: u32 = connection
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(DatabaseError::Open)?;
    let applied = applied as usize;
    if applied > migrations.len() {
        return Err(DatabaseError::NewerVersion(applied));
    }

    for (index, sql) in migrations.iter().enumerate().skip(applied) {
        let step = index + 1;
        let failed = |source| DatabaseError::Migration { step, source };
        // Each step and its version number are committed together, or not at all.
        let transaction = connection.transaction().map_err(failed)?;
        transaction.execute_batch(sql).map_err(failed)?;
        transaction
            .pragma_update(None, "user_version", step as u32)
            .map_err(failed)?;
        transaction.commit().map_err(failed)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEST_MIGRATIONS: &[&str] = &[
        "CREATE TABLE first (id INTEGER PRIMARY KEY);",
        "CREATE TABLE second (id INTEGER PRIMARY KEY);",
    ];

    fn user_version(connection: &Connection) -> u32 {
        connection
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap()
    }

    fn table_count(connection: &Connection) -> u32 {
        connection
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'table'",
                [],
                |row| row.get(0),
            )
            .unwrap()
    }

    #[test]
    fn database_migrations_run_at_start() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("socle-tools.db");

        let connection = open_with(&path, TEST_MIGRATIONS).unwrap();

        assert!(path.is_file());
        assert_eq!(user_version(&connection), 2);
        assert_eq!(table_count(&connection), 2);
    }

    #[test]
    fn applied_migrations_do_not_run_again() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("socle-tools.db");
        drop(open_with(&path, &TEST_MIGRATIONS[..1]).unwrap());

        // A step that ran before would fail with "table already exists" if it ran again.
        let connection = open_with(&path, TEST_MIGRATIONS).unwrap();

        assert_eq!(user_version(&connection), 2);
        assert_eq!(table_count(&connection), 2);
    }

    #[test]
    fn failed_migration_leaves_the_previous_schema() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("socle-tools.db");
        let broken = &[TEST_MIGRATIONS[0], "CREATE TABLE broken (;"];

        let error = open_with(&path, broken).unwrap_err();

        assert!(matches!(error, DatabaseError::Migration { step: 2, .. }));
        let connection = Connection::open(&path).unwrap();
        assert_eq!(user_version(&connection), 1);
    }

    #[test]
    fn newer_database_is_kept_aside_and_a_new_one_is_used() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("socle-tools.db");
        let newer = open_with(&path, TEST_MIGRATIONS).unwrap();
        newer.pragma_update(None, "journal_mode", "wal").unwrap();
        newer
            .execute("INSERT INTO second (id) VALUES (7)", [])
            .unwrap();
        drop(newer);

        let connection = open_with(&path, &TEST_MIGRATIONS[..1]).unwrap();

        assert_eq!(user_version(&connection), 1);
        assert_eq!(table_count(&connection), 1);
        let aside = Connection::open(folder.path().join("socle-tools.newer.db")).unwrap();
        assert_eq!(user_version(&aside), 2);
        let kept: u32 = aside
            .query_row("SELECT id FROM second", [], |row| row.get(0))
            .unwrap();
        assert_eq!(kept, 7);
    }

    #[test]
    fn app_database_opens() {
        let folder = tempfile::tempdir().unwrap();

        open(&folder.path().join("socle-tools.db")).unwrap();
    }
}
