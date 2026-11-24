import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, KeyRound } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { BrandLogo } from '../../components/common/BrandLogo';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetTokenPreview, setResetTokenPreview] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/forgot-password', { email });
      setResetTokenPreview(res.data?.data?.resetTokenPreview || null);
      setSubmitted(true);
      showToast('Reset request processed', 'info');
    } catch (err) {
      showToast('Request failed', 'error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <div>
            <h1 className="text-xl font-bold">Reset your password</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enter your work email address and we will generate a password reset token.
            </p>
          </div>
        </div>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  placeholder="you@odgmarketing.com"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-sm btn-brand"
            >
              {loading ? 'Generating token...' : 'Send Reset Token'}
            </button>
          </form>
        ) : (
          <div className="p-4 rounded-xl bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800/70 space-y-3">
            <p className="text-xs text-slate-700 dark:text-slate-200">
              If an active account exists for <strong>{email}</strong>, a reset token has been
              issued.
            </p>
            {resetTokenPreview && (
              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">
                  Dev Mode Reset Token:
                </p>
                <code className="text-xs font-mono text-brand-600 dark:text-brand-400 break-all">
                  {resetTokenPreview}
                </code>
                <div className="mt-2">
                  <Link
                    to={`/reset-password?token=${resetTokenPreview}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Proceed to Reset Password Page →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Sign In
        </Link>
      </div>
    </div>
  );
};
