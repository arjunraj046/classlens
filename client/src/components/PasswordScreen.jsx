import { useState } from 'react';
import { Aperture, Loader2, Lock } from 'lucide-react';
import { checkPassword } from '../api.js';
import { useApp } from '../AppContext.jsx';
import ErrorAlert from './ErrorAlert.jsx';

export default function PasswordScreen() {
  const { signIn, authMessage } = useApp();
  const [value, setValue] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!value) return;
    setChecking(true);
    setError(null);
    try {
      if (await checkPassword(value)) {
        signIn(value);
      } else {
        setError('Incorrect password. Please try again.');
        setChecking(false);
      }
    } catch (err) {
      setError(
        err.status === 429
          ? err.serverMessage || 'Too many wrong passwords. Please wait and try again.'
          : 'Could not reach the server. Please try again.',
      );
      setChecking(false);
    }
  }

  const message = error || authMessage;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <Aperture className="h-7 w-7 text-indigo-600" />
          <span className="text-xl font-semibold tracking-tight">ClassLens</span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-500" />
            <h1 className="font-semibold">Enter the app password</h1>
          </div>

          {message && (
            <div className="mb-4">
              <ErrorAlert>{message}</ErrorAlert>
            </div>
          )}

          <label htmlFor="password" className="sr-only">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoFocus
            autoComplete="current-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Password"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />

          <button
            type="submit"
            disabled={!value || checking}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checking && <Loader2 className="h-4 w-4 animate-spin" />}
            {checking ? 'Checking…' : 'Continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
