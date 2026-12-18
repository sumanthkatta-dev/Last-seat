import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../config/firebase';
import type { LatLng } from './channelApi';
import { haversine } from './geo';

export interface ChannelMeta {
  name: string;
  ownerUid: string;
  expiresAt: number;
  start: LatLng;
  destination: LatLng;
  sameAsStart: boolean;
}

export interface LiveFix extends LatLng {
  accuracy?: number;
  speed?: number;
  heading?: number;
  updatedAt: number; // server time, ms
}

export type ChannelState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; meta: ChannelMeta; live: LiveFix | null; trail: LatLng[]; speedMps: number | null };

interface Sample {
  t: number;
  p: LatLng;
}

const WINDOW_MS = 90_000;
const MIN_SPAN_MS = 8_000;
const STANDSTILL_M = 25; // GPS jitter below this is treated as "not moving"
const TRAIL_MAX = 200;

// Speed from the last ~90 s of positions: displacement / time. Plain GPS speed
// is used only until we have enough samples.
const smoothSpeed = (samples: Sample[], gpsSpeed?: number): number | null => {
  if (samples.length >= 2) {
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = last.t - first.t;
    if (dt >= MIN_SPAN_MS) {
      const d = haversine(first.p, last.p);
      return d < STANDSTILL_M ? 0 : d / (dt / 1000);
    }
  }
  return typeof gpsSpeed === 'number' ? gpsSpeed : null;
};

// Subscribes to a tracker's details and its one live position.
export const useLiveChannel = (code: string, enabled: boolean): ChannelState => {
  const [state, setState] = useState<ChannelState>({ kind: 'loading' });

  useEffect(() => {
    if (!enabled) return;
    let meta: ChannelMeta | null = null;
    let live: LiveFix | null = null;
    let trail: LatLng[] = [];
    let samples: Sample[] = [];
    let speedMps: number | null = null;
    let metaLoaded = false;

    const publish = () => {
      if (!metaLoaded) return;
      setState(meta ? { kind: 'ready', meta, live, trail, speedMps } : { kind: 'missing' });
    };

    const offMeta = onValue(
      ref(database, `channels/${code}/meta`),
      (snap) => {
        meta = snap.val() as ChannelMeta | null;
        metaLoaded = true;
        publish();
      },
      // Denied = no such code, or it has expired. Same message for both.
      () => {
        meta = null;
        metaLoaded = true;
        publish();
      }
    );

    const offLive = onValue(
      ref(database, `channels/${code}/live`),
      (snap) => {
        const v = snap.val() as LiveFix | null;
        if (!v || typeof v.lat !== 'number' || typeof v.lng !== 'number' || typeof v.updatedAt !== 'number') {
          live = null;
          trail = [];
          samples = [];
          speedMps = null;
        } else {
          const isNew = !live || live.updatedAt !== v.updatedAt;
          live = v;
          if (isNew) {
            const p = { lat: v.lat, lng: v.lng };
            samples = [...samples, { t: v.updatedAt, p }].filter((s) => v.updatedAt - s.t <= WINDOW_MS);
            const lastPt = trail[trail.length - 1];
            if (!lastPt || haversine(lastPt, p) >= 5) trail = [...trail, p].slice(-TRAIL_MAX);
            speedMps = smoothSpeed(samples, v.speed);
          }
        }
        publish();
      },
      () => {
        live = null;
        publish();
      }
    );

    return () => {
      offMeta();
      offLive();
    };
  }, [code, enabled]);

  return state;
};

// Server clock offset, so "last updated" is right even if this phone's clock is off.
export const useServerOffset = (): number => {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    return onValue(ref(database, '.info/serverTimeOffset'), (snap) => {
      const v = snap.val();
      if (typeof v === 'number') setOffset(v);
    });
  }, []);
  return offset;
};
