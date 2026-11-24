import React, { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  UserPlus,
  Search,
  Edit3,
  Power,
  Shield,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { User, UserRole, PaginationMeta } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';

const userFormSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().optional(),
  role: z.enum(['admin', 'manager', 'officer', 'viewer']),
  password: z.string().optional(),
  isActive: z.boolean().default(true),
});

type UserFormValues = z.infer<typeof userFormSchema>;

const ROLE_LABELS: Record<UserRole, { label: string; badge: string }> = {
  admin: {
    label: 'Admin',
    badge:
      'bg-brand-50 text-brand-800 dark:bg-brand-950/70 dark:text-brand-300 border-brand-200/80 dark:border-brand-800',
  },
  manager: {
    label: 'Manager',
    badge:
      'bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200/80 dark:border-sky-800',
  },
  officer: {
    label: 'Marketing Officer',
    badge:
      'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/80 dark:border-amber-800',
  },
  viewer: {
    label: 'Viewer',
    badge:
      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

export const UsersPage: React.FC = () => {
  const { user: currentUser, hasRole } = useAuth();
  const { showToast } = useToast();
  const isAdmin = hasRole('admin');

  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      role: 'officer',
      password: '',
      isActive: true,
    },
  });

  const fetchUsers = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const res = await apiClient.get('/users', {
          params: {
            page,
            limit: 20,
            search: search || undefined,
            role: roleFilter || undefined,
            isActive: statusFilter || undefined,
          },
        });
        setUsers(res.data.data || []);
        if (res.data.meta) setMeta(res.data.meta);
      } catch (err) {
        showToast('Failed to load team', 'error', getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [search, roleFilter, statusFilter, showToast]
  );

  useEffect(() => {
    fetchUsers(1);
  }, [fetchUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    reset({
      name: '',
      email: '',
      phone: '',
      role: 'officer',
      password: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    reset({
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      role: u.role,
      password: '',
      isActive: u.isActive,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: UserFormValues) => {
    setSaving(true);
    try {
      if (editingUser) {
        const payload: Record<string, unknown> = {
          name: values.name,
          email: values.email,
          phone: values.phone,
          role: values.role,
          isActive: values.isActive,
        };
        if (values.password && values.password.trim().length > 0) {
          if (values.password.trim().length < 8) {
            showToast(
              'Password too short',
              'error',
              'New password must be at least 8 characters, or leave blank to keep current password.'
            );
            setSaving(false);
            return;
          }
          payload.password = values.password.trim();
        }
        await apiClient.patch(`/users/${editingUser._id}`, payload);
        showToast('Member updated', 'success', `${values.name} has been updated.`);
      } else {
        if (!values.password || values.password.length < 8) {
          showToast(
            'Password required',
            'error',
            'Please provide a password of at least 8 characters for new users.'
          );
          setSaving(false);
          return;
        }
        await apiClient.post('/users', values);
        showToast('Member added', 'success', `${values.name} added to ODG Marketing Hub.`);
      }
      setModalOpen(false);
      fetchUsers(meta.page);
    } catch (err) {
      showToast('Failed to save member', 'error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u: User) => {
    try {
      await apiClient.patch(`/users/${u._id}/status`, { isActive: !u.isActive });
      showToast(
        u.isActive ? 'Account deactivated' : 'Account activated',
        'info',
        `${u.name} is now ${!u.isActive ? 'active' : 'inactive'}.`
      );
      fetchUsers(meta.page);
    } catch (err) {
      showToast('Action failed', 'error', getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Team
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage accounts and access levels for everyone in your workspace.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            Add member
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or phone..."
            aria-label="Search team members"
            className="input-field pl-10 py-2 text-xs"
          />
        </div>
        <div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="input-field py-2 text-xs"
          >
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="officer">Marketing Officer</option>
            <option value="viewer">Viewer</option>
          </select>
        </div>
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="input-field py-2 text-xs"
          >
            <option value="">All statuses</option>
            <option value="true">Active only</option>
            <option value="false">Inactive only</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
                <th className="py-3.5 px-4">Member</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Phone</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Last sign-in</th>
                {isAdmin && <th className="py-3.5 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={6} className="p-4">
                      <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-slate-500">
                    No team members match your filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr
                    key={u._id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{u.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          ROLE_LABELS[u.role]?.badge
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        {ROLE_LABELS[u.role]?.label || u.role}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {u.phone || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      {u.isActive ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-500">
                          <XCircle className="w-3.5 h-3.5" />
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Edit member"
                            aria-label={`Edit ${u.name}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {u._id !== currentUser?._id && (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(u)}
                              className={`p-1.5 rounded-lg ${
                                u.isActive
                                  ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                  : 'text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              }`}
                              title={u.isActive ? 'Deactivate account' : 'Activate account'}
                              aria-label={
                                u.isActive ? `Deactivate ${u.name}` : `Activate ${u.name}`
                              }
                            >
                              <Power className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {meta.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>
              Page {meta.page} of {meta.totalPages} · {meta.total} members
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => fetchUsers(meta.page - 1)}
                className="px-3 py-1.5 rounded-lg btn-secondary text-xs font-medium"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => fetchUsers(meta.page + 1)}
                className="px-3 py-1.5 rounded-lg btn-secondary text-xs font-medium"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit User Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit ${editingUser.name}` : 'Add team member'}
        subtitle="Set account details and workspace role."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="field-label">Full name *</label>
            <input
              type="text"
              autoFocus
              {...register('name')}
              className="input-field"
              placeholder="e.g. Kwesi Appiah"
            />
            {errors.name && (
              <p className="text-xs text-rose-500 mt-1">{errors.name.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Work email *</label>
              <input
                type="email"
                {...register('email')}
                className="input-field"
                placeholder="kwesi@odgmarketing.com"
              />
              {errors.email && (
                <p className="text-xs text-rose-500 mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="field-label">Phone number</label>
              <input
                type="text"
                {...register('phone')}
                className="input-field"
                placeholder="+233 24 000 0000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="field-label">Role *</label>
              <select {...register('role')} className="input-field">
                <option value="officer">Marketing Officer</option>
                <option value="manager">Manager</option>
                <option value="viewer">Viewer</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div>
              <label className="field-label">
                {editingUser ? 'New password (optional)' : 'Password *'}
              </label>
              <input
                type="password"
                {...register('password')}
                className="input-field"
                placeholder={editingUser ? 'Leave blank to keep current' : 'Min 8 characters'}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="user-active-checkbox"
              type="checkbox"
              disabled={editingUser?._id === currentUser?._id}
              {...register('isActive')}
              className="w-4 h-4 rounded border-slate-300 disabled:opacity-50"
            />
            <label htmlFor="user-active-checkbox" className="text-sm font-medium">
              Account is active
              {editingUser?._id === currentUser?._id && (
                <span className="text-xs text-slate-400 ml-1">(cannot deactivate yourself)</span>
              )}
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-brand"
            >
              {saving ? 'Saving...' : editingUser ? 'Save changes' : 'Add member'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
