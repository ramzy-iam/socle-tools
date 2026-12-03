use std::fs;
use std::io;
use std::path::Path;

pub fn clean(folder: &Path) -> io::Result<()> {
    fs::create_dir_all(folder)?;
    for entry in fs::read_dir(folder)? {
        remove_entry(&entry?)?;
    }
    Ok(())
}

/// Removes one entry, never following a link: a link to a folder is removed as a link, not
/// deleted as a folder. Shared by [`clean`] and the storage screen's log clearing.
pub fn remove_entry(entry: &fs::DirEntry) -> io::Result<()> {
    // `DirEntry::file_type` does not follow links: a link to a folder is not a folder here.
    if entry.file_type()?.is_dir() {
        fs::remove_dir_all(entry.path())?;
    } else {
        remove_link_or_file(&entry.path())?;
    }
    Ok(())
}

/// On Windows a link to a folder can only be removed as a folder.
fn remove_link_or_file(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if cfg!(windows) && path.is_dir() => fs::remove_dir(path).map_err(|_| error),
        result => result,
    }
}
