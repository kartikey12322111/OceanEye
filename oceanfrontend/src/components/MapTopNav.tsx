import React, { useState, useRef, useEffect } from 'react';
import { Page, type User } from '../types';
import { NotificationCenter } from './NotificationCenter';

interface LocationSuggestion {
  display_name: string;
  lat: string;
  lon: string;
  type: string;
  importance: number;
}

export interface MapTopNavProps {
  onSearch: (lat: number, lon: number, name: string) => void;
  onNavigate: (page: Page) => void;
  user: User | null;
  onRefresh: () => void;
  notifications?: any[];
  onClearNotifications?: () => void;
  onMarkNotificationRead?: (id: string) => void;
}

export const MapTopNav: React.FC<MapTopNavProps> = ({ 
  onSearch, 
  onNavigate, 
  user, 
  onRefresh, 
  notifications = [], 
  onClearNotifications, 
  onMarkNotificationRead 
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const fetchLocationSuggestions = async (query: string) => {
    if (!query.trim() || query.length < 3) {
      setSuggestions([]);
      return;
    }

    try {
      setIsSearching(true);
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&addressdetails=1`,
        {
          headers: {
            'User-Agent': 'OceanHazardWatch/1.0',
            'Accept': 'application/json',
          },
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      setSuggestions(data);
      setShowSuggestions(true);
    } catch (error) {
      console.error('Error fetching location suggestions:', error);
      setSuggestions([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchInputChange = (value: string) => {
    setSearchQuery(value);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      fetchLocationSuggestions(value);
    }, 300);
  };

  const handleSuggestionClick = (suggestion: LocationSuggestion) => {
    const lat = parseFloat(suggestion.lat);
    const lon = parseFloat(suggestion.lon);
    setSearchQuery(suggestion.display_name);
    setShowSuggestions(false);
    setSuggestions([]);
    onSearch(lat, lon, suggestion.display_name);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (suggestions.length > 0) {
      handleSuggestionClick(suggestions[0]);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  return (
    <header className="absolute top-0 left-0 right-0 z-[2000] p-4 md:p-6 pointer-events-none">
      <div className="container mx-auto max-w-7xl">
        <div className="flex flex-row items-center justify-between gap-4 pointer-events-auto">
          {/* Logo / Brand */}
          <div 
            className="flex items-center space-x-3 cursor-pointer bg-slate-900/80 hover:bg-slate-800/90 backdrop-blur-xl px-5 py-3 rounded-2xl border border-slate-700/50 shadow-xl shadow-slate-950/50 transition-all duration-300 group" 
            onClick={() => onNavigate(Page.HOME)}
          >
            <div className="bg-gradient-to-tr from-cyan-600 to-blue-500 rounded-xl p-1.5 shadow-lg shadow-cyan-500/20 group-hover:shadow-cyan-500/40 transition-shadow">
              <svg className="w-5 h-5 md:w-6 md:h-6 text-white" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zM12 4c-2.31 0-4.43.9-6 2.37L12 13.5l6-7.13C16.43 4.9 14.31 4 12 4z" />
              </svg>
            </div>
            <span className="hidden lg:block text-lg font-extrabold tracking-tight text-white group-hover:text-cyan-50 transition-colors">
              Ocean Watch
            </span>
          </div>

          {/* Centered Search Bar */}
          <div className="flex-1 max-w-2xl" ref={searchContainerRef}>
            <form onSubmit={handleSearch} className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-slate-400 group-focus-within:text-cyan-400 transition-colors" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Search coordinates, oceans, islands..."
                value={searchQuery}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                className="block w-full bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-2xl py-3.5 pl-11 pr-12 text-sm text-slate-200 placeholder-slate-500 hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 shadow-xl shadow-slate-950/50 transition-all duration-300"
                autoComplete="off"
              />
              <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                {isSearching ? (
                  <svg className="animate-spin h-4 w-4 text-cyan-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 bg-slate-800 px-2 py-1 rounded-md border border-slate-700">⌘K</span>
                )}
              </div>

              {/* Suggestions Dropdown */}
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute mt-2 w-full bg-slate-800/95 backdrop-blur-xl border border-slate-700 rounded-2xl shadow-2xl overflow-hidden z-50 animate-slide-in">
                  <div className="py-2">
                    {suggestions.map((suggestion, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleSuggestionClick(suggestion)}
                        className="w-full text-left px-5 py-3 hover:bg-slate-700/50 focus:bg-slate-700/50 transition-colors flex items-start space-x-3 group outline-none"
                      >
                        <div className="mt-0.5 bg-slate-900/50 p-1.5 rounded-lg group-hover:bg-cyan-500/20 group-hover:text-cyan-400 transition-colors text-slate-400">
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                          </svg>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-200 group-hover:text-white transition-colors truncate">
                            {suggestion.display_name}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {suggestion.type} • {parseFloat(suggestion.lat).toFixed(4)}, {parseFloat(suggestion.lon).toFixed(4)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center space-x-3 bg-slate-900/80 backdrop-blur-xl p-2 rounded-2xl border border-slate-700/50 shadow-xl shadow-slate-950/50">
            <button
              onClick={onRefresh}
              className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-all shadow-sm outline-none focus:ring-2 focus:ring-cyan-500/50 group"
              title="Refresh Data"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 group-hover:rotate-180 transition-transform duration-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>

            <NotificationCenter
              notifications={notifications}
              onClearAll={onClearNotifications || (() => {})}
              onMarkAsRead={onMarkNotificationRead || (() => {})}
            />

            <div className="w-px h-6 bg-slate-700/50 mx-1"></div>

            {user?.role === 'admin' && (
              <button
                onClick={() => window.location.assign('/admin')}
                className="hidden md:flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-blue-400 text-sm font-semibold rounded-lg border border-blue-500/30 transition-colors mr-2"
                title="Admin Dashboard"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                <span>Admin Panel</span>
              </button>
            )}

            {user ? (
              <button 
                onClick={() => onNavigate(Page.PROFILE)}
                className="relative overflow-hidden w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-600 to-blue-700 flex items-center justify-center text-white font-bold shadow-lg shadow-cyan-900/30 hover:shadow-cyan-900/50 hover:-translate-y-0.5 transition-all outline-none focus:ring-2 focus:ring-cyan-500/50"
              >
                {(user.name || user.email || '?').charAt(0).toUpperCase()}
              </button>
            ) : (
              <button 
                onClick={() => onNavigate(Page.LOGIN)} 
                className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-900/30 hover:shadow-cyan-900/50 hover:-translate-y-0.5 transition-all outline-none focus:ring-2 focus:ring-cyan-500/50"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
