import { ref, remove, serverTimestamp, set } from 'firebase/database';
import { database } from '../config/firebase';
import { CHANNEL_LIFETIME_DAYS } from './channelApi';
import { ensureUser } from './liveAuth';

export const isPermissionDenied = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && /permission[_ ]denied/i.test(String((err as { message?: string }).message));

const CLAIMED_KEY = 'lastseat.live.claimed';

export const wasClaimedHere = (code: string): boolean => {
  try {
    return (JSON.parse(localStorage.getItem(CLAIMED_KEY) || '[]') as string[]).includes(code);
  } catch {
    return false;
  }
};

const markClaimed = (code: string) => {
  try {
    const list = new Set(JSON.parse(localStorage.getItem(CLAIMED_KEY) || '[]') as string[]);
    list.add(code);
    localStorage.setItem(CLAIMED_KEY, JSON.stringify([...list].slice(-30)));
  } catch {
    /* storage unavailable: the driver just re-enters the key next time */
  }
};

export const forgetClaim = (code: string) => {
  try {
    const list = (JSON.parse(localStorage.getItem(CLAIMED_KEY) || '[]') as string[]).filter((c) => c !== code);
    localStorage.setItem(CLAIMED_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
};

// Proves we know the driver key. The database rules compare it with the secret
// key and only then register this browser as a driver. A wrong key is refused.
export const claimDriver = async (code: string, key: string): Promise<void> => {
  const user = await ensureUser();
  await set(ref(database, `channels/${code}/drivers/${user.uid}`), { key, at: Date.now() });
  markClaimed(code);
};

export interface SharedFix {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
}

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

// Writes the one latest position. updatedAt is stamped by the server, so it
// cannot be faked and does not depend on the phone's clock.
export const pushLocation = async (code: string, fix: SharedFix): Promise<void> => {
  const payload: Record<string, unknown> = {
    lat: round(fix.lat, 6),
    lng: round(fix.lng, 6),
    accuracy: Math.max(0, round(fix.accuracy, 0)),
    updatedAt: serverTimestamp()
  };
  if (fix.speed !== null && Number.isFinite(fix.speed) && fix.speed >= 0) payload.speed = round(fix.speed, 1);
  if (fix.heading !== null && Number.isFinite(fix.heading) && fix.heading >= 0 && fix.heading <= 360) {
    payload.heading = round(fix.heading, 0);
  }
  await set(ref(database, `channels/${code}/live`), payload);
};

export const stopSharingLocation = (code: string): Promise<void> => remove(ref(database, `channels/${code}/live`));

// A tracker that is used stays alive: each Start pushes the expiry out again.
// Best effort. If it fails (for example, the tracker already expired), sharing still works.
export const renewTracker = async (code: string): Promise<void> => {
  const expiresAt = Date.now() + CHANNEL_LIFETIME_DAYS * 24 * 60 * 60 * 1000;
  await set(ref(database, `channels/${code}/meta/expiresAt`), expiresAt).catch(() => undefined);
};
