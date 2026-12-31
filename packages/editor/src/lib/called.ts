// What the texts of the editor call the thing that is being edited. A page of the editor has one project, and says from the start of which kind that is.
import { called, capital } from "tasweer/called"

/** «Сайт» or «приложение»: `it`, and the same word as it stands after others: the colour `of` it, back `to` it, shown `at` it. */
export const CALLED = called(globalThis.document?.documentElement?.dataset.platform)
export { capital }
