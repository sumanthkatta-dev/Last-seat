import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { onValue, ref } from 'firebase/database';
import { database } from '../config/firebase';
import { claimDriver, forgetClaim, isPermissionDenied, pushLocation, renewTracker, stopSharingLocation, wasClaimedHere } from './driverApi';
import { formatCode, isValidDriverKey, normalizeCode } from './codes';
import { fmtAgo, fmtDistance, fmtSpeed, haversine } from './geo';
import { ensureUser } from './liveAuth';
import { LiveShell, Wordmark } from './LiveShell';
import { useCodeParam } from './useCodeParam';
import type { ChannelMeta } from './useLiveChannel';
import { useWakeLock } from './useWakeLock';

// Wall-clock helper (kept outside components so event handlers can read the time).
const nowMs = (): number => Date.now();

const WRITE_EVERY_MS = 4000; // one write at most this often
const HEARTBEAT_MS = 6000; // re-send while parked so viewers still see "live"
const FIX_FRESH_MS = 60_000; // only re-send a position that is this fresh
const GPS_STALE_MS = 20_000; // warn the driver after this long without a fix

type Fix = { lat: number; lng: number; accuracy: number; speed: number | null; ts: number };

export const Broadcaster = ({ code, meta, onLostAccess }: { code: string; meta: ChannelMeta; onLostAccess: () => void }) => {
  const wake = useWakeLock();
  const [sharing, setSharing] = useState(false);
  const [now, setNow] = useState(() => nowMs());
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [error, setError] = useState('');
  const watchId = useRef<number | null>(null);
  const lastWrite = useRef(0);
  const lastPos = useRef<GeolocationPosition | null>(null);
  const failures = useRef(0);

  const send = (pos: GeolocationPosition) => {
    lastWrite.current = nowMs();
    pushLocation(code, {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      speed: pos.coords.speed,
      heading: pos.coords.heading
    })
      .then(() => {
        failures.current = 0;
        setLastSent(nowMs());
        setError('');
      })
      .catch((err: unknown) => {
        failures.current += 1;
        if (isPermissionDenied(err)) {
          // Key was removed, or the tracker expired.
          setError('The server refused this location. Your access may have been removed, or the tracker expired.');
          if (failures.current >= 2) {
            stop(false);
            onLostAccess();
          }
        } else {
          setError('Could not reach the server. Retrying…');
        }
      });
  };

  const handlePosition = (pos: GeolocationPosition) => {
    lastPos.current = pos;
    setFix({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, speed: pos.coords.speed, ts: pos.timestamp });
    if (nowMs() - lastWrite.current >= WRITE_EVERY_MS) send(pos);
  };

  const handleGeoError = (e: GeolocationPositionError) => {
    if (e.code === e.PERMISSION_DENIED) {
      setError('Location is blocked. Tap the lock icon next to the address, allow Location, then press Start again.');
      stop(false);
    } else {
      setError('Waiting for a GPS signal. Move the phone near a window or outdoors.');
    }
  };

  const start = async () => {
    if (!navigator.geolocation) {
      setError('This browser cannot read GPS.');
      return;
    }
    setError('');
    void renewTracker(code);
    await wake.request();
    watchId.current = navigator.geolocation.watchPosition(handlePosition, handleGeoError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20_000
    });
    lastWrite.current = 0;
    setSharing(true);
  };

  function stop(clearRemote: boolean) {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    lastPos.current = null;
    setSharing(false);
    setFix(null);
    setLastSent(null);
    void wake.release();
    if (clearRemote) stopSharingLocation(code).catch(() => undefined);
  }

  // While sharing: refresh the clock, and keep sending while parked.
  useEffect(() => {
    if (!sharing) return;
    const id = setInterval(() => {
      setNow(nowMs());
      const pos = lastPos.current;
      if (pos && nowMs() - lastWrite.current >= HEARTBEAT_MS && nowMs() - pos.timestamp < FIX_FRESH_MS) {
        send(pos);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [sharing]);

  // Leaving the page stops sharing.
  useEffect(
    () => () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        stopSharingLocation(code).catch(() => undefined);
      }
    },
    [code]
  );

  const gpsAge = fix ? now - fix.ts : null;
  const gpsStale = sharing && (gpsAge === null ? false : gpsAge > GPS_STALE_MS);
  const distToDest = fix ? haversine(fix, meta.destination) : null;

  return (
    <div className="ls-card ls-glass">
      <div>
        <p className="ls-eyebrow">Driver</p>
        <h1 className="ls-h2">{meta.name}</h1>
      </div>

      <button
        type="button"
        className={`ls-share ${sharing ? 'ls-share-on' : ''}`}
        onClick={() => (sharing ? stop(true) : void start())}
        aria-pressed={sharing}
      >
        <span className="ls-share-dot" aria-hidden="true" />
        {sharing ? 'Stop sharing' : 'Start sharing'}
      </button>

      <p className="ls-small ls-center-text">
        {sharing ? 'Everyone with the share code can see where you are.' : 'Nobody can see your location until you press Start.'}
      </p>

      {sharing && (
        <dl className="ls-metrics">
          <div>
            <dt>Last sent</dt>
            <dd>{lastSent ? fmtAgo(now - lastSent) : 'Waiting…'}</dd>
          </div>
          <div>
            <dt>GPS accuracy</dt>
            <dd>{fix ? `±${Math.round(fix.accuracy)} m` : '–'}</dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd>{fix && fix.speed !== null && fix.speed >= 0 ? fmtSpeed(fix.speed) : '–'}</dd>
          </div>
          <div>
            <dt>To destination</dt>
            <dd>{distToDest !== null ? fmtDistance(distToDest) : '–'}</dd>
          </div>
        </dl>
      )}

      {gpsStale && (
        <p role="alert" className="ls-alert">
          GPS has stopped updating. Keep this screen on and Chrome open in front.
        </p>
      )}
      {sharing && !wake.supported && (
        <p className="ls-alert">This browser cannot keep the screen awake. Turn off screen lock while driving.</p>
      )}
      {sharing && wake.supported && !wake.active && (
        <p className="ls-alert">The screen may lock. Keep Chrome open and the screen on, or sharing can pause.</p>
      )}
      {error && (
        <p role="alert" className="ls-alert">
          {error}
        </p>
      )}

      <p className="ls-fine">
        Keep this page open in Chrome with the screen on, ideally with the phone charging. Closing the page or locking the
        screen can pause sharing.
      </p>
    </div>
  );
};

export const KeyForm = ({ code, onClaimed }: { code: string; onClaimed: () => void }) => {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const key = normalizeCode(value);
    if (!isValidDriverKey(key)) {
      setError('The driver key has 12 letters and numbers.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await claimDriver(code, key);
      onClaimed();
    } catch (err) {
      setError(isPermissionDenied(err) ? 'That key is not right for this tracker.' : 'Could not check the key. Check your connection.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="ls-glass ls-card">
      <div>
        <p className="ls-eyebrow">Driver</p>
        <h1 className="ls-h2">Enter the driver key</h1>
        <p className="ls-small">You get it from the person who created this tracker.</p>
      </div>
      <input
        className="ls-input ls-input-code ls-mono"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Driver key"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={16}
        aria-label="Driver key"
      />
      {error && (
        <p role="alert" className="ls-alert">
          {error}
        </p>
      )}
      <button type="submit" className="ls-btn ls-btn-primary ls-btn-block" disabled={busy || !value.trim()}>
        {busy ? 'Checking…' : 'Continue'}
      </button>
    </form>
  );
};

const LiveDrive = () => {
  const navigate = useNavigate();
  const { code, valid } = useCodeParam();
  const [uid, setUid] = useState<string | null>(null);
  const [meta, setMeta] = useState<ChannelMeta | null | undefined>(undefined); // undefined = loading, null = not found
  const [claimed, setClaimed] = useState(() => wasClaimedHere(code));

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    ensureUser()
      .then((u) => alive && setUid(u.uid))
      .catch(() => alive && setMeta(null));
    const off = onValue(
      ref(database, `channels/${code}/meta`),
      (snap) => setMeta(snap.val() as ChannelMeta | null),
      () => setMeta(null)
    );
    return () => {
      alive = false;
      off();
    };
  }, [code, valid]);

  const isOwner = !!uid && !!meta && meta.ownerUid === uid;
  const authorised = isOwner || claimed;

  return (
    <LiveShell>
      <div className="ls-wrap">
        <header className="ls-top">
          <button type="button" className="ls-link" onClick={() => navigate(valid ? `/live/${code}` : '/')}>
            ← {valid ? 'Viewer' : 'Back'}
          </button>
          <Wordmark />
        </header>

        <div className="ls-center">
          {!valid || meta === null ? (
            <div className="ls-glass ls-card">
              <p className="ls-eyebrow">Not found</p>
              <h1 className="ls-h2">No tracker with that code</h1>
              <p className="ls-small">Check the code, or ask for a new one. The tracker may have expired.</p>
              <button className="ls-btn ls-btn-ghost" onClick={() => navigate('/')}>
                Back to home
              </button>
            </div>
          ) : meta === undefined || (!uid && !claimed) ? (
            <div className="ls-glass ls-card">
              <p className="ls-eyebrow">One moment</p>
              <h1 className="ls-h2">Opening {formatCode(code)}</h1>
            </div>
          ) : authorised ? (
            <Broadcaster
              code={code}
              meta={meta}
              onLostAccess={() => {
                forgetClaim(code);
                setClaimed(false);
              }}
            />
          ) : (
            <KeyForm code={code} onClaimed={() => setClaimed(true)} />
          )}
        </div>
      </div>
    </LiveShell>
  );
};

export default LiveDrive;
