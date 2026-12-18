import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { normalizeCode } from './codes';
import { LiveShell, Wordmark } from './LiveShell';

// Decorative only: a route with a dot moving along it.
const RouteArt = () => (
  <svg viewBox="0 0 520 540" role="presentation" focusable="false">
    <path
      id="ls-route"
      className="ls-route-line"
      d="M70 470 C 170 470, 120 330, 240 318 S 400 300, 362 190 S 310 84, 446 66"
      fill="none"
      strokeWidth="6"
      strokeLinecap="round"
      strokeDasharray="2 14"
    />
    <circle className="ls-route-start" cx="70" cy="470" r="11" />
    <circle className="ls-route-end" cx="446" cy="66" r="15" strokeWidth="5" />
    <circle className="ls-route-ring" r="26">
      <animateMotion dur="9s" repeatCount="indefinite" rotate="auto">
        <mpath href="#ls-route" />
      </animateMotion>
    </circle>
    <circle className="ls-route-car" r="11">
      <animateMotion dur="9s" repeatCount="indefinite" rotate="auto">
        <mpath href="#ls-route" />
      </animateMotion>
    </circle>
  </svg>
);

const LiveHome = () => {
  const navigate = useNavigate();
  const [code, setCode] = useState('');

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeCode(code);
    if (clean) navigate(`/live/${clean}`);
  };

  return (
    <LiveShell>
      <div className="ls-wrap">
        <header className="ls-top">
          <Wordmark />
        </header>

        <main className="ls-home-grid">
          <section className="ls-home-copy">
            <p className="ls-eyebrow">Live vehicle sharing</p>
            <h1 className="ls-title">
              Where is it
              <br />
              right now?
            </h1>
            <p className="ls-lede">
              Share a car, van or bus with a short code. Anyone with the code watches it move, so nobody has to
              call and ask.
            </p>

            <form onSubmit={handleJoin} className="ls-glass ls-codebox">
              <label htmlFor="code" className="ls-label">
                Have a code?
              </label>
              <div className="ls-row">
                <input
                  id="code"
                  className="ls-input ls-input-code ls-mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter it here"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={12}
                />
                <button type="submit" className="ls-btn ls-btn-primary" disabled={!code.trim()}>
                  Track
                </button>
              </div>
            </form>

            <div className="ls-or">or</div>

            <div>
              <button className="ls-btn ls-btn-ghost" onClick={() => navigate('/live/new')}>
                Share a vehicle
              </button>
            </div>
          </section>

          <aside className="ls-glass ls-art" aria-hidden="true">
            <RouteArt />
          </aside>
        </main>
      </div>
    </LiveShell>
  );
};

export default LiveHome;
