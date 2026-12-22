import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import type { AuthStatusResponse, SafeAdministrator } from '../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';

interface LoginViewProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (admin: SafeAdministrator) => void;
}

const LOGIN_HERO_IMAGE = '/src/assets/images/parking_login_hero_1797980669735.jpg';

export function LoginView({ authStatus, onAuthenticated }: LoginViewProps) {
  const isSetup = authStatus.needsSetup;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const payload = isSetup
        ? { email: email.trim(), fullName: fullName.trim(), password }
        : { email: email.trim(), password };
      const data = await apiRequest<{ token: string; admin: SafeAdministrator }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(data.token);
      onAuthenticated(data.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Visual Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0F172A] overflow-hidden items-stretch">
        {!imgFailed ? (
          <img
            src={LOGIN_HERO_IMAGE}
            alt="Modern multi-level smart parking facility interior"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-90"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0F172A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/35 to-[#0F172A]/20 flex flex-col justify-between p-12">
          <div>
            <span className="font-display text-xl font-bold tracking-tight text-white">
              ParkLedger
            </span>
          </div>

          <div className="max-w-md space-y-4">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold text-white leading-tight tracking-tight">
              Automated parking operations with live bay visibility.
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed">
              Manage vehicle registration, slot allocation across zones, real-time duration and fee calculation, exit billing, and downloadable daily revenue reports from a single desk.
            </p>
            <div className="pt-4 border-t border-white/15 flex items-center gap-6 text-xs text-slate-300 tabular-nums">
              <div>
                <p className="text-white font-semibold text-base font-mono">48 Bays</p>
                <p className="text-slate-300/80 mt-0.5">4 vehicle zones</p>
              </div>
              <div>
                <p className="text-white font-semibold text-base font-mono">Rs. 50–150</p>
                <p className="text-slate-300/80 mt-0.5">Configurable hourly rates</p>
              </div>
              <div>
                <p className="text-white font-semibold text-base font-mono">PDF &amp; XLSX</p>
                <p className="text-slate-300/80 mt-0.5">Revenue reporting</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <span className="font-display text-xl font-bold tracking-tight text-[#101828]">
              ParkLedger
            </span>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 sm:p-10">
            <div className="mb-8">
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mb-5">
                {isSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#101828] tracking-tight">
                {isSetup ? 'Set up administrator account' : 'Sign in to ParkLedger'}
              </h2>
              <p className="text-sm text-[#475467] mt-2 leading-relaxed">
                {isSetup
                  ? 'Create the primary administrator login to unlock the parking dashboard and secure all operations.'
                  : authStatus.passcodeConfigured
                  ? 'Enter your email and the configured administrator passcode to access the facility console.'
                  : 'Enter your administrator credentials to manage parking slots, entries, exits, and reports.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-6 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSetup && (
                <div>
                  <label htmlFor="admin-name" className="block text-sm font-medium text-[#344054] mb-1.5">
                    Full name
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Muhammad Ahmed"
                    className="w-full h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] transition-colors"
                  />
                </div>
              )}

              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-[#344054] mb-1.5">
                  Email address
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required={!authStatus.passcodeConfigured || isSetup}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@parkledger.local"
                  autoComplete="email"
                  className="w-full h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] transition-colors"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-sm font-medium text-[#344054] mb-1.5">
                  {authStatus.passcodeConfigured && !isSetup ? 'Administrator passcode' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSetup ? 'Minimum 6 characters' : 'Enter your password'}
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    className="w-full h-11 rounded-lg border border-[#D0D5DD] bg-white pl-3.5 pr-10 text-sm text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#101828] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <div>
                  <label htmlFor="admin-confirm-password" className="block text-sm font-medium text-[#344054] mb-1.5">
                    Confirm password
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    className="w-full h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] transition-colors"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>
                  {submitting
                    ? isSetup
                      ? 'Creating account...'
                      : 'Signing in...'
                    : isSetup
                    ? 'Create Account & Continue'
                    : 'Sign In to Dashboard'}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {isSetup && (
              <p className="text-xs text-[#667085] mt-6 leading-relaxed">
                Your facility ships with 42 sample demo vehicles and 30 days of sample revenue history so you can explore charts and live simulation immediately. Real records you add stay cleanly separated.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
