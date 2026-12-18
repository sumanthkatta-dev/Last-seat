import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radio, MapPinned, ArrowRight, Navigation } from 'lucide-react';

const LiveHome = () => {
  const navigate = useNavigate();
  const [code, setCode] = useState('');

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean) navigate(`/live/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center px-6 py-12">
      <div className="w-full max-w-md flex-1 flex flex-col justify-center">
        <div className="flex items-center gap-3 mb-10">
          <div className="p-3 rounded-2xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
            <Navigation className="w-7 h-7 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Last Seat</h1>
            <p className="text-sm text-slate-400">Live vehicle tracking, shared by code</p>
          </div>
        </div>

        <h2 className="text-4xl font-extrabold leading-tight mb-3">
          Know where it is.
          <br />
          <span className="text-emerald-400">Stop calling to ask.</span>
        </h2>
        <p className="text-slate-400 mb-10">
          Share a car, bus or van live. Anyone with the code sees it on the map and gets an alert when it is close.
        </p>

        <form onSubmit={handleJoin} className="mb-4">
          <label htmlFor="code" className="block text-sm font-medium text-slate-300 mb-2">
            Have a code? Track a vehicle
          </label>
          <div className="flex gap-2">
            <input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. K7M2QX"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={12}
              className="flex-1 rounded-xl bg-slate-900 ring-1 ring-slate-700 focus:ring-2 focus:ring-emerald-400 outline-none px-4 py-3 tracking-widest uppercase placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={!code.trim()}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:hover:bg-emerald-500 text-slate-950 font-semibold px-5 flex items-center gap-2 transition"
            >
              <MapPinned className="w-5 h-5" />
              Track
            </button>
          </div>
        </form>

        <div className="flex items-center gap-3 my-6 text-slate-600 text-xs uppercase tracking-widest">
          <div className="h-px flex-1 bg-slate-800" />
          or
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <button
          onClick={() => navigate('/live/new')}
          className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 ring-1 ring-slate-700 px-5 py-4 flex items-center justify-between transition text-left"
        >
          <span className="flex items-center gap-3">
            <Radio className="w-5 h-5 text-emerald-400" />
            <span>
              <span className="block font-semibold">Share my vehicle</span>
              <span className="block text-sm text-slate-400">Create a tracker and get a code</span>
            </span>
          </span>
          <ArrowRight className="w-5 h-5 text-slate-500" />
        </button>
      </div>
    </div>
  );
};

export default LiveHome;
