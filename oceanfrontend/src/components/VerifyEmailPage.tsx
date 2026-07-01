import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../utils/api';
import { AuthShell } from './AuthShell';

type Status = 'verifying' | 'success' | 'error';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<Status>('verifying');
  const [message, setMessage] = useState('Verifying your email…');
  // Guard against React 18 StrictMode double-invoking the effect in dev.
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (!token) {
      setStatus('error');
      setMessage('This verification link is missing its token.');
      return;
    }

    api
      .verifyEmail(token)
      .then((res) => {
        setStatus('success');
        setMessage(res.message || 'Email verified successfully.');
      })
      .catch((err: any) => {
        setStatus('error');
        setMessage(err.message || 'Verification link is invalid or has expired.');
      });
  }, [token]);

  return (
    <AuthShell title="Email Verification">
      <div className="space-y-6 text-center">
        {status === 'verifying' && (
          <div className="flex flex-col items-center gap-4 text-slate-300">
            <svg className="animate-spin h-8 w-8 text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p>{message}</p>
          </div>
        )}

        {status === 'success' && (
          <div className="p-4 bg-green-500/20 border border-green-500 rounded-lg text-green-200 text-sm">
            ✅ {message}
          </div>
        )}

        {status === 'error' && (
          <div className="p-4 bg-red-500/20 border border-red-500 rounded-lg text-red-300 text-sm">
            {message}
          </div>
        )}

        {status !== 'verifying' && (
          <Link to="/login" className="inline-block text-blue-400 hover:text-blue-300 font-semibold">
            Continue to Sign In →
          </Link>
        )}
      </div>
    </AuthShell>
  );
};
