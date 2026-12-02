//! Parse/analyze diagnostic. Mirror of the data carried by `src/controllers/Error.ts`
//! (`ErrorLog`). Presentation (`toString`/colorize) lives on the TS class; here it
//! is plain data serialized across the bridge.

#[derive(Clone, Debug)]
pub struct ErrorLog {
	pub code: &'static str,
	pub message: String,
	pub start: u32,
	pub end: u32,
}

/// Errors reported for one input. A hostile input can hold one mistake per character.
pub const MAX_ERRORS: usize = 64;

/// Records `error`, up to [`MAX_ERRORS`].
pub fn push_error(errors: &mut Vec<ErrorLog>, error: ErrorLog) {
	if errors.len() < MAX_ERRORS {
		errors.push(error);
	}
}

/// Why a declared parameter has no value in a URL. Thrown by the TypeScript bridge.
pub struct ParamError {
	pub error: ErrorLog,
	pub param: String,
}
