use std::fs;

use socle_store::cache;

#[test]
fn cache_folder_is_cleaned_at_start() {
    let root = tempfile::tempdir().unwrap();
    let cache_folder = root.path().join("cache");
    fs::create_dir_all(cache_folder.join("job-1").join("pages")).unwrap();
    fs::write(cache_folder.join("job-1").join("pages").join("1.png"), "x").unwrap();
    fs::write(cache_folder.join("pass-1.log"), "x").unwrap();

    cache::clean(&cache_folder).unwrap();

    assert!(cache_folder.is_dir());
    assert_eq!(fs::read_dir(&cache_folder).unwrap().count(), 0);
}

#[test]
fn missing_cache_folder_is_created() {
    let root = tempfile::tempdir().unwrap();
    let cache_folder = root.path().join("cache");

    cache::clean(&cache_folder).unwrap();

    assert!(cache_folder.is_dir());
}

#[test]
fn cleaning_never_touches_what_a_link_in_the_cache_points_to() {
    let root = tempfile::tempdir().unwrap();
    let cache_folder = root.path().join("cache");
    let outside = root.path().join("user-files");
    fs::create_dir_all(&cache_folder).unwrap();
    fs::create_dir_all(&outside).unwrap();
    fs::write(outside.join("keep.txt"), "x").unwrap();
    if !link_folder(&outside, &cache_folder.join("link")) {
        // Creating links needs a privilege on Windows that a normal account may not have.
        return;
    }

    cache::clean(&cache_folder).unwrap();

    assert!(outside.join("keep.txt").is_file());
    assert_eq!(fs::read_dir(&cache_folder).unwrap().count(), 0);
}

#[cfg(windows)]
fn link_folder(target: &std::path::Path, link: &std::path::Path) -> bool {
    std::os::windows::fs::symlink_dir(target, link).is_ok()
}

#[cfg(unix)]
fn link_folder(target: &std::path::Path, link: &std::path::Path) -> bool {
    std::os::unix::fs::symlink(target, link).is_ok()
}
