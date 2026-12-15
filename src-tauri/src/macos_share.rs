//! Native macOS file clipboard and system share sheet.
//!
//! Purpose: copy the open file so Finder, Mail or WeChat paste the FILE rather
//! than a path string, and hand a document to the system share sheet from the
//! click that opened it. Both commands exist everywhere; Windows and Linux
//! answer `unsupported`.
//!
//! Pipeline: `invoke("copy_file_to_clipboard", { path })` → validate on the IPC
//! thread → main thread → `clearContents()` → `writeObjects:` with one file
//! `NSURL`. `invoke("share_document", { path?, text?, anchorX?, anchorY? })` →
//! select and validate the item → main thread → read the webview's `NSView`,
//! clamp the anchor → one `NSSharingServicePicker` shown relative to the view.
//!
//! Key decisions:
//!   - **What to share is decided BEFORE any AppKit call**, so the rules a
//!     caller can get wrong are assertable on any thread.
//!   - **The hop carries owned data, never a borrowed view** (`&NSView` is not
//!     `Send`), and answers over an `mpsc` channel so a refused write is a
//!     typed error instead of a silently dropped closure.
//!   - **The picker lives in a main-thread `thread_local!`, not a static
//!     `Mutex`**: a `Retained` picker is not `Send`, and the `Mutex` would need
//!     an `unsafe impl Send` that only defeats a check telling the truth. The
//!     occupant is replaced, and the previous picker released, on each share.
//!   - **The anchor converts CSS pixels to view coordinates**: an `NSView` is
//!     bottom-left origin unless `isFlipped()` (WKWebView's is), so `y` is
//!     mirrored exactly when it is not. `clamp_anchor` is the pure half.

// Non-macOS builds keep both commands (the frontend calls one name everywhere)
// but can never reach the AppKit-only helpers; the tests still do.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use crate::command_error::CommandError;
use std::path::Path;

#[cfg(target_os = "macos")]
use objc2::{rc::Retained, runtime::AnyObject, AnyThread};
#[cfg(target_os = "macos")]
use objc2_app_kit::{NSPasteboard, NSPasteboardWriting, NSSharingServicePicker, NSView};
#[cfg(target_os = "macos")]
use objc2_core_foundation::{CGPoint, CGRect, CGSize};
#[cfg(target_os = "macos")]
use objc2_foundation::{NSArray, NSRectEdge, NSString, NSURL};

/// Fallback anchor: 60pt in from the view's right edge, 8pt below its top.
const DEFAULT_ANCHOR_INSET_X: f64 = 60.0;
const DEFAULT_ANCHOR_INSET_Y: f64 = 8.0;
/// Side of the anchor rect. The picker points at a spot, not an area.
const ANCHOR_SIZE: f64 = 1.0;
/// How long a command waits for its main-thread job to answer.
#[cfg(target_os = "macos")]
const MAIN_THREAD_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(5);

/// One thing the share sheet can carry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum ShareItem {
    /// An absolute path that exists; shared as a file `NSURL`.
    FilePath(String),
    /// Extracted text; shared as an `NSString`.
    Text(String),
}

/// Put `path` on the general pasteboard as a FILE; bad paths are refused
/// before AppKit is touched, and the write itself runs on the main thread.
#[tauri::command]
pub async fn copy_file_to_clipboard(
    app: tauri::AppHandle,
    path: String,
) -> Result<(), CommandError> {
    #[cfg(target_os = "macos")]
    {
        validate_existing_file(&path)?;
        copy_to_pasteboard(&app, path)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (&app, path);
        Err(CommandError::unsupported(
            "the file clipboard is only available on macOS",
        ))
    }
}

/// Open the system share sheet for a document or some text. The anchor is the
/// click point in CSS pixels; without it the sheet opens at the top-right.
#[tauri::command]
pub async fn share_document(
    window: tauri::WebviewWindow,
    path: Option<String>,
    text: Option<String>,
    anchor_x: Option<f64>,
    anchor_y: Option<f64>,
) -> Result<(), CommandError> {
    #[cfg(target_os = "macos")]
    {
        let items = select_items(path.as_deref(), text.as_deref())?;
        // Both coordinates or neither: a half-anchor cannot be placed.
        let anchor = match (anchor_x, anchor_y) {
            (Some(x), Some(y)) => Some((x, y)),
            _ => None,
        };
        present_share_sheet(&window, items, anchor)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (&window, path, text, anchor_x, anchor_y);
        Err(CommandError::unsupported(
            "share sheet is only available on macOS",
        ))
    }
}

