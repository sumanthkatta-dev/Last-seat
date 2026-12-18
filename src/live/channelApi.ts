import { ref, set, serverTimestamp } from 'firebase/database';
import { database } from '../config/firebase';
import { ensureUser } from './liveAuth';
import { generateCode, SHARE_CODE_LENGTH, DRIVER_KEY_LENGTH } from './codes';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface NewChannelInput {
  name: string;
  start: LatLng;
  destination: LatLng;
  sameAsStart: boolean;
}

export interface CreatedChannel {
  shareCode: string;
  driverKey: string;
  name: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const CHANNEL_LIFETIME_DAYS = 30;
const MAX_ATTEMPTS = 5;

const isPermissionDenied = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && /permission[_ ]denied/i.test(String((err as { message?: string }).message));

// Creates channels/{shareCode}. The database rules refuse to overwrite an
// existing code, so a (very unlikely) collision shows up as permission-denied
// and we simply try a new random code.
export const createChannel = async (input: NewChannelInput): Promise<CreatedChannel> => {
  const user = await ensureUser();
  const name = input.name.trim();
  const driverKey = generateCode(DRIVER_KEY_LENGTH);
  let lastError: unknown = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const shareCode = generateCode(SHARE_CODE_LENGTH);
    try {
      await set(ref(database, `channels/${shareCode}`), {
        meta: {
          name,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          expiresAt: Date.now() + CHANNEL_LIFETIME_DAYS * DAY_MS,
          start: { lat: input.start.lat, lng: input.start.lng },
          destination: { lat: input.destination.lat, lng: input.destination.lng },
          sameAsStart: input.sameAsStart
        },
        secret: { driverKey }
      });
      return { shareCode, driverKey, name };
    } catch (err) {
      lastError = err;
      if (!isPermissionDenied(err)) break;
    }
  }

  throw new Error(
    isPermissionDenied(lastError)
      ? 'The server refused to save this tracker. The new database rules may not be published yet.'
      : 'Could not save the tracker. Check your internet connection and try again.'
  );
};

// Remembers trackers created in this browser (so the owner can find them again).
const MINE_KEY = 'lastseat.live.mine';

export const rememberChannel = (c: CreatedChannel): void => {
  try {
    const list: CreatedChannel[] = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
    localStorage.setItem(MINE_KEY, JSON.stringify([c, ...list].slice(0, 20)));
  } catch {
    /* storage unavailable: not critical */
  }
};
