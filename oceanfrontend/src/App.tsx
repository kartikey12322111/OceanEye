
import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { Page, type User } from './types';
import { ToastProvider } from './ui';
import { io, Socket } from 'socket.io-client';

/**
 * Route components are code-split with React.lazy so each page ships in its own
 * chunk and is only downloaded when the user navigates to it. This keeps the
 * initial bundle small (the heavy MapPage/Leaflet & Analytics/Recharts code no
 * longer loads on first paint).
 */
const named = <T extends Record<string, any>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K
) => lazy(() => loader().then((m) => ({ default: m[key] })));

const HomePage = named(() => import('./components/HomePage'), 'HomePage');
const MapPage = named(() => import('./components/MapPage'), 'MapPage');
const NewsFeedPage = named(() => import('./components/NewsFeedPage'), 'NewsFeedPage');
const AnalyticsPage = named(() => import('./components/AnalyticsPage'), 'AnalyticsPage');
const LoginPage = named(() => import('./components/LoginPage'), 'LoginPage');
const SignupPage = named(() => import('./components/SignupPage'), 'SignupPage');
const ProfilePage = named(() => import('./components/ProfilePage'), 'ProfilePage');
const LeaderboardPage = named(() => import('./components/LeaderboardPage'), 'LeaderboardPage');
const ActivityPage = named(() => import('./components/ActivityPage'), 'ActivityPage');
const SettingsPage = named(() => import('./components/SettingsPage'), 'SettingsPage');
const GovernmentAlertsPage = named(() => import('./components/GovernmentAlertsPage'), 'GovernmentAlertsPage');
const AdminDashboard = named(() => import('./components/AdminDashboard'), 'AdminDashboard');
const ManageReports = named(() => import('./components/ManageReports'), 'ManageReports');
const ManageUsers = named(() => import('./components/ManageUsers'), 'ManageUsers');
const ManageAlerts = named(() => import('./components/ManageAlerts'), 'ManageAlerts');
const ForgotPasswordPage = named(() => import('./components/ForgotPasswordPage'), 'ForgotPasswordPage');
const ResetPasswordPage = named(() => import('./components/ResetPasswordPage'), 'ResetPasswordPage');
const VerifyEmailPage = named(() => import('./components/VerifyEmailPage'), 'VerifyEmailPage');

// These are always mounted (not route-gated), so keep them eagerly imported.
import { ReportHazardWizard } from './components/ReportHazardWizard';
import { api } from './utils/api';

/** Lightweight fallback shown while a lazily-loaded route chunk downloads. */
const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-slate-950 flex items-center justify-center">
    <svg className="animate-spin h-8 w-8 text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  </div>
);

interface RouteErrorBoundaryProps {
  children: React.ReactNode;
}

interface RouteErrorBoundaryState {
  error: Error | null;
}

