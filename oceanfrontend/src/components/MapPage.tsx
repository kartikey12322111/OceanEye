
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Circle, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import * as L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.heat';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { HazardType, Page, type HazardReport, type SocialMediaReport, type User } from '../types';
import { api } from '../utils/api';
import { useGeolocation } from '../hooks/useGeolocation';

const HAZARD_COLORS: { [key in HazardType]: string } = {
  [HazardType.OIL_SPILL]: '#ef4444', // red-500
  [HazardType.DEBRIS]: '#f97316', // orange-500
  [HazardType.POLLUTION]: '#06b6d4', // cyan-500
  [HazardType.OTHER]: '#8b5cf6', // violet-500
};

// Inline white glyphs (24x24, stroke-based) drawn inside each hazard pin.
const HAZARD_GLYPHS: { [key in HazardType]: string } = {
  [HazardType.OIL_SPILL]: '<path d="M12 3c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9z"/>',
  [HazardType.DEBRIS]: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  [HazardType.POLLUTION]: '<path d="M3 10c2-2 4-2 6 0s4 2 6 0M3 15c2-2 4-2 6 0s4 2 6 0"/>',
  [HazardType.OTHER]: '<path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4"/><circle cx="12" cy="17.4" r="0.6" fill="#fff" stroke="none"/>',
};

// Severity → tier color used for map pins and tooltips.
const severityColor = (s: number) => (s >= 8 ? '#ef4444' : s >= 5 ? '#f97316' : s >= 3 ? '#facc15' : '#22c55e');
const severityLabel = (s: number) => (s >= 8 ? 'Critical' : s >= 5 ? 'High' : s >= 3 ? 'Moderate' : 'Low');


// Teardrop pin, color-coded by hazard type, with a type glyph, a severity
// badge, and an optional verified tick.
const createHazardIcon = (type: HazardType, severity: number, verified: boolean) => {
  const color = HAZARD_COLORS[type] || '#94a3b8';
  const isHighSeverity = severity >= 7;
  
  return divIcon({
    className: 'hazard-marker',
    html: `
      <div class="hazard-pin-wrap">
        ${isHighSeverity ? `<div class="hazard-pulse-ring" style="background-color: ${color}44"></div>` : ''}
        <svg class="hazard-pin" width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">
          <path d="M17 1C8.7 1 2 7.7 2 16c0 10.6 12.4 24.4 14 26.2.5.6 1.5.6 2 0C19.6 40.4 32 26.6 32 16 32 7.7 25.3 1 17 1z" fill="${color}" stroke="#ffffff" stroke-width="2"/>
          <circle cx="17" cy="16" r="11" fill="rgba(255,255,255,0.18)"/>
          <svg x="6" y="5" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${HAZARD_GLYPHS[type]}</svg>
        </svg>
        <span class="hazard-sev" style="background:${severityColor(severity)}">${severity}</span>
        ${verified ? '<span class="hazard-verified" title="Verified">✓</span>' : ''}
      </div>`,
    iconSize: [34, 44],
    iconAnchor: [17, 43],
    popupAnchor: [0, -40],
    tooltipAnchor: [0, -40],
  });
};

import { MapTopNav } from './MapTopNav';
import { MapSidebar } from './MapSidebar';
import { HazardDetailDrawer } from './HazardDetailDrawer';
import { RiskHUD } from './RiskHUD';

interface MapPageProps {
  onReportHazard: () => void;
  onNavigate: (page: Page) => void;
  user: User | null;
  notifications?: any[];
  onClearNotifications?: () => void;
  onMarkNotificationRead?: (id: string) => void;
}




const SocialMediaCard: React.FC<{ report: SocialMediaReport, onClose: () => void }> = ({ report, onClose }) => (
  <div className="absolute top-1/2 -translate-y-1/2 right-4 z-[1000] w-96 bg-slate-800/50 backdrop-blur-md border border-slate-700 rounded-xl p-6">
    <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-white text-2xl leading-none">&times;</button>
    <div className="flex items-center mb-4">
      <img src={report.userAvatar} alt={report.user} className="w-12 h-12 rounded-full mr-4" />
      <div>
        <p className="font-bold text-white">{report.user}</p>
        <p className="text-sm text-slate-400">{report.platform}</p>
      </div>
    </div>
    <p className="text-slate-200 mb-4">{report.text}</p>
    <div className="text-sm text-slate-400 space-y-1">
      <p><strong>Location:</strong> {report.location.lat.toFixed(4)}°, {report.location.lng.toFixed(4)}°</p>
      <p><strong>Timestamp:</strong> {report.timestamp}</p>
    </div>
  </div>
);

const createSocialIcon = () => divIcon({
  className: 'custom-social-icon',
  html: `
      <div style="position: relative; width: 14px; height: 14px; background-color: #38bdf8; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.7);"></div>
    `,
  iconSize: [14, 14],
  iconAnchor: [7, 7]
});

// Component to handle map resize and invalidate size
const MapResizeHandler: React.FC = () => {
  const map = useMap();

  useEffect(() => {
    setTimeout(() => {
      map.invalidateSize();
    }, 100);
  }, [map]);

  useEffect(() => {
    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [map]);

  return null;
};

// Component to update map view when center/zoom changes
const SetViewOnChange: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
  const map = useMap();

  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);

  return null;
};

