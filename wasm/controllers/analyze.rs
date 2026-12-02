//! Extraction over a template or a concrete URL: origin, pathname, parameters, query
//! and fragment, with type casting.
//!
//! The JS container shapes (Map, Record, array, thrown error text) are assembled by the
//! TypeScript bridge from the compact binary results encoded in [`crate::bridge`].

use std::cell::OnceCell;

use crate::controllers::ast::{declared_name, variable_of, AstParser};
use crate::controllers::error::{push_error, ErrorLog, ParamError};
use crate::controllers::node::Node;
use crate::controllers::url::{self, Origin, Utf16Counter};
use crate::types::node::{
	parse_enum_variants_from_annotation, type_annotation_after_dot, ContentTypes, InternalExpression, OriginExpression,
	COLON, LBRACKET, QUERY, SLASH,
};
use crate::utils::decode::decode_uri_component_utf8;
use crate::utils::grammar::is_grammar_token;

const PARAMETER: u8 = InternalExpression::Parameter as u8;
const DEFAULT: u8 = InternalExpression::InternalDefault as u8;
const PATH: u8 = InternalExpression::Path as u8;
const DYNAMIC: u8 = InternalExpression::Dynamic as u8;
const DYN_CATCH_ALL: u8 = InternalExpression::DynamicCatchAll as u8;
const DYN_OPT_CATCH_ALL: u8 = InternalExpression::DynamicOptionalCatchAll as u8;
const WILDCARD: u8 = InternalExpression::Wildcard as u8;
const ENUM_T: u8 = ContentTypes::Enum as u8;

/// How an input is read. Mirror of `ParseMode` in `src/types/ast.ts`.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Mode {
	/// A route template: `:id`, `[id.number]`, `?page.number=1`... are declarations.
	Template,
	/// A concrete URL: only the URL delimiters have a meaning.
	Url,
}

/// A casted runtime value (`string | number | boolean | string[]`).
pub enum Value {
	Str(String),
	Num(f64),
	Bool(bool),
	List(Vec<String>),
}

/// The nodes of one `/`-delimited piece of a template path.
struct PathSegment<'a> {
	nodes: Vec<&'a Node>,
	start: usize,
	end: usize,
}

/// Origin of a template. `needs_ast` is set when only the parser can tell it.
#[derive(Default)]
struct TemplateOrigin {
	origin: Origin,
	needs_ast: bool,
}

/// Byte index of the first `?` (query start) and the first `#` (fragment start).
#[derive(Default)]
struct Delims {
	qpos: Option<usize>,
	hpos: Option<usize>,
}

struct AstData {
	units: Vec<u16>,
	nodes: Vec<Node>,
}

/// Reads the components of one input. Each part is located on first access and
/// cached, so a call that needs one component never pays for the others. The node
/// tree is only built for templates: a concrete URL is answered from its text.
pub struct Analyzer<'a> {
	input: &'a str,
	mode: Mode,
	origin: OnceCell<TemplateOrigin>,
	delims: OnceCell<Delims>,
	ast: OnceCell<AstData>,
}

/// Cheap origin pass over a template; agrees with the parser on every input it answers.
fn locate_template_origin(input: &str) -> TemplateOrigin {
	let bytes = input.as_bytes();
	let end_of = |from: usize, stop: &dyn Fn(u8) -> bool| {
		bytes[from..].iter().position(|byte| stop(*byte)).map_or(bytes.len(), |offset| from + offset)
	};
	let mut result = TemplateOrigin::default();
	if matches!(bytes.first(), None | Some(b'/')) {
		return result;
	}

	let scheme = end_of(0, &|byte| is_grammar_token(byte as u16));
	if scheme == 0 || !bytes[scheme..].starts_with(b"://") {
		result.needs_ast = true;
		return result;
	}
	result.origin.protocol = Some((0, scheme));

	let host = scheme + 3;
	let host_end = end_of(host, &|byte| byte != b'.' && is_grammar_token(byte as u16));
	result.origin.path_start = host_end;
	result.needs_ast = host_end == host;
	result.origin.host = (host_end > host).then_some((host, host_end));
	if bytes.get(host_end) == Some(&b':') {
		let port_end = end_of(host_end + 1, &|byte| is_grammar_token(byte as u16));
		result.origin.port = (port_end > host_end + 1).then_some((host_end + 1, port_end));
		result.origin.path_start = port_end;
	}
	result
}

