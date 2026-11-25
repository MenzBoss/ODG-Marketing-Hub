import React, { useState } from 'react';
import { UserCircle, Lock, Palette, Sun, Moon, Monitor } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiClient, getErrorMessage } from '../../api/client';

const ROLE_DISPLAY: Record<string, string> = {
  admin: 'Admin',
  manager: 'Manager',
  officer: 'Marketing Officer',
  viewer: 'Viewer',
};

export const ProfilePage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const { override, resolvedScheme, setSchemeOverride } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = phone.trim();
    if (cleanedPhone && !/^\d{10}$/.test(cleanedPhone)) {
      showToast('Invalid phone number', 'error', 'Phone number must be exactly 10 digits.');
      return;
    }
    setSavingProfile(true);
    try {
      await apiClient.patch('/auth/me/profile', { name, phone: cleanedPhone });
      await refreshProfile();
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast('Failed to update profile', 'error', getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match', 'error', 'Please confirm your new password.');
      return;
    }
    setSavingPassword(true);
    try {
      await apiClient.patch('/auth/me/password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated', 'success', 'Your account password has been changed.');
    } catch (err) {
      showToast('Password change failed', 'error', getErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Profile
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Update your personal details, password, and display appearance.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Details Card */}
        <div className="surface-card p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400">
              <UserCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Account details
              </h2>
              <p className="text-xs text-slate-500">
                {user?.role ? ROLE_DISPLAY[user.role] || user.role : ''}
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="field-label">Work email</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="input-field bg-slate-100/80 dark:bg-slate-950/80 text-slate-500 cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="profile-name" className="field-label">
                Full name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="profile-phone" className="field-label">
                Phone number (10 digits)
              </label>
              <input
                id="profile-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="input-field tabular-nums"
                placeholder="0240000000"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {savingProfile ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        </div>

        {/* Password Change Card */}
        <div className="surface-card p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Password
              </h2>
              <p className="text-xs text-slate-500">Keep your account secure</p>
            </div>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label htmlFor="current-password" className="field-label">
                Current password
              </label>
              <input
                id="current-password"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="new-password" className="field-label">
                New password (min 8 characters)
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="confirm-password" className="field-label">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input-field"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {savingPassword ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </div>
      </div>

      {/* Appearance Selector */}
      <div className="surface-card p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
            <p className="text-xs text-slate-500">
              Match your device theme or choose Light or Dark mode.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setSchemeOverride(null)}
            className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors ${
              override === null
                ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <Monitor className="w-5 h-5 text-brand-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">System</p>
              <p className="text-xs text-slate-500">Currently {resolvedScheme}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSchemeOverride('light')}
            className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors ${
              override === 'light'
                ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <Sun className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Light</p>
              <p className="text-xs text-slate-500">Always light</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSchemeOverride('dark')}
            className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors ${
              override === 'dark'
                ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <Moon className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Dark</p>
              <p className="text-xs text-slate-500">Always dark</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
