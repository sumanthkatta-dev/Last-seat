import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Tooltip, useMapEvents, useMap } from 'react-leaflet';
import { createChannel, rememberChannel, CHANNEL_LIFETIME_DAYS, type CreatedChannel, type LatLng } from './channelApi';
import { formatCode } from './codes';
import { LiveShell, Wordmark } from './LiveShell';

const DEFAULT_CENTER: [number, number] = [17.385, 78.4867];
const NAME_MAX = 60;
const START_COLOR = '#0f6b5b';
const END_COLOR = '#e4491b';

type Picking = 'start' | 'destination';

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

const ClickToPick = ({ onPick }: { onPick: (p: LatLng) => void }) => {
  useMapEvents({
    click(e) {
      onPick({ lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) });
    }
  });
  return null;
};

const FlyTo = ({ point }: { point: LatLng | null }) => {
  const map = useMap();
  useEffect(() => {
    if (point) map.setView([point.lat, point.lng], Math.max(map.getZoom(), 15));
  }, [point, map]);
  return null;
};

const CopyField = ({ label, value, hint, link, key_ }: { label: string; value: string; hint: string; link?: boolean; key_?: boolean }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the value is still on screen to copy by hand */
    }
  };
  return (
    <div className={`ls-field ${key_ ? 'ls-field-key' : ''}`}>
      <div className="ls-field-head">
        <span className="ls-eyebrow">{label}</span>
        <button type="button" className="ls-btn ls-btn-ghost ls-btn-small" onClick={copy} aria-live="polite">
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className={`ls-value ${link ? 'ls-value-link' : 'ls-mono'}`}>{value}</div>
      <p className="ls-small">{hint}</p>
    </div>
  );
};

