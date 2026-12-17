import React, { useState } from 'react';
import { KeyRound, LogOut, ShieldCheck, UserPlus } from 'lucide-react';
import { Modal } from '@craft/ui';
import { useWorkspace } from '../../context/WorkspaceContext';

export function AuthModal() {
  const {
    authUser,
    hasRegisteredUsers,
    authModalOpen,
    setAuthModalOpen,
    registerAccount,
    loginAccount,
    logoutAccount,
  } = useWorkspace();

  const [mode, setMode] = useState<'login' | 'register'>(() =>
    hasRegisteredUsers ? 'login' : 'register'
  );
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    const result =
      mode === 'register'
        ? await registerAccount({
            email: email.trim(),
            displayName: displayName.trim() || email.split('@')[0],
            password,
          })
        : await loginAccount({ email: email.trim(), password });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error || 'Authentication failed.');
      return;
    }
    setEmail('');
    setDisplayName('');
    setPassword('');
  };

  return (
    <Modal
      open={authModalOpen}
      title={authUser ? 'Workspace Account & Session' : 'Local MikroORM Account'}
      subtitle={
        authUser
          ? 'Authenticated via salted scrypt hash + SHA-256 in-memory Bearer session token.'
          : !hasRegisteredUsers
            ? 'First registered account automatically claims the Workspace Owner role.'
            : 'Sign in or register a member account backed by local MikroORM _users.'
      }
      onClose={() => {
        setError(null);
        setAuthModalOpen(false);
      }}
    >
      {authUser ? (
        <div className="space-y-4">
          <div className="border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--craft-lime)]" />
                <span className="text-sm font-semibold text-[var(--craft-text)]">
                  {authUser.displayName}
                </span>
              </div>
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 border border-[var(--craft-accent)] text-[var(--craft-accent)]">
                {authUser.role}
              </span>
            </div>
            <p className="font-mono text-xs text-[var(--craft-text-secondary)]">{authUser.email}</p>
            <p className="text-[11px] text-[var(--craft-text-muted)]">
              Session token is held strictly in React memory (never persisted to browser storage).
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              className="px-3.5 py-2 border border-[var(--craft-border)] text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => void logoutAccount()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--craft-danger)] text-xs text-[var(--craft-danger)] hover:bg-[var(--craft-danger)]/10 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex border border-[var(--craft-border)] bg-[var(--craft-bg)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium cursor-pointer ${
                mode === 'register'
                  ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)] border border-[var(--craft-border-strong)]'
                  : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              {!hasRegisteredUsers ? 'Claim Owner' : 'Register'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium cursor-pointer ${
                mode === 'login'
                  ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)] border border-[var(--craft-border-strong)]'
                  : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--craft-text-muted)] mb-1"
                >
                  Display Name
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Elena Vance"
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--craft-text-muted)] mb-1"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@foundry.lab"
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--craft-text-muted)] mb-1"
              >
                Password (min 8 chars)
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-[var(--craft-danger)]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-[var(--craft-text-muted)]">
                {!hasRegisteredUsers
                  ? 'No owner registered yet.'
                  : 'Preview mode remains active until signed in.'}
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'Authenticating...'
                  : mode === 'register'
                    ? !hasRegisteredUsers
                      ? 'Create Owner Account'
                      : 'Register Member'
                    : 'Sign In'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );
}
