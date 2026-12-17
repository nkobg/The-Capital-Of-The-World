/** TerraPrinter mask: dry=1, road/deck=2, pier=4, sea=8.
 * A road/pier can cross sea; an accidental dry+sea overlap (9) is still sea.
 */
export function isTerrainWaterMask(mask: number): boolean {
  return mask === 0 || ((mask & 8) !== 0 && (mask & 6) === 0);
}

/** Bilinear DEM interpolation restricted to the queried side of a coastline.
 * Seabed samples must not drag a dry quay below sea level (or raise the sea).
 */
export function sampleCoastalElevation(
  elevations: Float32Array,
  mask: Uint8Array | null,
  width: number,
  height: number,
  u: number,
  v: number,
): number {
  const x0 = Math.floor(u), y0 = Math.floor(v);
  const x1 = Math.min(x0 + 1, width - 1), y1 = Math.min(y0 + 1, height - 1);
  const tx = u - x0, ty = v - y0;
  const nearest = Math.round(v) * width + Math.round(u);
  const sea = mask ? isTerrainWaterMask(mask[nearest]) : false;
  let sum = 0, weights = 0;
  for (const [index, weight] of [
    [y0 * width + x0, (1 - tx) * (1 - ty)],
    [y0 * width + x1, tx * (1 - ty)],
    [y1 * width + x0, (1 - tx) * ty],
    [y1 * width + x1, tx * ty],
  ]) {
    if (mask && isTerrainWaterMask(mask[index]) !== sea) continue;
    sum += elevations[index] * weight;
    weights += weight;
  }
  return weights > 0 ? sum / weights : elevations[nearest];
}

/** PlaneGeometry's a-b-d / b-c-d diagonal, not bilinear interpolation. */
export function sampleTerrainTriangle(
  h00: number, h10: number, h01: number, h11: number, tx: number, tz: number,
): number {
  return tx + tz <= 1
    ? h00 + tx * (h10 - h00) + tz * (h01 - h00)
    : h11 + (1 - tx) * (h01 - h11) + (1 - tz) * (h10 - h11);
}
