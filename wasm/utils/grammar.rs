//! Tokens that delimit the parts of a template or of an authority.

/// `? & ; : [ ] / # , * . = ~`
pub fn is_grammar_token(code: u16) -> bool {
	code < 128 && b"?&;:[]/#,*.=~".contains(&(code as u8))
}
