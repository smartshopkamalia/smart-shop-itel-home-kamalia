import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenInstallGuide?: () => void;
  variant?: 'header' | 'card';
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onOpenInstallGuide,
  variant = 'header',
  label = 'Install App'
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Hide automatically once running as an installed standalone PWA
  if (isInstalled) return null;

  if (!isInstallable && !isIOS && !onOpenInstallGuide) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted && onOpenInstallGuide) {
        onOpenInstallGuide();
      }
      return;
    }
    if (onOpenInstallGuide) {
      onOpenInstallGuide();
    }
  };

  if (variant === 'card') {
    return (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Install App Now' : label}</span>
      </button>
    );
  }

  // On mobile phones (< sm), keep header uncluttered unless native install or iOS guide applies
  const mobileVisibilityClass = isInstallable || isIOS ? 'flex' : 'hidden sm:flex';

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      title={isInstallable ? 'Install CellularPOS App' : 'Install CellularPOS Mobile / Desktop App'}
      className={`${mobileVisibilityClass} min-h-[44px] md:min-h-[38px] min-w-[44px] md:min-w-0 items-center justify-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0`}
    >
      <Download className="w-4 h-4 text-emerald-600 shrink-0" />
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
};
