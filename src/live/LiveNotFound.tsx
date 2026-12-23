import { useNavigate } from 'react-router-dom';
import { LiveShell, Wordmark } from './LiveShell';

// Shown for any address that matches no route, instead of a blank screen.
const LiveNotFound = () => {
  const navigate = useNavigate();

  return (
    <LiveShell>
      <div className="ls-wrap">
        <header className="ls-top">
          <Wordmark />
        </header>
        <div className="ls-center">
          <div className="ls-glass ls-card">
            <p className="ls-eyebrow">Not found</p>
            <h1 className="ls-h2">That page doesn't exist</h1>
            <p className="ls-small">Check the address, or start again from home.</p>
            <button type="button" className="ls-btn ls-btn-ghost" onClick={() => navigate('/')}>
              Go home
            </button>
          </div>
        </div>
      </div>
    </LiveShell>
  );
};

export default LiveNotFound;
