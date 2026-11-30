import React, { useState } from 'react';
import { Lock, LogIn, ShieldAlert } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';

interface StaffLoginGateProps {
  portalName: 'Admin Panel' | 'Kitchen Display System';
  requiredRoles: Array<'admin' | 'kitchen'>;
  onExitToCustomer: () => void;
  children: React.ReactNode;
}

export const StaffLoginGate: React.FC<StaffLoginGateProps> = ({
  portalName,
  requiredRoles,
  onExitToCustomer,
  children,
}) => {
  const { authReady, user, role, settings, signingIn, signInGoogle, signInStaffEmail, logout } =
    useRestaurant();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-400">Verifying staff credentials...</p>
        </div>
      </div>
    );
  }

  if (user && requiredRoles.includes(role as 'admin' | 'kitchen')) {
    return <>{children}</>;
  }

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInStaffEmail(email, password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(
        msg.includes('operation-not-allowed')
          ? 'Email/Password sign-in is not enabled in Firebase Console. Please use Google Sign-In below.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-emerald-400">
              {settings.restaurantName || 'सर्वज्ञ हॉटेल'}
            </p>
            <h1 className="text-xl font-bold text-white">{portalName}</h1>
          </div>
        </div>

        {user && !requiredRoles.includes(role as 'admin' | 'kitchen') ? (
          <div className="bg-amber-950/60 border border-amber-700/60 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 space-y-1">
                <p className="font-semibold text-sm">Authorized Staff Only</p>
                <p>
                  Signed in as <span className="font-mono">{user.email}</span> (Role:{' '}
                  <span className="font-semibold">{role}</span>).
                </p>
                <p className="text-amber-200/80">
                  User ID: <code className="select-all bg-black/30 px-1 rounded">{user.uid}</code>
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void logout()}
                className="flex-1 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg"
              >
                Switch Account
              </button>
              <button
                type="button"
                onClick={onExitToCustomer}
                className="flex-1 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg"
              >
                Customer Menu
              </button>
            </div>
          </div>
        ) : (
          <>
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Staff Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@sarvagyahotel.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {error && (
                <p className="text-xs text-red-400 bg-red-950/50 border border-red-800/60 rounded-lg p-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || signingIn}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl transition-colors"
              >
                {loading || signingIn ? 'Signing in...' : 'Login with Email'}
              </button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-2 bg-slate-900 text-slate-400">or</span>
              </div>
            </div>

            <button
              type="button"
              disabled={loading || signingIn}
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 disabled:opacity-50 rounded-xl transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {loading || signingIn ? 'Signing in...' : 'Continue with Google Staff Account'}
            </button>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={onExitToCustomer}
                className="text-xs text-slate-400 hover:text-white underline"
              >
                Return to Customer Ordering Website
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
