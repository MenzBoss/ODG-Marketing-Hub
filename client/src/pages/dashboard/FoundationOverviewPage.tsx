import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Users,
  Layers,
  CheckCircle2,
  ArrowRight,
  Compass,
  Kanban,
  BarChart3,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const FoundationOverviewPage: React.FC = () => {
  const { user, settings, hasRole } = useAuth();

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-800 to-brand-950 text-white border border-slate-800 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-brand-500/20 text-brand-300 border border-brand-500/30 mb-3">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Phase 1 Foundation Active
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, {user?.name}
            </h2>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Signed in as <strong className="uppercase text-brand-300">{user?.role}</strong>.
              Authentication, RBAC permissions, User Management, Audit Logging, and System
              Settings are live.
            </p>
          </div>
          {hasRole('admin', 'manager') && (
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm shrink-0 btn-brand"
            >
              <Users className="w-4 h-4" />
              Manage Team & Roles
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Configured Pipeline Stages & Service Types Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2.5 mb-4">
            <Layers className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <h3 className="text-base font-bold">Configured Sales Pipeline Stages</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Default stages configured in MongoDB Settings for Lead conversion & stage history
            tracking:
          </p>
          <div className="flex flex-wrap gap-2">
            {(settings?.pipelineStages || []).map((stage, idx) => (
              <div
                key={stage.name}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: stage.color }}
                />
                <span>
                  {idx + 1}. {stage.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2.5 mb-4">
            <ShieldCheck className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <h3 className="text-base font-bold">Service Lines & RBAC Matrix</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Configured ODG Service Lines:
          </p>
          <div className="flex flex-wrap gap-2 mb-5">
            {(settings?.serviceTypes || []).map((srv) => (
              <span
                key={srv}
                className="px-3 py-1 rounded-lg bg-brand-500/10 text-brand-700 dark:text-brand-300 border border-brand-500/20 text-xs font-semibold"
              >
                {srv}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="font-bold text-brand-600 dark:text-brand-400">Admin</p>
              <p className="text-slate-500 mt-0.5">Full control & audit</p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="font-bold text-sky-600 dark:text-sky-400">Manager</p>
              <p className="text-slate-500 mt-0.5">All KPIs & targets</p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="font-bold text-amber-600 dark:text-amber-400">Officer</p>
              <p className="text-slate-500 mt-0.5">Own leads & tasks</p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="font-bold text-purple-600 dark:text-purple-400">Viewer</p>
              <p className="text-slate-500 mt-0.5">Executive read-only</p>
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Modules Roadmap */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Channels & Campaigns',
            desc: '17 lead sources + campaign spend logging',
            icon: Compass,
            to: '/channels',
          },
          {
            title: 'Leads Kanban & Table',
            desc: 'Drag-and-drop stages, timeline & follow-ups',
            icon: Kanban,
            to: '/leads',
          },
          {
            title: 'KPI Engine & Targets',
            desc: 'CPL, CPA, ROI, Sales Cycle & MoM/YoY trends',
            icon: BarChart3,
            to: '/targets',
          },
          {
            title: 'Reports & Exports',
            desc: '9 reports exportable to PDF, Excel & CSV',
            icon: FileSpreadsheet,
            to: '/reports',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              to={card.to}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-3">
                <Icon className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold group-hover:text-brand-600 dark:group-hover:text-brand-400">
                {card.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