/// One forward pass for the first `?` (before any `#`) and the first `#`.
fn scan_delims(input: &str) -> Delims {
	let b = input.as_bytes();
	let mut delims = Delims::default();
	for (i, &c) in b.iter().enumerate() {
		match c {
			b'#' => {
				delims.hpos = Some(i);
				break;
			}
			b'?' if delims.qpos.is_none() => delims.qpos = Some(i),
			_ => {}
		}
	}
	delims
}

impl<'a> Analyzer<'a> {
	pub fn new(input: &'a str, mode: Mode) -> Self {
		Analyzer { input, mode, origin: OnceCell::new(), delims: OnceCell::new(), ast: OnceCell::new() }
	}

	fn origin(&self) -> &TemplateOrigin {
		self.origin.get_or_init(|| match self.mode {
			Mode::Template => locate_template_origin(self.input),
			Mode::Url => TemplateOrigin { origin: url::locate_origin(self.input), needs_ast: false },
		})
	}

	fn delims(&self) -> &Delims {
		self.delims.get_or_init(|| scan_delims(self.input))
	}

	fn ast(&self) -> &AstData {
		self.ast.get_or_init(|| {
			let parsed = AstParser::parse(self.input);
			AstData { units: parsed.units, nodes: parsed.nodes }
		})
	}

	fn nodes(&self) -> &[Node] {
		&self.ast().nodes
	}

	fn slice(&self, start: usize, end: usize) -> String {
		String::from_utf16_lossy(&self.ast().units[start..end])
	}

	fn content(&self, node: &Node) -> String {
		self.slice(node.start as usize, node.end as usize)
	}

	/// Byte range of the path: from the end of the origin to the query or fragment.
	fn path_range(&self) -> (usize, usize) {
		let start = self.origin().origin.path_start;
		let delims = self.delims();
		(start, delims.qpos.or(delims.hpos).unwrap_or(self.input.len()).max(start))
	}

	/// Byte range of the query, without the `?`.
	fn query_range(&self) -> Option<(usize, usize)> {
		let delims = self.delims();
		delims.qpos.map(|start| (start + 1, delims.hpos.unwrap_or(self.input.len())))
	}

	fn query_node(&self) -> Option<&Node> {
		self.nodes().iter().find(|n| n.expression == QUERY)
	}

