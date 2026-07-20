import { ZodError } from "zod";

/**
 * Standardized API error response shape. `error` stays a plain string (rather
 * than nesting it under a message key) so existing frontend call sites that do
 * `body.error` keep working unchanged; `code` is added for future programmatic
 * handling without requiring every caller to migrate at once.
 */
export function apiError(message: string, status: number, code?: string, details?: unknown) {
  return Response.json({ error: message, code, details }, { status });
}

export const UNAUTHORIZED = () => apiError("unauthorized", 401, "unauthorized");

/** Converts a Zod validation failure into a consistent 400 response. */
export function validationErrorResponse(error: ZodError) {
  const details = error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  return apiError("Invalid request body", 400, "validation_error", details);
}
