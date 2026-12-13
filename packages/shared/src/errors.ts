// Domain errors that map to clear user messages (CDS content rules: say what happened and what to do).
export class DomainError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) {
    super(message);
  }
}

/** Use for any resource the user can't access: we never confirm it exists (design review 9.2). */
export class NotFound extends DomainError {
  constructor(what = "That item") {
    super("not_found", `${what} wasn't found.`, 404);
  }
}

export class Conflict extends DomainError {
  constructor(message: string) {
    super("conflict", message, 409);
  }
}

export class Blocked extends DomainError {
  constructor(message: string) {
    super("blocked", message, 422);
  }
}
