/**
 * Leniu fork: the release feed is still official Orca, so a new upstream release should be
 * announced (to know it is time to merge) but never downloaded or installed — installing it
 * would replace Orca Android with stock Orca. Callers reuse the "externally managed" path,
 * which already shows the offer without an Update button and blocks downloads in main.
 */
export function isSelfUpdateBlocked(): boolean {
  return true
}
