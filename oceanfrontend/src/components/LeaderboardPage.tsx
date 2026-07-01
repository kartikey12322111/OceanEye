import React, { useEffect, useState } from 'react';
import { Page, type User, type LeaderboardEntry } from '../types';
import { api } from '../utils/api';

interface LeaderboardPageProps {
  onNavigate: (page: Page) => void;
  user: User | null;
}

const RANK_STYLES: Record<number, { ring: string; badge: string; label: string }> = {
  1: { ring: 'border-yellow-400/60', badge: 'bg-yellow-400/20 text-yellow-300', label: '🥇' },
  2: { ring: 'border-slate-300/50', badge: 'bg-slate-300/20 text-slate-200', label: '🥈' },
  3: { ring: 'border-amber-600/50', badge: 'bg-amber-600/20 text-amber-400', label: '🥉' },
};

export const LeaderboardPage: React.FC<LeaderboardPageProps> = ({ onNavigate, user }) => {
  const [period, setPeriod] = useState<'all' | 'month'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [totalContributors, setTotalContributors] = useState(0);
  const [rules, setRules] = useState<{ base: number; verified: number; resolved: number }>({ base: 10, verified: 15, resolved: 15 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.getLeaderboard(period, 50)
      .then(res => {
        if (cancelled) return;
        setEntries(res.data || []);
        setTotalContributors(res.totalContributors || 0);
        if (res.pointsRules) setRules(res.pointsRules);
      })
      .catch(err => { if (!cancelled) setError(err.message || 'Failed to load leaderboard'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period]);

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
            <button onClick={() => onNavigate(Page.MAP)} className="text-sm bg-slate-700 hover:bg-slate-600 text-white font-semibold px-4 py-2 rounded-lg transition-colors">Map</button>
            <button onClick={() => onNavigate(Page.HOME)} className="text-sm bg-blue-600 hover:bg-blue-500 text-white font-semibold px-4 py-2 rounded-lg transition-colors">Home</button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-12">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">🏆 Contributor Leaderboard</h1>
            <p className="text-slate-400">Recognising the people keeping our oceans safe. Points come from reports — and the impact they have.</p>
          </div>

          {/* Period toggle */}
          <div className="flex justify-center mb-6">
            <div className="inline-flex bg-slate-800/70 border border-slate-700 rounded-lg p-1">
              {(['all', 'month'] as const).map(p => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    period === p ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-700/50'
                  }`}
                >
                  {p === 'all' ? 'All Time' : 'This Month'}
                </button>
              ))}
            </div>
          </div>

          {/* Points rules */}
          <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-4 mb-8 text-sm flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <span className="text-slate-400 font-medium">How points work:</span>
            <span className="flex items-center gap-1.5"><span className="text-blue-400 font-bold">+{rules.base}</span> report filed</span>
            <span className="flex items-center gap-1.5"><span className="text-green-400 font-bold">+{rules.verified}</span> verified by authorities</span>
            <span className="flex items-center gap-1.5"><span className="text-cyan-400 font-bold">+{rules.resolved}</span> resolved</span>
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
          ) : entries.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <p className="text-lg">No contributions {period === 'month' ? 'this month' : 'yet'}.</p>
              <p className="text-sm mt-1">Be the first — report a hazard to get on the board.</p>
              <button onClick={() => onNavigate(Page.MAP)} className="mt-4 px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg">Report a Hazard</button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {entries.map(entry => {
                  const isMe = user && entry.userId === user.id;
                  const top = RANK_STYLES[entry.rank];
                  return (
                    <div
                      key={entry.userId}
                      className={`flex items-center gap-4 rounded-xl border p-4 transition-colors ${
                        isMe ? 'bg-blue-600/15 border-blue-500/50' : 'bg-slate-800/50 border-slate-700'
                      } ${top ? top.ring : ''}`}
                    >
                      <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold ${top ? top.badge : 'bg-slate-700/60 text-slate-300'}`}>
                        {top ? top.label : entry.rank}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-white truncate">
                          {entry.name}
                          {isMe && <span className="ml-2 text-xs bg-blue-500/30 text-blue-200 px-2 py-0.5 rounded-full">You</span>}
                        </p>
                        <p className="text-xs text-slate-400">
                          {entry.reports} report{entry.reports === 1 ? '' : 's'} · {entry.acknowledged} acknowledged by authorities
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-xl font-bold text-blue-300">{entry.points}</p>
                        <p className="text-xs text-slate-500">points</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-center text-xs text-slate-500 mt-6">
                {totalContributors} contributor{totalContributors === 1 ? '' : 's'} {period === 'month' ? 'this month' : 'all time'}
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
