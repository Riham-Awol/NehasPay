/**
 * Typed application errors. `message` is always safe to show to the user;
 * internal details go in `cause` and are only logged server-side.
 */
export class AppError extends Error {
  constructor(message, { code = "APP_ERROR", status = 400, fieldErrors, cause } = {}) {
    super(message, { cause });
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export class ValidationError extends AppError {
  constructor(fieldErrors, message = "Please correct the highlighted fields.") {
    super(message, { code: "VALIDATION_ERROR", status: 422, fieldErrors });
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Please sign in to continue.", code = "UNAUTHENTICATED") {
    super(message, { code, status: 401 });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You don't have permission to do that.", code = "FORBIDDEN") {
    super(message, { code, status: 403 });
  }
}

/** Used for cross-tenant lookups: indistinguishable from "does not exist". */
export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super(message, { code: "NOT_FOUND", status: 404 });
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfterSeconds, message = "Too many attempts. Please try again later.") {
    super(message, { code: "RATE_LIMITED", status: 429 });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Parses with a Zod schema or throws a ValidationError. */
export function parseOrThrow(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError(result.error.flatten().fieldErrors);
  return result.data;
}
