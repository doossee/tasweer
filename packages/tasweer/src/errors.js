/** Something the person can be told in so many words. */
export class EditError extends Error {}

/** Why a project does not start. With the code "install" its dependencies would help, and the window offers that. */
export class StartError extends Error {
  constructor(text, code = null) {
    super(text)
    this.code = code
  }
}
