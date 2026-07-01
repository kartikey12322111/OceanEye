import React from 'react';

export { ToastProvider, useToast } from './Toast';

/* ----------------------------------------------------------------------------
 * Shared UI primitives — the design language for the premium rebrand.
 * Dark, refined, consistent radii/borders/spacing (Linear/Vercel-ish).
 * -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-500/20 border-transparent',
  secondary: 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700',
  ghost: 'bg-transparent hover:bg-slate-800/60 text-slate-300 border-transparent',
  danger: 'bg-red-600 hover:bg-red-500 text-white border-transparent',
};

const BTN_SIZE: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    icon?: React.ReactNode;
  }
> = ({ variant = 'primary', size = 'md', loading, icon, className = '', children, disabled, ...rest }) => (
  <button
    {...rest}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-lg border font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-cyan-500/50 ${BTN_VARIANT[variant]} ${BTN_SIZE[size]} ${className}`}
  >
    {loading ? (
      <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
    ) : icon}
    {children}
  </button>
);

export const Card: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { padded?: boolean; hover?: boolean }
> = ({ padded = true, hover = false, className = '', children, ...rest }) => (
  <div
    {...rest}
    className={`rounded-2xl border border-slate-800 bg-slate-900/60 backdrop-blur-sm shadow-xl shadow-black/10 ${
      hover ? 'transition-colors hover:border-slate-700 hover:bg-slate-900/80' : ''
    } ${padded ? 'p-6' : ''} ${className}`}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<{ title: string; description?: string; action?: React.ReactNode }> = ({ title, description, action }) => (
  <div className="flex items-start justify-between gap-4 mb-5">
    <div>
      <h2 className="text-lg font-semibold text-white tracking-tight">{title}</h2>
      {description && <p className="text-sm text-slate-400 mt-0.5">{description}</p>}
    </div>
    {action}
  </div>
);

export const Input: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string }
> = ({ label, hint, error, className = '', id, ...rest }) => {
  const inputId = id || rest.name;
  return (
    <div>
      {label && <label htmlFor={inputId} className="block text-sm font-medium text-slate-300 mb-1.5">{label}</label>}
      <input
        id={inputId}
        {...rest}
        className={`w-full rounded-lg bg-slate-950/60 border px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 transition-colors ${
          error ? 'border-red-500/60 focus:ring-red-500/40' : 'border-slate-700 focus:ring-cyan-500/50 focus:border-transparent'
        } ${className}`}
      />
      {error ? <p className="text-xs text-red-400 mt-1">{error}</p> : hint ? <p className="text-xs text-slate-500 mt-1">{hint}</p> : null}
    </div>
  );
};

type BadgeTone = 'cyan' | 'green' | 'amber' | 'red' | 'slate' | 'violet';
const BADGE_TONE: Record<BadgeTone, string> = {
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  green: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  red: 'bg-red-500/15 text-red-300 border-red-500/30',
  slate: 'bg-slate-600/20 text-slate-300 border-slate-600/40',
  violet: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
};
export const Badge: React.FC<{ tone?: BadgeTone; className?: string; children: React.ReactNode }> = ({ tone = 'slate', className = '', children }) => (
  <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_TONE[tone]} ${className}`}>{children}</span>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse rounded-md bg-slate-800/80 ${className}`} />
);

export const SkeletonCard: React.FC = () => (
  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-3">
    <Skeleton className="h-5 w-1/3" />
    <Skeleton className="h-4 w-2/3" />
    <Skeleton className="h-4 w-1/2" />
  </div>
);

export const EmptyState: React.FC<{ icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }> = ({ icon, title, description, action }) => (
  <div className="text-center py-14 px-6">
    {icon && <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-400">{icon}</div>}
    <h3 className="text-base font-semibold text-white">{title}</h3>
    {description && <p className="text-sm text-slate-400 mt-1 max-w-sm mx-auto">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center">
    <p className="text-sm text-red-300">{message}</p>
    {onRetry && (
      <button onClick={onRetry} className="mt-3 text-sm font-medium text-red-200 underline underline-offset-2 hover:text-white">
        Try again
      </button>
    )}
  </div>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label?: string }> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-500/50 ${
      checked ? 'bg-cyan-500' : 'bg-slate-700'
    }`}
  >
    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
  </button>
);
