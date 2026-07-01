import React, { useEffect, useState } from 'react';
import { Page, type User, type ActivityEvent } from '../types';
import { api } from '../utils/api';

interface ActivityPageProps {
  onNavigate: (page: Page) => void;
  user: User | null;
}

const STATUS_STYLES: Record<string, string> = {
  Open: 'bg-orange-500/20 text-orange-300',
  Investigating: 'bg-blue-500/20 text-blue-300',
  Verified: 'bg-green-500/20 text-green-300',
  Resolved: 'bg-slate-500/30 text-slate-300',
};

const TYPE_COLORS: Record<string, string> = {
  'Oil Spill': '#ef4444',
  Debris: '#f97316',
  Pollution: '#06b6d4',
  Other: '#8b5cf6',
};

const relativeTime = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
};

export const ActivityPage: React.FC<ActivityPageProps> = ({ onNavigate }) => {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api.getRecentActivity(40)
      .then(res => setEvents(res.data || []))
      .catch(err => setError(err.message || 'Failed to load activity'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-300">
      <header className="bg-slate-800/50 border-b border-slate-700 p-6">
        <div className="container mx-auto flex justify-between items-center">
          <div className="flex items-center space-x-2 cursor-pointer" onClick={() => onNavigate(Page.HOME)}>
            <svg className="w-8 h-8 text-blue-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zM12 4c-2.31 0-4.43.9-6 2.37L12 13.5l6-7.13C16.43 4.9 14.31 4 12 4z" />
            </svg>
            <span className="text-xl font-bold text-white">OceanGuard</span>
          </div>
          <div className="flex items-center space-x-3">
            <button onClick={load} className="text-sm bg-slate-700 hover:bg-slate-600 text-white font-semibold px-4 py-2 rounded-lg transition-colors">Refresh</button>
            <button onClick={() => onNavigate(Page.MAP)} className="text-sm bg-blue-600 hover:bg-blue-500 text-white font-semibold px-4 py-2 rounded-lg transition-colors">Map</button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-12">
        <div className="max-w-2xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Recent Activity</h1>
            <p className="text-slate-400">New reports and status updates from across the community.</p>
          </div>

          {loading ? (
            <div className="text-center py-16">
              <svg className="animate-spin h-8 w-8 text-blue-400 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
          ) : error ? (
            <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl p-6 text-center">{error}</div>
          ) : events.length === 0 ? (
            <div className="text-center py-16 text-slate-400">No recent activity yet.</div>
          ) : (
            <ol className="relative border-l border-slate-700 ml-3 space-y-6">
              {events.map((e, i) => (
                <li key={`${e.reportId}-${e.kind}-${i}`} className="ml-6">
                  <span
                    className="absolute -left-[9px] flex items-center justify-center w-4 h-4 rounded-full ring-4 ring-slate-900"
                    style={{ backgroundColor: TYPE_COLORS[e.reportType] || '#94a3b8' }}
                  />
                  <button
                    onClick={() => { window.location.href = `/map?hazard=${e.reportId}`; }}
                    className="w-full text-left bg-slate-800/50 hover:bg-slate-800 border border-slate-700 hover:border-blue-500/40 rounded-lg p-4 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-white">
                        {e.kind === 'reported' ? 'New report' : 'Status update'}: {e.reportType}
                      </span>
                      <span className="text-xs text-slate-500 whitespace-nowrap">{relativeTime(e.at)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
                      <span>Severity {e.severity}/10</span>
                      {e.kind === 'reported' && e.by && <span>· by {e.by}</span>}
                      {e.kind === 'status' && e.status && (
                        <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_STYLES[e.status] || 'bg-slate-600 text-slate-200'}`}>
                          {e.status}
                        </span>
                      )}
                    </div>
                    {e.kind === 'status' && e.note && <p className="mt-1 text-sm text-slate-300 italic">“{e.note}”</p>}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </main>
    </div>
  );
};