// Real, data-driven heatmap (leaflet.heat) — intensity weighted by report severity.
const HeatmapLayer: React.FC<{ points: Array<[number, number, number]> }> = ({ points }) => {
  const map = useMap();

  useEffect(() => {
    const heat = L.heatLayer(points, {
      radius: 30,
      blur: 20,
      maxZoom: 9,
      minOpacity: 0.35,
      gradient: { 0.2: '#22d3ee', 0.45: '#3b82f6', 0.65: '#facc15', 0.85: '#f97316', 1.0: '#ef4444' },
    });
    heat.addTo(map);
    return () => {
      map.removeLayer(heat);
    };
  }, [map, points]);

  return null;
};

// Clustered hazard markers (leaflet.markercluster) so dense areas stay readable.
const ClusterMarkers: React.FC<{
  reports: HazardReport[];
  onSelect: (report: HazardReport) => void;
}> = ({ reports, onSelect }) => {
  const map = useMap();

  useEffect(() => {
    const clusterGroup = L.markerClusterGroup({
      maxClusterRadius: 55,
      showCoverageOnHover: false,
      chunkedLoading: true,
      iconCreateFunction: (cluster) => {
        const count = cluster.getChildCount();
        const size = count < 10 ? 34 : count < 50 ? 42 : 50;
        return L.divIcon({
          html: `<div style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:rgba(6,182,212,0.85);color:#fff;font-weight:700;font-size:13px;border:2px solid rgba(255,255,255,0.7);box-shadow:0 0 12px rgba(6,182,212,0.6);">${count}</div>`,
          className: 'hazard-cluster-icon',
          iconSize: [size, size],
        });
      },
    });

    reports.forEach((report) => {
      const sev = report.severity || 1;
      const marker = L.marker([report.location.lat, report.location.lng], {
        icon: createHazardIcon(report.type, sev, report.verified),
      });
      // Lightweight hover tooltip — quick glance without opening the full card.
      marker.bindTooltip(
        `<div class="ht">
           <div class="ht-head"><span class="ht-dot" style="background:${HAZARD_COLORS[report.type] || '#94a3b8'}"></span>${report.type}${report.verified ? '<span class="ht-check">✓</span>' : ''}</div>
           <div class="ht-bar"><span style="width:${Math.min(100, sev * 10)}%;background:${severityColor(sev)}"></span></div>
           <div class="ht-meta">${severityLabel(sev)} · Severity ${sev}/10</div>
         </div>`,
        { direction: 'top', opacity: 1, className: 'hazard-tooltip', offset: [0, -6] }
      );
      marker.on('click', () => onSelect(report));
      clusterGroup.addLayer(marker);
    });

    map.addLayer(clusterGroup);
    return () => {
      map.removeLayer(clusterGroup);
    };
  }, [map, reports, onSelect]);

  return null;
};

