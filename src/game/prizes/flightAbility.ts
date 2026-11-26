// Port of FairyWings/Game/Prizes/WingStyle.swift (FlightAbility)
// (the maker and `tallTree` are data, ported in full)
/** What a pair of worn wings lets her do in the air (spec 4.6, 3.6). */
export type FlightAbility = {
  /** Her feet can't climb above this, world y (lift fades out over the last stretch below it). */
  readonly ceiling: number
  /** Seconds of flight per take-off (refilled when she stands on something), or null for unlimited. */
  readonly duration: number | null
  /**
   * Her feet can't rise more than this above the surface she last stood on, world units (lift
   * fades out over the last stretch, like under `ceiling`); null = no relative limit. The tall
   * tree uses it so every hop is a hop, however high up the tree she is.
   */
  readonly climb: number | null
}

/** Swift `FlightAbility(ceiling:duration:climb:)`. Load time. (Ported: level data needs it.) */
export function create(ceiling: number, duration: number | null, climb: number | null = null): FlightAbility {
  return { ceiling, duration, climb }
}

/**
 * Swift `==` (the type is `Equatable`; `Player.setFlight` compares the old and new value). A
 * `FlightAbility` is immutable and shared, so equal ones are usually the same record.
 */
export function equals(a: FlightAbility | null, b: FlightAbility | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  return a.ceiling === b.ceiling && a.duration === b.duration && a.climb === b.climb
}

/** Flies for as long as she likes. */
export function isUnlimited(flight: FlightAbility): boolean {
  return flight.duration === null
}

/**
 * Level 2, the tall tree (docs/level2/DESIGN.md §3): the purple wings give 2.4 s flights that
 * rise at most 600 above the perch she took off from, under a ceiling far above the crown.
 * Tuned with the climb's reach model (`ReachModel`): 600 caps a hop's rise (75 % of it is
 * ~450); 2.4 s (up from the design's starting 2.2 s) lets 75 % of a flight carry her ~700
 * sideways at walking-fly speed, so every fork slot can reach the next section's first perch.
 */
export const tallTree: FlightAbility = create(-20_000, 2.4, 600)
