export type ArchiveSafeZoneState = 'protected' | 'breach-day' | 'unprotected';

/** Main archive room bounds. The maintenance annex starts at x = 7.65 and is excluded. */
export const ARCHIVE_SAFE_ZONE_BOUNDS = { minX: 1.45, maxX: 7.65, minZ: -13.0, maxZ: -7.0 } as const;

export function isInArchiveSafeZone(x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  return x >= ARCHIVE_SAFE_ZONE_BOUNDS.minX && x <= ARCHIVE_SAFE_ZONE_BOUNDS.maxX
    && z >= ARCHIVE_SAFE_ZONE_BOUNDS.minZ && z <= ARCHIVE_SAFE_ZONE_BOUNDS.maxZ;
}

/** DAY 1-7 protects, DAY 8 is the single breach day, and DAY 9 onward has no guarantee. */
export function getArchiveSafeZoneState(day: number): ArchiveSafeZoneState {
  const safeDay = Number.isFinite(day) ? Math.floor(day) : 1;
  if (safeDay < 8) return 'protected';
  if (safeDay === 8) return 'breach-day';
  return 'unprotected';
}

/** Ambient horror cues stay blocked in the archive on protected days and on the breach day. */
export function isArchiveAmbientBlocked(x: number, z: number, day: number): boolean {
  return isInArchiveSafeZone(x, z) && getArchiveSafeZoneState(day) !== 'unprotected';
}
