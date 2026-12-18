import { useEffect, type ReactNode } from 'react';
import './live.css';

// Page frame for every /live screen: warm background, grain, and a type scale
// that grows on large monitors. Reverts the scale when you leave /live.
export const LiveShell = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    document.documentElement.classList.add('ls-active');
    return () => document.documentElement.classList.remove('ls-active');
  }, []);

  return (
    <div className="ls">
      <div className="ls-bg" aria-hidden="true">
        <i />
        <b />
      </div>
      <div className="ls-content">{children}</div>
    </div>
  );
};

export const Wordmark = () => <span className="ls-mark">Last Seat</span>;