/// Reject anything that is not an absolute path naming an existing entry.
/// `metadata` rather than `is_file`, so a folder can be copied out too.
pub(crate) fn validate_existing_file(path: &str) -> Result<(), CommandError> {
    if path.trim().is_empty() {
        return Err(CommandError::invalid_input("the path is empty"));
    }
    if !Path::new(path).is_absolute() {
        return Err(CommandError::invalid_input(format!(
            "the path is not absolute: {path}"
        )));
    }
    match std::fs::metadata(path) {
        Ok(_) => Ok(()),
        Err(error) => Err(CommandError::not_found(format!(
            "no file at {path}: {error}"
        ))),
    }
}

/// A path wins over text; text is used only when there is no path; neither
/// (or blank text) is a caller error rather than an empty sheet.
pub(crate) fn select_items(
    path: Option<&str>,
    text: Option<&str>,
) -> Result<Vec<ShareItem>, CommandError> {
    if let Some(path) = path {
        validate_existing_file(path)?;
        return Ok(vec![ShareItem::FilePath(path.to_string())]);
    }
    match text {
        Some(text) if !text.trim().is_empty() => Ok(vec![ShareItem::Text(text.to_string())]),
        _ => Err(CommandError::invalid_input("nothing to share")),
    }
}

/// Convert a top-left-origin anchor (CSS pixels) into the view-space origin of
/// the anchor rect, clamped inside `width` × `height`. `flipped` false means a
/// bottom-left view, so a top-down `y` is mirrored. Non-finite input (a caller
/// sending `NaN`, or a view not yet laid out) falls back to the origin instead
/// of producing a rect AppKit cannot place.
pub(crate) fn clamp_anchor(x: f64, y: f64, width: f64, height: f64, flipped: bool) -> (f64, f64) {
    let finite = |value: f64| if value.is_finite() { value } else { 0.0 };
    let (x, y) = (finite(x), finite(y));
    let (width, height) = (finite(width).max(0.0), finite(height).max(0.0));
    let (max_x, max_y) = (
        (width - ANCHOR_SIZE).max(0.0),
        (height - ANCHOR_SIZE).max(0.0),
    );
    let x = x.clamp(0.0, max_x);
    let y_top_down = y.clamp(0.0, max_y);
    let y = if flipped {
        y_top_down
    } else {
        (height - ANCHOR_SIZE - y_top_down).clamp(0.0, max_y)
    };
    (x, y)
}

#[cfg(target_os = "macos")]
thread_local! {
    /// The picker that currently owns the share sheet. Main-thread only; the
    /// module header says why this is not a `static Mutex`.
    static LAST_PICKER: std::cell::RefCell<Option<Retained<NSSharingServicePicker>>> =
        const { std::cell::RefCell::new(None) };
}

/// Run the pasteboard write on the main thread and return its verdict.
#[cfg(target_os = "macos")]
fn copy_to_pasteboard(app: &tauri::AppHandle, path: String) -> Result<(), CommandError> {
    // `run_on_main_thread` always ENQUEUES: a caller already on the main
    // thread would wait for a job that cannot start until it returns.
    if objc2::MainThreadMarker::new().is_some() {
        return write_file_url(&path);
    }
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(write_file_url(&path));
    })
    .map_err(|e| CommandError::internal(format!("run_on_main_thread: {e}")))?;
    rx.recv_timeout(MAIN_THREAD_TIMEOUT)
        .map_err(|e| CommandError::internal(format!("the pasteboard did not answer: {e}")))?
}

