/** How far (px) to nudge a menu sideways so it stays inside the viewport's gutters. 0 when it already fits. Pure: same inputs, same answer. */
export function menuShiftFor(left: number, right: number, viewportWidth: number, gutter = 16): number {
  if (left < gutter) return gutter - left;
  if (right > viewportWidth - gutter) return viewportWidth - gutter - right;
  return 0;
}
