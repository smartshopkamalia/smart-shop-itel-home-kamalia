import React, { useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

export const ChangeAdminPasswordCard: React.FC = () => {
  const {
    staffUsers,
    currentUser,
    isSuperAdmin,
    hasPermission,
    changeAdminPassword
  } = useInventory();

  const canManage = hasPermission('manageSettingsAndUsers');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  if (!canManage || !isSuperAdmin) return null;

  const targetAdmin =
    (currentUser && currentUser.role === 'Admin' ? currentUser : null) ||
    staffUsers.find((u) => u.id === 'USR-ADMIN') ||
    staffUsers.find((u) => u.role === 'Admin' && u.isActive);

  if (!targetAdmin) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!cleanCurrent) {
      setFeedback({ type: 'err', msg: 'Please enter your current Admin password / PIN.' });
      return;
    }
    if (cleanNew.length < 4) {
      setFeedback({
        type: 'err',
        msg: 'New Admin password / PIN must be at least 4 characters long.'
      });
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setFeedback({
        type: 'err',
        msg: 'New password and confirmation password do not match.'
      });
      return;
    }

    const res = changeAdminPassword({
      currentPassword: cleanCurrent,
      newPassword: cleanNew
    });
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not update Admin password.' });
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFeedback({
      type: 'ok',
      msg: `Admin password / PIN for Login ID "@${targetAdmin.username}" updated and saved.`
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Change Admin Password / PIN
            </h3>
            <p className="text-[11px] text-[#475569] mt-0.5">
              Update the startup login password for{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                Login ID: {targetAdmin.username}
              </span>
              . Future logins will require the updated password.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPasswords((prev) => !prev)}
          className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-lg text-[11px] font-semibold flex items-center gap-1.5 self-start sm:self-auto shrink-0"
        >
          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{showPasswords ? 'Hide Characters' : 'Show Characters'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block text-[#475569] font-medium mb-1">
            Current Password / PIN *
          </label>
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Current password"
              autoComplete="current-password"
              className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-[#475569] font-medium mb-1">
            New Password / PIN *
          </label>
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Min 4 characters"
              autoComplete="new-password"
              className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-[#475569] font-medium mb-1">
            Confirm New Password *
          </label>
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Re-enter new password"
              autoComplete="new-password"
              className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              required
            />
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>Update Admin Password</span>
        </button>
      </div>
    </form>
  );
};
