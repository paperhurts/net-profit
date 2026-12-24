/**
 * Whether an object has a name of its own, and not only one every object has: "constructor" out of a save is no kind of
 * pet. (Object.hasOwn does this, but Safari before 15.4 has not got it, and there the game would not open at all.)
 */
export function own(o: object, k: PropertyKey): boolean {
  // biome-ignore lint/suspicious/noPrototypeBuiltins: Object.hasOwn is what older browsers are without.
  return Object.prototype.hasOwnProperty.call(o, k);
}
