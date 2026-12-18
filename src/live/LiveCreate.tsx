import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

// Placeholder: the create flow (name, start, destination, codes) is built next.
const LiveCreate = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-6 py-10">
      <div className="max-w-md mx-auto">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 text-slate-400 hover:text-slate-200 mb-8">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <h1 className="text-2xl font-bold mb-2">Share my vehicle</h1>
        <p className="text-slate-400">Coming next: name, start point, destination, and your codes.</p>
      </div>
    </div>
  );
};

export default LiveCreate;
