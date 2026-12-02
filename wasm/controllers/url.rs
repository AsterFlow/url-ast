//! Parser of concrete URLs (a request target, a browser location).
//!
//! Only the RFC 3986 delimiters have a meaning here: the first `?` starts the query,
//! the first `#` starts the fragment, `/` separates path segments and `&` / `=`
//! separate query pairs. Template tokens (`:`, `[`, `]`, `~`, `*`, `.`) are text, so a
//! value is never cut or dropped because it looks like a declaration.
//!
//! Every function is a single forward pass over the bytes. All delimiters are ASCII,
//! so a byte offset found here is always a UTF-8 character boundary.

use crate::controllers::ast::ParsedAst;
use crate::controllers::node::Node;
use crate::types::node::{ContentTypes, InternalExpression, OriginExpression, HASH, NONE, QUERY};

/// Origin components as byte ranges, and where the path begins.
#[derive(Default)]
pub struct Origin {
	pub protocol: Option<(usize, usize)>,
	pub host: Option<(usize, usize)>,
	pub port: Option<(usize, usize)>,
	pub path_start: usize,
}

/// A `key=value` pair: its texts and its byte range in the input.
pub struct Pair<'a> {
	pub key: &'a str,
	pub value: &'a str,
	pub start: usize,
	pub end: usize,
}

fn range(start: usize, end: usize) -> Option<(usize, usize)> {
	(end > start).then_some((start, end))
}

/// Locates `scheme://userinfo@host:port`, or the `host:port` of an input without a leading `/`.
pub fn locate_origin(input: &str) -> Origin {
	let bytes = input.as_bytes();
	let mut origin = Origin::default();
	if matches!(bytes.first(), None | Some(b'/' | b'?' | b'#' | b'*')) {
		return origin;
	}

	let scheme =
		bytes.iter().position(|byte| !(byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'-' | b'.'))).unwrap_or(0);
	let mut start = 0;
	if scheme > 0 && bytes[scheme..].starts_with(b"://") {
		origin.protocol = range(0, scheme);
		start = scheme + 3;
	}

	let end = bytes[start..]
		.iter()
		.position(|byte| matches!(byte, b'/' | b'?' | b'#'))
		.map_or(bytes.len(), |offset| start + offset);
	origin.path_start = end;

	let host = bytes[start..end].iter().rposition(|byte| *byte == b'@').map_or(start, |offset| start + offset + 1);
	let authority = &bytes[host..end];
	// An IPv6 address is written between brackets and holds `:` itself.
	let literal_end = if authority.first() == Some(&b'[') {
		authority.iter().position(|byte| *byte == b']').unwrap_or(0)
	} else {
		0
	};
	let host_end = authority[literal_end..]
		.iter()
		.position(|byte| *byte == b':')
		.map_or(end, |offset| host + literal_end + offset);
	origin.host = range(host, host_end);
	origin.port = range(host_end + 1, end);
	origin
}

/// Non-empty path segments of `input[start..end]`, as byte ranges.
pub fn path_segments(input: &str, start: usize, end: usize) -> impl Iterator<Item = (usize, usize)> + '_ {
	let mut offset = start;
	input[start..end].split('/').filter_map(move |segment| {
		let from = offset;
		offset += segment.len() + 1;
		range(from, from + segment.len())
	})
}

/// Pairs of the query `input[start..end]` that have a key. The first `=` splits the pair.
pub fn query_pairs(input: &str, start: usize, end: usize) -> impl Iterator<Item = Pair<'_>> {
	let mut offset = start;
	input[start..end].split('&').filter_map(move |pair| {
		let from = offset;
		offset += pair.len() + 1;
		let (key, value) = pair.split_once('=').unwrap_or((pair, ""));
		(!key.is_empty()).then_some(Pair { key, value, start: from, end: from + pair.len() })
	})
}

