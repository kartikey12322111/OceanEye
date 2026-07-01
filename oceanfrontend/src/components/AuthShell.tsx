import React from 'react';

/** Shared branded card layout used by the standalone auth pages. */
export const AuthShell: React.FC<{
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div
    className="min-h-screen bg-slate-900 flex items-center justify-center p-4"
    style={{ backgroundImage: "url('https://picsum.photos/seed/oceanbg/1920/1080')" }}
  >
    <div className="bg-black/50 absolute inset-0" />
    <div className="relative z-10 w-full max-w-md">
      <div className="bg-slate-800/90 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl p-8">
        <div className="flex items-center justify-center mb-8">
          <svg className="w-12 h-12 text-blue-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zM12 4c-2.31 0-4.43.9-6 2.37L12 13.5l6-7.13C16.43 4.9 14.31 4 12 4z" />
          </svg>
          <span className="text-2xl font-bold text-white ml-2">OceanGuard</span>
        </div>
        <h2 className="text-3xl font-bold text-white mb-2 text-center">{title}</h2>
        {subtitle && <p className="text-slate-400 text-center mb-8">{subtitle}</p>}
        {children}
      </div>
    </div>
  </div>
);
