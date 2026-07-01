
import React, { useState, useEffect, useRef } from 'react';
import { HazardType } from '../types';
import { OilSpillIcon, DebrisIcon, PollutionIcon, OtherIcon, LocationIcon } from '../constants';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import { Icon } from 'leaflet';
import { api } from '../utils/api';
import { compressImage } from '../utils/image';
import { useGeolocation } from '../hooks/useGeolocation';

interface ReportHazardWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

const HazardTypeButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  isSelected: boolean;
  onClick: () => void;
}> = ({ icon, label, isSelected, onClick }) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center justify-center space-y-2 p-4 rounded-lg border-2 transition-all duration-200 w-full aspect-square
      ${isSelected ? 'bg-blue-500/20 border-blue-500 text-white' : 'bg-slate-700/50 border-slate-600 hover:border-slate-500 text-slate-300'}`}
  >
    {icon}
    <span className="text-sm font-medium">{label}</span>
  </button>
);

const LocationPicker: React.FC<{
  location: { lat: number; lng: number };
  setLocation: (location: { lat: number; lng: number }) => void;
  centerOnLocation?: boolean;
}> = ({ location, setLocation, centerOnLocation }) => {
  const MapEvents = () => {
    useMapEvents({
      click(e) {
        setLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
      },
    });
    return null;
  };

  const MapCenter = () => {
    const map = useMap();
    useEffect(() => {
      if (centerOnLocation) {
        map.setView([location.lat, location.lng], 13);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, location.lat, location.lng]);
    return null;
  };
  
  const customMarkerIcon = new Icon({
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
    shadowSize: [41, 41]
  });

  return (
    <MapContainer
      center={[location.lat, location.lng]}
      zoom={centerOnLocation ? 13 : 3}
      style={{ height: '100%', width: '100%', borderRadius: '0.5rem' }}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      />
      <Marker position={[location.lat, location.lng]} icon={customMarkerIcon}/>
      <MapEvents />
      <MapCenter />
    </MapContainer>
  );
};


export const ReportHazardWizard: React.FC<ReportHazardWizardProps> = ({ isOpen, onClose, onSubmit }) => {
  const [step, setStep] = useState(1);
  const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'submitting' | 'success'>('idle');
  const [authExpired, setAuthExpired] = useState(false);
  const [hazardType, setHazardType] = useState<HazardType>(HazardType.OIL_SPILL);
  const [severity, setSeverity] = useState(5);
  const [location, setLocation] = useState({ lat: 20.0, lng: 0.0 });
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [useCurrentLocation, setUseCurrentLocation] = useState(false);
  // True while we're waiting for a geolocation fix to come back so we can apply it.
  const [pendingLocate, setPendingLocate] = useState(false);
  const [locationName, setLocationName] = useState<string>('');
  const [fetchingLocationName, setFetchingLocationName] = useState(false);
  const [searchSuggestions, setSearchSuggestions] = useState<Array<{display_name: string; lat: string; lon: string}>>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [nearbyReports, setNearbyReports] = useState<any[]>([]);
  const [checkingNearby, setCheckingNearby] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { latitude, longitude, error: geoError, loading: geoLoading, requestLocation } = useGeolocation();

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSubmissionStatus('idle');
      setAuthExpired(false);
      setErrors({});
      setHazardType(HazardType.OIL_SPILL);
      setSeverity(5);
      setDescription('');
      setImageUrl(null);
      setImageFile(null);
      setErrors({});
      setLocation({ lat: 20.0, lng: 0.0 });
      setSearchQuery('');
      setUseCurrentLocation(false);
      setPendingLocate(false);
      setLocationName('');
      setFetchingLocationName(false);
      setSearchSuggestions([]);
      setIsSearching(false);
      setNearbyReports([]);
      setCheckingNearby(false);
      // Scroll to top when modal opens
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [isOpen]);

  // When a requested geolocation fix arrives, apply it to the picked location
  // and recenter the map. Without this the first "Use My Location" click would
  // do nothing (coords aren't available yet inside the click handler).
  useEffect(() => {
    if (!pendingLocate) return;
    if (latitude != null && longitude != null) {
      setLocation({ lat: latitude, lng: longitude });
      setUseCurrentLocation(true);
      setErrors(prev => ({ ...prev, location: '' }));
      setPendingLocate(false);
    } else if (geoError) {
      // Stop waiting on failure so the button isn't stuck.
      setPendingLocate(false);
    }
  }, [pendingLocate, latitude, longitude, geoError]);

  // Fetch location name from coordinates using reverse geocoding
  const fetchLocationName = async (lat: number, lng: number) => {
    setFetchingLocationName(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
      const response = await fetch(
        `${API_URL}/api/geocode/reverse?lat=${lat}&lon=${lng}`
      );
      
      if (!response.ok) {
        throw new Error('Failed to fetch location');
      }
      
      const data = await response.json();
      if (data.display_name) {
        setLocationName(data.display_name);
      } else if (data.address) {
        const parts = [];
        if (data.address.city) parts.push(data.address.city);
        if (data.address.state) parts.push(data.address.state);
        if (data.address.country) parts.push(data.address.country);
        setLocationName(parts.join(', ') || 'Unknown location');
      } else {
        setLocationName(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      }
    } catch (error) {
      console.error('Error fetching location name:', error);
      // Fallback to coordinates display
      setLocationName(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    } finally {
      setFetchingLocationName(false);
    }
  };

  // Fetch location name when location changes
  useEffect(() => {
    if (location.lat !== 20.0 || location.lng !== 0.0) {
      fetchLocationName(location.lat, location.lng);
    }
  }, [location]);

  // On the confirm step, check for nearby reports of the same type so the user
  // can avoid filing a duplicate of an already-reported hazard.
  useEffect(() => {
    if (step !== 3) return;
    if (location.lat === 20.0 && location.lng === 0.0) return;

    let cancelled = false;
    const checkNearby = async () => {
      setCheckingNearby(true);
      try {
        const res = await api.getNearbyReports(location.lat, location.lng, {
          type: hazardType,
          radius: 25,
          limit: 5,
        });
        if (!cancelled) setNearbyReports(res.data || []);
      } catch (err) {
        console.error('Error checking nearby reports:', err);
        if (!cancelled) setNearbyReports([]);
      } finally {
        if (!cancelled) setCheckingNearby(false);
      }
    };
    checkNearby();
    return () => {
      cancelled = true;
    };
  }, [step, location.lat, location.lng, hazardType]);

  const handleLocationSearch = async (query: string) => {
    if (!query || query.trim().length < 3) {
      setSearchSuggestions([]);
      return;
    }

    // Try to parse coordinates first
    const coordMatch = query.match(/(-?\d+\.?\d*)[,\s]+(-?\d+\.?\d*)/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setLocation({ lat, lng });
        setSearchSuggestions([]);
        setUseCurrentLocation(false);
        return;
      }
    }

    // Search using Nominatim geocoding API
    setIsSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`
      );
      const data = await response.json();
      setSearchSuggestions(data);
    } catch (error) {
      console.error('Error searching location:', error);
      setSearchSuggestions([]);
    } finally {
      setIsSearching(false);
    }
  };

  const selectSearchSuggestion = (suggestion: {display_name: string; lat: string; lon: string}) => {
    setLocation({ lat: parseFloat(suggestion.lat), lng: parseFloat(suggestion.lon) });
    setSearchQuery('');
    setSearchSuggestions([]);
    setUseCurrentLocation(false);
  };

  if (!isOpen) return null;

  const totalSteps = 3;
  const progress = (step / totalSteps) * 100;

  const validateStep = (currentStep: number): boolean => {
    const newErrors: { [key: string]: string } = {};
    
    if (currentStep === 1) {
      if (!location.lat || !location.lng) {
        newErrors.location = 'Please select a location on the map';
      }
    } else if (currentStep === 2) {
      if (!hazardType) {
        newErrors.hazardType = 'Please select a hazard type';
      }
      if (severity < 1 || severity > 10) {
        newErrors.severity = 'Severity must be between 1 and 10';
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep(prev => Math.min(prev + 1, totalSteps));
    }
  };
  
  const handleBack = () => {
    setErrors({});
    setStep(prev => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    setAuthExpired(false);
    setErrors(prev => ({ ...prev, submit: '' }));

    // Reporting a hazard requires being signed in. A logged-in session whose
    // token has expired still *looks* signed in (the app keeps the cached user),
    // so the POST is the first place it surfaces — guard up front for a clear msg.
    if (!localStorage.getItem('token')) {
      setAuthExpired(true);
      setErrors({ submit: 'You need to be signed in to submit a hazard report.' });
      return;
    }

    setSubmissionStatus('submitting');
    try {
      await api.createHazardReport({
        type: hazardType,
        location,
        severity,
        description,
        imageFile: imageFile || undefined,
        imageUrl: imageFile ? undefined : (imageUrl || ''), // Only send imageUrl if no file
      });
      setSubmissionStatus('success');
      setTimeout(() => {
        onSubmit();
      }, 1500);
    } catch (error: any) {
      const msg = String(error?.message || '');
      const isAuth = /invalid token|authentication required|user not found|unauthor|not authorized|jwt|token expired/i.test(msg);
      if (isAuth) {
        setAuthExpired(true);
        setErrors({ submit: 'Your session has expired. Please log in again, then resubmit your report.' });
      } else {
        setErrors({ submit: msg || 'Failed to submit hazard report. Please try again.' });
      }
      setSubmissionStatus('idle');
    }
  };

  // Clear the stale session and send the user to login so they can re-authenticate.
  const handleReLogin = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };
  
  const getStepTitle = () => {
    switch (step) {
      case 1: return 'Pinpoint the Location';
      case 2: return 'Provide Details';
      case 3: return 'Confirm and Submit';
      default: return '';
    }
  };

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <div className="relative h-80 flex flex-col">
            <div className="mb-4 space-y-2">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    if (latitude != null && longitude != null && !pendingLocate) {
                      // Already have a recent fix — apply it immediately.
                      setLocation({ lat: latitude, lng: longitude });
                      setUseCurrentLocation(true);
                      setErrors(prev => ({ ...prev, location: '' }));
                    } else {
                      // Request a fix; the effect above applies it when it arrives.
                      setPendingLocate(true);
                      requestLocation();
                    }
                  }}
                  disabled={geoLoading || pendingLocate}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white text-sm rounded-lg flex items-center space-x-2 transition-colors"
                  title="Browser location may not be accurate. You can search or click on map to adjust."
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                  </svg>
                  <span>{geoLoading || pendingLocate ? 'Getting location...' : 'Use My Location'}</span>
                </button>
                {geoError && (
                  <span className="text-xs text-red-400">{geoError}</span>
                )}
                {useCurrentLocation && latitude && longitude && (
                  <span className="text-xs text-yellow-400">⚠️ Verify location accuracy</span>
                )}
              </div>
              <div className="text-xs text-slate-400 mb-2">
                💡 Click on the map to pinpoint your exact location or search for your city
              </div>
              <div className="relative">
                <input 
                  type="text" 
                  placeholder="Search: 'Jalandhar, Punjab' or enter coordinates" 
                  className="w-full p-3 bg-slate-800/80 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    // Debounce search
                    setTimeout(() => {
                      if (e.target.value === searchQuery) {
                        handleLocationSearch(e.target.value);
                      }
                    }, 500);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery) {
                      handleLocationSearch(searchQuery);
                    }
                  }}
                />
                {isSearching && (
                  <div className="absolute right-3 top-3">
                    <svg className="animate-spin h-5 w-5 text-slate-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  </div>
                )}
                {searchSuggestions.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                    {searchSuggestions.map((suggestion, index) => (
                      <button
                        key={index}
                        onClick={() => selectSearchSuggestion(suggestion)}
                        className="w-full text-left p-3 hover:bg-slate-700 transition-colors border-b border-slate-700 last:border-b-0"
                      >
                        <div className="text-sm text-white">{suggestion.display_name}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex-grow bg-slate-900/50 rounded-lg">
                <LocationPicker 
                  location={location} 
                  setLocation={(loc) => {
                    setLocation(loc);
                    setUseCurrentLocation(false);
                    setErrors(prev => ({ ...prev, location: '' }));
                  }} 
                  centerOnLocation={useCurrentLocation}
                />
            </div>
            {locationName && (
              <div className="mt-2 text-sm text-slate-300 bg-slate-800/50 p-2 rounded">
                <span className="text-slate-400">📍 </span>
                {fetchingLocationName ? 'Fetching location...' : locationName}
              </div>
            )}
            {errors.location && <p className="text-red-400 text-sm mt-2">{errors.location}</p>}
          </div>
        );
      case 2:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-200 mb-3">Hazard Type</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <HazardTypeButton icon={<OilSpillIcon className="w-8 h-8" />} label="Oil Spill" isSelected={hazardType === HazardType.OIL_SPILL} onClick={() => setHazardType(HazardType.OIL_SPILL)} />
                <HazardTypeButton icon={<DebrisIcon className="w-8 h-8" />} label="Debris" isSelected={hazardType === HazardType.DEBRIS} onClick={() => setHazardType(HazardType.DEBRIS)} />
                <HazardTypeButton icon={<PollutionIcon className="w-8 h-8" />} label="Pollution" isSelected={hazardType === HazardType.POLLUTION} onClick={() => setHazardType(HazardType.POLLUTION)} />
                <HazardTypeButton icon={<OtherIcon className="w-8 h-8" />} label="Other" isSelected={hazardType === HazardType.OTHER} onClick={() => setHazardType(HazardType.OTHER)} />
              </div>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-200 mb-3">Severity Level</h3>
              <div className="flex items-center space-x-4">
                <span className="text-sm text-slate-400">Low</span>
                <input type="range" min="1" max="10" value={severity} onChange={(e) => setSeverity(parseInt(e.target.value))} className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500" />
                <span className="text-sm text-slate-400">High</span>
              </div>
               <div className="text-center mt-2 text-slate-300 font-medium">Medium ({severity}/10)</div>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-200 mb-3">Description (Optional)</h3>
              <textarea 
                placeholder="Add any additional details about the hazard..." 
                rows={4} 
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3 bg-slate-800/80 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
             <div>
              <h3 className="text-lg font-semibold text-slate-200 mb-3">Upload Photo (Optional)</h3>
              <input 
                type="file" 
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    // Optimize (resize + compress) in the browser before upload.
                    const optimized = await compressImage(file);
                    setImageFile(optimized);
                    // Create preview URL for display
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setImageUrl(reader.result as string);
                    };
                    reader.readAsDataURL(optimized);
                  } else {
                    setImageFile(null);
                    setImageUrl(null);
                  }
                }}
                className="w-full text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-500/10 file:text-blue-300 hover:file:bg-blue-500/20" 
              />
              {imageUrl && (
                <div className="mt-4">
                  <img src={imageUrl} alt="Preview" className="w-full h-48 object-cover rounded-lg" />
                  <p className="text-xs text-slate-400 mt-2">Image will be uploaded when you submit the report</p>
                </div>
              )}
            </div>
            {errors.hazardType && <p className="text-red-400 text-sm mt-2">{errors.hazardType}</p>}
            {errors.severity && <p className="text-red-400 text-sm mt-2">{errors.severity}</p>}
            {errors.submit && <p className="text-red-400 text-sm mt-2">{errors.submit}</p>}
          </div>
        );
      case 3:
        const getSeverityLabel = (sev: number) => {
          if (sev <= 3) return 'Low';
          if (sev <= 6) return 'Medium';
          if (sev <= 8) return 'High';
          return 'Critical';
        };
        
        return (
          <div className="space-y-4">
            {checkingNearby && (
              <div className="flex items-center space-x-2 text-sm text-slate-400 bg-slate-800/50 rounded-lg p-3">
                <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Checking for nearby reports…</span>
              </div>
            )}
            {!checkingNearby && nearbyReports.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span aria-hidden>⚠️</span>
                  <p className="font-semibold text-amber-300">
                    {nearbyReports.length} similar {nearbyReports.length === 1 ? 'report' : 'reports'} already nearby
                  </p>
                </div>
                <p className="text-xs text-amber-200/80 mb-3">
                  A {hazardType.toLowerCase()} may already have been reported in this area. If this is the same incident, it may be a duplicate — you can still submit if it's a distinct hazard.
                </p>
                <ul className="space-y-2">
                  {nearbyReports.map((r) => (
                    <li key={r._id} className="flex items-center justify-between text-sm bg-slate-800/60 rounded-md px-3 py-2">
                      <span className="text-slate-200">{r.type} · Severity {r.severity}/10</span>
                      <span className="text-slate-400 text-xs whitespace-nowrap ml-3">
                        {r.distanceKm} km away · {new Date(r.createdAt || r.timestamp).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {[
             {label: 'Location', value: `Lat: ${location.lat.toFixed(4)}, Lng: ${location.lng.toFixed(4)}`, icon: <LocationIcon className="w-5 h-5 text-slate-400"/>, step: 1 },
             {label: 'Hazard Type', value: hazardType, icon: <OtherIcon className="w-5 h-5 text-slate-400"/>, step: 2},
             {label: 'Severity', value: `${getSeverityLabel(severity)} (${severity}/10)`, icon: <svg className="w-5 h-5 text-slate-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 15c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1s1 .45 1 1v4c0 .55-.45 1-1 1zm1-8h-2V7h2v2z"/></svg>, step: 2},
             {label: 'Photo', value: imageUrl ? <img src={imageUrl} alt="hazard" className="rounded-md w-full h-24 object-cover"/> : <span className="text-slate-400">No photo uploaded</span>, icon: <svg className="w-5 h-5 text-slate-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>, step: 2},
             {label: 'Description', value: description || <span className="text-slate-400">No description provided</span>, icon: <svg className="w-5 h-5 text-slate-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>, step: 2}
            ].map(item => (
                <div key={item.label} className="flex items-start justify-between p-4 bg-slate-800/50 rounded-lg">
                    <div className="flex items-start">
                        <div className="mr-4 mt-1">{item.icon}</div>
                        <div>
                            <p className="font-semibold text-slate-300">{item.label}</p>
                            <div className="text-slate-100">
                              {item.label === 'Location' && locationName ? (
                                <div>
                                  <div className="text-sm">{locationName}</div>
                                  <div className="text-xs text-slate-400 mt-1">{item.value}</div>
                                </div>
                              ) : (
                                item.value
                              )}
                            </div>
                        </div>
                    </div>
                    <button className="text-sm bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1 rounded-md" onClick={() => setStep(item.step)}>Edit</button>
                </div>
            ))}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[5000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-slate-800/80 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl text-white max-h-[90vh] flex flex-col">
        <div className="p-8 flex-shrink-0">
          <div className="mb-6 flex justify-between items-start">
            <div>
              <h2 className="text-2xl font-bold">Report a New Hazard</h2>
              <p className="text-slate-400">Step {step}: {getStepTitle()}</p>
            </div>
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-white text-2xl leading-none"
              disabled={submissionStatus === 'submitting'}
            >
              &times;
            </button>
          </div>
          <div className="mb-6">
            <div className="w-full bg-slate-700 rounded-full h-1.5">
              <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${progress}%`, transition: 'width 0.5s ease-in-out' }}></div>
            </div>
            <p className="text-right text-sm text-slate-400 mt-2">Step {step} of {totalSteps}</p>
          </div>
        </div>
        <div 
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-8 pb-4"
          style={{ maxHeight: 'calc(90vh - 200px)' }}
        >
          <div className="min-h-[300px]">
            {renderStepContent()}
          </div>
        </div>
        <div className="bg-slate-900/50 px-8 py-4 rounded-b-2xl space-y-3">
          {errors.submit && (
            <div className="flex items-start gap-3 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
              <div className="flex-1">
                <span>{errors.submit}</span>
                {authExpired && (
                  <button onClick={handleReLogin} className="mt-2 block px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-md transition-colors">
                    Log in again
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="flex justify-between items-center">
          <button onClick={handleBack} disabled={step === 1} className="px-6 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
            &larr; Back
          </button>
          {step < totalSteps && (
            <button onClick={handleNext} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-semibold transition-colors">
              Next &rarr;
            </button>
          )}
          {step === totalSteps && (
            <div className="flex items-center space-x-2">
                 {submissionStatus === 'idle' && (
                    <button onClick={handleSubmit} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-semibold transition-colors">
                      Submit Report
                    </button>
                  )}
                  {submissionStatus === 'submitting' && (
                    <button disabled className="px-6 py-2 bg-blue-500/50 rounded-lg font-semibold flex items-center">
                      <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Submitting...
                    </button>
                  )}
                  {submissionStatus === 'success' && (
                    <button disabled className="px-6 py-2 bg-green-600 rounded-lg font-semibold flex items-center">
                       <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      Success
                    </button>
                  )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
