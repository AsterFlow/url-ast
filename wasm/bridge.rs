//! MemoryShare bridge: serialization of the parsed AST into the binary node
//! layout that the TypeScript `Node.fromBuffer` reader already understands, plus
//! the parse-time error list.
//!
//! Node record layout (10 bytes, matches `src/controllers/Node.ts` `Node.SIZE`):
//!   u8  id
//!   u8  expression
//!   u16 start      (LE)
//!   u16 end        (LE)
//!   u8  type
//!   u8  optional   (0/1)
//!   u16 childCount (LE)   followed by `childCount` child records, recursively.
//!
//! Bridge buffer layout (`parsePathView`):
//!   u16 rootCount
//!   <root nodes...>
//!   u8 isDynamic (0/1: the template has `:var`, `[id]`, `[...slug]`, `[[...slug]]` or `*`)
//!   u32 errorCount
//!   <errors...>   each: str code, str message, u32 start, u32 end
//!
//! `str` is `u32 byteLength` followed by the UTF-8 bytes.

use std::cell::RefCell;

use wasm_bindgen::prelude::wasm_bindgen;

use crate::controllers::analyze::{Analyzer, InstanceResult, Mode, Value};
use crate::controllers::ast::{AstParser, ParsedAst};
use crate::controllers::error::ErrorLog;
use crate::controllers::node::Node;
use crate::controllers::url;

/// `__wbg_reset_state` calls the start function of the new instance, so one must exist.
#[wasm_bindgen(start)]
fn start() {}

thread_local! {
	/// Reused scratch buffer holding the most recent serialized parse result.
	/// Kept alive across the call so a JS view over WASM linear memory stays valid
	/// until the next call. Reused to avoid per-call allocation.
	static RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Recursively writes a node and its descendants into `out`.
fn write_node(out: &mut Vec<u8>, node: &Node) {
	out.push(node.id);
	out.push(node.expression);
	out.extend_from_slice(&(node.start as u16).to_le_bytes());
	out.extend_from_slice(&(node.end as u16).to_le_bytes());
	out.push(node.node_type);
	out.push(u8::from(node.optional));
	out.extend_from_slice(&(node.children.len() as u16).to_le_bytes());

	for child in &node.children {
		write_node(out, child);
	}
}

/// Inputs whose offsets do not fit the `u16` fields of a node record.
const MAX_TREE_UNITS: usize = u16::MAX as usize;

fn mode(is_url: bool) -> Mode {
	if is_url { Mode::Url } else { Mode::Template }
}

fn parse(input: &str, is_url: bool) -> ParsedAst {
	if input.len() > MAX_TREE_UNITS && input.encode_utf16().count() > MAX_TREE_UNITS {
		let message = format!("The input is longer than {MAX_TREE_UNITS} characters and has no node tree.");
		let error = ErrorLog { code: "E_INPUT_TOO_LONG", message, start: 0, end: 0 };
		return ParsedAst { nodes: Vec::new(), errors: vec![error], units: Vec::new(), is_dynamic: false };
	}
	if is_url {
		return url::parse(input);
	}
	let mut parsed = AstParser::parse(input);
	parsed.check_names();
	parsed
}

/// Parses `input` and returns a `Uint8Array` **view** over the shared buffer (see
/// [`shared_view`]): `u16 rootCount`, nodes, `u8 isDynamic`, then the errors.
#[wasm_bindgen(js_name = parsePathView)]
pub fn parse_path_view(input: &str, is_url: bool) -> js_sys::Uint8Array {
	let parsed = parse(input, is_url);
	shared_view(|out| {
		out.extend_from_slice(&(parsed.nodes.len() as u16).to_le_bytes());
		for node in &parsed.nodes {
			write_node(out, node);
		}
		out.push(u8::from(parsed.is_dynamic));
		put_errors(out, &parsed.errors);
	})
}

// === analyzer result encoders ===

fn put_str(out: &mut Vec<u8>, s: &str) {
	out.extend_from_slice(&(s.len() as u32).to_le_bytes());
	out.extend_from_slice(s.as_bytes());
}

fn put_value(out: &mut Vec<u8>, value: &Value) {
	match value {
		Value::Str(s) => {
			out.push(0);
			put_str(out, s);
		}
		Value::Num(n) => {
			out.push(1);
			out.extend_from_slice(&n.to_le_bytes());
		}
		Value::Bool(b) => {
			out.push(2);
			out.push(u8::from(*b));
		}
		Value::List(list) => {
			out.push(3);
			out.extend_from_slice(&(list.len() as u32).to_le_bytes());
			for item in list {
				put_str(out, item);
			}
		}
	}
}

fn put_map(out: &mut Vec<u8>, entries: &[(String, Value)]) {
	out.extend_from_slice(&(entries.len() as u32).to_le_bytes());
	for (key, value) in entries {
		put_str(out, key);
		put_value(out, value);
	}
}

fn put_error(out: &mut Vec<u8>, error: &ErrorLog) {
	put_str(out, error.code);
	put_str(out, &error.message);
	out.extend_from_slice(&error.start.to_le_bytes());
	out.extend_from_slice(&error.end.to_le_bytes());
}

fn put_errors(out: &mut Vec<u8>, errors: &[ErrorLog]) {
	out.extend_from_slice(&(errors.len() as u32).to_le_bytes());
	for error in errors {
		put_error(out, error);
	}
}

/// Serializes an analyzer result into the reused thread-local `RESULT` buffer and
/// returns a `Uint8Array` **view** aliasing it — no copy out of WASM, no malloc/free
/// of a fresh `Vec` per call. The JS bridge
/// decodes the view synchronously before the next WASM call.
///
/// # Safety
/// The view aliases `RESULT`; it is invalidated by the next call into this buffer
/// (or by WASM memory growth). Callers must consume it immediately.
fn shared_view<F: FnOnce(&mut Vec<u8>)>(fill: F) -> js_sys::Uint8Array {
	RESULT.with(|cell| {
		let mut out = cell.borrow_mut();
		out.clear();
		fill(&mut out);
		unsafe { js_sys::Uint8Array::view(out.as_slice()) }
	})
}

fn put_pairs(out: &mut Vec<u8>, pairs: &[(String, String)]) {
	out.extend_from_slice(&(pairs.len() as u32).to_le_bytes());
	for (key, value) in pairs {
		put_str(out, key);
		put_str(out, value);
	}
}

/// `[u8 status]` then `map` (status 0), or `error` and the name of the parameter (status 1).
fn instance_view(result: InstanceResult) -> js_sys::Uint8Array {
	shared_view(|out| match result {
		Ok(entries) => {
			out.push(0);
			put_map(out, &entries);
		}
		Err(failure) => {
			out.push(1);
			put_error(out, &failure.error);
			put_str(out, &failure.param);
		}
	})
}

/// `str`, or an empty view for `None`.
///
/// Every export answers through [`shared_view`]: a returned `String` would make the
/// glue read through a typed-array cache that `__wbg_reset_state` does not clear.
fn optional_view(value: Option<String>) -> js_sys::Uint8Array {
	shared_view(|out| {
		if let Some(value) = &value {
			put_str(out, value);
		}
	})
}

fn with_template<'a>(base: &'a str, input: &'a str) -> (Analyzer<'a>, Analyzer<'a>) {
	(Analyzer::new(base, Mode::Template), Analyzer::new(input, Mode::Url))
}

