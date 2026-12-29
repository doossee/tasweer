// What Next gives every file of the project to before it makes anything of it.
const made = import('./marks.js')

module.exports = function tasweer(code) {
  const done = this.async()
  made.then(({ forPage }) => forPage(this, code)).then(({ code, map }) => done(null, code, map), done)
}
