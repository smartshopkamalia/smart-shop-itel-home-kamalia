import React, { useState } from 'react';
import {
  X,
  UserCheck,
  Shield,
  LogOut,
  KeyRound,
  AlertCircle,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { StaffUser } from '../types/inventory';

interface UserLoginSwitchModalProps {
  isOpen: boolean;
  isLockScreen?: boolean;
  onClose: () => void;
}

export const UserLoginSwitchModal: React.FC<UserLoginSwitchModalProps> = ({
  isOpen,
  isLockScreen = false,
  onClose
}) => {
  const {
    staffUsers,
    currentUser,
    activeShift,
    shopSettings,
    loginUser,
    logoutUser
  } = useInventory();

  const activeAccounts = staffUsers.filter((u) => u.isActive);
  const [selectedUser, setSelectedUser] = useState<StaffUser | null>(null);
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [pinInput, setPinInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen && !isLockScreen) return null;

  const handleSelectProfile = (user: StaffUser) => {
    setSelectedUser(user);
    setUsernameInput(user.username);
    setPinInput('');
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const targetKey = usernameInput.trim() || selectedUser?.username || '';
    if (!targetKey) {
      setErrorMsg('Select a staff profile or enter username.');
      return;
    }
    if (!pinInput.trim()) {
      setErrorMsg('Enter PIN or password to sign in.');
      return;
    }
    const res = loginUser(targetKey, pinInput);
    if (!res.ok) {
      setErrorMsg(res.error || 'Login failed.');
      return;
    }
    setPinInput('');
    onClose();
  };

  const handleSignOutLock = () => {
    setSelectedUser(null);
    setUsernameInput('');
    setPinInput('');
    setErrorMsg(null);
    logoutUser();
    onClose();
  };

  const shiftDurationText = (() => {
    if (!activeShift) return null;
    const mins = Math.max(
      1,
      Math.round((Date.now() - new Date(activeShift.loginTime).getTime()) / 60000)
    );
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return hrs > 0 ? `${hrs}h ${remMins}m` : `${remMins}m`;
  })();

  return (
    <div
      className={`fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 ${
        isLockScreen ? 'bg-slate-900/80 backdrop-blur-md' : 'bg-slate-900/50 backdrop-blur-sm'
      }`}
    >
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                {isLockScreen
                  ? `${shopSettings.shopName} — Staff Sign In`
                  : 'Switch Staff User / Shift Session'}
              </h3>
              <p className="text-[11px] text-[#475569]">
                {currentUser
                  ? `Active: ${currentUser.name} (${currentUser.role}) · Shift ${shiftDurationText || '1m'}`
                  : 'Select your staff profile and enter PIN to start your shift'}
              </p>
            </div>
          </div>

          {!isLockScreen && (
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5">
          {/* Active Shift Status Banner */}
          {currentUser && activeShift && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-bold text-emerald-900">
                    Online: {currentUser.name} ({currentUser.role}) · Cloud Synced
                  </div>
                  <div className="text-[11px] text-emerald-700 flex items-center gap-2 mt-0.5">
                    <Clock className="w-3 h-3" />
                    <span>
                      Signed in at{' '}
                      {new Date(activeShift.loginTime).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}{' '}
                      · Active {shiftDurationText}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOutLock}
                className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>End Shift / Lock Terminal</span>
              </button>
            </div>
          )}

          {/* Staff Profile Picker */}
          <div>
            <div className="text-xs font-semibold text-[#0F172A] mb-2">
              Quick Staff Profile Select
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeAccounts.map((user) => {
                const isSelected = selectedUser?.id === user.id;
                const isOnlineNow = currentUser?.id === user.id;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => handleSelectProfile(user)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-400'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F172A] truncate">
                        {user.name}
                      </div>
                      <div className="text-[11px] text-[#475569] font-mono truncate">
                        @{user.username} · {user.role}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded whitespace-nowrap ${
                        isOnlineNow
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-white text-[#475569] border border-[#E2E8F0]'
                      }`}
                    >
                      {isOnlineNow ? 'Online' : user.role}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Staff Username / ID
                </label>
                <div className="relative">
                  <Shield className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. admin, cashier"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  PIN / Password
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Enter PIN"
                    autoFocus
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                    required
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="min-h-[44px] sm:min-h-0 w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Sign In &amp; Start Shift</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
