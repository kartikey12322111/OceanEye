import React, { useState, useRef, useEffect } from 'react';

interface HazardNotification {
  id: string;
  type: string;
  severity: number;
  location: { lat: number; lng: number };
  description: string;
  timestamp: string;
  read: boolean;
}

interface NotificationCenterProps {
  notifications: HazardNotification[];
  onClearAll: () => void;
  onMarkAsRead: (id: string) => void;
}

const severityConfig = (severity: number) => {
  if (severity >= 8) return { color: '#ef4444', label: 'Critical', bg: 'bg-red-500/15', border: 'border-red-500/30', text: 'text-red-400' };
  if (severity >= 5) return { color: '#f97316', label: 'High', bg: 'bg-orange-500/15', border: 'border-orange-500/30', text: 'text-orange-400' };
  if (severity >= 3) return { color: '#eab308', label: 'Medium', bg: 'bg-yellow-500/15', border: 'border-yellow-500/30', text: 'text-yellow-400' };
  return { color: '#22c55e', label: 'Low', bg: 'bg-green-500/15', border: 'border-green-500/30', text: 'text-green-400' };
};

const HAZARD_ICONS: { [key: string]: string } = {
  'Oil Spill': '🛢️',
  'Debris': '🗑️',
  'Pollution': '☁️',
  'Other': '⚠️',
  'default': '🌊',
};

const NotificationCenterComponent: React.FC<NotificationCenterProps> = ({
  notifications,
  onClearAll,
  onMarkAsRead
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter(n => !n.read).length;

  // Close panel on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative flex items-center justify-center" ref={panelRef}>
      {/* Bell Button */}
      <button
        id="notification-bell-btn"
        onClick={() => setIsOpen(!isOpen)}
        className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-all outline-none focus:ring-2 focus:ring-cyan-500/50 ${
          isOpen 
            ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' 
            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
        }`}
        title="Notifications"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <svg 
          xmlns="http://www.w3.org/2000/svg" 
          className={`h-5 w-5 ${unreadCount > 0 ? 'animate-wiggle' : ''}`}
          fill="none" 
          viewBox="0 0 24 24" 
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {/* Unread badge */}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center px-1 shadow-lg shadow-red-800/50 border border-slate-900 leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
        {/* Subtle pulse ring when there are unread */}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500/40 rounded-full animate-ping pointer-events-none"></span>
        )}
      </button>

      {/* Notification Panel */}
      {isOpen && (
        <div 
          id="notification-panel"
          className="absolute top-[calc(100%+12px)] right-0 w-80 md:w-96 bg-slate-900/95 backdrop-blur-2xl border border-slate-700/60 rounded-2xl shadow-2xl shadow-slate-950/60 overflow-hidden z-[9999] animate-slide-down"
          style={{ maxHeight: '480px' }}
        >
          {/* Panel Header */}
          <div className="p-4 border-b border-slate-700/50 flex items-center justify-between bg-slate-800/40">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-cyan-500/20 rounded-lg flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-bold text-sm leading-tight">Hazard Alerts</h3>
                {unreadCount > 0 && (
                  <p className="text-[10px] text-cyan-400 font-medium">{unreadCount} unread alert{unreadCount > 1 ? 's' : ''}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {notifications.length > 0 && (
                <button
                  onClick={onClearAll}
                  className="text-[11px] text-slate-400 hover:text-slate-200 bg-slate-800 hover:bg-slate-700 font-medium px-2.5 py-1 rounded-lg transition border border-slate-700/50"
                >
                  Clear all
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition border border-slate-700/50"
                aria-label="Close notifications"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Notifications List */}
          <div className="overflow-y-auto" style={{ maxHeight: '380px' }}>
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                <div className="w-14 h-14 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 border border-slate-700">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </div>
                <p className="text-slate-400 font-medium text-sm">All clear!</p>
                <p className="text-slate-500 text-xs mt-1">No hazard alerts at the moment</p>
              </div>
            ) : (
              <div className="p-2 space-y-1">
                {notifications.map((notification) => {
                  const config = severityConfig(notification.severity);
                  const icon = HAZARD_ICONS[notification.type] || HAZARD_ICONS.default;
                  return (
                    <div
                      key={notification.id}
                      onClick={() => onMarkAsRead(notification.id)}
                      className={`group relative p-3.5 rounded-xl cursor-pointer transition-all border ${
                        !notification.read
                          ? `${config.bg} ${config.border} hover:brightness-110`
                          : 'bg-slate-800/30 border-transparent hover:bg-slate-800/60 hover:border-slate-700/50'
                      }`}
                    >
                      {/* Unread dot */}
                      {!notification.read && (
                        <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/60"></span>
                      )}

                      <div className="flex items-start gap-3 pr-4">
                        {/* Icon */}
                        <div className={`flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-lg ${notification.read ? 'bg-slate-800' : config.bg} border ${notification.read ? 'border-slate-700' : config.border} shadow-sm`}>
                          {icon}
                        </div>

                        <div className="flex-1 min-w-0">
                          {/* Header row */}
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className={`text-sm font-bold ${notification.read ? 'text-slate-300' : 'text-white'}`}>
                              {notification.type}
                            </span>
                            <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md ${config.bg} ${config.text} border ${config.border}`}>
                              {config.label}
                            </span>
                          </div>

                          {/* Severity bar */}
                          <div className="h-1 w-full bg-slate-700/50 rounded-full overflow-hidden mb-1.5">
                            <div 
                              className="h-full rounded-full transition-all"
                              style={{ 
                                width: `${(notification.severity / 10) * 100}%`, 
                                backgroundColor: config.color 
                              }}
                            />
                          </div>

                          {/* Description */}
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{notification.description}</p>

                          {/* Footer */}
                          <div className="flex items-center gap-3 mt-1.5">
                            <span className="text-[10px] text-slate-500 flex items-center gap-1">
                              <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                              </svg>
                              {notification.location.lat.toFixed(2)}, {notification.location.lng.toFixed(2)}
                            </span>
                            <span className="text-[10px] text-slate-500 ml-auto flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              {new Date(notification.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel Footer */}
          {notifications.length > 0 && (
            <div className="p-3 border-t border-slate-700/50 bg-slate-900/50 text-center">
              <p className="text-[11px] text-slate-500">
                {notifications.length} total alert{notifications.length > 1 ? 's' : ''} · Click to mark as read
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Memoized to prevent unnecessary re-renders from parent socket events
export const NotificationCenter = React.memo(NotificationCenterComponent);
