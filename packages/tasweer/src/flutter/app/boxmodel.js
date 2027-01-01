// The kinds of objects that an app keeps in the database objectbox, see boxbase.js. The generated code of the app tells them one by one each time that it opens the database.
import { CODE, inWords, kindOf, Wrong } from './boxobject.js'

/** @typedef {import('./boxobject.js').Property} Property */
/**
 * @typedef {object} Entity
 * @property {number} id
 * @property {number} uid
 * @property {string} name
 * @property {number} last the last number that a property of it has ever had
 * @property {Property[]} properties
 * @property {{ id: number, uid: number, name: string, target: number }[]} relations each of them leads to many objects of another kind
 */
/** @typedef {{ entities: Entity[], lastEntity: number, lastIndex: number, lastRelation: number }} Told */

export class Model {
  /** @type {Told} */
  told = { entities: [], lastEntity: 0, lastIndex: 0, lastRelation: 0 }
  /** What has been begun last is told more of. */
  #entity
  #property
  #relation

  entity(name, id, uid) {
    this.#entity = { id, uid, name, last: 0, properties: [], relations: [] }
    this.told.entities.push(this.#entity)
  }
  property(name, type, id, uid) {
    this.#property = { id, uid, name, type, flags: 0 }
    this.#entity.properties.push(this.#property)
  }
  /** @param {Partial<Property>} more */
  more(more) {
    Object.assign(this.#property, more)
  }
  /** How the nearest ones are found by this property. @param {Partial<NonNullable<Property['near']>>} more */
  near(more) {
    this.#property.near = { size: 0, distance: 1, ...this.#property.near, ...more }
  }
  lastProperty(id) {
    this.#entity.last = id
  }
  relation(id, uid, target) {
    this.#relation = { id, uid, name: '', target }
    this.#entity.relations.push(this.#relation)
  }
  relationName(name) {
    this.#relation.name = name
  }
  /** All that has been told. A property that leads to others says which by their name. @returns {Told} */
  done() {
    const { entities } = this.told
    if (!entities.length) throw new Wrong(CODE.STATE, 'No entities added')
    for (const property of entities.flatMap(({ properties }) => properties)) if (typeof property.target === 'string') property.target = entities.find(({ name }) => name === property.target)?.id
    return this.told
  }
}

/**
 * What a phone says to an app whose database was made with another model that does not go with this one. It does not open it then.
 * @param {Told} was
 * @param {Told} now
 * @returns {string | undefined}
 */
export function refusal(was, now) {
  for (const [what, name] of [['entity', 'lastEntity'], ['index', 'lastIndex'], ['relation', 'lastRelation']]) if (was[name] > now[name]) return `DB's last ${what} ID ${was[name]} is higher than ${now[name]} from model`
  for (const { id, uid, name, last, properties } of now.entities) {
    const before = was.entities.find((one) => one.id === id)
    if (!before) continue
    if (before.uid !== uid) return `Incoming entity ID ${id}:${uid} does not match existing UID ${before.uid}`
    if (before.last > last) return `DB's last property ID ${before.last} is higher than the incoming one ${last} in entity ${name}`
    for (const property of properties) {
      const old = before.properties.find((one) => one.id === property.id)
      if (!old) continue
      if (old.uid !== property.uid) return `Incoming property ID ${property.id}:${property.uid} does not match existing UID ${old.uid}`
      if (old.type !== property.type) return `Existing ${inWords(old)} of entity ${before.name} is not compatible with the new type ${kindOf(property.type).name}`
    }
  }
}
