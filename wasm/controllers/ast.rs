//! Template parser: turns a route template (`/users/:id.number?page.number=1`)
//! into the node tree consumed by [`crate::controllers::analyze`].
//!
//! The grammar is flat (a path segment holds at most one declaration, a query
//! item is one declaration, a fragment is literal text), so the parser is a set of
//! loops over the input: it never recurses and the tree is at most two levels deep.
//! Offsets are UTF-16 code units, so they match `String.prototype.slice` in JS.
//!
//! Concrete URLs follow other rules and are parsed by [`crate::controllers::url`].

use crate::controllers::error::{push_error, ErrorLog, MAX_ERRORS};
use crate::controllers::node::Node;
use crate::types::node::{
	content_type_from_annotation, parse_enum_variants_from_annotation, ContentTypes, InternalExpression,
	OriginExpression, NONE,
};
use crate::utils::decode::decode_uri_component_utf8;
use crate::utils::grammar::is_grammar_token;

const DOT: u16 = b'.' as u16;
const EQUALS: u16 = b'=' as u16;
const TILDE: u16 = b'~' as u16;
const COLON: u16 = b':' as u16;
const SLASH: u16 = b'/' as u16;
const QUERY: u16 = b'?' as u16;
const HASH: u16 = b'#' as u16;
const AMPERSAND: u16 = b'&' as u16;
const SEMICOLON: u16 = b';' as u16;
const ASTERISK: u16 = b'*' as u16;
const LBRACKET: u16 = b'[' as u16;
const RBRACKET: u16 = b']' as u16;
const OPEN_PAREN: u16 = b'(' as u16;
const CLOSE_PAREN: u16 = b')' as u16;
const SPACE: u16 = b' ' as u16;

const VARIABLE: u8 = InternalExpression::Variable as u8;
const PARAMETER: u8 = InternalExpression::Parameter as u8;
const PATH: u8 = InternalExpression::Path as u8;

const SYNTAX: &str = "E_INVALID_SYNTAX";

/// Result of a parse: root nodes, parse-time errors and the UTF-16 code units of
/// the input (reused by the analyzer to slice node contents).
pub struct ParsedAst {
	pub nodes: Vec<Node>,
	pub errors: Vec<ErrorLog>,
	pub units: Vec<u16>,
	pub is_dynamic: bool,
}

impl ParsedAst {
	/// Two parameters with one name would give a single value, and a name is decoded like a value.
	///
	/// Kept out of the parse because the engine parses the template again for each request.
	pub fn check_names(&mut self) {
		let mut names: Vec<String> = Vec::new();
		let mut errors: Vec<ErrorLog> = Vec::new();
		for variable in self.nodes.iter().filter_map(variable_of) {
			let (start, end) = (variable.start, variable.end);
			let (code, message) = match decode_uri_component_utf8(&declared_name(&self.units, variable)) {
				None => ("E_DECODE_URI", "Failed to decode URI component for a variable.".into()),
				Some(name) if names.contains(&name) => {
					("E_DUPLICATE_PARAM", format!("Duplicate parameter name found: \"{name}\"."))
				}
				Some(name) => {
					names.push(name);
					continue;
				}
			};
			push_error(&mut errors, ErrorLog { code, message, start, end });
			if errors.len() == MAX_ERRORS {
				break;
			}
		}
		for error in errors {
			push_error(&mut self.errors, error);
		}
	}
}

pub struct AstParser {
	units: Vec<u16>,
	nodes: Vec<Node>,
	errors: Vec<ErrorLog>,
	next_id: u32,
	is_dynamic: bool,
	has_catch_all: bool,
}

/// The `Variable` inside a parameter node.
pub fn variable_of(node: &Node) -> Option<&Node> {
	node.children.iter().find(|child| child.expression == VARIABLE)
}

