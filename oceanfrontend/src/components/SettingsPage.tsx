import React, { useEffect, useState } from 'react';
import { Page, type User, type UserPreferences } from '../types';
import { api } from '../utils/api';
import { Button, Card, CardHeader, Input, Toggle, Skeleton, useToast } from '../ui';

interface SettingsPageProps {
  onNavigate: (page: Page) => void;
  user: User | null;
  onLogout: () => void;
}

const DEFAULT_PREFS: UserPreferences = { emailAlerts: true, browserAlerts: true, proximityRadiusKm: 10 };

export const SettingsPage: React.FC<SettingsPageProps> = ({ onNavigate, user, onLogout }) => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFS);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    api.getUserProfile()
      .then(res => { if (!cancelled) setPrefs(res.user?.preferences || DEFAULT_PREFS); })
      .catch(() => { if (!cancelled) toast.error('Could not load your settings.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const savePrefs = async (next: UserPreferences) => {
    setPrefs(next); // optimistic
    setSavingPrefs(true);
    try {
      await api.updateSettings(next);
      toast.success('Preferences saved.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const toggleBrowserAlerts = async (value: boolean) => {
    if (value && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    savePrefs({ ...prefs, browserAlerts: value });
  };

  const changePassword = async () => {
    setPwError(null);
    if (!pw.current || !pw.next) { setPwError('Fill in your current and new password.'); return; }
    if (pw.next !== pw.confirm) { setPwError('New passwords do not match.'); return; }
    const pattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,}$/;
    if (!pattern.test(pw.next)) {
      setPwError('Password must include an uppercase letter, a lowercase letter, a number, and a special character (@$!%*?&).');
      return;
    }
    setSavingPw(true);
    try {
      await api.changePassword(pw.current, pw.next);
      toast.success('Password updated.');
      setPw({ current: '', next: '', confirm: '' });
    } catch (err: any) {
      setPwError(err.message || 'Failed to update password.');
    } finally {
      setSavingPw(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Card className="text-center max-w-sm">
          <p className="text-slate-400 mb-4">Please log in to manage your settings.</p>
          <Button onClick={() => onNavigate(Page.LOGIN)}>Log in</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <header className="border-b border-slate-800 bg-slate-900/40 backdrop-blur-sm">
        <div className="container mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => onNavigate(Page.HOME)}>
            <svg className="w-7 h-7 text-cyan-400" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zM12 4c-2.31 0-4.43.9-6 2.37L12 13.5l6-7.13C16.43 4.9 14.31 4 12 4z" /></svg>
            <span className="text-lg font-bold text-white tracking-tight">OceanGuard</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate(Page.PROFILE)}>Back to profile</Button>
        </div>
      </header>

      <main className="container mx-auto px-6 py-10">
        <div className="max-w-2xl mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Settings</h1>
            <p className="text-slate-400 mt-1">Manage how OceanGuard alerts you, and your account security.</p>
          </div>

          {/* Notifications */}
          <Card>
            <CardHeader title="Notifications" description="Choose how you want to hear about new hazards near you." />
            {loading ? (
              <div className="space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Email alerts</p>
                    <p className="text-xs text-slate-400">Get an email when a hazard is reported near your saved location.</p>
                  </div>
                  <Toggle checked={prefs.emailAlerts} onChange={(v) => savePrefs({ ...prefs, emailAlerts: v })} label="Email alerts" />
                </div>
                <div className="border-t border-slate-800" />
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Browser notifications</p>
                    <p className="text-xs text-slate-400">Show a desktop notification for live hazard alerts.</p>
                  </div>
                  <Toggle checked={prefs.browserAlerts} onChange={toggleBrowserAlerts} label="Browser notifications" />
                </div>
                <div className="border-t border-slate-800" />
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-sm font-medium text-white">Proximity radius</p>
                      <p className="text-xs text-slate-400">Alert me about hazards within this distance of my location.</p>
                    </div>
                    <span className="text-sm font-semibold text-cyan-300 font-mono">{prefs.proximityRadiusKm} km</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={200}
                    step={1}
                    value={prefs.proximityRadiusKm}
                    onChange={(e) => setPrefs(p => ({ ...p, proximityRadiusKm: parseInt(e.target.value) }))}
                    onMouseUp={() => savePrefs(prefs)}
                    onTouchEnd={() => savePrefs(prefs)}
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                  />
                </div>
                {savingPrefs && <p className="text-xs text-slate-500">Saving…</p>}
              </div>
            )}
          </Card>

          {/* Security */}
          <Card>
            <CardHeader title="Password" description="Use a strong, unique password." />
            <div className="space-y-4">
              <Input label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw(p => ({ ...p, current: e.target.value }))} />
              <Input label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw(p => ({ ...p, next: e.target.value }))} hint="Min 6 chars with upper, lower, number & special character." />
              <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw(p => ({ ...p, confirm: e.target.value }))} error={pwError || undefined} />
              <div className="flex justify-end">
                <Button onClick={changePassword} loading={savingPw}>Update password</Button>
              </div>
            </div>
          </Card>

          {/* Account */}
          <Card>
            <CardHeader title="Account" description={user.email} />
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Sign out of this device.</p>
              <Button variant="danger" onClick={onLogout}>Log out</Button>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
};