	/// Groups the path nodes of a template by segment.
	fn template_segments(&self) -> Vec<PathSegment<'_>> {
		let units = &self.ast().units;
		let mut segments: Vec<PathSegment<'_>> = Vec::new();
		for node in self.nodes() {
			if !matches!(node.expression, PATH | DYNAMIC | DYN_CATCH_ALL | DYN_OPT_CATCH_ALL | WILDCARD) {
				continue;
			}
			let (start, end) = (node.start as usize, node.end as usize);
			match segments.last_mut() {
				Some(last) if !units[last.end..start].contains(&(SLASH as u16)) => {
					last.nodes.push(node);
					last.end = end;
				}
				_ => segments.push(PathSegment { nodes: vec![node], start, end }),
			}
		}
		segments
	}

	/// Name of a declaration node (`id` in `id.number`).
	fn get_node_name(&self, node: &Node) -> String {
		declared_name(&self.ast().units, node)
	}

	// --- origin ---

	fn origin_part(&self, range: Option<(usize, usize)>, expression: OriginExpression) -> Option<String> {
		if self.origin().needs_ast {
			return self.nodes().iter().find(|n| n.expression == expression as u8).map(|n| self.content(n));
		}
		range.map(|(start, end)| self.input[start..end].to_string())
	}

	pub fn get_protocol(&self) -> Option<String> {
		self.origin().origin.protocol.map(|(start, end)| self.input[start..end].to_string())
	}

	pub fn get_hostname(&self) -> Option<String> {
		self.origin_part(self.origin().origin.host, OriginExpression::Hostname)
	}

	pub fn get_port(&self) -> Option<String> {
		self.origin_part(self.origin().origin.port, OriginExpression::Port)
	}

	// --- pathname ---

	pub fn get_pathname(&self) -> String {
		if !self.origin().needs_ast {
			let (start, end) = self.path_range();
			let path = &self.input[start..end];
			if path.is_empty() {
				return "/".to_string();
			}
			if self.mode == Mode::Url || is_plain_path(path) {
				return path.to_string();
			}
		}
		self.pathname_from_ast()
	}

	fn pathname_from_ast(&self) -> String {
		let segments = self.template_segments();
		if segments.is_empty() {
			return "/".to_string();
		}
		let mut path = String::new();
		for segment in &segments {
			path.push('/');
			match find_dynamic(segment) {
				Some(dynamic) if self.ast().units[dynamic.start as usize] == COLON as u16 => {
					path.push(':');
					if let Some(variable) = variable_of(dynamic) {
						path.push_str(&self.get_node_name(variable));
					}
				}
				Some(dynamic) => {
					let (open, close) = match (dynamic.expression, self.ast().units[dynamic.start as usize + 1] == LBRACKET as u16) {
						(DYNAMIC, false) => ("[", "]"),
						(DYNAMIC, true) => ("[[", "]]"),
						(_, false) => ("[...", "]"),
						(_, true) => ("[[...", "]]"),
					};
					path.push_str(open);
					if let Some(variable) = variable_of(dynamic) {
						path.push_str(&self.get_node_name(variable));
					}
					path.push_str(close);
				}
				None => path.push_str(&self.slice(segment.start, segment.end)),
			}
		}
		path
	}

	// --- params (template: names only) ---

	/// Declared names, without repetition. The parser reports the names left out here.
	pub fn get_params_template(&self) -> Vec<String> {
		let mut params: Vec<String> = Vec::new();
		if self.mode == Mode::Url {
			return params;
		}
		for node in self.nodes().iter().filter_map(variable_of) {
			match decode_uri_component_utf8(&self.get_node_name(node)) {
				Some(name) if !params.contains(&name) => params.push(name),
				_ => {}
			}
		}
		params
	}

	// --- fragment ---

	pub fn get_fragment(&self) -> Option<String> {
		let payload = &self.input[self.delims().hpos? + 1..];
		if payload.is_empty() {
			return None;
		}
		decode_uri_component_utf8(payload)
	}

	// --- query without a base template ---

	/// Pairs of a template query that holds an enum list, an escape or a `;` separator.
	fn declared_pairs(&self) -> Vec<(String, String, u32, u32)> {
		let mut pairs = Vec::new();
		let Some(query) = self.query_node() else { return pairs };
		let mut children = query.children.iter().peekable();
		while let Some(node) = children.next() {
			if node.expression != PARAMETER {
				continue;
			}
			let mut value = None;
			while let Some(next) = children.next_if(|next| next.expression != PARAMETER) {
				value = Some((value.map_or(next.start, |(start, _)| start), next.end));
			}
			let (text, end) = match value {
				Some((start, end)) => (self.slice(start as usize, end as usize), end),
				None => (String::new(), node.end),
			};
			pairs.push((self.get_node_name(node), text, node.start, end));
		}
		pairs
	}

	/// Decoded pairs in input order. A repeated key is repeated here; the bridge groups it.
	pub fn get_search_pairs(&self) -> (Vec<(String, String)>, Vec<ErrorLog>) {
		let mut search = DecodedPairs::default();
		let Some((start, end)) = self.query_range() else { return (search.pairs, search.errors) };
		if self.mode == Mode::Template && self.input[start..end].contains(['%', ';', '[']) {
			for (key, value, start, end) in self.declared_pairs() {
				search.push(&key, &value, || (start, end));
			}
		} else {
			let mut counter = Utf16Counter::new(self.input);
			for pair in url::query_pairs(self.input, start, end) {
				search.push(pair.key, pair.value, || (counter.unit(pair.start), counter.unit(pair.end)));
			}
		}
		(search.pairs, search.errors)
	}
}

#[derive(Default)]
struct DecodedPairs {
	pairs: Vec<(String, String)>,
	errors: Vec<ErrorLog>,
}

