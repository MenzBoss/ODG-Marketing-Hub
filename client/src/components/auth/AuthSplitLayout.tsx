import React from 'react';
import { BrandLogo } from '../common/BrandLogo';

interface AuthSplitLayoutProps {
  children: React.ReactNode;
}

export const AuthSplitLayout: React.FC<AuthSplitLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase — Static Full-Viewport Split */}
      <div className="hidden lg:flex lg:col-span-6 lg:h-screen flex-col bg-slate-950 text-white border-r border-slate-800/80 relative overflow-hidden">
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

        {/* Lower Copy & Workspace Highlights */}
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
              <p className="text-xl font-bold text-brand-400 tabular-nums">5</p>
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

      {/* Right Auth Form Column */}
      <div className="lg:col-span-6 lg:h-screen lg:overflow-y-auto flex items-center justify-center p-6 sm:p-8 lg:p-10 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
};
