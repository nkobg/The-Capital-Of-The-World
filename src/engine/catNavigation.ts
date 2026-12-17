interface CatPoint { x: number; z: number }
type IsSafeCatPoint = (x: number, z: number) => boolean;

/** Check the entire swept route, not just its dry destination. */
export function isCatSegmentSafe(
  from: CatPoint,
  to: CatPoint,
  isSafe: IsSafeCatPoint,
): boolean {
  if (![from.x, from.z, to.x, to.z].every(Number.isFinite)) return false;
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.25));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isSafe(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)) {
      return false;
    }
  }
  return true;
}

/** Bounded, deterministic local search. No unchecked fallback into water/roads. */
export function findSafeCatPlacement(
  origin: CatPoint,
  isSafe: IsSafeCatPoint,
): CatPoint | null {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.z)) return null;
  if (isSafe(origin.x, origin.z)) return { x: origin.x, z: origin.z };
  for (let radius = 0.75; radius <= 12; radius += 0.75) {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const x = origin.x + Math.sin(angle) * radius;
      const z = origin.z + Math.cos(angle) * radius;
      if (isSafe(x, z)) return { x, z };
    }
  }
  return null;
}
