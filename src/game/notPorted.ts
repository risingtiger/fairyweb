// Marks a function whose signature is agreed but whose body has not been ported yet
// (docs/PORTING.md §9). Every call site is removed as the port fills in; none may remain.

export function notPorted(what: string): never {
  throw new Error(`Not ported yet: ${what}`)
}