impl DecodedPairs {
	/// Decodes one pair. `locate` gives its UTF-16 range and only runs to place an error.
	fn push(&mut self, key: &str, value: &str, locate: impl FnOnce() -> (u32, u32)) {
		let (key, value) = (decode_uri_component_utf8(key), decode_uri_component_utf8(value));
		let part = if key.is_none() { "parameter" } else { "parameter value" };
		if let (Some(key), Some(value)) = (key, value) {
			self.pairs.push((key, value));
			return;
		}
		let (start, end) = locate();
		push_error(&mut self.errors, ErrorLog {
			code: "E_DECODE_URI",
			message: format!("Failed to decode URI component for a search {part}."),
			start,
			end,
		});
	}
}

/// `true` for a path made only of `/`, `.` and ordinary characters, with no empty segment.
fn is_plain_path(path: &str) -> bool {
	!path.contains("//")
		&& path.starts_with('/')
		&& path.bytes().all(|byte| matches!(byte, b'/' | b'.') || !is_grammar_token(byte as u16))
}

fn find_dynamic<'b>(segment: &PathSegment<'b>) -> Option<&'b Node> {
	segment.nodes.iter().copied().find(|n| matches!(n.expression, DYNAMIC | DYN_CATCH_ALL | DYN_OPT_CATCH_ALL))
}

/// A query declaration of a template.
struct QueryDef {
	key: String,
	type_code: u8,
	enum_variants: Option<Vec<String>>,
	/// Declared with `~`: the URL may omit the key.
	optional: bool,
	/// Index of its value in the result.
	position: Option<usize>,
	/// `=default` literal, applied when the URL omits the key.
	default: Option<String>,
}

fn split_commas(input: &str) -> Vec<String> {
	input.split(',').map(str::to_string).collect()
}

/// Casts `raw` according to `type`, returning the value or an `ErrorLog` for the
/// caller to throw (matching `castValue` which throws on failure).
pub fn cast_value(
	raw: &str,
	type_code: u8,
	start: u32,
	end: u32,
	enum_variants: Option<&[String]>,
) -> Result<Value, ErrorLog> {
	if type_code == ContentTypes::Boolean as u8 {
		let lower = raw.to_ascii_lowercase();
		if lower == "true" || lower == "1" {
			return Ok(Value::Bool(true));
		}
		if lower == "false" || lower == "0" {
			return Ok(Value::Bool(false));
		}
		return Err(ErrorLog {
			code: "E_CAST_BOOLEAN",
			message: format!(
				"Invalid boolean value: \"{}\". Expected 'true', 'false', '1', or '0'.",
				raw
			),
			start,
			end,
		});
	}

	if type_code == ContentTypes::Number as u8 {
		let trimmed = raw.trim();
		let parsed = if raw.is_empty() { None } else { trimmed.parse::<f64>().ok() };
		match parsed {
			Some(n) if n.is_finite() => return Ok(Value::Num(n)),
			_ => {
				return Err(ErrorLog {
					code: "E_CAST_NUMBER",
					message: format!("Invalid numeric value: \"{}\".", raw),
					start,
					end,
				});
			}
		}
	}

	if type_code == ContentTypes::Array as u8 {
		return Ok(Value::List(split_commas(raw)));
	}

	if type_code == ENUM_T {
		let variants = match enum_variants {
			None => return Ok(Value::List(split_commas(raw))),
			Some(v) => v,
		};

		let parts: Vec<String> = raw.split(',').map(|s| s.trim().to_string()).collect();

		if variants.is_empty() {
			if parts.iter().any(|p| !p.is_empty()) {
				return Err(ErrorLog {
					code: "E_CAST_ENUM",
					message: "No values are allowed for this enum (declaration is enum[]).".into(),
					start,
					end,
				});
			}
			return Ok(Value::List(Vec::new()));
		}

		let quoted = variants.iter().map(|v| format!("\"{}\"", v)).collect::<Vec<_>>().join(", ");
		for p in &parts {
			if p.is_empty() {
				return Err(ErrorLog {
					code: "E_CAST_ENUM",
					message: format!("Empty segment is not allowed. Allowed: {}.", quoted),
					start,
					end,
				});
			}
			if !variants.iter().any(|v| v == p) {
				return Err(ErrorLog {
					code: "E_CAST_ENUM",
					message: format!("Value \"{}\" is not allowed. Allowed: {}.", p, quoted),
					start,
					end,
				});
			}
		}

		return Ok(Value::List(parts));
	}

	// None / String / default
	Ok(Value::Str(raw.to_string()))
}


