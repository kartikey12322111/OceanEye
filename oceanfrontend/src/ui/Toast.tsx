import React, { createContext, useCallback, useContext, useState } from 'react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  title?: string;
  message: string;
}

interface ToastApi {
  toast: (t: { variant?: ToastVariant; title?: string; message: string; duration?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export const useToast = (): ToastApi => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a <ToastProvider>');
  return ctx;
};

const VARIANT: Record<ToastVariant, { ring: string; icon: React.ReactNode; accent: string }> = {
  success: {
    ring: 'border-emerald-500/40',
    accent: 'text-emerald-400',
    icon: <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />,
  },
  error: {
    ring: 'border-red-500/40',
    accent: 'text-red-400',
    icon: <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />,
  },
  info: {
    ring: 'border-cyan-500/40',
    accent: 'text-cyan-400',
    icon: <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />,
  },
};

const ToastCard: React.FC<{ item: ToastItem; onClose: () => void }> = ({ item, onClose }) => {
  const v = VARIANT[item.variant];
  return (
    <div
      role="status"
      className={`pointer-events-auto animate-slide-in flex items-start gap-3 rounded-xl border ${v.ring} bg-slate-900/95 backdrop-blur-md px-4 py-3 shadow-2xl shadow-black/40`}
    >
      <svg className={`w-5 h-5 mt-0.5 flex-shrink-0 ${v.accent}`} fill="currentColor" viewBox="0 0 20 20">{v.icon}</svg>
      <div className="flex-1 min-w-0">
        {item.title && <p className="text-sm font-semibold text-white">{item.title}</p>}
        <p className="text-sm text-slate-300">{item.message}</p>
      </div>
      <button onClick={onClose} className="text-slate-500 hover:text-slate-200 transition-colors text-lg leading-none">&times;</button>
    </div>
  );
};

let idSeq = 0;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: number) => setItems(prev => prev.filter(t => t.id !== id)), []);

  const push = useCallback<ToastApi['toast']>((t) => {
    const id = ++idSeq;
    setItems(prev => [...prev, { id, variant: t.variant || 'info', title: t.title, message: t.message }]);
    window.setTimeout(() => remove(id), t.duration ?? 4000);
  }, [remove]);

  const api: ToastApi = {
    toast: push,
    success: (message, title) => push({ variant: 'success', message, title }),
    error: (message, title) => push({ variant: 'error', message, title }),
    info: (message, title) => push({ variant: 'info', message, title }),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
        {items.map(t => <ToastCard key={t.id} item={t} onClose={() => remove(t.id)} />)}
      </div>
    </ToastContext.Provider>
  );
};
