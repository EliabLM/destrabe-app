export class ConflictError extends Error {
  status = 409;

  constructor(
    message: string,
    public code: string = 'INVALID_TRANSITION',
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ConflictError';
  }
}
