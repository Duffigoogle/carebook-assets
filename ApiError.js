// An error with an HTTP status. Throw it anywhere and errorHandler replies.
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
