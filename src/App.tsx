import { BrowserRouter as Router, Routes, Route, Outlet, Navigate } from 'react-router-dom';
import { BusProvider } from './context';
import Home from './pages/Home';
import PilotDashboard from './pages/PilotDashboard';
import NavigatorTracker from './pages/NavigatorTracker';
import AdminPage from './pages/AdminPage';
import LiveHome from './live/LiveHome';
import LiveCreate from './live/LiveCreate';
import LiveJoin from './live/LiveJoin';
import LiveDrive from './live/LiveDrive';
import LiveNotFound from './live/LiveNotFound';
import './App.css';

// College demo (Route 13). Frozen: tagged as `college-demo-v1`.
// BusProvider wraps only these routes so the demo's Firebase listeners
// don't run on the new /live pages.
const CollegeDemo = () => (
  <BusProvider>
    <Outlet />
  </BusProvider>
);

function App() {
  return (
    <Router>
      <Routes>
        {/* New default: generic live tracker */}
        <Route path="/" element={<LiveHome />} />
        <Route path="/live" element={<Navigate to="/" replace />} />
        <Route path="/live/new" element={<LiveCreate />} />
        <Route path="/live/:code" element={<LiveJoin />} />
        <Route path="/live/:code/drive" element={<LiveDrive />} />

        {/* College bus demo, unchanged */}
        <Route element={<CollegeDemo />}>
          <Route path="/demo" element={<Home />} />
          <Route path="/college" element={<Navigate to="/demo" replace />} />
          <Route path="/pilot" element={<PilotDashboard />} />
          <Route path="/track" element={<NavigatorTracker />} />
          <Route path="/admin" element={<AdminPage />} />
        </Route>

        <Route path="*" element={<LiveNotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
