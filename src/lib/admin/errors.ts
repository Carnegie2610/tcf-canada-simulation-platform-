/** The e-mail already has an auth account: an admin input problem, not a server failure. */
export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("Un compte existe déjà avec cet e-mail.");
    this.name = "EmailAlreadyRegisteredError";
  }
}
