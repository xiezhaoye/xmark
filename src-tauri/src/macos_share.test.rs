//! Tests for the pure half of the macOS clipboard / share-sheet module.
//!
//! Everything AppKit touches needs a live window on the main thread, which
//! libtest never provides — so the item selection, path validation and anchor
//! arithmetic are pinned here, and the commands are thin wrappers around them.

use super::{clamp_anchor, select_items, validate_existing_file, ShareItem, ANCHOR_SIZE};
use crate::command_error::{CommandError, ErrorCode};

fn existing_file() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("notes.md");
    std::fs::write(&path, "# hi").expect("write");
    let path = path.to_str().expect("utf-8 path").to_string();
    (dir, path)
}

fn code_of(result: Result<impl std::fmt::Debug, CommandError>) -> ErrorCode {
    result.expect_err("expected a refusal").code()
}

#[test]
fn a_path_wins_over_text() {
    let (dir, path) = existing_file();
    let items = select_items(Some(&path), Some("ignored caption")).expect("items");
    assert_eq!(items, vec![ShareItem::FilePath(path)]);
    drop(dir);
}

#[test]
fn text_is_used_when_no_path_is_given() {
    let items = select_items(None, Some("hello")).expect("items");
    assert_eq!(items, vec![ShareItem::Text("hello".to_string())]);
}

#[test]
fn neither_path_nor_text_is_rejected() {
    assert_eq!(
        code_of(select_items(None, None)),
        ErrorCode::InvalidInput,
        "an empty share sheet is a caller bug, not an empty success"
    );
}

#[test]
fn blank_text_is_not_something_to_share() {
    assert_eq!(
        code_of(select_items(None, Some("   \n\t"))),
        ErrorCode::InvalidInput
    );
}

#[test]
fn an_empty_path_is_rejected() {
    assert_eq!(
        code_of(select_items(Some(""), None)),
        ErrorCode::InvalidInput
    );
}

#[test]
fn a_relative_path_is_rejected() {
    assert_eq!(
        code_of(select_items(Some("notes/does-not-matter.md"), None)),
        ErrorCode::InvalidInput
    );
}

#[test]
fn a_missing_file_is_not_found_not_invalid_input() {
    let dir = tempfile::tempdir().expect("tempdir");
    let missing = dir.path().join("gone.md");
    assert_eq!(
        code_of(select_items(
            Some(missing.to_str().unwrap()),
            Some("fallback")
        )),
        ErrorCode::NotFound,
        "an invalid path must not silently fall back to the text"
    );
}

#[test]
fn an_existing_file_passes_validation() {
    let (dir, path) = existing_file();
    assert_eq!(validate_existing_file(&path), Ok(()));
    drop(dir);
}

#[test]
fn copy_file_to_clipboard_rejects_a_missing_path_before_touching_appkit() {
    // The command's FIRST statement is this validation: a bad path is answered
    // on the IPC thread, so AppKit is never reached from a non-main thread.
    let dir = tempfile::tempdir().expect("tempdir");
    let missing = dir.path().join("gone.md");
    assert_eq!(
        code_of(validate_existing_file(missing.to_str().unwrap())),
        ErrorCode::NotFound
    );
    assert_eq!(
        code_of(validate_existing_file("relative.md")),
        ErrorCode::InvalidInput
    );
    assert_eq!(code_of(validate_existing_file("")), ErrorCode::InvalidInput);
}

#[test]
fn a_flipped_view_keeps_the_anchor_as_given() {
    // WKWebView is flipped, so CSS pixels already are view coordinates.
    assert_eq!(clamp_anchor(10.0, 20.0, 100.0, 50.0, true), (10.0, 20.0));
}

#[test]
fn an_unflipped_view_mirrors_the_vertical_axis() {
    // A view whose origin is bottom-left: 20pt from the top is
    // height - anchor - y = 50 - 1 - 20 = 29.
    assert_eq!(clamp_anchor(10.0, 20.0, 100.0, 50.0, false), (10.0, 29.0));
}

#[test]
fn an_anchor_past_the_far_edges_is_clamped_inside() {
    let max_x = 100.0 - ANCHOR_SIZE;
    let max_y = 50.0 - ANCHOR_SIZE;
    assert_eq!(
        clamp_anchor(9_999.0, 9_999.0, 100.0, 50.0, true),
        (max_x, max_y)
    );
    assert_eq!(
        clamp_anchor(9_999.0, -9_999.0, 100.0, 50.0, false),
        (max_x, max_y)
    );
}

#[test]
fn a_negative_anchor_becomes_the_origin() {
    assert_eq!(clamp_anchor(-5.0, -5.0, 100.0, 50.0, true), (0.0, 0.0));
    // Unflipped: top of the view is still the far end, so a negative y (above
    // the view) clamps to the bottom of the valid band rather than zero.
    let max_y = 50.0 - ANCHOR_SIZE;
    assert_eq!(clamp_anchor(-5.0, -5.0, 100.0, 50.0, false), (0.0, max_y));
}

#[test]
fn non_finite_input_falls_back_to_the_origin() {
    assert_eq!(
        clamp_anchor(f64::NAN, f64::NAN, 100.0, 50.0, true),
        (0.0, 0.0)
    );
    assert_eq!(
        clamp_anchor(f64::INFINITY, f64::NEG_INFINITY, 100.0, 50.0, true),
        (0.0, 0.0)
    );
}

#[test]
fn a_view_with_no_size_anchors_at_the_origin() {
    // A view that has not been laid out reports a zero rect; the rect AppKit
    // receives must still be placeable.
    assert_eq!(clamp_anchor(30.0, 30.0, 0.0, 0.0, true), (0.0, 0.0));
    assert_eq!(clamp_anchor(30.0, 30.0, 0.0, 0.0, false), (0.0, 0.0));
}
