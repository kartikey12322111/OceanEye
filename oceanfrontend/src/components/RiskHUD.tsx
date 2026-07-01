import React, { useMemo } from 'react';
import type { HazardReport } from '../types';

interface RiskHUDProps {
  userLocation: [number, number] | null;
  hazards: HazardReport[];
}

export const RiskHUD: React.FC<RiskHUDProps> = ({ userLocation, hazards }) => {
  const stats = useMemo(() => {
    if (!userLocation || hazards.length === 0) return null;

    const [uLat, uLng] = userLocation;
    
    // Calculate distance helper
    const getDist = (lat: number, lng: number) => {
      const R = 6371; // km
      const dLat = (lat - uLat) * Math.PI / 180;
      const dLng = (lng - uLng) * Math.PI / 180;
      const a = 
        Math.sin(dLat/2) * Math.sin(dLat/2) +
        Math.cos(uLat * Math.PI / 180) * Math.cos(lat * Math.PI / 180) * 
        Math.sin(dLng/2) * Math.sin(dLng/2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    };

    let minDist = Infinity;
    let nearestType = '';
    let localRiskScore = 0;
    
    hazards.forEach(h => {
      const d = getDist(h.location.lat, h.location.lng);
      if (d < minDist) {
        minDist = d;
        nearestType = h.type;
      }
      
      // Radius of 50km for local risk
      if (d < 50) {
        localRiskScore += (h.severity * (1 - d/50));
      }
    });

    return {
      nearestDist: minDist.toFixed(1),
      nearestType,
      riskScore: Math.min(10, localRiskScore / 2).toFixed(1),
      count50km: hazards.filter(h => getDist(h.location.lat, h.location.lng) < 50).length
    };
  }, [userLocation, hazards]);

  if (!stats) return null;

  const riskColor = parseFloat(stats.riskScore) > 7 ? 'text-red-400' : 
                   parseFloat(stats.riskScore) > 4 ? 'text-orange-400' : 'text-green-400';

  const riskBg = parseFloat(stats.riskScore) > 7 ? 'bg-red-500/10' : 
                parseFloat(stats.riskScore) > 4 ? 'bg-orange-500/10' : 'bg-green-500/10';

  return (
    <div className="absolute top-24 right-6 z-[1700] w-64 bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl overflow-hidden animate-slide-in-right pointer-events-none lg:pointer-events-auto">
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Local Risk HUD</span>
          <div className="flex items-center gap-1.5">
             <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
             </span>
             <span className="text-[10px] text-cyan-400 font-mono">LIVE</span>
          </div>
        </div>

        <div className={`p-4 rounded-xl border border-white/5 transition-colors ${riskBg}`}>
          <div className="flex items-end justify-between mb-1">
            <span className="text-sm font-medium text-slate-300">Hazard Index</span>
            <span className={`text-2xl font-black ${riskColor}`}>{stats.riskScore}</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div 
              className={`h-full transition-all duration-1000 ${riskColor.replace('text', 'bg')}`} 
              style={{ width: `${parseFloat(stats.riskScore) * 10}%` }}
            ></div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-800/40 p-3 rounded-lg border border-white/5">
            <p className="text-[9px] text-slate-500 uppercase font-bold mb-1">Nearest</p>
            <p className="text-xs text-white font-semibold truncate" title={stats.nearestType}>{stats.nearestType}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">{stats.nearestDist}km</p>
          </div>
          <div className="bg-slate-800/40 p-3 rounded-lg border border-white/5">
            <p className="text-[9px] text-slate-500 uppercase font-bold mb-1">Alerts (50km)</p>
            <p className="text-lg font-bold text-white">{stats.count50km}</p>
          </div>
        </div>
        
        <div className="pt-1">
            <p className="text-[9px] text-slate-600 italic">Metrics synthesized from community reports.</p>
        </div>
      </div>
    </div>
  );
};
