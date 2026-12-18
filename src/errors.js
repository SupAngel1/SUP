/** Errors caused by user input or an imported file; HTTP maps them to 400. */
export class UserError extends Error {
  constructor(message, code = 'INVALID') {
    super(message);
    this.name = 'UserError';
    this.code = code;
  }
}

export function asErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
