import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  User,
  KeyRound,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  RefreshCw,
  Building2,
  ChevronDown
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

export const StartupLoginScreen: React.FC = () => {
  const { loginUser, cloudAuthReady, firms, activeFirmId } = useInventory();

  const activeFirms = useMemo(
    () => firms.filter((f) => f.isActive !== false),
    [firms]
  );
  const showBranchSelector = activeFirms.length > 1;

  const [selectedFirmId, setSelectedFirmId] = useState<string>(
    () => activeFirmId || activeFirms[0]?.id || ''
  );
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingSubmit, setPendingSubmit] = useState<{
    loginId: string;
    password: string;
    firmId?: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (activeFirms.length === 0) return;
    if (!activeFirms.some((f) => f.id === selectedFirmId)) {
      const preferred =
        activeFirms.find((f) => f.id === activeFirmId)?.id || activeFirms[0].id;
      setSelectedFirmId(preferred);
    }
  }, [activeFirms, activeFirmId, selectedFirmId]);

  const selectedFirm = useMemo(
    () => activeFirms.find((f) => f.id === selectedFirmId) || activeFirms[0] || null,
    [activeFirms, selectedFirmId]
  );

  const isSubmitting = Boolean(pendingSubmit);

  useEffect(() => {
    if (!pendingSubmit || !cloudAuthReady) return;
    const res = loginUser(
      pendingSubmit.loginId,
      pendingSubmit.password,
      pendingSubmit.firmId
    );
    setPendingSubmit(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Invalid Login ID or Password.');
      return;
    }
    setPassword('');
  }, [pendingSubmit, cloudAuthReady, loginUser]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanLoginId = loginId.trim();
    const cleanPassword = password.trim();
    const targetFirmId = showBranchSelector
      ? selectedFirm?.id || selectedFirmId || undefined
      : undefined;

    if (!cleanLoginId || !cleanPassword) {
      setErrorMsg('Please enter both Login ID and Password.');
      return;
    }

    if (!cloudAuthReady) {
      setPendingSubmit({
        loginId: cleanLoginId,
        password: cleanPassword,
        firmId: targetFirmId
      });
      return;
    }

    const res = loginUser(cleanLoginId, cleanPassword, targetFirmId);
    if (!res.ok) {
      setErrorMsg(res.error || 'Invalid Login ID or Password.');
      return;
    }
    setPassword('');
  };

  return (
    <div
      dir="ltr"
      className="min-h-[100dvh] w-full bg-[#F8FAFC] flex flex-col items-center justify-center p-4 sm:p-6 font-sans"
    >
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 pt-7 pb-5 border-b border-[#E2E8F0] bg-[#F8FAFC] text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto mb-3 shadow-sm">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] tracking-tight">
            Sign In
          </h1>
          <p className="text-xs text-[#475569] mt-1">
            {showBranchSelector
              ? 'Select your branch and enter your Login ID and Password'
              : 'Enter your Login ID and Password to continue'}
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {showBranchSelector && (
            <div>
              <label
                htmlFor="pos-login-branch"
                className="block text-xs font-semibold text-[#0F172A] mb-1.5"
              >
                Select Branch / Firm
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="pos-login-branch"
                  value={selectedFirm?.id || selectedFirmId}
                  onChange={(e) => {
                    setSelectedFirmId(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="w-full min-h-[44px] appearance-none bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl pl-9 pr-9 py-2.5 text-sm font-semibold text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  {activeFirms.map((firm) => (
                    <option key={firm.id} value={firm.id}>
                      {firm.firmName} ({firm.branchCode})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#475569] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {selectedFirm && (
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#475569] px-0.5">
                  <span className="truncate">
                    {selectedFirm.address || selectedFirm.firmName}
                  </span>
                  <span className="font-mono font-semibold text-indigo-700 shrink-0 ml-2">
                    {selectedFirm.branchCode}
                  </span>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="pos-login-id"
              className="block text-xs font-semibold text-[#0F172A] mb-1.5"
            >
              Login ID
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="pos-login-id"
                type="text"
                value={loginId}
                onChange={(e) => {
                  setLoginId(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Enter Login ID"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="pos-login-password"
              className="block text-xs font-semibold text-[#0F172A] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="pos-login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Enter Password"
                autoComplete="current-password"
                className="w-full min-h-[44px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl pl-9 pr-11 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-lg"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-700 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[46px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Signing In...</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>Login</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
