import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { divIcon } from 'leaflet';
import type { LatLng } from './channelApi';
import { formatCode } from './codes';
import { fmtAgo, fmtDistance, fmtEta, fmtSpeed, haversine } from './geo';
import type { ChannelMeta, LiveFix } from './useLiveChannel';

interface Props {
  code: string;
  meta: ChannelMeta;
  live: LiveFix | null;
  trail: LatLng[];
  speedMps: number | null;
  offset: number;
}

const ARRIVED_M = 150; // within this of the destination counts as arrived
const AWAY_M = 400; // must have been this far away before an arrival alert fires
const LIVE_MS = 45_000; // a position newer than this is "live"
const STALE_MS = 30 * 60_000; // older than this we stop showing the car at all
const MOVING_MPS = 1.5; // about 5 km/h
const ROAD_FACTOR = 1.3; // straight-line distance underestimates road distance
const ALERT_CHOICES = [0, 5, 10, 15];

const carIcon = divIcon({ className: '', html: '<span class="ls-car"></span>', iconSize: [30, 30], iconAnchor: [15, 15] });

const FitAndFollow = ({ base, car, follow, onUserDrag }: { base: LatLng[]; car: LatLng | null; follow: boolean; onUserDrag: () => void }) => {
  const map = useMap();
  const fittedBase = useRef(false);
  const fittedCar = useRef(false);
  useMapEvents({ dragstart: onUserDrag });

  const carLat = car?.lat;
  const carLng = car?.lng;

  useEffect(() => {
    const pts = base.map((p) => [p.lat, p.lng] as [number, number]);
    if (carLat !== undefined && carLng !== undefined) {
      if (!fittedCar.current) {
        fittedCar.current = true;
        fittedBase.current = true;
        map.fitBounds([...pts, [carLat, carLng]], { padding: [56, 56], maxZoom: 16 });
        return;
      }
      if (follow) map.panTo([carLat, carLng], { animate: true });
      return;
    }
    if (!fittedBase.current) {
      fittedBase.current = true;
      map.fitBounds(pts, { padding: [56, 56], maxZoom: 16 });
    }
  }, [map, base, carLat, carLng, follow]);

  return null;
};

const notify = (title: string, body: string) => {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, tag: 'lastseat-live' });
    } catch {
      /* some mobile browsers only allow notifications from a service worker */
    }
  }
  navigator.vibrate?.(200);
};