// === analyzer exports ===

#[wasm_bindgen(js_name = analyzePathname)]
pub fn analyze_pathname(input: &str, is_url: bool) -> js_sys::Uint8Array {
	let pathname = Analyzer::new(input, mode(is_url)).get_pathname();
	shared_view(|out| put_str(out, &pathname))
}

#[wasm_bindgen(js_name = analyzeProtocol)]
pub fn analyze_protocol(input: &str, is_url: bool) -> js_sys::Uint8Array {
	optional_view(Analyzer::new(input, mode(is_url)).get_protocol())
}

#[wasm_bindgen(js_name = analyzeHostname)]
pub fn analyze_hostname(input: &str, is_url: bool) -> js_sys::Uint8Array {
	optional_view(Analyzer::new(input, mode(is_url)).get_hostname())
}

#[wasm_bindgen(js_name = analyzePort)]
pub fn analyze_port(input: &str, is_url: bool) -> js_sys::Uint8Array {
	optional_view(Analyzer::new(input, mode(is_url)).get_port())
}

#[wasm_bindgen(js_name = analyzeFragment)]
pub fn analyze_fragment(input: &str) -> js_sys::Uint8Array {
	optional_view(Analyzer::new(input, Mode::Url).get_fragment())
}

/// `[u32 nameCount][names...]`
#[wasm_bindgen(js_name = analyzeParamsTemplate)]
pub fn analyze_params_template(input: &str, is_url: bool) -> js_sys::Uint8Array {
	let names = Analyzer::new(input, mode(is_url)).get_params_template();
	shared_view(|out| {
		out.extend_from_slice(&(names.len() as u32).to_le_bytes());
		for name in &names {
			put_str(out, name);
		}
	})
}

/// `[u32 count][(key,val) string pairs...][u32 errCount][errors...]`
#[wasm_bindgen(js_name = analyzeSearchPairs)]
pub fn analyze_search_pairs(input: &str, is_url: bool) -> js_sys::Uint8Array {
	let (pairs, errors) = Analyzer::new(input, mode(is_url)).get_search_pairs();
	shared_view(|out| {
		put_pairs(out, &pairs);
		put_errors(out, &errors);
	})
}

#[wasm_bindgen(js_name = analyzeParamsInstance)]
pub fn analyze_params_instance(base_input: &str, input: &str) -> js_sys::Uint8Array {
	let (base, inst) = with_template(base_input, input);
	instance_view(Analyzer::get_params_instance(&base, &inst))
}

#[wasm_bindgen(js_name = analyzeSearchInstance)]
pub fn analyze_search_instance(base_input: &str, input: &str) -> js_sys::Uint8Array {
	let (base, inst) = with_template(base_input, input);
	instance_view(Analyzer::get_search_params_instance(&base, &inst))
}

/// `[map]` of `string | string[]` values.
#[wasm_bindgen(js_name = analyzeStaticProps)]
pub fn analyze_static_props(base_input: &str, input: &str) -> js_sys::Uint8Array {
	let (base, inst) = with_template(base_input, input);
	let entries = Analyzer::get_static_props(&base, &inst);
	shared_view(|out| put_map(out, &entries))
}

/// `[u32 count][(key,val) string pairs...]` with zero or one pair.
#[wasm_bindgen(js_name = analyzeFragmentInstance)]
pub fn analyze_fragment_instance(base_input: &str, input: &str) -> js_sys::Uint8Array {
	let (base, inst) = with_template(base_input, input);
	let pair = Analyzer::get_fragment_instance(&base, &inst);
	shared_view(|out| put_pairs(out, pair.as_slice()))
}
