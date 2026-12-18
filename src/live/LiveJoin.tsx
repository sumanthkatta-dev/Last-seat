import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

// Placeholder: the live viewer map is built after the create flow.
const LiveJoin = () => {
  const navigate = useNavigate();
  const { code } = useParams();
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-6 py-10">
      <div className="max-w-md mx-auto">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 text-slate-400 hover:text-slate-200 mb-8">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <p className="text-sm text-slate-400 mb-1">Tracking code</p>
        <h1 className="text-3xl font-bold tracking-widest mb-4">{code}</h1>
        <p className="text-slate-400">Coming next: live map, status and ETA for this code.</p>
      </div>
    </div>
  );
};

export default LiveJoin;
