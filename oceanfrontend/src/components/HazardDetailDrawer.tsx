import React, { useState } from 'react';
import { HazardType, type HazardReport } from '../types';
import { OceanWeatherWidget } from './OceanWeatherWidget';
import { formatCoords } from '../utils/formatters';

const HAZARD_COLORS: { [key in HazardType]: string } = {
  [HazardType.OIL_SPILL]: '#ef4444', 
  [HazardType.DEBRIS]: '#f97316', 
  [HazardType.POLLUTION]: '#06b6d4',
  [HazardType.OTHER]: '#8b5cf6',
};

const severityColor = (sev: number) => {
  if (sev < 4) return '#22c55e';
  if (sev < 7) return '#eab308';
  if (sev < 9) return '#f97316';
  return '#ef4444';
};

const severityLabel = (sev: number) => {
  if (sev < 4) return 'Low';
  if (sev < 7) return 'Medium';
  if (sev < 9) return 'High';
  return 'Critical';
};

export interface HazardDetailDrawerProps {
  report: HazardReport | null;
  onClose: () => void;
  showWeather: boolean;
  canBookmark: boolean;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onVerify?: (id: string) => void;
  onFlag?: (id: string) => void;
}

export const HazardDetailDrawer: React.FC<HazardDetailDrawerProps> = ({ 
  report, onClose, showWeather, canBookmark, isBookmarked, onToggleBookmark, onVerify, onFlag
}) => {
  const [shareLabel, setShareLabel] = useState<string | null>(null);

  if (!report) return null;

  // Construct full image URL if it's a relative path
  const imageSrc = report.imageUrl && !report.imageUrl.startsWith('http') && report.imageUrl.startsWith('/uploads')
    ? `http://localhost:3000${report.imageUrl}`
    : report.imageUrl || 'https://picsum.photos/seed/hazard/800/600';

  // Share a deep link to this specific hazard
  const shareReport = async () => {
    const url = `${window.location.origin}/map?hazard=${report.id}`;
    const data = {
      title: `${report.type} hazard report`,
      text: `${report.type} (severity ${report.severity}/10) reported on OceanGuard`,
      url,
    };
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(url);
        setShareLabel('Link copied!');
        setTimeout(() => setShareLabel(null), 2000);
      } catch { /* clipboard blocked */ }
    };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* user cancelled */ }
    } else {
      await copy();
    }
  };

  // Export this report as a PDF via the browser's print dialog
  const printReport = () => {
    const w = window.open('', '_blank', 'width=820,height=900');
    if (!w) return;
    const esc = (s: any) => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
    w.document.write(`<!DOCTYPE html><html><head><title>OceanGuard Hazard Report</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:40px;}
        h1{color:#0e7490;margin:0 0 4px;font-size:22px;}
        .sub{color:#64748b;margin:0 0 20px;font-size:12px;}
        .grid{display:grid;grid-template-columns:150px 1fr;row-gap:8px;column-gap:12px;font-size:14px;}
        .label{color:#64748b;font-weight:bold;}
        img{max-width:100%;max-height:320px;object-fit:cover;border-radius:8px;margin:16px 0;border:1px solid #e2e8f0;}
        .desc{margin-top:16px;padding:12px;background:#f1f5f9;border-radius:8px;font-size:14px;}
        .foot{margin-top:28px;color:#94a3b8;font-size:11px;border-top:1px solid #e2e8f0;padding-top:10px;}
      </style></head><body>
      <h1>${esc(report.type)} Hazard Report</h1>
      <p class="sub">OceanGuard &middot; Report ID ${esc(report.id)}</p>
      ${report.imageUrl ? `<img src="${esc(imageSrc)}" alt="hazard"/>` : ''}
      <div class="grid">
        <div class="label">Severity</div><div>${esc(report.severity)}/10 (${esc(severityLabel(report.severity))})</div>
        <div class="label">Status</div><div>${esc(report.status || 'Open')}</div>
        <div class="label">Verified</div><div>${report.verified ? 'Yes' : 'No'}</div>
        <div class="label">Location</div><div>${esc(formatCoords(report.location.lat, report.location.lng))}</div>
        <div class="label">Reported by</div><div>${esc(report.reportedBy)}</div>
        <div class="label">Reported at</div><div>${esc(report.timestamp)}</div>
      </div>
      ${report.description ? `<div class="desc"><strong>Description</strong><br/>${esc(report.description)}</div>` : ''}
      <div class="foot">Generated ${esc(new Date().toLocaleString())} &middot; Ocean Hazard Watch</div>
      </body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  };

  const reportTypeColor = HAZARD_COLORS[report.type as HazardType] || HAZARD_COLORS[HazardType.OTHER];

  return (
    <>
      {/* Backdrop overlay for mobile */}
      <div className="fixed inset-0 bg-slate-950/20 backdrop-blur-sm z-[2000] lg:hidden animate-fade-in" onClick={onClose}></div>
      
      {/* Slide-out Drawer Panel */}
      <div className="fixed top-0 right-0 h-full w-full max-w-md bg-slate-900/95 backdrop-blur-3xl border-l border-slate-700/50 shadow-2xl z-[2010] flex flex-col transform transition-transform duration-300 ease-in-out lg:top-24 lg:right-6 lg:h-[calc(100vh-8rem)] lg:rounded-3xl lg:border animate-slide-in-right overflow-hidden">
        
        {/* Header Hero Section */}
        <div className="relative h-56 lg:h-64 flex-shrink-0 group">
          <img 
            src={imageSrc} 
            alt={report.type} 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
            onError={(e) => { e.currentTarget.src = 'https://picsum.photos/seed/hazard/800/600'; }} 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/60 to-transparent"></div>
          
          <button onClick={onClose} className="absolute top-4 right-4 bg-slate-900/50 hover:bg-slate-800/90 backdrop-blur-md rounded-full w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white transition-colors border border-white/10 shadow-lg">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          
          <div className="absolute bottom-5 left-5 right-5 space-y-2">
            <div className="flex items-center gap-2">
              <span 
                className="text-[10px] font-black tracking-widest uppercase px-2.5 py-1 rounded border shadow-sm backdrop-blur-md"
                style={{ color: '#fff', backgroundColor: `${reportTypeColor}60`, borderColor: `${reportTypeColor}80` }}
              >
                {report.type}
              </span>
              {report.verified && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-green-500/20 text-green-300 border border-green-500/30 px-2 py-1 rounded backdrop-blur-md flex items-center gap-1 shadow-sm">
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                  Verified
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold text-white drop-shadow-md leading-tight">{`${report.type} Incident`}</h2>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex p-3 bg-slate-900/80 border-b border-slate-700/50 gap-2 overflow-x-auto no-scrollbar">
          <button onClick={shareReport} className="flex-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors">
            <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
            <span className="whitespace-nowrap">{shareLabel || 'Share Link'}</span>
          </button>
          <button onClick={printReport} className="flex-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors">
            <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
            <span className="whitespace-nowrap">Print PDF</span>
          </button>
          {canBookmark && (
            <button onClick={onToggleBookmark} className={`flex-1 min-w-[80px] text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors border ${isBookmarked ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-500' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'}`}>
              <svg className={`w-4 h-4 ${isBookmarked ? 'fill-current' : 'text-slate-400'}`} viewBox="0 0 20 20" fill={isBookmarked ? 'currentColor' : 'none'} stroke="currentColor"><path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z" /></svg>
              <span className="hidden sm:inline">{isBookmarked ? 'Saved' : 'Save'}</span>
            </button>
          )}
          <button 
            onClick={() => onVerify?.(String(report.id))} 
            disabled={report.userVerified}
            className={`flex-1 min-w-[80px] text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors border ${report.userVerified ? 'bg-green-500/10 border-green-500/30 text-green-500 cursor-default' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'}`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            <span className="hidden sm:inline">Verify{report.verificationCount ? ` (${report.verificationCount})` : ''}</span>
          </button>
          <button 
            onClick={() => onFlag?.(String(report.id))} 
            className="flex-1 min-w-[80px] bg-slate-800 hover:bg-red-500/10 border border-slate-700 hover:border-red-500/30 text-slate-200 hover:text-red-400 text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" /></svg>
            <span className="hidden sm:inline">Flag</span>
          </button>
        </div>

        {/* Details Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar bg-slate-950/50">
          
          {/* Status & Severity Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-900 border border-slate-700/50 rounded-xl p-3 flex flex-col justify-center">
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-1">Status</p>
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${report.status === 'Resolved' ? 'bg-green-500' : 'bg-amber-500'}`}></span>
                <span className="text-sm font-semibold text-slate-200">{report.status || 'Active'}</span>
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-700/50 rounded-xl p-3 flex flex-col justify-center">
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-1">Severity</p>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold" style={{ color: severityColor(report.severity) }}>
                  {report.severity}/10 · {severityLabel(report.severity)}
                </span>
              </div>
              <div className="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${(report.severity / 10) * 100}%`, backgroundColor: severityColor(report.severity) }}></div>
              </div>
            </div>
          </div>

          {/* Location & Time info blocks */}
          <div className="space-y-3">
            <div className="flex items-start gap-3 bg-slate-900 border border-slate-700/50 p-3 rounded-xl border-l-[3px]" style={{ borderLeftColor: reportTypeColor }}>
              <div className="bg-slate-800 p-2 rounded-lg text-slate-400">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-0.5">Location</p>
                <p className="text-sm text-slate-200 font-medium">{formatCoords(report.location.lat, report.location.lng)}</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3 bg-slate-900 border border-slate-700/50 p-3 rounded-xl border-l-[3px]" style={{ borderLeftColor: reportTypeColor }}>
              <div className="bg-slate-800 p-2 rounded-lg text-slate-400">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-0.5">Date & Time</p>
                <p className="text-sm text-slate-200 font-medium">{report.timestamp}</p>
              </div>
            </div>
          </div>

          {/* Description */}
          {report.description && (
            <div className="bg-slate-900 border border-slate-700/50 p-4 rounded-xl">
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-2">Description</p>
              <p className="text-sm text-slate-300 leading-relaxed">{report.description}</p>
            </div>
          )}

          {/* Reporter Info */}
          <div className="flex items-center justify-between bg-slate-900/50 border border-dashed border-slate-700 p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <img src="https://picsum.photos/seed/reporter/64/64" alt="Reporter" className="w-10 h-10 rounded-full border border-slate-600 shadow-md p-0.5 bg-slate-800" />
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Reported By</p>
                <p className="text-sm font-semibold text-slate-200">{report.reportedBy}</p>
              </div>
            </div>
            <button className="text-cyan-400 hover:text-cyan-300 text-xs font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-1.5 rounded-lg transition-colors">
              View Profile
            </button>
          </div>

          {/* Weather Context Widget */}
          {showWeather && (
            <div className="pt-2">
              <h3 className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-2 px-1">Environmental Context</h3>
              <OceanWeatherWidget lat={report.location.lat} lng={report.location.lng} hazardType={report.type} />
            </div>
          )}
        </div>
      </div>
    </>
  );
};