const userLocationIcon = divIcon({
  className: 'user-location-icon',
  html: `
      <div style="position: relative; width: 18px; height: 18px;">
        <div class="pulse-anim" style="position:absolute;inset:0;background-color:#3b82f6;border-radius:50%;opacity:0.6;"></div>
        <div style="position:absolute;inset:0;background-color:#3b82f6;border-radius:50%;border:3px solid #fff;box-shadow:0 0 8px rgba(59,130,246,0.8);"></div>
      </div>
    `,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

// Binds the Leaflet map instance up to the parent for imperative controls
// (zoom buttons, fit-to-bounds, reset view).
const MapRefBinder: React.FC<{ onReady: (map: L.Map) => void }> = ({ onReady }) => {
  const map = useMap();
  useEffect(() => { onReady(map); }, [map, onReady]);
  return null;
};

// Collapsible map legend: hazard colors, severity scale, heatmap + cluster keys.
const MapLegend: React.FC<{ showHeatmap: boolean; sidebarExpanded: boolean }> = ({ showHeatmap, sidebarExpanded }) => {
  const [open, setOpen] = useState(true);
  const items: Array<{ type: HazardType; label: string }> = [
    { type: HazardType.OIL_SPILL, label: 'Oil Spill' },
    { type: HazardType.DEBRIS, label: 'Debris' },
    { type: HazardType.POLLUTION, label: 'Pollution' },
    { type: HazardType.OTHER, label: 'Other' },
  ];

  return (
    <div className={`absolute bottom-4 z-[1400] w-52 max-w-[calc(100vw-2rem)] bg-gradient-to-br from-slate-900/95 via-slate-800/95 to-slate-900/95 backdrop-blur-md border border-cyan-500/30 rounded-xl shadow-2xl shadow-cyan-500/10 overflow-hidden transition-all duration-300 ${
      sidebarExpanded ? 'left-4 lg:left-[360px]' : 'left-4 lg:left-24'
    }`}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-slate-700/30 transition-colors"
      >
        <span className="flex items-center gap-2 text-sm font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
          <svg className="w-4 h-4 text-cyan-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg>
          Legend
        </span>
        <svg className={`w-4 h-4 text-slate-400 transition-transform ${open ? '' : 'rotate-180'}`} fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" /></svg>
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-3 text-xs">
          <div className="space-y-1.5 pt-1">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Hazard Types</p>
            {items.map(({ type, label }) => (
              <div key={type} className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 rounded-full border border-white/50" style={{ backgroundColor: HAZARD_COLORS[type] }}></span>
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Severity</p>
            <div className="h-2 w-full rounded-full" style={{ background: 'linear-gradient(90deg,#22c55e,#facc15,#f97316,#ef4444)' }}></div>
            <div className="flex justify-between text-[10px] text-slate-400"><span>Low</span><span>Critical</span></div>
          </div>

          {showHeatmap && (
            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Heatmap Density</p>
              <div className="h-2 w-full rounded-full" style={{ background: 'linear-gradient(90deg,#22d3ee,#3b82f6,#facc15,#f97316,#ef4444)' }}></div>
            </div>
          )}

          <div className="flex items-center gap-2 text-slate-300 pt-0.5">
            <span className="flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold text-white" style={{ background: 'rgba(6,182,212,0.85)', border: '2px solid rgba(255,255,255,0.7)' }}>9</span>
            <span>Clustered reports</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const MapPage: React.FC<MapPageProps> = ({
  onReportHazard,
  onNavigate,
  user,
  notifications = [],
  onClearNotifications,
  onMarkNotificationRead
}) => {
  const [hazardReports, setHazardReports] = useState<HazardReport[]>([]);
  const [selectedHazard, setSelectedHazard] = useState<HazardReport | null>(null);
  const [selectedSocialPost, setSelectedSocialPost] = useState<SocialMediaReport | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showSocialMedia, setShowSocialMedia] = useState(true);
  const [showOceanWeather, setShowOceanWeather] = useState(true);
  const [activeFilters, setActiveFilters] = useState<HazardType[]>([HazardType.OIL_SPILL, HazardType.DEBRIS, HazardType.POLLUTION, HazardType.OTHER]);
  const [timeRange, setTimeRange] = useState(new Date().getFullYear() + (new Date().getMonth() / 12));
  const [mapCenter, setMapCenter] = useState<[number, number]>([20, -40]);
  const [mapZoom, setMapZoom] = useState(3);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [awaitingLocate, setAwaitingLocate] = useState(false);
  const [nearbyMode, setNearbyMode] = useState(false);
  const [pendingNearby, setPendingNearby] = useState(false);
  const [radiusKm, setRadiusKm] = useState(25);
  const [nearbyResults, setNearbyResults] = useState<any[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [minSeverity, setMinSeverity] = useState(0);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [hazardSearch, setHazardSearch] = useState('');
  const [isAnimating, setIsAnimating] = useState(false);
  const animationRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const { latitude, longitude, loading: locating, requestLocation } = useGeolocation();

  // Fetch hazard reports from backend
  const fetchHazards = async () => {
    try {
      setLoading(true);
      const response = await api.getHazardReports({ limit: 100 });
      // Transform backend data to frontend format
      const transformedReports: HazardReport[] = response.data.map((report: any) => ({
        id: report._id || report.id,
        type: report.type as HazardType,
        location: report.location,
        severity: report.severity,
        description: report.description || '',
        reportedBy: typeof report.reportedBy === 'object' ? report.reportedBy?.name : report.reportedBy || 'Unknown',
        timestamp: report.timestamp ? new Date(report.timestamp).toLocaleString() : new Date(report.createdAt).toLocaleString(),
        reportedAt: report.createdAt || report.timestamp,
        imageUrl: report.imageUrl
          ? (report.imageUrl.startsWith('http') || report.imageUrl.startsWith('/uploads')
            ? report.imageUrl
            : `http://localhost:3000${report.imageUrl}`)
          : 'https://picsum.photos/seed/hazard/400/300',
        verified: report.verified || false,
        status: report.status,
      }));
      setHazardReports(transformedReports);
      if (transformedReports.length > 0 && !selectedHazard) {
        setSelectedHazard(transformedReports[0]);
      }
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load hazard reports');
      console.error('Error fetching hazards:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHazards();
    // Set up polling for real-time updates every 30 seconds
    const interval = setInterval(fetchHazards, 30000);

    // Listen for new report submissions
    const handleNewReport = () => {
      setTimeout(fetchHazards, 1000); // Refresh after 1 second
    };
    window.addEventListener('hazardReportSubmitted', handleNewReport);

    return () => {
      clearInterval(interval);
      window.removeEventListener('hazardReportSubmitted', handleNewReport);
    };
  }, []);

  // Refresh handler
  const handleRefresh = async () => {
    await fetchHazards();
  };

  const handleToggleFilter = (type: HazardType) => {
    setActiveFilters(prev =>
      prev.includes(type)
        ? prev.filter(t => t !== type)
        : [...prev, type]
    );
  };

  const filteredHazards = useMemo(() => {
    const q = hazardSearch.trim().toLowerCase();
    // Time-range slider: keep reports filed on or before the selected month/year
    // (slider at its max value = "Today" = no upper bound, so everything shows).
    const withinTimeRange = (report: HazardReport) => {
      if (!report.reportedAt) return true;
      const d = new Date(report.reportedAt);
      if (isNaN(d.getTime())) return true;
      return d.getFullYear() + d.getMonth() / 12 <= timeRange + 1e-9;
    };
    return hazardReports.filter(report =>
      activeFilters.includes(report.type) &&
      (report.severity || 0) >= minSeverity &&
      (!verifiedOnly || report.verified) &&
      withinTimeRange(report) &&
      (!q || `${report.type} ${report.description} ${report.reportedBy}`.toLowerCase().includes(q))
    );
  }, [hazardReports, activeFilters, minSeverity, verifiedOnly, hazardSearch, timeRange]);

  // Navigation controls (custom zoom / fit-all / reset-view).
  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleResetView = () => { setMapCenter([20, -40]); setMapZoom(3); };
  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || filteredHazards.length === 0) return;
    const bounds = L.latLngBounds(filteredHazards.map(r => [r.location.lat, r.location.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [80, 80], maxZoom: 10 });
  };

  // Heat points: [lat, lng, intensity] with intensity weighted by severity (0..1).
  const heatPoints = useMemo<Array<[number, number, number]>>(
    () => filteredHazards.map(r => [r.location.lat, r.location.lng, Math.max(0.15, (r.severity || 1) / 10)]),
    [filteredHazards]
  );

  const handleSelectHazard = useCallback((report: HazardReport) => {
    setSelectedHazard(report);
    setSelectedSocialPost(null);
  }, []);

  const zoomForRadius = (km: number) => (km <= 10 ? 11 : km <= 25 ? 10 : km <= 50 ? 9 : km <= 100 ? 8 : 7);

  const handleLocateMe = () => {
    if (latitude != null && longitude != null) {
      setUserLocation([latitude, longitude]);
      setMapCenter([latitude, longitude]);
      setMapZoom(11);
    } else {
      setAwaitingLocate(true);
      requestLocation();
    }
  };

  const handleToggleNearby = () => {
    if (nearbyMode) {
      setNearbyMode(false);
      return;
    }
    if (userLocation) {
      setNearbyMode(true);
      setMapCenter(userLocation);
      setMapZoom(zoomForRadius(radiusKm));
    } else {
      setPendingNearby(true);
      requestLocation();
    }
  };

  // Open a nearby result: reuse the already-loaded marker if present, else build one.
  const selectNearby = (raw: any) => {
    const existing = hazardReports.find(h => String(h.id) === String(raw._id));
    if (existing) {
      handleSelectHazard(existing);
      return;
    }
    handleSelectHazard({
      id: raw._id,
      type: raw.type as HazardType,
      location: raw.location,
      severity: raw.severity,
      description: raw.description || '',
      reportedBy: typeof raw.reportedBy === 'object' ? raw.reportedBy?.name : raw.reportedBy || 'Unknown',
      timestamp: raw.createdAt ? new Date(raw.createdAt).toLocaleString() : '',
      imageUrl: raw.imageUrl
        ? (raw.imageUrl.startsWith('http') || raw.imageUrl.startsWith('/uploads') ? raw.imageUrl : `http://localhost:3000${raw.imageUrl}`)
        : 'https://picsum.photos/seed/hazard/400/300',
      verified: raw.verified || false,
    });
  };

  // Keep the user marker in sync with geolocation; resolve any pending action.
  useEffect(() => {
    if (latitude == null || longitude == null) return;
    setUserLocation(prev => (prev && prev[0] === latitude && prev[1] === longitude ? prev : [latitude, longitude]));
    if (awaitingLocate) {
      setMapCenter([latitude, longitude]);
      setMapZoom(11);
      setAwaitingLocate(false);
    }
    if (pendingNearby) {
      setNearbyMode(true);
      setMapCenter([latitude, longitude]);
      setMapZoom(zoomForRadius(radiusKm));
      setPendingNearby(false);
    }
  }, [latitude, longitude, awaitingLocate, pendingNearby, radiusKm]);

  // Load the user's bookmarked report ids (drives the bookmark toggle state).
  useEffect(() => {
    if (!user) {
      setBookmarkedIds(new Set());
      return;
    }
    let cancelled = false;
    api.getBookmarks()
      .then(res => { if (!cancelled) setBookmarkedIds(new Set(res.ids || [])); })
      .catch(() => { /* not logged in / transient — leave empty */ });
    return () => { cancelled = true; };
  }, [user]);

  const toggleBookmark = async (reportId: string) => {
    const wasBookmarked = bookmarkedIds.has(reportId);
    // Optimistic update, revert on failure.
    setBookmarkedIds(prev => {
      const next = new Set(prev);
      if (wasBookmarked) next.delete(reportId); else next.add(reportId);
      return next;
    });
    try {
      if (wasBookmarked) await api.removeBookmark(reportId);
      else await api.addBookmark(reportId);
    } catch (err) {
      console.error('Bookmark toggle failed:', err);
      setBookmarkedIds(prev => {
        const next = new Set(prev);
        if (wasBookmarked) next.add(reportId); else next.delete(reportId);
        return next;
      });
    }
  };

  // Fetch reports within the radius whenever the search is active or radius changes.
  useEffect(() => {
    if (!nearbyMode || !userLocation) {
      setNearbyResults([]);
      return;
    }
    let cancelled = false;
    setNearbyLoading(true);
    api.getNearbyReports(userLocation[0], userLocation[1], { radius: radiusKm, limit: 50 })
      .then(res => { if (!cancelled) setNearbyResults(res.data || []); })
      .catch(() => { if (!cancelled) setNearbyResults([]); })
      .finally(() => { if (!cancelled) setNearbyLoading(false); });
    return () => { cancelled = true; };
  }, [nearbyMode, userLocation, radiusKm]);

  const handleSearch = (lat: number, lon: number, name: string) => {
    // Zoom to the selected location
    setMapCenter([lat, lon]);
    setMapZoom(12);
    console.log(`Navigating to: ${name} (${lat}, ${lon})`);
  };

  // Deep link: /map?hazard=<id> opens that report's card (e.g. a shared link).
  const deepLinkRef = useRef(false);
  useEffect(() => {
    if (deepLinkRef.current) return;
    const hid = new URLSearchParams(window.location.search).get('hazard');
    if (!hid) { deepLinkRef.current = true; return; }
    const existing = hazardReports.find(h => String(h.id) === String(hid));
    if (existing) {
      deepLinkRef.current = true;
      handleSelectHazard(existing);
      setMapCenter([existing.location.lat, existing.location.lng]);
      setMapZoom(11);
    } else if (!loading) {
      // Not in the loaded set — fetch it directly so shared links always resolve.
      deepLinkRef.current = true;
      api.getHazardById(hid)
        .then(res => {
          if (res?.data?.location) {
            selectNearby(res.data);
            setMapCenter([res.data.location.lat, res.data.location.lng]);
            setMapZoom(11);
          }
        })
        .catch(() => { /* invalid/removed id — ignore */ });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazardReports, loading]);

  // Export the currently filtered hazards as a CSV file.
  const exportCsv = () => {
    if (filteredHazards.length === 0) return;
    const headers = ['id', 'type', 'severity', 'status', 'verified', 'latitude', 'longitude', 'reportedBy', 'reportedAt', 'description'];
    const esc = (v: any) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(',')];
    filteredHazards.forEach(r => {
      lines.push([r.id, r.type, r.severity, r.status || '', r.verified ? 'yes' : 'no', r.location.lat, r.location.lng, r.reportedBy, r.timestamp, r.description].map(esc).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oceanguard-hazards-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  const exportGeoJson = () => {
    if (filteredHazards.length === 0) return;
    const geojson = {
      type: 'FeatureCollection',
      features: filteredHazards.map(r => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [r.location.lng, r.location.lat]
        },
        properties: {
          id: r.id,
          type: r.type,
          severity: r.severity,
          status: r.status,
          verified: r.verified,
          reportedBy: r.reportedBy,
          timestamp: r.timestamp,
          description: r.description
        }
      }))
    };
    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oceanguard-hazards-${new Date().toISOString().slice(0, 10)}.geojson`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const toggleAnimation = () => {
    if (isAnimating) {
      if (animationRef.current) clearInterval(animationRef.current);
      setIsAnimating(false);
    } else {
      setIsAnimating(true);
      const start = 2023;
      const end = new Date().getFullYear() + (new Date().getMonth() / 12);
      let current = start;
      
      animationRef.current = setInterval(() => {
        current += 0.05;
        if (current > end) {
          current = start;
        }
        setTimeRange(current);
      }, 100);
    }
  };

  const handleVerify = async (id: string) => {
    try {
      await api.verifyHazard(id);
      setHazardReports(prev => prev.map(h => 
        String(h.id) === id ? { 
          ...h, 
          verificationCount: (h.verificationCount || 0) + 1, 
          userVerified: true 
        } : h
      ));
    } catch (err) {
      console.error('Verification failed', err);
    }
  };

  const handleFlag = async (id: string) => {
    const reason = prompt('Reason for flagging (duplicate, inaccurate, resolved, etc.):');
    if (!reason) return;
    try {
      await api.flagHazard(id, reason);
      alert('Report flagged for review. Thank you!');
    } catch (err) {
      console.error('Flagging failed', err);
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {loading && (
        <div className="absolute top-16 md:top-20 left-1/2 transform -translate-x-1/2 z-[2000] bg-gradient-to-r from-cyan-600/95 to-blue-600/95 backdrop-blur-sm text-white px-4 md:px-6 py-2 md:py-3 rounded-xl flex items-center space-x-2 shadow-xl shadow-cyan-500/30 border border-cyan-400/30">
          <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="text-sm md:text-base font-medium">Loading hazards...</span>
        </div>
      )}
      {error && (
        <div className="absolute top-16 md:top-20 left-1/2 transform -translate-x-1/2 z-[2000] bg-gradient-to-r from-red-600/95 to-orange-600/95 backdrop-blur-sm text-white px-4 md:px-6 py-2 md:py-3 rounded-xl shadow-xl shadow-red-500/30 border border-red-400/30 max-w-md text-center">
          <p className="text-sm md:text-base font-medium">{error}</p>
        </div>
      )}
      <MapContainer
        center={mapCenter}
        zoom={mapZoom}
        scrollWheelZoom={true}
        style={{ height: '100vh', width: '100vw', position: 'absolute', top: 0, left: 0 }}
        className="z-0"
        minZoom={3}
        zoomControl={false}
      >
        <MapResizeHandler />
        <MapRefBinder onReady={(m) => { mapRef.current = m; }} />
        <SetViewOnChange center={mapCenter} zoom={mapZoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png"
        />
        <TileLayer
          attribution=''
          url="https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png"
        />

        {showHeatmap && heatPoints.length > 0 && <HeatmapLayer points={heatPoints} />}

        {filteredHazards.length === 0 && !loading && (
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-[1000] bg-gradient-to-br from-slate-900/95 via-slate-800/95 to-slate-900/95 backdrop-blur-md border border-cyan-500/30 text-white px-6 md:px-8 py-6 md:py-8 rounded-2xl shadow-2xl shadow-cyan-500/20 max-w-md mx-4 text-center">
            <svg className="w-16 h-16 md:w-20 md:h-20 mx-auto mb-4 text-cyan-400 opacity-50" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
            </svg>
            <h3 className="text-lg md:text-xl font-bold mb-2 bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">No Hazards Found</h3>
            <p className="text-slate-400 text-sm md:text-base">{activeFilters.length === 0 ? 'Enable some filters to see reports.' : 'Be the first to report a hazard in this area!'}</p>
          </div>
        )}
        <ClusterMarkers reports={filteredHazards} onSelect={handleSelectHazard} />

        {userLocation && <Marker position={userLocation} icon={userLocationIcon} />}

        {nearbyMode && userLocation && (
          <Circle
            center={userLocation}
            radius={radiusKm * 1000}
            pathOptions={{ color: '#06b6d4', weight: 2, fillColor: '#06b6d4', fillOpacity: 0.08 }}
          />
        )}

        {/* Social media reports - keeping as mock data for now, can be integrated later */}
        {showSocialMedia && false && [].map((report: any) => (
          <Marker
            key={`social-${report.id}`}
            position={[report.location.lat, report.location.lng]}
            icon={createSocialIcon()}
            eventHandlers={{
              click: () => {
                setSelectedSocialPost(report);
                setSelectedHazard(null);
              },
            }}
          />
        ))}
      </MapContainer>

      <MapTopNav
        onSearch={handleSearch}
        onNavigate={onNavigate}
        user={user}
        onRefresh={handleRefresh}
        notifications={notifications}
        onClearNotifications={onClearNotifications}
        onMarkNotificationRead={onMarkNotificationRead}
      />

      <RiskHUD userLocation={userLocation} hazards={hazardReports} />

      {/* Mobile Filter Button */}
      <button
        onClick={() => setShowMobileFilters(!showMobileFilters)}
        className="lg:hidden fixed bottom-20 md:bottom-24 left-4 z-[1500] bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-cyan-400 p-3 rounded-full shadow-2xl shadow-cyan-500/20 border border-cyan-500/30 transition-all"
        title="Toggle filters"
      >
        <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M3 3a1 1 0 011-1h12a1 1 0 011 1v3a1 1 0 01-.293.707L12 11.414V15a1 1 0 01-.293.707l-2 2A1 1 0 018 17v-5.586L3.293 6.707A1 1 0 013 6V3z" clipRule="evenodd" />
        </svg>
      </button>

      {/* Mobile Filter Panel */}
      {showMobileFilters && (
        <div className="lg:hidden fixed inset-0 z-[2500] bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowMobileFilters(false)}>
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border-t border-cyan-500/30 rounded-t-3xl p-6 max-h-[80vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">Filters</h2>
              <button onClick={() => setShowMobileFilters(false)} className="text-slate-400 hover:text-cyan-400 transition-colors">
                <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>

            {/* Mobile Filter Content */}
            <div className="space-y-6">
              {/* Hazard Types */}
              <div className="space-y-3">
                <h3 className="font-semibold text-slate-300 text-base flex items-center space-x-2">
                  <svg className="w-4 h-4 text-cyan-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <span>Hazard Types</span>
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center space-x-2 cursor-pointer hover:bg-red-500/10 p-3 rounded-lg transition-colors border border-slate-700/50">
                    <input type="checkbox" checked={activeFilters.includes(HazardType.OIL_SPILL)} onChange={() => handleToggleFilter(HazardType.OIL_SPILL)} className="accent-red-500 w-4 h-4" />
                    <span className="flex items-center space-x-2 text-sm">
                      <span className="w-3 h-3 rounded-full bg-red-500 shadow-lg shadow-red-500/50"></span>
                      <span className="text-slate-200">Oil Spills</span>
                    </span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer hover:bg-orange-500/10 p-3 rounded-lg transition-colors border border-slate-700/50">
                    <input type="checkbox" checked={activeFilters.includes(HazardType.DEBRIS)} onChange={() => handleToggleFilter(HazardType.DEBRIS)} className="accent-orange-500 w-4 h-4" />
                    <span className="flex items-center space-x-2 text-sm">
                      <span className="w-3 h-3 rounded-full bg-orange-500 shadow-lg shadow-orange-500/50"></span>
                      <span className="text-slate-200">Debris</span>
                    </span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer hover:bg-cyan-500/10 p-3 rounded-lg transition-colors border border-slate-700/50">
                    <input type="checkbox" checked={activeFilters.includes(HazardType.POLLUTION)} onChange={() => handleToggleFilter(HazardType.POLLUTION)} className="accent-cyan-500 w-4 h-4" />
                    <span className="flex items-center space-x-2 text-sm">
                      <span className="w-3 h-3 rounded-full bg-cyan-500 shadow-lg shadow-cyan-500/50"></span>
                      <span className="text-slate-200">Pollution</span>
                    </span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer hover:bg-violet-500/10 p-3 rounded-lg transition-colors border border-slate-700/50">
                    <input type="checkbox" checked={activeFilters.includes(HazardType.OTHER)} onChange={() => handleToggleFilter(HazardType.OTHER)} className="accent-violet-500 w-4 h-4" />
                    <span className="flex items-center space-x-2 text-sm">
                      <span className="w-3 h-3 rounded-full bg-violet-500 shadow-lg shadow-violet-500/50"></span>
                      <span className="text-slate-200">Other</span>
                    </span>
                  </label>
                </div>
              </div>

              {/* Data Layers */}
              <div className="space-y-3 border-t border-slate-700/50 pt-4">
                <h3 className="font-semibold text-slate-300 text-base flex items-center space-x-2">
                  <svg className="w-4 h-4 text-cyan-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11.707 4.707a1 1 0 00-1.414-1.414L10 9.586 8.707 8.293a1 1 0 00-1.414 0l-2 2a1 1 0 101.414 1.414L8 10.414l1.293 1.293a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span>Data Layers</span>
                </h3>
                <label className="flex items-center space-x-3 cursor-pointer hover:bg-slate-700/30 p-3 rounded-lg transition-colors border border-slate-700/50">
                  <input type="checkbox" checked={showOceanWeather} onChange={() => setShowOceanWeather(!showOceanWeather)} className="accent-cyan-500 w-4 h-4" />
                  <span className="text-slate-200">Ocean Weather</span>
                </label>
                <label className="flex items-center space-x-3 cursor-pointer hover:bg-slate-700/30 p-3 rounded-lg transition-colors border border-slate-700/50">
                  <input type="checkbox" checked={showHeatmap} onChange={() => setShowHeatmap(!showHeatmap)} className="accent-cyan-500 w-4 h-4" />
                  <span className="text-slate-200">Heatmaps</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {!nearbyMode && (
        <MapSidebar
          showHeatmap={showHeatmap}
          onToggleHeatmap={() => setShowHeatmap(!showHeatmap)}
          showSocialMedia={showSocialMedia}
          onToggleSocialMedia={() => setShowSocialMedia(!showSocialMedia)}
          onNavigate={onNavigate}
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          activeFilters={activeFilters}
          onToggleFilter={handleToggleFilter}
          onSelectAllTypes={() => setActiveFilters([HazardType.OIL_SPILL, HazardType.DEBRIS, HazardType.POLLUTION, HazardType.OTHER])}
          onClearTypes={() => setActiveFilters([])}
          minSeverity={minSeverity}
          onMinSeverityChange={setMinSeverity}
          verifiedOnly={verifiedOnly}
          onToggleVerifiedOnly={() => setVerifiedOnly(v => !v)}
          showOceanWeather={showOceanWeather}
          onToggleOceanWeather={() => setShowOceanWeather(!showOceanWeather)}
          onExportCsv={exportCsv}
          onExportGeoJson={exportGeoJson}
          isAnimating={isAnimating}
          onToggleAnimation={toggleAnimation}
          hazardSearch={hazardSearch}
          onHazardSearchChange={setHazardSearch}
          resultCount={filteredHazards.length}
          isCollapsed={isSidebarCollapsed}
          setIsCollapsed={setIsSidebarCollapsed}
        />
      )}

      {/* Nearby (radius) search results panel */}
      {nearbyMode && (
        <div className="absolute top-20 md:top-24 left-2 md:left-4 z-[1600] w-[300px] max-w-[calc(100vw-1rem)] bg-gradient-to-br from-slate-900/97 via-slate-800/97 to-slate-900/97 backdrop-blur-md border border-cyan-500/30 rounded-xl shadow-2xl shadow-cyan-500/20 flex flex-col max-h-[60vh]">
          <div className="p-4 border-b border-slate-700/50 flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">Reports Near You</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {nearbyLoading ? 'Searching…' : `${nearbyResults.length} within ${radiusKm} km`}
              </p>
            </div>
            <button
              onClick={() => setNearbyMode(false)}
              className="text-slate-400 hover:text-cyan-400 text-xl leading-none"
              title="Exit nearby search"
            >
              &times;
            </button>
          </div>

          <div className="px-4 py-3 border-b border-slate-700/50">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-slate-400">Radius</span>
              <span className="text-xs text-cyan-400 font-mono font-semibold">{radiusKm} km</span>
            </div>
            <input
              type="range"
              min={5}
              max={200}
              step={5}
              value={radiusKm}
              onChange={(e) => setRadiusKm(parseInt(e.target.value))}
              className="w-full h-2 bg-slate-700/50 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>

          <div className="overflow-y-auto flex-1 p-2">
            {nearbyLoading ? (
              <div className="flex items-center justify-center py-8 text-slate-400">
                <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              </div>
            ) : nearbyResults.length === 0 ? (
              <p className="text-center text-slate-400 text-sm py-8">No reports within {radiusKm} km.</p>
            ) : (
              <ul className="space-y-1">
                {nearbyResults.map((r) => (
                  <li key={r._id}>
                    <button
                      onClick={() => selectNearby(r)}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-cyan-500/10 transition-colors border border-transparent hover:border-cyan-500/30"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center space-x-2 text-sm text-slate-200">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: HAZARD_COLORS[r.type as HazardType] || '#94a3b8' }}></span>
                          <span>{r.type}</span>
                        </span>
                        <span className="text-xs text-cyan-400 font-mono whitespace-nowrap">{r.distanceKm} km</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 pl-4">
                        Severity {r.severity}/10 · {new Date(r.createdAt || r.timestamp).toLocaleDateString()}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {selectedHazard && (
        <HazardDetailDrawer
          report={selectedHazard}
          onClose={() => setSelectedHazard(null)}
          showWeather={showOceanWeather}
          canBookmark={!!user}
          isBookmarked={bookmarkedIds.has(String(selectedHazard.id))}
          onToggleBookmark={() => toggleBookmark(String(selectedHazard.id))}
          onVerify={handleVerify}
          onFlag={handleFlag}
        />
      )}
      {selectedSocialPost && <SocialMediaCard report={selectedSocialPost} onClose={() => setSelectedSocialPost(null)} />}

      <MapLegend showHeatmap={showHeatmap} sidebarExpanded={!nearbyMode && !isSidebarCollapsed} />

      {/* Navigation controls: zoom, fit-all, reset (desktop). */}
      <div className="hidden md:flex absolute bottom-4 left-1/2 -translate-x-1/2 z-[1500] items-center gap-1 bg-slate-900/90 backdrop-blur-md border border-cyan-500/30 rounded-xl p-1 shadow-2xl shadow-cyan-500/10">
        <button onClick={handleZoomOut} title="Zoom out" className="w-9 h-9 flex items-center justify-center rounded-lg text-cyan-300 hover:bg-cyan-500/15 transition-colors">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg>
        </button>
        <button onClick={handleZoomIn} title="Zoom in" className="w-9 h-9 flex items-center justify-center rounded-lg text-cyan-300 hover:bg-cyan-500/15 transition-colors">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" /></svg>
        </button>
        <span className="w-px h-6 bg-slate-700/70 mx-0.5"></span>
        <button onClick={handleFitAll} disabled={filteredHazards.length === 0} title="Fit all reports" className="w-9 h-9 flex items-center justify-center rounded-lg text-cyan-300 hover:bg-cyan-500/15 transition-colors disabled:opacity-40 disabled:hover:bg-transparent">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /></svg>
        </button>
        <button onClick={handleResetView} title="Reset view" className="w-9 h-9 flex items-center justify-center rounded-lg text-cyan-300 hover:bg-cyan-500/15 transition-colors">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M19 9A8 8 0 0 0 5.6 5.6L4 9m16 6a8 8 0 0 1-13.4 3.4L4 15" /></svg>
        </button>
      </div>

      <button
        onClick={handleToggleNearby}
        disabled={locating}
        className={`fixed bottom-36 md:bottom-40 ${selectedHazard ? 'right-4 md:right-8 lg:right-[calc(28rem+2rem)]' : 'right-4 md:right-8'} z-[1500] flex items-center space-x-2 font-semibold px-4 py-2.5 rounded-xl shadow-2xl border backdrop-blur-sm transition-all duration-300 disabled:opacity-60 ${
          nearbyMode
            ? 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-400'
            : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-300 border-cyan-500/30'
        }`}
        title="Find reports within a radius of your location"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <span className="text-sm">{nearbyMode ? 'Nearby: On' : 'Nearby'}</span>
      </button>

      <button
        onClick={handleLocateMe}
        disabled={locating}
        className={`fixed bottom-20 md:bottom-24 ${selectedHazard ? 'right-4 md:right-8 lg:right-[calc(28rem+2rem)]' : 'right-4 md:right-8'} z-[1500] flex items-center space-x-2 bg-slate-800/90 hover:bg-slate-700 disabled:opacity-60 text-cyan-300 font-semibold px-4 py-2.5 rounded-xl shadow-2xl border border-cyan-500/30 backdrop-blur-sm transition-all duration-300`}
        title="Center the map on your current location"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
        </svg>
        <span className="text-sm">{locating ? 'Locating…' : 'Locate Me'}</span>
      </button>

      <button
        onClick={onReportHazard}
        className={`fixed bottom-4 md:bottom-8 ${selectedHazard ? 'right-4 md:right-8 lg:right-[calc(28rem+2rem)]' : 'right-4 md:right-8'} z-[1500] flex items-center space-x-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold px-4 md:px-6 py-2.5 md:py-3 rounded-xl shadow-2xl shadow-cyan-500/40 transition-all duration-300 hover:scale-105`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 md:h-6 md:w-6" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
        </svg>
        <span className="text-sm md:text-base">Report Hazard</span>
      </button>
    </div>
  );
};