const LiveCreate = () => {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [start, setStart] = useState<LatLng | null>(null);
  const [destination, setDestination] = useState<LatLng | null>(null);
  const [sameAsStart, setSameAsStart] = useState(false);
  const [picking, setPicking] = useState<Picking>('start');
  const [flyTarget, setFlyTarget] = useState<LatLng | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<CreatedChannel | null>(null);

  const effectiveDestination = sameAsStart ? start : destination;
  const canCreate = name.trim().length > 0 && !!start && !!effectiveDestination && !saving;

  const handlePick = (p: LatLng) => {
    if (picking === 'start') {
      setStart(p);
      if (!sameAsStart && !destination) setPicking('destination');
    } else {
      setDestination(p);
    }
  };

  const useMyLocation = () => {
    setError('');
    if (!navigator.geolocation) {
      setError('This browser cannot share your location. Tap the map instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: round6(pos.coords.latitude), lng: round6(pos.coords.longitude) };
        setStart(p);
        setFlyTarget(p);
      },
      () => setError('Could not read your location. Allow location access, or tap the map instead.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCreate || !start || !effectiveDestination) return;
    setSaving(true);
    setError('');
    try {
      const result = await createChannel({ name, start, destination: effectiveDestination, sameAsStart });
      rememberChannel(result);
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    const link = `${window.location.origin}/live/${created.shareCode}`;
    return (
      <LiveShell>
        <div className="ls-wrap">
          <header className="ls-top">
            <Wordmark />
          </header>
          <div className="ls-center">
            <div className="ls-glass ls-card">
              <div>
                <p className="ls-eyebrow">Tracker ready</p>
                <h1 className="ls-h2">{created.name}</h1>
                <p className="ls-small">Stays active for {CHANNEL_LIFETIME_DAYS} days after each use.</p>
              </div>

              <CopyField label="Share code" value={formatCode(created.shareCode)} hint="For anyone who should watch. They can only view." />
              <CopyField label="Share link" value={link} link hint="Opens the live map straight away." />
              <CopyField
                label="Driver key"
                value={created.driverKey}
                key_
                hint="For the person in the vehicle only. It lets them start and stop sharing. Never post it."
              />

              <button className="ls-btn ls-btn-primary ls-btn-block" onClick={() => navigate(`/live/${created.shareCode}/drive`)}>
                Start sharing now
              </button>
              <button className="ls-btn ls-btn-ghost ls-btn-block" onClick={() => navigate(`/live/${created.shareCode}`)}>
                Open the viewer
              </button>
              <button className="ls-link" onClick={() => navigate('/')}>
                Back to home
              </button>
            </div>
          </div>
        </div>
      </LiveShell>
    );
  }

  return (
    <LiveShell>
      <div className="ls-wrap">
        <header className="ls-top">
          <button type="button" className="ls-link" onClick={() => navigate('/')}>
            ← Back
          </button>
          <Wordmark />
        </header>

        <form onSubmit={handleSubmit} className="ls-create-grid">
          <section className="ls-glass ls-panel">
            <div>
              <h1 className="ls-h2">Share a vehicle</h1>
              <p className="ls-small">Name it, then tap the map for where it starts and where it should arrive.</p>
            </div>

            <div>
              <label htmlFor="vname" className="ls-label">
                Vehicle name
              </label>
              <input
                id="vname"
                className="ls-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={NAME_MAX}
                placeholder="Driving school car"
                autoComplete="off"
              />
            </div>

            <div>
              <span className="ls-label">Tap the map to set</span>
              <div className="ls-seg" role="group" aria-label="Which point to set">
                <button type="button" aria-pressed={picking === 'start'} onClick={() => setPicking('start')}>
                  <strong>
                    <i className="ls-dot ls-dot-start" /> Start
                  </strong>
                  <span>{start ? `${start.lat.toFixed(4)}, ${start.lng.toFixed(4)}` : 'Not set'}</span>
                </button>
                <button
                  type="button"
                  disabled={sameAsStart}
                  aria-pressed={picking === 'destination' && !sameAsStart}
                  onClick={() => setPicking('destination')}
                >
                  <strong>
                    <i className="ls-dot ls-dot-end" /> Destination
                  </strong>
                  <span>
                    {sameAsStart ? 'Same as start' : destination ? `${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)}` : 'Not set'}
                  </span>
                </button>
              </div>
            </div>

            <label className="ls-check">
              <input
                type="checkbox"
                checked={sameAsStart}
                onChange={(e) => {
                  setSameAsStart(e.target.checked);
                  if (e.target.checked) setPicking('start');
                }}
              />
              <span>It comes back to the start (round trips, like a driving school)</span>
            </label>

            <button type="button" className="ls-btn ls-btn-ghost" onClick={useMyLocation}>
              Use my current location as the start
            </button>

            {error && (
              <p role="alert" className="ls-alert">
                {error}
              </p>
            )}

            <button type="submit" className="ls-btn ls-btn-primary ls-btn-block" disabled={!canCreate}>
              {saving ? 'Creating…' : 'Create tracker'}
            </button>
          </section>

          <section className="ls-glass ls-map" aria-label="Map: tap to place a point">
            <MapContainer center={start ? [start.lat, start.lng] : DEFAULT_CENTER} zoom={13} scrollWheelZoom>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" maxZoom={19} />
              <ClickToPick onPick={handlePick} />
              <FlyTo point={flyTarget} />
              {start && (
                <CircleMarker center={[start.lat, start.lng]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: START_COLOR, fillOpacity: 1 }}>
                  <Tooltip permanent direction="top" className="ls-tip">
                    Start
                  </Tooltip>
                </CircleMarker>
              )}
              {!sameAsStart && destination && (
                <CircleMarker center={[destination.lat, destination.lng]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: END_COLOR, fillOpacity: 1 }}>
                  <Tooltip permanent direction="top" className="ls-tip">
                    Destination
                  </Tooltip>
                </CircleMarker>
              )}
            </MapContainer>
          </section>
        </form>
      </div>
    </LiveShell>
  );
};

export default LiveCreate;
