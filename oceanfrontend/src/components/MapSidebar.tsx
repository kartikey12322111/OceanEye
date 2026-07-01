import React, { useState } from 'react';
import { HazardType, Page } from '../types';

export interface MapSidebarProps {
  showHeatmap: boolean;
  onToggleHeatmap: () => void;
  showSocialMedia: boolean;
  onToggleSocialMedia: () => void;
  onNavigate: (page: Page) => void;
  timeRange: number;
  onTimeRangeChange: (val: number) => void;
  activeFilters: HazardType[];
  onToggleFilter: (type: HazardType) => void;
  onSelectAllTypes: () => void;
  onClearTypes: () => void;
  minSeverity: number;
  onMinSeverityChange: (val: number) => void;
  verifiedOnly: boolean;
  onToggleVerifiedOnly: () => void;
  showOceanWeather: boolean;
  onToggleOceanWeather: () => void;
  onExportCsv: () => void;
  onExportGeoJson?: () => void;
  isAnimating?: boolean;
  onToggleAnimation?: () => void;
  hazardSearch: string;
  onHazardSearchChange: (value: string) => void;
  resultCount: number;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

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

export const MapSidebar: React.FC<MapSidebarProps> = ({ 
  showHeatmap, onToggleHeatmap, showSocialMedia, onToggleSocialMedia, onNavigate, 
  timeRange, onTimeRangeChange, activeFilters, onToggleFilter, onSelectAllTypes, 
  onClearTypes, minSeverity, onMinSeverityChange, verifiedOnly, onToggleVerifiedOnly, 
  showOceanWeather, onToggleOceanWeather, onExportCsv, onExportGeoJson, isAnimating, onToggleAnimation, hazardSearch, 
  onHazardSearchChange, resultCount, isCollapsed, setIsCollapsed
}) => {
  const [expandedSections, setExpandedSections] = useState({
    dataLayers: true,
    hazardTypes: true,
    severity: true,
    timeRange: false,
    explore: false
  });

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const currentYear = new Date().getFullYear();
  const startYear = 2023;

  const getDateLabel = (value: number) => {
    if (value === currentYear) return 'Today';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const year = Math.floor(value);
    const month = Math.floor((value - year) * 12);
    return `${months[month]} ${year}`;
  };

  if (isCollapsed) {
    return (
      <aside className="hidden lg:flex absolute top-1/2 -translate-y-1/2 left-6 z-[1800] bg-slate-900/90 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl py-6 px-2 flex-col gap-6 items-center w-16 transition-all duration-300">
        <button onClick={() => setIsCollapsed(false)} className="p-2 rounded-xl text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors" title="Expand Sidebar">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>
        </button>
        <button onClick={() => { setIsCollapsed(false); setExpandedSections(prev => ({...prev, dataLayers: true})); }} className="p-2 rounded-xl text-cyan-500 bg-cyan-500/10 hover:bg-cyan-500/20 transition-colors" title="Data Layers">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11.707 4.707a1 1 0 00-1.414-1.414L10 9.586 8.707 8.293a1 1 0 00-1.414 0l-2 2a1 1 0 101.414 1.414L8 10.414l1.293 1.293a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
        </button>
        <button onClick={() => { setIsCollapsed(false); setExpandedSections(prev => ({...prev, hazardTypes: true})); }} className="p-2 rounded-xl text-orange-400 bg-orange-400/10 hover:bg-orange-400/20 transition-colors" title="Hazard Types">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
        </button>
        <button onClick={() => onNavigate(Page.ANALYTICS)} className="p-2 rounded-xl text-violet-400 bg-violet-400/10 hover:bg-violet-400/20 transition-colors mt-auto" title="Analytics">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" /></svg>
        </button>
      </aside>
    );
  }

  return (
    <aside className="hidden lg:flex absolute top-28 bottom-6 left-6 z-[1800] w-[320px] bg-slate-900/80 backdrop-blur-2xl border border-slate-700/50 rounded-3xl shadow-2xl overflow-hidden flex-col transition-all duration-300">
      <div className="p-6 border-b border-white/5 flex justify-between items-center bg-slate-800/30">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-white">Filters</h2>
          <p className="text-xs text-slate-400 font-medium tracking-wide uppercase mt-1">Map Data Controls</p>
        </div>
        <button onClick={() => setIsCollapsed(true)} className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors" title="Collapse Sidebar">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" /></svg>
        </button>
      </div>

      <div className="overflow-y-auto flex-1 p-5 space-y-6 custom-scrollbar">
        {/* Search */}
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <svg className="h-4 w-4 text-slate-500 group-focus-within:text-cyan-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.35-5.65a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            value={hazardSearch}
            onChange={(e) => onHazardSearchChange(e.target.value)}
            placeholder="Search reports..."
            className="w-full bg-slate-950/50 border border-slate-700/60 rounded-xl pl-10 pr-9 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 shadow-inner transition-all hover:bg-slate-900"
          />
          {hazardSearch && (
            <button onClick={() => onHazardSearchChange('')} className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition">&times;</button>
          )}
          {hazardSearch && (
            <div className="absolute -bottom-5 left-1 text-[10px] text-cyan-400/80 font-medium">{resultCount} items matching search</div>
          )}
        </div>

        {/* Sections */}
        <div className="space-y-4">
          
          {/* Data Layers */}
          <div className="bg-slate-800/30 border border-white/5 rounded-2xl overflow-hidden hover:bg-slate-800/40 transition-colors">
            <button onClick={() => toggleSection('dataLayers')} className="w-full flex justify-between items-center p-4 focus:outline-none focus:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/20 flex items-center justify-center text-cyan-400">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11.707 4.707a1 1 0 00-1.414-1.414L10 9.586 8.707 8.293a1 1 0 00-1.414 0l-2 2a1 1 0 101.414 1.414L8 10.414l1.293 1.293a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                </div>
                <span className="font-semibold text-sm text-slate-200">Data Layers</span>
              </div>
              <svg className={`w-4 h-4 text-slate-500 transition-transform ${expandedSections.dataLayers ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            {expandedSections.dataLayers && (
              <div className="px-4 pb-4 pt-1 space-y-3">
                <ToggleRow label="Heatmap Density" checked={showHeatmap} onChange={onToggleHeatmap} colorClass="peer-checked:bg-cyan-500" />
                <ToggleRow label="Ocean Weather" checked={showOceanWeather} onChange={onToggleOceanWeather} colorClass="peer-checked:bg-blue-500" />
                <ToggleRow label="Social Media Reports" checked={showSocialMedia} onChange={onToggleSocialMedia} colorClass="peer-checked:bg-violet-500" />
              </div>
            )}
          </div>

          {/* Hazard Types */}
          <div className="bg-slate-800/30 border border-white/5 rounded-2xl overflow-hidden hover:bg-slate-800/40 transition-colors">
            <button onClick={() => toggleSection('hazardTypes')} className="w-full flex justify-between items-center p-4 focus:outline-none focus:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-orange-500/20 flex items-center justify-center text-orange-400">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                </div>
                <span className="font-semibold text-sm text-slate-200">Categories</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded border border-slate-700 text-slate-400">{activeFilters.length}/4</span>
                <svg className={`w-4 h-4 text-slate-500 transition-transform ${expandedSections.hazardTypes ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </div>
            </button>
            {expandedSections.hazardTypes && (
              <div className="px-4 pb-4 pt-1 space-y-1 text-sm">
                <div className="flex justify-end gap-1.5 mb-2">
                  <button onClick={onSelectAllTypes} className="text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded bg-slate-700/50 hover:bg-slate-700 text-slate-300 transition">All</button>
                  <button onClick={onClearTypes} className="text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded bg-slate-700/50 hover:bg-slate-700 text-slate-300 transition">None</button>
                </div>
                {(Object.values(HazardType) as HazardType[]).map(type => (
                  <label key={type} className="flex items-center justify-between cursor-pointer p-2 rounded-lg hover:bg-slate-800 transition group">
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full flex-shrink-0 transition-all ${activeFilters.includes(type) ? 'scale-110 shadow-md' : 'opacity-30'}`} style={{ backgroundColor: HAZARD_COLORS[type], boxShadow: activeFilters.includes(type) ? `0 0 10px ${HAZARD_COLORS[type]}80` : 'none' }}></div>
                      <span className={`text-sm ${activeFilters.includes(type) ? 'text-slate-200 font-medium' : 'text-slate-500'}`}>{type}</span>
                    </div>
                    <input type="checkbox" checked={activeFilters.includes(type)} onChange={() => onToggleFilter(type)} className="sr-only" />
                    <div className={`w-10 h-5 rounded-full relative transition-colors ${activeFilters.includes(type) ? 'bg-slate-600' : 'bg-slate-900 border border-slate-700'}`}>
                      <div className={`absolute top-0.5 bottom-0.5 w-4 bg-white rounded-full transition-all shadow-sm ${activeFilters.includes(type) ? 'left-5.5' : 'left-0.5 opacity-60'}`}></div>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Severity & Status */}
          <div className="bg-slate-800/30 border border-white/5 rounded-2xl overflow-hidden hover:bg-slate-800/40 transition-colors">
            <button onClick={() => toggleSection('severity')} className="w-full flex justify-between items-center p-4 focus:outline-none focus:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-green-500/20 flex items-center justify-center text-green-400">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" /></svg>
                </div>
                <span className="font-semibold text-sm text-slate-200">Severity</span>
              </div>
              <svg className={`w-4 h-4 text-slate-500 transition-transform ${expandedSections.severity ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            {expandedSections.severity && (
              <div className="px-4 pb-5 pt-1 space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-700/30">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Min Severity</span>
                    <span className="text-xs font-bold bg-slate-900 border border-slate-700 px-2 py-0.5 rounded-md shadow-inner" style={{ color: minSeverity === 0 ? '#94a3b8' : severityColor(minSeverity) }}>
                      {minSeverity === 0 ? 'Any' : `${minSeverity}+`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={minSeverity}
                    onChange={(e) => onMinSeverityChange(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                    style={{ background: `linear-gradient(to right, ${severityColor(minSeverity)} 0%, ${severityColor(minSeverity)} ${minSeverity * 10}%, #334155 ${minSeverity * 10}%, #334155 100%)`}}
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-2 font-mono">
                    <span>0</span>
                    <span>5</span>
                    <span>10</span>
                  </div>
                </div>
                
                <ToggleRow label="Verified Sources Only" checked={verifiedOnly} onChange={onToggleVerifiedOnly} colorClass="peer-checked:bg-green-500" />
              </div>
            )}
          </div>
          
          {/* Timeline / Time */}
          <div className="bg-slate-800/30 border border-white/5 rounded-2xl overflow-hidden hover:bg-slate-800/40 transition-colors">
            <button onClick={() => toggleSection('timeRange')} className="w-full flex justify-between items-center p-4 focus:outline-none focus:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/20 flex items-center justify-center text-indigo-400">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" /></svg>
                </div>
                <span className="font-semibold text-sm text-slate-200">Timeline</span>
              </div>
              <svg className={`w-4 h-4 text-slate-500 transition-transform ${expandedSections.timeRange ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            {expandedSections.timeRange && (
              <div className="px-4 pb-5 pt-2 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 text-center font-bold text-cyan-400 bg-cyan-500/10 rounded-lg py-1.5 border border-cyan-500/20 shadow-inner">
                    {getDateLabel(timeRange)}
                  </div>
                  <button 
                    onClick={onToggleAnimation}
                    className={`p-2 rounded-lg border transition-colors ${isAnimating ? 'bg-cyan-500 border-cyan-400 text-white shadow-lg shadow-cyan-500/30' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-cyan-400'}`}
                    title={isAnimating ? 'Pause Animation' : 'Play Timeline'}
                  >
                    {isAnimating ? (
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 002 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                    ) : (
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
                    )}
                  </button>
                </div>
                <input
                  type="range"
                  min={startYear}
                  max={currentYear + (new Date().getMonth() / 12)}
                  step={1 / 12}
                  value={timeRange}
                  onChange={(e) => onTimeRangeChange(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-700/70 rounded-full appearance-none cursor-pointer accent-indigo-400"
                />
              </div>
            )}
          </div>
        </div>
      </div>
      
      <div className="p-4 bg-slate-900 border-t border-slate-700/50 mt-auto grid grid-cols-2 gap-2">
        <button onClick={onExportCsv} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-cyan-400 text-[10px] uppercase tracking-wider font-bold py-2.5 rounded-lg flex flex-col items-center justify-center gap-1 transition border border-slate-700/50 group">
          <svg className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          CSV
        </button>
        <button onClick={onExportGeoJson} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-cyan-400 text-[10px] uppercase tracking-wider font-bold py-2.5 rounded-lg flex flex-col items-center justify-center gap-1 transition border border-slate-700/50 group">
           <svg className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
           GeoJSON
        </button>
      </div>
    </aside>
  );
};

// Reusable Toggle switch design
const ToggleRow: React.FC<{label: string, checked: boolean, onChange: () => void, colorClass: string}> = ({label, checked, onChange, colorClass}) => (
  <label className="flex items-center justify-between cursor-pointer group">
    <span className={`text-sm tracking-wide ${checked ? 'text-slate-200 font-medium' : 'text-slate-400 group-hover:text-slate-300'} transition-colors`}>{label}</span>
    <div className="relative">
      <input type="checkbox" className="sr-only peer" checked={checked} onChange={onChange} />
      <div className={`w-9 h-5 bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-cyan-500/30 rounded-full peer ${colorClass} transition-colors border border-slate-600/50 peer-checked:border-transparent object-cover`}></div>
      <div className={`absolute left-0.5 top-0.5 bg-white border border-slate-300 rounded-full h-4 w-4 transition-all peer-checked:translate-x-4 peer-checked:border-white shadow-sm`}></div>
    </div>
  </label>
);