/// Put one file `NSURL` on the general pasteboard. Main thread only.
#[cfg(target_os = "macos")]
fn write_file_url(path: &str) -> Result<(), CommandError> {
    use objc2::runtime::ProtocolObject;

    // `NSURL` conforms to `NSPasteboardWriting`, which is what `writeObjects:`
    // demands: the difference between pasting a file and pasting a path.
    let writer: Retained<ProtocolObject<dyn NSPasteboardWriting>> =
        ProtocolObject::from_retained(NSURL::fileURLWithPath(&NSString::from_str(path)));
    let items: Retained<NSArray<ProtocolObject<dyn NSPasteboardWriting>>> =
        NSArray::from_retained_slice(std::slice::from_ref(&writer));
    let pasteboard = NSPasteboard::generalPasteboard();
    pasteboard.clearContents();
    if pasteboard.writeObjects(&items) {
        Ok(())
    } else {
        Err(CommandError::io(format!(
            "the pasteboard refused the file at {path}"
        )))
    }
}

/// Show the share sheet on the main thread and return how it ended up.
#[cfg(target_os = "macos")]
fn present_share_sheet(
    window: &tauri::WebviewWindow,
    items: Vec<ShareItem>,
    anchor: Option<(f64, f64)>,
) -> Result<(), CommandError> {
    let item = items
        .into_iter()
        .next()
        .ok_or_else(|| CommandError::internal("no share item was selected"))?;
    if objc2::MainThreadMarker::new().is_some() {
        return show_picker(window, item, anchor);
    }
    let owned = window.clone();
    let (tx, rx) = std::sync::mpsc::channel();
    window
        .run_on_main_thread(move || {
            let _ = tx.send(show_picker(&owned, item, anchor));
        })
        .map_err(|e| CommandError::internal(format!("run_on_main_thread: {e}")))?;
    rx.recv_timeout(MAIN_THREAD_TIMEOUT)
        .map_err(|e| CommandError::internal(format!("the share sheet did not answer: {e}")))?
}

/// Build the picker over the webview's own `NSView` and show it at the
/// anchor. Main thread only.
#[cfg(target_os = "macos")]
fn show_picker(
    window: &tauri::WebviewWindow,
    item: ShareItem,
    anchor: Option<(f64, f64)>,
) -> Result<(), CommandError> {
    let view = window
        .ns_view()
        .map_err(|e| CommandError::internal(format!("no native view to anchor on: {e}")))?;
    // SAFETY: `ns_view` is the live webview's own view, and this runs on the
    // main thread, the only thread AppKit views may be read from.
    let view: &NSView = unsafe { &*(view as *const NSView) };
    let bounds = view.bounds();
    let (width, height, flipped) = (bounds.size.width, bounds.size.height, view.isFlipped());
    let (ax, ay) = anchor.unwrap_or((width - DEFAULT_ANCHOR_INSET_X, DEFAULT_ANCHOR_INSET_Y));
    let (x, y) = clamp_anchor(ax, ay, width, height, flipped);
    let items = share_objects(&item);
    // SAFETY: `initWithItems:` is an `init`, and the single element conforms to
    // `NSPasteboardWriting` (`NSURL` for a file, `NSString` for text).
    let picker =
        unsafe { NSSharingServicePicker::initWithItems(NSSharingServicePicker::alloc(), &items) };
    let rect = CGRect::new(CGPoint::new(x, y), CGSize::new(ANCHOR_SIZE, ANCHOR_SIZE));
    picker.showRelativeToRect_ofView_preferredEdge(rect, view, NSRectEdge::MaxY);
    LAST_PICKER.with(|slot| {
        // Replace-and-release: the previous picker's sheet is over, and keeping
        // it would leak one picker per share.
        if let Some(previous) = slot.borrow_mut().replace(picker) {
            previous.close();
        }
    });
    Ok(())
}

/// The picker's item array: exactly one object, either a file URL or text.
#[cfg(target_os = "macos")]
fn share_objects(item: &ShareItem) -> Retained<NSArray<AnyObject>> {
    let object: Retained<AnyObject> = match item {
        ShareItem::FilePath(path) => {
            let url = NSURL::fileURLWithPath(&NSString::from_str(path));
            // SAFETY: an `NSURL` is an `NSObject`, and the typed array only
            // ever hands these back to Objective-C.
            unsafe { Retained::cast_unchecked(url) }
        }
        ShareItem::Text(text) => {
            let string = NSString::from_str(text);
            // SAFETY: as above, an `NSString` is an `NSObject`.
            unsafe { Retained::cast_unchecked(string) }
        }
    };
    NSArray::from_retained_slice(std::slice::from_ref(&object))
}

#[cfg(test)]
#[path = "macos_share.test.rs"]
mod tests;