/// Every segment of the path `input[start..end]`, empty ones included, so that a segment keeps its
/// position whatever its neighbours hold. The leading slash and one trailing slash delimit nothing.
pub fn positional_segments(input: &str, start: usize, end: usize) -> Vec<(usize, usize)> {
	let path = &input[start..end];
	let inner = path.strip_prefix('/').unwrap_or(path);
	let mut offset = end - inner.len();
	let inner = inner.strip_suffix('/').unwrap_or(inner);
	if inner.is_empty() {
		return Vec::new();
	}
	inner
		.split('/')
		.map(|segment| {
			let from = offset;
			offset += segment.len() + 1;
			(from, from + segment.len())
		})
		.collect()
}

/// UTF-16 offset (JS string index) of a byte offset.
pub fn utf16_offset(input: &str, byte: usize) -> u32 {
	input[..byte].encode_utf16().count() as u32
}

/// Translates increasing byte offsets into UTF-16 offsets, reading the input once.
pub struct Utf16Counter<'a> {
	input: &'a str,
	last_byte: usize,
	last_unit: u32,
}

impl<'a> Utf16Counter<'a> {
	pub fn new(input: &'a str) -> Self {
		Utf16Counter { input, last_byte: 0, last_unit: 0 }
	}

	pub fn unit(&mut self, byte: usize) -> u32 {
		self.last_unit += self.input[self.last_byte..byte].encode_utf16().count() as u32;
		self.last_byte = byte;
		self.last_unit
	}
}

/// Builds the node tree of a concrete URL: origin, `Path` segments, query pairs and fragment.
pub fn parse(input: &str) -> ParsedAst {
	let mut builder = NodeBuilder { counter: Utf16Counter::new(input), next_id: 0 };
	let mut nodes = Vec::new();
	let origin = locate_origin(input);
	let parts = [
		(OriginExpression::Protocol, origin.protocol),
		(OriginExpression::Hostname, origin.host),
		(OriginExpression::Port, origin.port),
	];
	for (expression, part) in parts {
		if let Some((start, end)) = part {
			nodes.push(builder.node(expression as u8, start, end, NONE));
		}
	}

	let hash = input.find('#').unwrap_or(input.len());
	let query = input[..hash].find('?').unwrap_or(hash);
	for (start, end) in path_segments(input, origin.path_start, query) {
		nodes.push(builder.node(InternalExpression::Path as u8, start, end, NONE));
	}

	if query < hash {
		let mut parent = builder.node(QUERY, query, query + 1, NONE);
		for pair in query_pairs(input, query + 1, hash) {
			let key_end = pair.start + pair.key.len();
			let string = ContentTypes::String as u8;
			parent.children.push(builder.node(InternalExpression::Parameter as u8, pair.start, key_end, string));
			if !pair.value.is_empty() {
				parent.children.push(builder.node(InternalExpression::InternalDefault as u8, key_end + 1, pair.end, NONE));
			}
		}
		parent.end = builder.counter.unit(hash);
		nodes.push(parent);
	}

	if hash < input.len() {
		let mut parent = builder.node(HASH, hash, hash + 1, ContentTypes::String as u8);
		if hash + 1 < input.len() {
			parent.children.push(builder.node(InternalExpression::Fragment as u8, hash + 1, input.len(), NONE));
		}
		parent.end = builder.counter.unit(input.len());
		nodes.push(parent);
	}

	ParsedAst { nodes, errors: Vec::new(), units: Vec::new(), is_dynamic: false }
}

/// Creates nodes in input order.
struct NodeBuilder<'a> {
	counter: Utf16Counter<'a>,
	next_id: u32,
}

impl NodeBuilder<'_> {
	fn node(&mut self, expression: u8, start: usize, end: usize, node_type: u8) -> Node {
		let id = self.next_id as u8;
		self.next_id += 1;
		let start = self.counter.unit(start);
		let end = self.counter.unit(end);
		Node::new(id, expression, start, end, node_type, false)
	}
}
