/** Something the person can be told in so many words. */
export class EditError extends Error {}

/** Why a block cannot stand in another place as it is. */
export const LACKS = 'Этот блок показывает данные, которых здесь нет.'

/** An app cannot be made with such an edit. `said` is all that its tools tell of that, for Claude. */
export class BuildError extends EditError {
  constructor(text, said) {
    super(text)
    this.said = said
  }
}

/** Why a project does not start. With the code "install" its dependencies would help, with "upgrade" newer ones, with "generate" the code that a program writes for it, and the window offers that. */
export class StartError extends Error {
  constructor(text, code = null) {
    super(text)
    this.code = code
  }
}
