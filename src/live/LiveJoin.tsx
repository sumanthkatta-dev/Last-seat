import { useNavigate } from 'react-router-dom';
import { formatCode } from './codes';
import { LiveShell, Wordmark } from './LiveShell';
import LiveTrack from './LiveTrack';
import { useCodeParam } from './useCodeParam';
import { useLiveChannel, useServerOffset } from './useLiveChannel';

// Viewer page: the live map, status and arrival time for one tracker code.
const LiveJoin = () => {
  const navigate = useNavigate();
  const { code, valid } = useCodeParam();
  const state = useLiveChannel(code, valid);
  const offset = useServerOffset();

  const view = valid ? state : ({ kind: 'invalid' } as const);

  return (
    <LiveShell>
      <div className="ls-wrap">
        <header className="ls-top">
          <button type="button" className="ls-link" onClick={() => navigate('/')}>
            ← Back
          </button>
          <Wordmark />
        </header>

        {view.kind === 'ready' ? (
          <LiveTrack code={code} meta={view.meta} live={view.live} trail={view.trail} speedMps={view.speedMps} offset={offset} />
        ) : (
          <div className="ls-center">
            <div className="ls-glass ls-card">
              {view.kind === 'loading' && (
                <>
                  <p className="ls-eyebrow">One moment</p>
                  <h1 className="ls-h2">Looking for {formatCode(code)}</h1>
                </>
              )}
              {(view.kind === 'invalid' || view.kind === 'missing') && (
                <>
                  <p className="ls-eyebrow">Not found</p>
                  <h1 className="ls-h2">No tracker with that code</h1>
                  <p className="ls-small">
                    {view.kind === 'invalid'
                      ? 'Codes are 8 letters and numbers, like K7M2-QX9P.'
                      : 'Check the code and try again. The tracker may also have expired.'}
                  </p>
                  <button className="ls-btn ls-btn-ghost" onClick={() => navigate('/')}>
                    Try another code
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </LiveShell>
  );
};

export default LiveJoin;