class RouteErrorBoundary extends React.Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Route render failed:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-red-500/40 bg-slate-900 rounded-xl p-6 shadow-xl">
            <h1 className="text-2xl font-bold text-red-300 mb-3">Page failed to load</h1>
            <p className="text-slate-300 mb-4">
              The route crashed while rendering. Try refreshing the page. If it continues, check the browser console for details.
            </p>
            <pre className="text-sm text-red-200 bg-slate-950 rounded-lg p-3 overflow-auto">
              {this.state.error.message}
            </pre>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const AppContent: React.FC = () => {
  const navigate = useNavigate();
  const [isReporting, setIsReporting] = useState(false);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  // Hydrate the session synchronously so protected routes (e.g. /profile) don't
  // flash a redirect to /login on a direct load or refresh before an effect runs.
  const [user, setUser] = useState<User | null>(() => {
    try {
      const t = localStorage.getItem('token');
      const u = localStorage.getItem('user');
      return t && u ? (JSON.parse(u) as User) : null;
    } catch {
      return null;
    }
  });
  const [, setToken] = useState<string | null>(() => localStorage.getItem('token'));
  const [, setSocket] = useState<Socket | null>(null);
  // 'connected' once the realtime channel is live; 'reconnecting' while the
  // client is retrying after a drop. Drives the live-alerts status banner.
  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [hazardNotifications, setHazardNotifications] = useState<any[]>([]);

  // Load latest hazards on mount to populate notification bell
  useEffect(() => {
    const loadRecentNotifications = async () => {
      try {
        const readIds = JSON.parse(localStorage.getItem('readHazards') || '[]');
        const res = await api.getHazardReports({ limit: 10 });
        if (res.data && Array.isArray(res.data)) {
          const formatted = res.data.map((hazard: any) => ({
            id: hazard._id || hazard.id,
            type: hazard.type,
            severity: hazard.severity,
            location: hazard.location,
            description: hazard.description,
            timestamp: hazard.createdAt,
            // check if ID was marked read in this browser
            read: readIds.includes(hazard._id || hazard.id)
          }));
          setHazardNotifications(formatted);
        }
      } catch (err) {
        console.error('Failed to fetch recent hazards for notifications', err);
      }
    };
    loadRecentNotifications();
  }, []);

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';
    const socketConnection = io(socketUrl, {
      transports: ['polling', 'websocket'],
      path: '/socket.io',
      // Resilient auto-reconnect with backoff so brief network drops recover
      // on their own (the listeners below surface the state to the UI).
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 10000,
    });

    socketConnection.on('connect', () => {
      console.log('✅ Connected to Socket.io server');
      setSocketStatus('connected');
    });

    socketConnection.on('disconnect', () => {
      console.log('❌ Disconnected from Socket.io server');
      setSocketStatus('reconnecting');
    });

    socketConnection.io.on('reconnect_attempt', () => {
      setSocketStatus('reconnecting');
    });

    socketConnection.io.on('reconnect', () => {
      console.log('🔄 Reconnected to Socket.io server');
      setSocketStatus('connected');
    });

    // Listen for hazard alerts
    socketConnection.on('hazard-reported', (hazard: any) => {
      console.log('🚨 New hazard reported:', hazard);

      // Add to notifications
      setHazardNotifications(prev => [{
        id: hazard.id,
        type: hazard.type,
        severity: hazard.severity,
        location: hazard.location,
        description: hazard.description,
        timestamp: new Date().toISOString(),
        read: false
      }, ...prev]);

      // Show browser notification if permission granted
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('🌊 Ocean Hazard Alert', {
          body: `${hazard.type} reported nearby - Severity: ${hazard.severity}/10`,
          icon: '/ocean-icon.png',
          tag: hazard.id
        });
      }
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (storedToken && storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser) as User;
        setToken(storedToken);
        setUser(parsedUser);
        console.log('Loaded user from localStorage:', parsedUser);
      } catch (error) {
        console.warn('Clearing invalid saved user session:', error);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setToken(null);
        setUser(null);
      }
    }
  }, []);

  // Handlers are wrapped in useCallback so the page components below receive
  // stable function references and don't re-render on every parent render.
  const handleNavigate = useCallback((page: Page) => {
    const routes: Record<Page, string> = {
      [Page.HOME]: '/',
      [Page.MAP]: '/map',
      [Page.NEWS]: '/news',
      [Page.ANALYTICS]: '/analytics',
      [Page.LOGIN]: '/login',
      [Page.SIGNUP]: '/signup',
      [Page.PROFILE]: '/profile',
      [Page.GOVERNMENT_ALERTS]: '/government-alerts',
      [Page.LEADERBOARD]: '/leaderboard',
      [Page.ACTIVITY]: '/activity',
      [Page.SETTINGS]: '/settings',
    };
    navigate(routes[page]);
  }, [navigate]);

  const handleLogin = useCallback((authToken: string) => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      setUser(parsedUser);
      console.log('User logged in:', parsedUser);
    }
    setToken(authToken);
    navigate('/map');
  }, [navigate]);

  const handleLogout = useCallback(() => {
    // Revoke the refresh token server-side, then clear all local session state.
    api.logout().finally(() => {
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      setUser(null);
      setToken(null);
      navigate('/');
    });
  }, [navigate]);

  const handleReportSubmit = useCallback(() => {
    setIsReporting(false);
    setShowSuccessToast(true);
    setTimeout(() => setShowSuccessToast(false), 5000);
    window.dispatchEvent(new Event('hazardReportSubmitted'));
  }, []);

  // Stable callbacks so the memoized NotificationCenter doesn't re-render needlessly.
  const handleClearNotifications = useCallback(() => {
    setHazardNotifications(prev => prev.map(n => ({...n, read: true})));
    const readIds = hazardNotifications.map(n => n.id);
    const existing = JSON.parse(localStorage.getItem('readHazards') || '[]');
    localStorage.setItem('readHazards', JSON.stringify(Array.from(new Set([...existing, ...readIds]))));
  }, [hazardNotifications]);
  const handleMarkNotificationRead = useCallback((id: string) => {
    setHazardNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    const existing = JSON.parse(localStorage.getItem('readHazards') || '[]');
    if (!existing.includes(id)) {
      localStorage.setItem('readHazards', JSON.stringify([...existing, id]));
    }
  }, []);

  return (
    <>
      <RouteErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage onNavigate={handleNavigate} user={user} onLogout={handleLogout} />} />
            <Route path="/map" element={<MapPage onReportHazard={() => setIsReporting(true)} onNavigate={handleNavigate} user={user} notifications={hazardNotifications} onClearNotifications={handleClearNotifications} onMarkNotificationRead={handleMarkNotificationRead} />} />
            <Route path="/news" element={<NewsFeedPage onNavigate={handleNavigate} user={user} />} />
            <Route path="/analytics" element={<AnalyticsPage onNavigate={handleNavigate} user={user} />} />
            <Route path="/login" element={<LoginPage onNavigate={handleNavigate} onLogin={handleLogin} />} />
            <Route path="/signup" element={<SignupPage onNavigate={handleNavigate} onLogin={handleLogin} />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/profile" element={user ? <ProfilePage onNavigate={handleNavigate} user={user} onLogout={handleLogout} /> : <Navigate to="/login" />} />
            <Route path="/government-alerts" element={<GovernmentAlertsPage onNavigate={handleNavigate} user={user} />} />
            <Route path="/leaderboard" element={<LeaderboardPage onNavigate={handleNavigate} user={user} />} />
            <Route path="/activity" element={<ActivityPage onNavigate={handleNavigate} user={user} />} />
            <Route path="/settings" element={user ? <SettingsPage onNavigate={handleNavigate} user={user} onLogout={handleLogout} /> : <Navigate to="/login" />} />

            {/* Admin Routes - Protected */}
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/reports" element={<ManageReports />} />
            <Route path="/admin/users" element={<ManageUsers />} />
            <Route path="/admin/alerts" element={<ManageAlerts />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>

      <ReportHazardWizard
        isOpen={isReporting}
        onClose={() => setIsReporting(false)}
        onSubmit={handleReportSubmit}
      />
      {/* Moved NotificationCenter inside actual headers rather than absolute app root */}

      {socketStatus === 'reconnecting' && (
        <div className="fixed bottom-5 left-5 z-50 bg-amber-500/20 backdrop-blur-md border border-amber-400 text-amber-100 px-4 py-2 rounded-lg shadow-lg flex items-center space-x-2">
          <svg className="animate-spin h-4 w-4 text-amber-300" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
          <span className="text-sm font-medium">Reconnecting to live alerts…</span>
        </div>
      )}
      {showSuccessToast && (
        <div className="fixed top-5 right-5 z-50 bg-green-500/20 backdrop-blur-md border border-green-400 text-white px-6 py-4 rounded-xl shadow-lg flex items-center space-x-4">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-green-300" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
          </svg>
          <div>
            <p className="font-bold">Hazard Report Submitted</p>
            <p className="text-sm text-green-200">Thank you for helping keep our oceans safe.</p>
          </div>
          <button onClick={() => setShowSuccessToast(false)} className="text-green-200 hover:text-white">&times;</button>
        </div>
      )}
    </>
  );
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </BrowserRouter>
  );
};

export default App;
