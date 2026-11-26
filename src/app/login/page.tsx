'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { isDemoMode } from '@/lib/demo-data';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const supabase = createClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (isDemoMode()) {
      router.replace('/dashboard');
      setLoading(false);
      return;
    }

    try {
      const signIn = supabase.auth.signInWithPassword({ email, password });
      const timeout = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Sign-in is taking too long. Check your internet connection and try again.')), 20000);
      });
      const { error } = await Promise.race([signIn, timeout]);

      if (error) {
        setError(error.message);
        return;
      }

      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the server. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-3 sm:p-6">
      <div className="w-full max-w-md py-4 sm:py-8">
        {/* Logo / Brand */}
        <div className="text-center mb-6 sm:mb-8">
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-3 sm:mb-4 flex items-center justify-center">
            <img src="/logo.png" alt="EPC Logo" className="w-16 h-16 sm:w-20 sm:h-20 object-contain rounded-full" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-black">Everything by Prayer</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">Church Growth Dashboard</p>
        </div>

        {/* Demo Mode Banner */}
        {isDemoMode() && (
          <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-orange-50 border border-orange-200 rounded-xl text-center">
            <p className="text-xs sm:text-sm text-orange-700 font-medium">Demo Mode Active</p>
            <p className="text-[11px] sm:text-xs text-orange-600 mt-0.5">Click Sign In to enter the dashboard with sample data</p>
          </div>
        )}

        {/* Login Form */}
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-5 sm:p-8">
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required={!isDemoMode()}
                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition text-black"
                placeholder="you@epc.church"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={!isDemoMode()}
                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition text-black"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-gradient-to-r from-orange-400 to-orange-600 text-white font-semibold rounded-lg hover:from-orange-500 hover:to-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="text-orange-600 font-medium hover:text-orange-700">
              Create Account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