/// Result of an extraction that may fail on a cast.
pub type InstanceResult = Result<Vec<(String, Value)>, ParamError>;

impl Analyzer<'_> {
	/// Type and allowed values declared by a `Variable` or `Parameter` node.
	fn declared_type(&self, node: &Node) -> (u8, Option<Vec<String>>) {
		let variants = if node.node_type == ENUM_T {
			type_annotation_after_dot(&self.content(node)).and_then(|text| parse_enum_variants_from_annotation(&text))
		} else {
			None
		};
		(node.node_type, variants)
	}

	fn query_definitions(&self) -> Vec<QueryDef> {
		let mut definitions: Vec<QueryDef> = Vec::new();
		let Some(query) = self.query_node() else { return definitions };
		for node in &query.children {
			if node.expression == PARAMETER {
				let (type_code, enum_variants) = self.declared_type(node);
				definitions.push(QueryDef {
					key: self.get_node_name(node),
					type_code,
					enum_variants,
					optional: node.optional,
					position: None,
					default: None,
				});
			} else if let (DEFAULT, Some(last)) = (node.expression, definitions.last_mut()) {
				last.default = Some(self.content(node));
			}
		}
		definitions
	}

	/// Path segments of a concrete URL, by position.
	fn url_segments(&self) -> Vec<(usize, usize)> {
		let (start, end) = self.path_range();
		url::positional_segments(self.input, start, end)
	}

	/// The URL has no value for a declared parameter that needs one.
	fn missing(&self, param: String) -> ParamError {
		let end = self.input.encode_utf16().count() as u32;
		let message = format!("Missing value for the parameter \"{param}\". Declare it as '~{param}' to make it optional.");
		ParamError { error: ErrorLog { code: "E_MISSING_PARAM", message, start: end, end }, param }
	}

	fn decoded(&self, (start, end): (usize, usize)) -> String {
		let raw = &self.input[start..end];
		decode_uri_component_utf8(raw).unwrap_or_else(|| raw.to_string())
	}

	/// Casts the value of `param`, placing the error on its UTF-16 range in this URL.
	fn cast(
		&self,
		param: &str,
		value: &str,
		(start, end): (usize, usize),
		type_code: u8,
		variants: Option<&[String]>,
	) -> Result<Value, ParamError> {
		cast_value(value, type_code, 0, 0, variants).map_err(|error| ParamError {
			error: ErrorLog { start: url::utf16_offset(self.input, start), end: url::utf16_offset(self.input, end), ..error },
			param: param.to_string(),
		})
	}

	/// Position after the segments taken by a catch-all at `index`: all but the static ones declared after it.
	fn catch_all_end(segments: &[(usize, usize)], index: usize, following: &[PathSegment<'_>]) -> usize {
		let reserved = following.iter().filter(|segment| find_dynamic(segment).is_none()).count();
		segments.len().saturating_sub(reserved).max(index)
	}

	/// Values of a catch-all. Empty segments hold no value.
	fn catch_all_values(&self, segments: &[(usize, usize)], index: usize, end: usize) -> Vec<String> {
		let taken = segments.get(index..end).unwrap_or_default();
		taken.iter().filter(|(start, end)| end > start).map(|segment| self.decoded(*segment)).collect()
	}

	/// Path params of the URL `inst` as declared by the template `base`.
	pub fn get_params_instance(base: &Analyzer<'_>, inst: &Analyzer<'_>) -> InstanceResult {
		let mut params: Vec<(String, Value)> = Vec::new();
		let declared = base.template_segments();
		let segments = inst.url_segments();

		let mut index = 0usize;
		for (position, segment) in declared.iter().enumerate() {
			let Some((dynamic, variable)) = find_dynamic(segment).and_then(|node| Some((node, variable_of(node)?))) else {
				index += 1;
				continue;
			};
			let key = base.get_node_name(variable);

			if dynamic.expression != DYNAMIC {
				let end = Self::catch_all_end(&segments, index, &declared[position + 1..]);
				params.push((key, Value::List(inst.catch_all_values(&segments, index, end))));
				index = end;
				continue;
			}

			let (type_code, variants) = base.declared_type(variable);
			// An empty segment (`//`) keeps its position and holds no value.
			let range = segments.get(index).copied().filter(|(start, end)| end > start);
			let default = dynamic.children.iter().find(|child| child.expression == DEFAULT);
			if let Some(range) = range {
				let value = inst.cast(&key, &inst.decoded(range), range, type_code, variants.as_deref())?;
				params.push((key, value));
			} else if let Some(default) = default {
				let value = inst.cast(&key, &base.content(default), (0, 0), type_code, variants.as_deref())?;
				params.push((key, value));
			} else if !dynamic.optional {
				return Err(inst.missing(key));
			}
			index += 1;
		}

		Ok(params)
	}

	/// Query params of the URL `inst` as declared by the template `base`. A repeated key adds its
	/// values to a list; for the other types the last one wins.
	pub fn get_search_params_instance(base: &Analyzer<'_>, inst: &Analyzer<'_>) -> InstanceResult {
		let mut params: Vec<(String, Value)> = Vec::new();
		let mut definitions = base.query_definitions();

		if let Some((start, end)) = inst.query_range() {
			for pair in url::query_pairs(inst.input, start, end) {
				let key = decode_uri_component_utf8(pair.key).unwrap_or_else(|| pair.key.to_string());
				let Some(definition) = definitions.iter_mut().find(|definition| definition.key == key) else { continue };
				let value = decode_uri_component_utf8(pair.value).unwrap_or_else(|| pair.value.to_string());
				let variants = definition.enum_variants.as_deref();
				let value = inst.cast(&key, &value, (pair.start, pair.end), definition.type_code, variants)?;
				let Some(position) = definition.position else {
					definition.position = Some(params.len());
					params.push((key, value));
					continue;
				};
				match (&mut params[position].1, value) {
					(Value::List(list), Value::List(more)) => list.extend(more),
					(previous, value) => *previous = value,
				}
			}
		}

		for definition in definitions {
			if definition.position.is_some() || params.iter().any(|(key, _)| *key == definition.key) {
				continue;
			}
			let Some(default) = definition.default else {
				if definition.optional {
					continue;
				}
				return Err(inst.missing(definition.key));
			};
			let variants = definition.enum_variants.as_deref();
			let value = inst.cast(&definition.key, &default, (0, 0), definition.type_code, variants)?;
			params.push((definition.key, value));
		}

		Ok(params)
	}

	/// Uncasted path params, or nothing when the URL does not match the template.
	pub fn get_static_props(base: &Analyzer<'_>, inst: &Analyzer<'_>) -> Vec<(String, Value)> {
		let mut props: Vec<(String, Value)> = Vec::new();
		let declared = base.template_segments();
		let segments = inst.url_segments();

		let mut index = 0usize;
		for (position, segment) in declared.iter().enumerate() {
			let Some(dynamic) = find_dynamic(segment) else {
				let Some(range) = segments.get(index) else { return Vec::new() };
				let expected = base.slice(segment.start, segment.end);
				if decode_uri_component_utf8(&expected).unwrap_or(expected) != inst.decoded(*range) {
					return Vec::new();
				}
				index += 1;
				continue;
			};
			let Some(variable) = variable_of(dynamic) else {
				index += 1;
				continue;
			};
			let key = base.get_node_name(variable);

			if dynamic.expression != DYNAMIC {
				let end = Self::catch_all_end(&segments, index, &declared[position + 1..]);
				props.push((key, Value::List(inst.catch_all_values(&segments, index, end))));
				index = end;
			} else {
				let Some(range) = segments.get(index).filter(|(start, end)| end > start) else { return Vec::new() };
				props.push((key, Value::Str(inst.decoded(*range))));
				index += 1;
			}
		}

		if index == segments.len() { props } else { Vec::new() }
	}

	pub fn get_fragment_instance(base: &Analyzer<'_>, inst: &Analyzer<'_>) -> Option<(String, String)> {
		Some((base.get_fragment()?, inst.get_fragment()?))
	}
}
