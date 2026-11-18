export class AuthError extends Error {
  constructor(
    public readonly code: "UNAUTHORIZED" | "FORBIDDEN",
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }

  get status(): 401 | 403 {
    return this.code === "UNAUTHORIZED" ? 401 : 403;
  }
}
