import React, { useState } from 'react';
import {
  X,
  Smartphone,
  Download,
  Copy,
  Check,
  ExternalLink,
  Share,
  CheckCircle2
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallModal: React.FC<InstallModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!isOpen) return null;

  const currentAppUrl = window.location.origin + window.location.pathname;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(currentAppUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleInstallClick = async () => {
    const success = await install();
    if (success) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[92dvh] sm:my-6">
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 sm:px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">
                Install CellularPOS App
              </h3>
              <p className="text-xs text-[#475569] truncate">
                Standalone app experience on Android, iPhone & Desktop
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-xl transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {isInstalled && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 font-semibold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>CellularPOS is already running in standalone installed app mode on this device.</span>
            </div>
          )}

          {/* Direct 1-Tap Browser Install */}
          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center border border-emerald-200 shrink-0">
                  1
                </span>
                <h4 className="font-bold text-sm text-[#0F172A]">
                  1-Tap Install on Android & Desktop
                </h4>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                Recommended
              </span>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              Install CellularPOS directly from Chrome, Edge, or Samsung Internet. It adds the app icon to your home screen and launches full-screen without browser address bars, while keeping offline cache and real-time Firebase sync active.
            </p>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="w-full min-h-[48px] py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Install CellularPOS on This Device</span>
              </button>
            )}

            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-xs text-[#475569] space-y-1.5">
              <span className="font-semibold text-[#0F172A] block">
                Android Chrome / Samsung Internet Steps:
              </span>
              <p>1. Open this link in <strong className="text-[#0F172A]">Google Chrome</strong> on your phone.</p>
              <p>2. Tap the browser menu <strong className="text-[#0F172A]">(⋮)</strong> in the top corner.</p>
              <p>3. Select <strong className="text-[#0F172A]">Install app</strong> or <strong className="text-[#0F172A]">Add to Home screen</strong>.</p>
            </div>
          </div>

          {/* iPhone / iPad Safari Guide */}
          <div className={`p-4 border rounded-xl space-y-2.5 ${isIOS ? 'bg-indigo-50/70 border-indigo-200' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold flex items-center justify-center border border-indigo-200 shrink-0">
                2
              </span>
              <h4 className="font-bold text-sm text-[#0F172A] flex items-center gap-1.5">
                <Share className="w-4 h-4 text-indigo-600" />
                <span>Install on iPhone / iPad (Safari)</span>
              </h4>
            </div>
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-xs text-[#475569] space-y-1.5">
              <p>1. Open this link in <strong className="text-[#0F172A]">Safari</strong> on your iPhone or iPad.</p>
              <p>2. Tap the <strong className="text-[#0F172A]">Share</strong> icon (square with upward arrow) at the bottom bar.</p>
              <p>3. Scroll down and tap <strong className="text-[#0F172A]">Add to Home Screen</strong>, then tap <strong className="text-[#0F172A]">Add</strong>.</p>
            </div>
          </div>

          {/* Share Link or Generate Store APK */}
          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">App Link & Optional APK Packaging</span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="min-h-[36px] px-2.5 text-indigo-600 hover:bg-indigo-50 rounded-lg flex items-center gap-1 font-mono text-xs font-semibold transition-colors"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy URL
                  </>
                )}
              </button>
            </div>

            <div className="p-2.5 bg-white rounded-lg font-mono text-[11px] text-indigo-700 truncate border border-[#E2E8F0]">
              {currentAppUrl}
            </div>

            <p className="text-[11px] text-[#475569] leading-relaxed">
              Need an <code className="font-mono text-indigo-600">.apk</code> package for offline sideloading? Paste the link above into{' '}
              <a
                href="https://www.pwabuilder.com"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 font-semibold hover:underline inline-flex items-center gap-0.5"
              >
                PWABuilder.com <ExternalLink className="w-3 h-3" />
              </a>{' '}
              and select Android Package.
            </p>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-end px-4 sm:px-6 py-3 border-t border-[#E2E8F0] bg-white rounded-b-2xl pb-safe shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] font-semibold text-xs rounded-xl transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
