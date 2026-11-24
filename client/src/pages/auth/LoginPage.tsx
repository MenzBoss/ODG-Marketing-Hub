import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail, ArrowRight, ShieldCheck, BarChart3, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../api/client';
import { BrandLogo } from '../../components/common/BrandLogo';

const loginFormSchema = z.object({
  email: z.string().email('Enter a valid work email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

const DEMO_ACCOUNTS = [
  {
    role: 'Admin',
    email: 'admin@odgmarketing.com',
    password: 'Password123!',
    icon: ShieldCheck,
  },
  {
    role: 'Manager',
    email: 'manager@odgmarketing.com',
    password: 'Password123!',
    icon: BarChart3,
  },
  {
    role: 'Officer',
    email: 'kofi@odgmarketing.com',
    password: 'Password123!',
    icon: Users,
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as any)?.from?.pathname || '/';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: 'admin@odgmarketing.com',
      password: 'Password123!',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      await login(values.email, values.password);
      showToast('Welcome back!', 'success', 'Signed in to ODG Marketing Hub.');
      navigate(from, { replace: true });
    } catch (err) {
      showToast('Sign in failed', 'error', getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoAccount = (email: string, password: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase — Static Full-Viewport Split */}
      <div className="hidden lg:flex lg:col-span-6 lg:h-screen flex-col bg-slate-950 text-white border-r border-slate-800/80 relative overflow-hidden">
        {/* Hero Photo fills available top space cleanly with zero page scroll */}
        <div className="relative w-full flex-1 min-h-0 overflow-hidden bg-slate-950">
          <img
            src="/login-hero.jpg"
            alt="ODG Marketing Hub team reviewing GPS tracking routes"
            className="w-full h-full object-cover object-[50%_35%]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/80 via-slate-950/30 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent"
          />

          {/* Brand Header */}
          <div className="absolute top-0 inset-x-0 z-10 flex items-center gap-3 px-8 xl:px-12 pt-6">
            <BrandLogo size="md" className="ring-2 ring-white/90 shadow-md" />
            <div>
              <span className="text-base font-bold tracking-tight text-white block leading-tight drop-shadow-sm">
                ODG Marketing Hub
              </span>
              <span className="text-xs text-slate-200/90 font-medium drop-shadow-sm">
                Vehicle Tracking (GPS) & IT Support
              </span>
            </div>
          </div>
        </div>

        {/* Compact Lower Copy & Metrics — Fits Comfortably Within 100vh */}
        <div className="relative z-10 shrink-0 px-8 xl:px-12 pb-6 pt-2 space-y-4">
          <div className="max-w-lg">
            <div className="inline-flex items-center gap-2 mb-2.5">
              <span className="w-7 h-1 rounded-full bg-brand-500" aria-hidden="true" />
              <span className="text-xs font-semibold text-brand-400">
                Marketing & Sales Workspace
              </span>
            </div>

            <h1 className="text-2xl xl:text-3xl font-bold tracking-tight text-white leading-tight">
              See which channels actually bring in customers.
            </h1>
            <p className="text-slate-300 mt-2 text-xs xl:text-sm leading-relaxed">
              Follow every enquiry from first message to closed sale — across social media,
              referrals, calls, and walk-ins — all in one calm workspace.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 max-w-lg p-4 rounded-2xl bg-slate-900/90 border border-slate-800/90">
            <div>
              <p className="text-xl font-bold text-brand-400 tabular-nums">17+</p>
              <p className="text-xs text-slate-400 mt-0.5">Lead channels</p>
            </div>
            <div>
              <p className="text-xl font-bold text-brand-400 tabular-nums">7</p>
              <p className="text-xs text-slate-400 mt-0.5">Pipeline stages</p>
            </div>
            <div>
              <p className="text-xl font-bold text-emerald-400">Live</p>
              <p className="text-xs text-slate-400 mt-0.5">ROI & targets</p>
            </div>
          </div>

          <div className="text-[11px] text-slate-500">
            © {new Date().getFullYear()} ODG Solutions
          </div>
        </div>
      </div>

      {/* Right Sign-In Form — Static Centered Viewport */}
      <div className="lg:col-span-6 lg:h-screen lg:overflow-hidden flex items-center justify-center p-6 sm:p-8 lg:p-10 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md space-y-6">
          <div>
            <div className="flex lg:hidden items-center gap-3 mb-5">
              <BrandLogo size="md" />
              <span className="text-lg font-bold tracking-tight">ODG Marketing Hub</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Sign in with your work account to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="field-label">
                Work email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                  className="input-field pl-10 py-2.5"
                  placeholder="you@odgmarketing.com"
                />
              </div>
              {errors.email && (
                <p className="text-xs text-rose-500 mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="field-label mb-0">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  {...register('password')}
                  className="input-field pl-10 py-2.5"
                  placeholder="••••••••"
                />
              </div>
              {errors.password && (
                <p className="text-xs text-rose-500 mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 btn-brand"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick Role Switcher for Demo & Testing */}
          <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2.5">
              Try a demo account
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acct) => {
                const Icon = acct.icon;
                return (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => fillDemoAccount(acct.email, acct.password)}
                    className="text-left p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 hover:border-brand-500 dark:hover:border-brand-500 bg-white dark:bg-slate-900 transition-colors group"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400">
                        {acct.role}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-1">{acct.email}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
