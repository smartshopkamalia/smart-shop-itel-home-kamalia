import React, { useEffect, useState } from 'react';
import { ShieldAlert, Trash2, X, KeyRound } from 'lucide-react';

interface DeleteConfirmCodeModalProps {
  isOpen: boolean;
  title: string;
  itemLabel: string;
  warningText?: string;
  details?: Array<{ label: string; value: string }>;
  onConfirm: () => void;
  onCancel: () => void;
}

const generateFourDigitCode = (): string =>
  Math.floor(1000 + Math.random() * 9000).toString();

export const DeleteConfirmCodeModal: React.FC<DeleteConfirmCodeModalProps> = ({
  isOpen,
  title,
  itemLabel,
  warningText,
  details,
  onConfirm,
  onCancel
}) => {
  const [verificationCode, setVerificationCode] = useState<string>(() =>
    generateFourDigitCode()
  );
  const [typedCode, setTypedCode] = useState('');

  useEffect(() => {
    if (isOpen) {
      setVerificationCode(generateFourDigitCode());
      setTypedCode('');
    }
  }, [isOpen, itemLabel]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isCodeMatched = typedCode.trim() === verificationCode;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCodeMatched) return;
    onConfirm();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-rose-50 border-b border-rose-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-rose-800">
            <span className="w-7 h-7 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-rose-700 hover:text-rose-900 hover:bg-rose-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
          <div className="space-y-1.5">
            <p className="text-[#475569]">
              You are about to permanently delete:
            </p>
            <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl font-bold text-sm text-[#0F172A]">
              {itemLabel}
            </div>
            {warningText && (
              <p className="text-[11px] text-rose-700 bg-rose-50/70 border border-rose-200 rounded-lg px-3 py-2 leading-relaxed">
                {warningText}
              </p>
            )}
          </div>

          {details && details.length > 0 && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 space-y-1.5">
              {details.map((d, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#475569]">{d.label}</span>
                  <span className="font-mono font-semibold text-[#0F172A] text-right">
                    {d.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 4-Digit Security Code Display */}
          <div className="p-3.5 bg-slate-900 text-white rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-300 font-semibold">
                  Confirmation Code
                </div>
                <div className="text-[11px] text-slate-400">
                  Type this 4-digit code below
                </div>
              </div>
            </div>
            <div
              className="px-3.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg font-mono font-extrabold text-lg tracking-[0.35em] text-amber-300 select-all tabular-nums"
              aria-label={`Verification code ${verificationCode}`}
            >
              {verificationCode}
            </div>
          </div>

          {/* Code Input */}
          <div>
            <label className="block text-[#475569] font-semibold mb-1.5">
              Enter 4-Digit Confirmation Code to Unlock Delete *
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={typedCode}
              onChange={(e) => setTypedCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Enter 4-digit code..."
              className={`w-full bg-[#F8FAFC] border rounded-xl px-4 py-2.5 text-center font-mono font-bold text-base tracking-[0.4em] text-[#0F172A] focus:outline-none focus:bg-white transition-colors ${
                typedCode.length === 4
                  ? isCodeMatched
                    ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                    : 'border-rose-500 ring-2 ring-rose-500/20'
                  : 'border-[#E2E8F0] focus:border-indigo-500'
              }`}
            />
            {typedCode.length === 4 && !isCodeMatched && (
              <p className="text-[11px] text-rose-600 font-semibold mt-1">
                Code does not match {verificationCode}. Please check and re-enter.
              </p>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isCodeMatched}
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Permanently</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