/// Name of a declaration node (`id` in `id.number`).
pub fn declared_name(units: &[u16], node: &Node) -> String {
	let units = &units[node.start as usize..node.end as usize];
	let end = units.iter().position(|unit| matches!(*unit, DOT | EQUALS)).unwrap_or(units.len());
	String::from_utf16_lossy(&units[..end]).trim().to_string()
}

/// A bracket segment: the declaration between the brackets and the position after them.
struct Bracket {
	inner: usize,
	close: usize,
	after: usize,
	is_double: bool,
	is_catch_all: bool,
}

/// Why a bracket segment was refused, and where.
struct Refusal(&'static str, String, usize, usize);

impl AstParser {
	pub fn parse(input: &str) -> ParsedAst {
		let mut parser = AstParser {
			units: input.encode_utf16().collect(),
			nodes: Vec::new(),
			errors: Vec::new(),
			next_id: 0,
			is_dynamic: false,
			has_catch_all: false,
		};
		let path_start = parser.parse_origin();
		parser.parse_path(path_start);
		ParsedAst { nodes: parser.nodes, errors: parser.errors, units: parser.units, is_dynamic: parser.is_dynamic }
	}

	fn at(&self, index: usize) -> u16 {
		self.units.get(index).copied().unwrap_or(0)
	}

	fn text(&self, start: usize, end: usize) -> String {
		String::from_utf16_lossy(&self.units[start..end])
	}

	/// First index at or after `from` whose unit satisfies `stop`, or the input length.
	fn find(&self, from: usize, stop: impl Fn(u16) -> bool) -> usize {
		self.find_before(from, self.units.len(), stop)
	}

	/// First index in `from..end` whose unit satisfies `stop`, or `end`.
	fn find_before(&self, from: usize, end: usize, stop: impl Fn(u16) -> bool) -> usize {
		self.units[from..end].iter().position(|unit| stop(*unit)).map_or(end, |offset| from + offset)
	}

	fn error(&mut self, code: &'static str, message: String, start: usize, end: usize) {
		push_error(&mut self.errors, ErrorLog { code, message, start: start as u32, end: end as u32 });
	}

	fn id(&mut self) -> u8 {
		let id = self.next_id as u8;
		self.next_id += 1;
		id
	}

	fn node(&mut self, expression: u8, start: usize, end: usize, node_type: u8, optional: bool) -> Node {
		let id = self.id();
		Node::new(id, expression, start as u32, end as u32, node_type, optional)
	}

	fn push_leaf(&mut self, expression: u8, start: usize, end: usize) {
		let node = self.node(expression, start, end, NONE, false);
		self.nodes.push(node);
	}

	/// Reads `scheme://host:port` or a bare `host:port` / `host/`, and returns where the path begins.
	fn parse_origin(&mut self) -> usize {
		let first = self.find(0, is_grammar_token);
		let has_scheme =
			first > 0 && self.at(first) == COLON && self.at(first + 1) == SLASH && self.at(first + 2) == SLASH;

		let host = if has_scheme {
			self.push_leaf(OriginExpression::Protocol as u8, 0, first);
			first + 3
		} else {
			0
		};
		let host_end = self.find(host, |unit| unit != DOT && is_grammar_token(unit));

		if host_end == host {
			return host;
		}
		if !has_scheme && !matches!(self.at(host_end), COLON | SLASH) {
			// No authority and no leading slash: a bare list such as `a=1&b=2`.
			let end = self.find(0, |unit| matches!(unit, QUERY | HASH));
			let items = self.parse_items(0, end);
			self.nodes.extend(items);
			return end;
		}

		self.push_leaf(OriginExpression::Hostname as u8, host, host_end);
		if self.at(host_end) != COLON {
			return host_end;
		}
		let port_end = self.find(host_end + 1, is_grammar_token);
		if port_end > host_end + 1 {
			self.push_leaf(OriginExpression::Port as u8, host_end + 1, port_end);
		}
		port_end
	}

	fn parse_path(&mut self, start: usize) {
		let mut index = start;
		let mut segment = start;
		while index < self.units.len() {
			match self.at(index) {
				SLASH => {
					if self.has_catch_all {
						self.error(
							SYNTAX,
							"Unexpected route segment. No further path segments are allowed after a catch-all segment.".into(),
							index,
							index + 1,
						);
					}
					if index > start && self.at(index - 1) == SLASH {
						self.error(
							"E_CONSECUTIVE_SLASHES",
							"Consecutive slashes are not allowed in the path.".into(),
							index,
							index + 1,
						);
					}
					index += 1;
					segment = index;
				}
				QUERY => index = self.parse_query(index),
				HASH => index = self.parse_fragment(index),
				ASTERISK => {
					self.push_leaf(InternalExpression::Wildcard as u8, index, index + 1);
					self.is_dynamic = true;
					self.has_catch_all = true;
					index += 1;
				}
				COLON => {
					if index > segment {
						self.unexpected_in_path(index);
					}
					index = self.parse_colon(index);
				}
				LBRACKET => index = self.parse_bracket(index),
				_ => index = self.parse_text(index, index == segment),
			}
		}
	}

	fn unexpected_in_path(&mut self, index: usize) {
		let (token, name) = match self.at(index) {
			COLON => (':', "Colon"),
			AMPERSAND => ('&', "Ampersand"),
			_ => (';', "Semicolon"),
		};
		self.error(
			SYNTAX,
			format!("Unexpected token '{token}'. A path segment or variable cannot be followed by '{name}'."),
			index,
			index + 1,
		);
	}

	/// Static text of a segment. A leading `~` marks the segment as optional.
	fn parse_text(&mut self, index: usize, is_segment_start: bool) -> usize {
		let end = self.find(index, |unit| matches!(unit, SLASH | QUERY | HASH | COLON | LBRACKET | ASTERISK));
		for position in index..end {
			if matches!(self.at(position), AMPERSAND | SEMICOLON) {
				self.unexpected_in_path(position);
			}
		}
		let optional = is_segment_start && self.at(index) == TILDE;
		let start = index + usize::from(optional);
		if end > start {
			let node = self.node(PATH, start, end, NONE, optional);
			self.nodes.push(node);
		}
		end
	}

	/// `:name`, `:~name`, `:name.type`, `:name.type=default`.
	fn parse_colon(&mut self, index: usize) -> usize {
		let end = self.declaration_end(index + 1, |unit| {
			matches!(unit, SLASH | QUERY | HASH | COLON | LBRACKET | ASTERISK | AMPERSAND | SEMICOLON)
		});
		self.is_dynamic = true;
		let mut parent = self.node(InternalExpression::Dynamic as u8, index, end, NONE, false);
		parent.children = self.parse_declaration(VARIABLE, index + 1, end);
		parent.optional = parent.children.iter().any(|child| child.optional);
		self.check_colon_name(index, end);
		self.nodes.push(parent);
		end
	}

	/// The name of the `:name` in `index..end` must exist and hold no pattern.
	fn check_colon_name(&mut self, index: usize, end: usize) {
		let start = index + 1 + usize::from(index + 1 < end && self.at(index + 1) == TILDE);
		let name_end = self.find_before(start, end, |unit| matches!(unit, DOT | EQUALS | OPEN_PAREN | CLOSE_PAREN));
		if matches!(self.at(name_end), OPEN_PAREN | CLOSE_PAREN) && name_end < end {
			let name = self.text(start, name_end);
			let pattern = self.text(start, end);
			self.error(
				SYNTAX,
				format!("Patterns are not supported in '{pattern}'. Declare a type instead, such as ':{name}.number' or ':{name}.enum[a,b]'."),
				index,
				end,
			);
		} else if self.units[start..name_end].iter().all(|unit| *unit == SPACE) {
			self.error(SYNTAX, "Expected a parameter name after ':'.".into(), index, end);
		}
	}

	/// `[name]`, `[~name]`, `[[name]]`, `[name.type=default]`, `[...name]` and `[[...name]]`.
	/// A malformed segment is reported and kept as static text.
	fn parse_bracket(&mut self, index: usize) -> usize {
		let bracket = match self.scan_bracket(index) {
			Ok(bracket) => bracket,
			Err(Refusal(code, message, start, end)) => {
				self.error(code, message, start, end);
				let segment_end = self.find(index, |unit| matches!(unit, SLASH | QUERY | HASH));
				self.push_leaf(PATH, index, segment_end);
				return segment_end;
			}
		};

		let expression = match (bracket.is_catch_all, bracket.is_double) {
			(true, true) => InternalExpression::DynamicOptionalCatchAll,
			(true, false) => InternalExpression::DynamicCatchAll,
			_ => InternalExpression::Dynamic,
		};
		self.is_dynamic = true;
		self.has_catch_all |= bracket.is_catch_all;

		let mut parent = self.node(expression as u8, index, bracket.after, ContentTypes::String as u8, false);
		parent.children = self.parse_declaration(VARIABLE, bracket.inner, bracket.close);
		parent.optional = bracket.is_double || parent.children.iter().any(|child| child.optional);
		self.nodes.push(parent);

		if self.at(bracket.after) == DOT {
			let end = self.find(bracket.after, |unit| matches!(unit, SLASH | QUERY | HASH | LBRACKET));
			let suffix = self.text(bracket.after, end);
			let brackets = if bracket.is_double { ("[[", "]]") } else { ("[", "]") };
			let inner = self.text(bracket.inner, bracket.close);
			self.error(
				SYNTAX,
				format!(
					"Unexpected '{suffix}' after a bracket segment. The type goes inside the brackets: '{}{inner}{suffix}{}'.",
					brackets.0, brackets.1
				),
				bracket.after,
				end,
			);
		}
		bracket.after
	}

	/// Finds the closing bracket of the segment at `index` (skipping the list of
	/// `enum[...]`) and checks the declaration inside it.
	fn scan_bracket(&self, index: usize) -> Result<Bracket, Refusal> {
		let is_double = self.at(index + 1) == LBRACKET;
		let mut inner = index + if is_double { 2 } else { 1 };

		let mut depth = 0usize;
		let mut close = inner;
		loop {
			match self.at(close) {
				LBRACKET => depth += 1,
				RBRACKET if depth == 0 => break,
				RBRACKET => depth -= 1,
				SLASH | QUERY | HASH | 0 => {
					return Err(Refusal(SYNTAX, "Unclosed '['. Expected a closing bracket.".into(), index, close));
				}
				_ => {}
			}
			close += 1;
		}
		if is_double && self.at(close + 1) != RBRACKET {
			let message = "Expected ']]' to close the optional bracket segment.".into();
			return Err(Refusal(SYNTAX, message, close, (close + 2).min(self.units.len())));
		}
		let after = close + if is_double { 2 } else { 1 };

		let dots = self.units[inner..close].iter().take_while(|unit| **unit == DOT).count();
		if dots >= 2 && dots != 3 {
			let message = "Invalid catch-all syntax. Expected '...' but found an incomplete sequence.".into();
			return Err(Refusal("E_INVALID_CATCH_ALL", message, index, inner + dots));
		}
		let is_catch_all = dots == 3;
		if is_catch_all {
			inner += 3;
		}
		self.check_bracket_text(inner, close, is_catch_all)
			.map_err(|message| Refusal(SYNTAX, message, inner, close))?;
		Ok(Bracket { inner, close, after, is_double, is_catch_all })
	}

	fn check_bracket_text(&self, start: usize, end: usize, is_catch_all: bool) -> Result<(), String> {
		let text = self.text(start, end);
		if text.trim().is_empty() {
			return Err(if is_catch_all {
				"Empty catch-all segment. Expected a parameter name after '...'.".into()
			} else {
				"Empty bracket segment. Expected a parameter name.".into()
			});
		}
		if text.trim() != text {
			return Err("Bracket segment cannot contain surrounding spaces.".into());
		}
		let declaration = if is_catch_all { &text } else { text.strip_prefix('~').unwrap_or(&text) };
		if let Some(name) = declaration.strip_prefix("...") {
			return Err(format!("An optional catch-all segment is written '[[...{name}]]'."));
		}
		let name_end = declaration.find(['.', '=']).unwrap_or(declaration.len());
		let name = &declaration[..name_end];
		if name.is_empty() {
			return Err("Bracket segment needs a name before the type.".into());
		}
		if name.contains([':', '&', ';', '[', ']', ',', '*', '~']) || name.contains(char::is_whitespace) {
			return Err(format!("Unexpected delimiter in bracket segment '{name}'."));
		}
		if is_catch_all && name_end < declaration.len() {
			return Err("Catch-all segments cannot have a type annotation or a default value.".into());
		}
		Ok(())
	}

	fn parse_query(&mut self, index: usize) -> usize {
		let end = self.find(index + 1, |unit| unit == HASH);
		if end == index + 1 {
			self.check_empty_query(index);
		}
		let mut parent = self.node(QUERY as u8, index, end, NONE, false);
		parent.children = self.parse_items(index + 1, end);
		parent.optional = parent.children.iter().any(|child| child.optional);
		self.nodes.push(parent);
		end
	}

	/// `/:id?` is how other routers write an optional parameter. Here it is an empty query.
	fn check_empty_query(&mut self, index: usize) {
		let Some(parameter) = self.nodes.last().filter(|node| node.end as usize == index) else { return };
		let Some(variable) = variable_of(parameter) else { return };
		let name = declared_name(&self.units, variable);
		let optional = match parameter.expression == InternalExpression::Dynamic as u8 {
			true if self.at(parameter.start as usize) == COLON => format!(":~{name}"),
			true => format!("[~{name}]"),
			false => format!("[[...{name}]]"),
		};
		let message = format!("Unexpected '?' after a parameter. An optional parameter is written '{optional}'.");
		self.error(SYNTAX, message, index, index + 1);
	}

	/// The fragment is literal text: everything after the first `#`.
	fn parse_fragment(&mut self, index: usize) -> usize {
		let end = self.units.len();
		let mut parent = self.node(HASH as u8, index, end, ContentTypes::String as u8, false);
		if end > index + 1 {
			parent.children.push(self.node(InternalExpression::Fragment as u8, index + 1, end, NONE, false));
		}
		self.nodes.push(parent);
		end
	}

	/// Query declarations separated by `&` or `;`.
	fn parse_items(&mut self, start: usize, end: usize) -> Vec<Node> {
		let mut nodes = Vec::new();
		let mut index = start;
		while index < end {
			let item_end = self.declaration_end(index, |unit| matches!(unit, AMPERSAND | SEMICOLON | HASH)).min(end);
			self.check_query_item(index, item_end);
			nodes.extend(self.parse_declaration(PARAMETER, index, item_end));
			index = item_end + 1;
		}
		nodes
	}

	fn check_query_item(&mut self, start: usize, end: usize) {
		let mut in_default = false;
		for position in start..end {
			let message = match self.at(position) {
				EQUALS => {
					in_default = true;
					continue;
				}
				SLASH => "Unexpected token '/'. A search parameter cannot be followed by 'Slash'.",
				QUERY if !in_default => "Unexpected token '?'. A search parameter cannot be followed by 'Query'.",
				COLON if !in_default => {
					"A search parameter cannot be followed by a variable (':'). Use '.' to define a type or value."
				}
				_ => continue,
			};
			self.error(SYNTAX, message.into(), position, position + 1);
		}
	}

	/// End of a declaration that starts at `start`: the first `stop` unit outside the list of a type (`enum[...]`).
	fn declaration_end(&self, start: usize, stop: impl Fn(u16) -> bool) -> usize {
		let name_end = self.find(start, |unit| stop(unit) || matches!(unit, DOT | EQUALS));
		if self.at(name_end) != DOT {
			return self.find(name_end, stop);
		}
		let type_end = self.find(name_end, |unit| stop(unit) || matches!(unit, EQUALS | LBRACKET));
		self.find(if self.at(type_end) == LBRACKET { self.list_end(type_end) } else { type_end }, stop)
	}

	/// Position after the bracket that closes the list opened at `open`.
	fn list_end(&self, open: usize) -> usize {
		let mut depth = 0usize;
		for index in open..self.units.len() {
			match self.at(index) {
				LBRACKET => depth += 1,
				RBRACKET => depth -= 1,
				_ => {}
			}
			if depth == 0 {
				return index + 1;
			}
		}
		self.units.len()
	}

	/// `[~]name[.type][=default]` in `start..end`: the declaration node, then the
	/// rejected type (if any) and the default value (if any).
	fn parse_declaration(&mut self, expression: u8, start: usize, end: usize) -> Vec<Node> {
		let optional = start < end && self.at(start) == TILDE;
		let start = start + usize::from(optional);
		let name_end = self.find_before(start, end, |unit| matches!(unit, DOT | EQUALS));
		let has_type = name_end < end && self.at(name_end) == DOT;
		let type_end = if has_type { self.type_end(name_end + 1, end) } else { name_end };

		let annotation = if has_type { self.text(name_end + 1, type_end) } else { String::new() };
		let known = content_type_from_annotation(&annotation);
		let is_enum = known == Some(ContentTypes::Enum as u8);
		let variants = if is_enum { parse_enum_variants_from_annotation(&annotation) } else { None };

		let mut nodes = Vec::new();
		let mut unknown = None;
		if annotation.contains('[') && (!is_enum || variants.is_none() || !annotation.ends_with(']')) {
			let open = name_end + 1 + annotation.encode_utf16().take_while(|unit| *unit != LBRACKET).count();
			let message = if is_enum && variants.is_none() {
				"Unclosed '[' in enum type annotation.".into()
			} else if is_enum {
				format!("Unexpected text after the enum list in '{annotation}'.")
			} else {
				format!("Type '{annotation}' does not accept parameters.")
			};
			self.error(SYNTAX, message, open, type_end);
		} else if known.is_none() && !annotation.is_empty() {
			self.error(
				SYNTAX,
				format!("Unknown type annotation '{annotation}'. Allowed: string, number, boolean, array, enum[...]."),
				name_end + 1,
				type_end,
			);
			unknown = Some(name_end + 1);
		}

		let declaration_end = if known.is_some() { type_end } else { name_end };
		if declaration_end > start {
			let node_type = known.unwrap_or(ContentTypes::String as u8);
			nodes.push(self.node(expression, start, declaration_end, node_type, optional));
		}
		if let Some(from) = unknown {
			nodes.push(self.node(InternalExpression::Type as u8, from, type_end, NONE, false));
		}
		if type_end + 1 < end {
			self.check_default(known, variants.as_deref(), type_end + 1, end);
			nodes.push(self.node(InternalExpression::InternalDefault as u8, type_end + 1, end, NONE, false));
		}
		nodes
	}

	/// End of a type annotation: the `=` that starts the default value (outside `enum[...]`), or `end`.
	fn type_end(&self, start: usize, end: usize) -> usize {
		let stop = self.find_before(start, end, |unit| matches!(unit, EQUALS | LBRACKET));
		if stop == end || self.at(stop) == EQUALS {
			return stop;
		}
		let after_list = self.list_end(stop).min(end);
		self.find_before(after_list, end, |unit| unit == EQUALS)
	}

	/// A default value must be valid for the declared type.
	fn check_default(&mut self, declared: Option<u8>, variants: Option<&[String]>, start: usize, end: usize) {
		let value = self.text(start, end);
		if let Err(error) =
			crate::controllers::analyze::cast_value(&value, declared.unwrap_or(NONE), start as u32, end as u32, variants)
		{
			push_error(&mut self.errors, error);
		}
	}
}