const LiveTrack = ({ code, meta, live, trail, speedMps, offset }: Props) => {
  const navigate = useNavigate();
  const [now, setNow] = useState(() => Date.now());
  const [follow, setFollow] = useState(true);
  const [alertMins, setAlertMins] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    'Notification' in window ? Notification.permission : 'unsupported'
  );
  const armed = useRef(true);
  const wasAway = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const ageMs = live ? now + offset - live.updatedAt : null;
  const status: 'live' | 'stale' | 'idle' =
    ageMs === null ? 'idle' : ageMs <= LIVE_MS ? 'live' : ageMs <= STALE_MS ? 'stale' : 'idle';

  const car = live && status !== 'idle' ? { lat: live.lat, lng: live.lng } : null;
  const dist = car ? haversine(car, meta.destination) : null;
  const arrived = status === 'live' && dist !== null && dist <= ARRIVED_M;
  const moving = speedMps !== null && speedMps >= MOVING_MPS;
  const etaSec = status === 'live' && !arrived && dist !== null && moving && speedMps ? (dist * ROAD_FACTOR) / speedMps : null;

  // Alerts fire from here. They only work while this page stays open.
  useEffect(() => {
    if (status !== 'live' || alertMins === 0) {
      armed.current = true;
      return;
    }
    if (etaSec !== null) {
      if (etaSec <= alertMins * 60 && armed.current) {
        armed.current = false;
        notify(meta.name, `About ${Math.max(1, Math.round(etaSec / 60))} min away`);
      } else if (etaSec > alertMins * 60 * 1.5) {
        armed.current = true;
      }
    }
    if (dist !== null && dist > AWAY_M) wasAway.current = true;
    if (arrived && wasAway.current) {
      wasAway.current = false;
      notify(meta.name, meta.sameAsStart ? 'Back at the start' : 'Has arrived');
    }
  }, [status, alertMins, etaSec, dist, arrived, meta.name, meta.sameAsStart]);

  const chooseAlert = async (mins: number) => {
    setAlertMins(mins);
    if (mins > 0 && 'Notification' in window && Notification.permission === 'default') {
      setPermission(await Notification.requestPermission());
    }
  };

  let headline = 'Not sharing';
  let sub = 'The driver has not started sharing yet.';
  if (status === 'stale' && ageMs !== null) {
    headline = `Last seen ${fmtAgo(ageMs)}`;
    sub = dist !== null ? `${fmtDistance(dist)} from the destination when last seen.` : '';
  } else if (status === 'live' && dist !== null) {
    if (arrived) {
      headline = meta.sameAsStart ? 'At the start point' : 'Arrived';
      sub = 'The vehicle is at the destination.';
    } else if (etaSec !== null) {
      headline = `About ${fmtEta(etaSec)}`;
      sub = `${fmtDistance(dist)} away${speedMps !== null ? `, moving at ${fmtSpeed(speedMps)}` : ''}`;
    } else if (speedMps !== null) {
      headline = 'Not moving';
      sub = `${fmtDistance(dist)} from the destination.`;
    } else {
      headline = 'Live';
      sub = `${fmtDistance(dist)} from the destination.`;
    }
  }

  const base = meta.sameAsStart ? [meta.destination] : [meta.start, meta.destination];
  const alertHit = alertMins > 0 && etaSec !== null && etaSec <= alertMins * 60;

  return (
    <div className="ls-create-grid ls-track-grid">
      <section className="ls-glass ls-panel" aria-live="polite">
        <div>
          <p className="ls-eyebrow">Tracking</p>
          {/* Plain React text, never raw HTML. */}
          <h1 className="ls-h2">{meta.name}</h1>
          <div className="ls-chips">
            <span className={`ls-chip ls-chip-${status}`}>
              <i /> {status === 'live' ? 'Live' : status === 'stale' ? 'Signal lost' : 'Not sharing'}
            </span>
            <span className="ls-pill ls-mono">{formatCode(code)}</span>
          </div>
        </div>

        <div className="ls-eta">
          <div className="ls-eta-main">{headline}</div>
          {sub && <p className="ls-small">{sub}</p>}
          {etaSec !== null && <p className="ls-fine">Estimate from its current speed. Traffic can change it.</p>}
        </div>

        {alertHit && <p className="ls-alert">It is within your {alertMins} minute alert.</p>}

        <dl className="ls-metrics">
          <div>
            <dt>Distance</dt>
            <dd>{dist !== null ? fmtDistance(dist) : '–'}</dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd>{status === 'live' && speedMps !== null ? fmtSpeed(speedMps) : '–'}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{ageMs !== null && status !== 'idle' ? fmtAgo(ageMs) : '–'}</dd>
          </div>
          <div>
            <dt>GPS accuracy</dt>
            <dd>{live?.accuracy !== undefined && status !== 'idle' ? `±${Math.round(live.accuracy)} m` : '–'}</dd>
          </div>
        </dl>

        <div>
          <span className="ls-label">Alert me when it is within</span>
          <div className="ls-seg ls-seg-4" role="group" aria-label="Alert distance in minutes">
            {ALERT_CHOICES.map((m) => (
              <button key={m} type="button" aria-pressed={alertMins === m} onClick={() => void chooseAlert(m)}>
                <strong>{m === 0 ? 'Off' : `${m} min`}</strong>
              </button>
            ))}
          </div>
          <p className="ls-fine">
            {permission === 'denied'
              ? 'Notifications are blocked in this browser. You will still see the message here.'
              : permission === 'unsupported'
                ? 'This browser cannot send notifications. You will still see the message here.'
                : 'Works while this page stays open.'}
          </p>
        </div>

        <label className="ls-check">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          <span>Keep the vehicle in view</span>
        </label>

        <button type="button" className="ls-link" onClick={() => navigate(`/live/${code}/drive`)}>
          I am the driver →
        </button>
      </section>

      <section className="ls-glass ls-map" aria-label="Live map">
        <MapContainer center={[meta.destination.lat, meta.destination.lng]} zoom={14} scrollWheelZoom>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" maxZoom={19} />
          <FitAndFollow base={base} car={car} follow={follow} onUserDrag={() => setFollow(false)} />

          {!meta.sameAsStart && (
            <CircleMarker center={[meta.start.lat, meta.start.lng]} radius={9} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#0f6b5b', fillOpacity: 1 }}>
              <Tooltip direction="top" className="ls-tip">
                Start
              </Tooltip>
            </CircleMarker>
          )}
          <CircleMarker center={[meta.destination.lat, meta.destination.lng]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#e4491b', fillOpacity: 1 }}>
            <Tooltip direction="top" className="ls-tip" permanent>
              {meta.sameAsStart ? 'Start and finish' : 'Destination'}
            </Tooltip>
          </CircleMarker>

          {status !== 'idle' && trail.length > 1 && <Polyline positions={trail.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: '#e4491b', weight: 4, opacity: 0.55 }} />}
          {car && <Marker position={[car.lat, car.lng]} icon={carIcon} />}
        </MapContainer>
      </section>
    </div>
  );
};

export default LiveTrack;
