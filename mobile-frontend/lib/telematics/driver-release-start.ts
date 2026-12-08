type ReleaseStart = { userId: number; bookingCode: string; expiresAt: number };
let pending: ReleaseStart | null = null;
const listeners = new Set<() => void>();

export function subscribeDriverReleaseStart(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function getDriverReleaseStart() { return pending; }
export function clearDriverReleaseStart() {
  pending = null;
  listeners.forEach(listener => listener());
}
export function armDriverReleaseStart(userId: number, bookingCode: string) {
  pending = { userId, bookingCode, expiresAt: Date.now() + 60_000 };
  listeners.forEach(listener => listener());
}
export function takeDriverReleaseStart(userId: number, bookingCode: string) {
  if (!pending || pending.userId !== userId || pending.bookingCode !== bookingCode) return false;
  const valid = Date.now() < pending.expiresAt;
  clearDriverReleaseStart();
  return valid;
}
