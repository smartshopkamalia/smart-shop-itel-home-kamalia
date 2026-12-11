import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Printer,
  Star,
  Gift,
  MapPin,
  Phone,
  Smartphone,
  QrCode,
  AlertCircle,
  FlipVertical2,
  ExternalLink
} from 'lucide-react';
import {
  CounterQrLayout,
  ReviewQrConfig,
  ReviewQrPlatform,
  ShopSettings
} from '../types/inventory';
import { resolveStoreWhatsAppContact } from '../utils/whatsappMessageHelpers';

interface CounterQrStandeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopSettings: ShopSettings;
  qrConfig: ReviewQrConfig;
}

export function normalizeQrTargetUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const PLATFORM_META: Record<
  ReviewQrPlatform,
  {
    label: string;
    badgeText: string;
    defaultHeadline: string;
    defaultSubtitle: string;
    accentBg: string;
    accentBorder: string;
    accentText: string;
  }
> = {
  google_review: {
    label: 'Google Review',
    badgeText: 'RATE US ON GOOGLE',
    defaultHeadline: 'Love Your New Phone? Rate Us 5 Stars!',
    defaultSubtitle:
      'Open your phone camera, scan this QR code to post a quick Google review, and show it at the counter.',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-300',
    accentText: 'text-amber-800'
  },
  facebook: {
    label: 'Facebook Page',
    badgeText: 'FOLLOW US ON FACEBOOK',
    defaultHeadline: 'Follow Our Page for Latest Stock & Deals!',
    defaultSubtitle:
      'Scan with your phone camera to Like & Follow our Facebook page and show it at the counter.',
    accentBg: 'bg-blue-50',
    accentBorder: 'border-blue-300',
    accentText: 'text-blue-800'
  },
  tiktok: {
    label: 'TikTok Profile',
    badgeText: 'FOLLOW US ON TIKTOK',
    defaultHeadline: 'Watch Daily Deals & Unboxings on TikTok!',
    defaultSubtitle:
      'Scan with your camera to Follow us on TikTok and show your follow at the counter.',
    accentBg: 'bg-slate-900',
    accentBorder: 'border-slate-900',
    accentText: 'text-white'
  },
  custom: {
    label: 'Custom Link',
    badgeText: 'SCAN TO CONNECT & REVIEW',
    defaultHeadline: 'Rate, Follow & Claim Your Reward!',
    defaultSubtitle:
      'Scan this QR code with your phone camera to rate us on Google or follow us on social media.',
    accentBg: 'bg-indigo-50',
    accentBorder: 'border-indigo-300',
    accentText: 'text-indigo-800'
  }
};

export const CounterQrStandeeModal: React.FC<CounterQrStandeeModalProps> = ({
  isOpen,
  onClose,
  shopSettings,
  qrConfig
}) => {
  const [platform, setPlatform] = useState<ReviewQrPlatform>(
    qrConfig.activePlatform || 'google_review'
  );
  const [layout, setLayout] = useState<CounterQrLayout>(
    qrConfig.cardLayout || 'a6_standee'
  );
  const [showPhone, setShowPhone] = useState<boolean>(
    qrConfig.showStorePhone ?? true
  );
  const [flipTopTentPanel, setFlipTopTentPanel] = useState<boolean>(true);
  const [overrideUrl, setOverrideUrl] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setPlatform(qrConfig.activePlatform || 'google_review');
    setLayout(qrConfig.cardLayout || 'a6_standee');
    setShowPhone(qrConfig.showStorePhone ?? true);
    setOverrideUrl('');
  }, [isOpen, qrConfig.activePlatform, qrConfig.cardLayout, qrConfig.showStorePhone]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const storeContact = useMemo(
    () => resolveStoreWhatsAppContact(shopSettings),
    [shopSettings]
  );

  const configuredPlatformUrl = useMemo(() => {
    if (platform === 'google_review') return qrConfig.googleReviewUrl;
    if (platform === 'facebook') return qrConfig.facebookUrl;
    if (platform === 'tiktok') return qrConfig.tiktokUrl;
    return qrConfig.customUrl || '';
  }, [platform, qrConfig]);

  const activeRawUrl = overrideUrl.trim() || configuredPlatformUrl;
  const normalizedUrl = useMemo(
    () => normalizeQrTargetUrl(activeRawUrl),
    [activeRawUrl]
  );

  if (!isOpen) return null;

  const meta = PLATFORM_META[platform];
  const headline =
    qrConfig.ctaHeadline?.trim() || meta.defaultHeadline;
  const subtitle =
    qrConfig.ctaSubtitle?.trim() || meta.defaultSubtitle;
  const rewardNote =
    qrConfig.rewardNote?.trim() ||
    'Show your 5-star Google review or social follow at the counter to claim your reward!';

  const availablePlatformsSummary = [
    qrConfig.googleReviewUrl?.trim() ? 'Google Review' : null,
    qrConfig.facebookUrl?.trim() ? 'Facebook' : null,
    qrConfig.tiktokUrl?.trim() ? 'TikTok' : null
  ].filter(Boolean);

  const renderStandeeCard = (size: 'compact' | 'large', rotated180 = false) => {
    const qrPixelSize = size === 'large' ? 236 : 196;
    return (
      <div
        className={`bg-white text-slate-900 border-2 border-slate-900 rounded-2xl overflow-hidden flex flex-col justify-between ${
          size === 'large' ? 'p-7 gap-5' : 'p-5 gap-3.5'
        } ${rotated180 ? 'rotate-180' : ''}`}
      >
        {/* Top Store Header */}
        <div className="text-center border-b-2 border-slate-200 pb-3.5 space-y-1">
          <div className="inline-flex items-center justify-center gap-2 text-slate-900 font-black tracking-tight text-xl sm:text-2xl">
            <Smartphone className="w-5 h-5 text-indigo-700 shrink-0" />
            <span>{storeContact.storeName}</span>
          </div>
          {shopSettings.tagline?.trim() && (
            <p className="text-[11px] font-medium text-slate-600">
              {shopSettings.tagline.trim()}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-700 pt-0.5">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              <span>{storeContact.storeAddress}</span>
            </span>
            {showPhone && storeContact.storePhone && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{storeContact.storePhone}</span>
              </span>
            )}
          </div>
        </div>

        {/* Platform Callout + Headline */}
        <div className="text-center space-y-1.5">
          <div className="flex items-center justify-center">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold tracking-wider uppercase ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}
            >
              {platform === 'google_review' && (
                <span className="inline-flex items-center gap-0.5 text-amber-500">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                </span>
              )}
              <span>{meta.badgeText}</span>
            </span>
          </div>

          <h4
            className={`font-black text-slate-900 leading-tight ${
              size === 'large' ? 'text-xl' : 'text-lg'
            }`}
          >
            {headline}
          </h4>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* High-Contrast Scannable QR Frame */}
        <div className="flex flex-col items-center justify-center">
          <div className="p-3.5 bg-white border-[3px] border-slate-900 rounded-2xl shadow-sm inline-flex flex-col items-center">
            {normalizedUrl ? (
              <QRCodeSVG
                value={normalizedUrl}
                size={qrPixelSize}
                bgColor="#FFFFFF"
                fgColor="#0F172A"
                level="H"
                includeMargin={false}
              />
            ) : (
              <div
                style={{ width: qrPixelSize, height: qrPixelSize }}
                className="bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-4 text-center gap-2"
              >
                <QrCode className="w-10 h-10 text-slate-400" />
                <span className="text-xs font-bold text-slate-700">
                  No {meta.label} Link Set
                </span>
                <span className="text-[11px] text-slate-500">
                  Enter a URL above or save it in Store Settings to generate the QR code.
                </span>
              </div>
            )}
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-slate-800">
            <QrCode className="w-3.5 h-3.5 text-indigo-700" />
            <span>Point Phone Camera to Scan</span>
          </div>
          {normalizedUrl && (
            <div className="text-[10px] font-mono text-slate-500 mt-0.5 max-w-xs truncate">
              {normalizedUrl}
            </div>
          )}
        </div>

        {/* Reward / Promo Callout Box */}
        <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-3 text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-900">
            <Gift className="w-4 h-4 text-amber-700" />
            <span>Customer Reward / Promo</span>
          </div>
          <p className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug">
            {rewardNote}
          </p>
        </div>

        {/* Footer Hint */}
        {availablePlatformsSummary.length > 1 && (
          <div className="text-center text-[10px] font-semibold text-slate-500 border-t border-slate-200 pt-2">
            Find us on: {availablePlatformsSummary.join(' · ')}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:static print:inset-auto print:p-0 print:bg-white print:block">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-4xl w-full flex flex-col shadow-2xl overflow-hidden max-h-[95dvh] pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none print:overflow-visible">
        {/* Top Modal Controls (Hidden when printing) */}
        <div className="no-print p-3.5 sm:p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                <QrCode className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                  Printable Counter QR Standee / Card
                </h3>
                <p className="text-[11px] text-[#475569] truncate">
                  Clean counter-ready display for Google Reviews, Facebook, or TikTok rewards
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!normalizedUrl}
                onClick={() => window.print()}
                className="px-4 min-h-[42px] sm:min-h-0 sm:py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>Print Counter QR Card</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 p-2 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
                aria-label="Close Counter QR Standee"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Platform & Layout Selectors */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
            <div className="md:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-1">
                QR Platform
              </label>
              <div className="flex flex-wrap gap-1">
                {(
                  ['google_review', 'facebook', 'tiktok', 'custom'] as ReviewQrPlatform[]
                ).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => {
                      setPlatform(plat);
                      setOverrideUrl('');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold border transition-colors ${
                      platform === plat
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-slate-100'
                    }`}
                  >
                    {PLATFORM_META[plat].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-1">
                Print Standee Layout
              </label>
              <select
                value={layout}
                onChange={(e) => setLayout(e.target.value as CounterQrLayout)}
                className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                <option value="a6_standee">A6 Counter Card (Single Desk Standee)</option>
                <option value="counter_tent">Counter Tent Card (2-Sided Fold)</option>
                <option value="half_page">Half-Page Promo Poster (A5)</option>
              </select>
            </div>

            <div className="md:col-span-3 flex flex-col justify-end gap-1.5">
              <label className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPhone}
                  onChange={(e) => setShowPhone(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span className="text-[11px] font-semibold text-[#0F172A]">
                  Show Store Phone
                </span>
              </label>
              {layout === 'counter_tent' && (
                <label className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={flipTopTentPanel}
                    onChange={(e) => setFlipTopTentPanel(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="text-[11px] font-semibold text-[#0F172A] inline-flex items-center gap-1">
                    <FlipVertical2 className="w-3 h-3" />
                    Invert Top Tent Side
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Missing URL helper or Quick Test Link */}
          {!normalizedUrl ? (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-amber-900 font-semibold shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Paste {meta.label} Link to preview QR:</span>
              </div>
              <input
                type="url"
                value={overrideUrl}
                onChange={(e) => setOverrideUrl(e.target.value)}
                placeholder="https://g.page/r/... or https://facebook.com/..."
                className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
              />
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
              <span className="truncate">
                Target URL: <strong className="font-mono text-[#0F172A]">{normalizedUrl}</strong>
              </span>
              <a
                href={normalizedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-semibold shrink-0"
              >
                <span>Test Link</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>

        {/* Printable Standee Workspace */}
        <div className="qr-standee-print-wrapper flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100 flex justify-center items-start">
          {layout === 'counter_tent' ? (
            <div className="qr-standee-printable w-full max-w-[440px] space-y-4">
              {renderStandeeCard('compact', flipTopTentPanel)}
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold text-slate-500 uppercase tracking-widest py-1">
                <div className="flex-1 border-t-2 border-dashed border-slate-400" />
                <span>Fold Along Dashed Line (Counter Tent)</span>
                <div className="flex-1 border-t-2 border-dashed border-slate-400" />
              </div>
              {renderStandeeCard('compact', false)}
            </div>
          ) : layout === 'half_page' ? (
            <div className="qr-standee-printable w-full max-w-[540px]">
              {renderStandeeCard('large', false)}
            </div>
          ) : (
            <div className="qr-standee-printable w-full max-w-[390px]">
              {renderStandeeCard('compact', false)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
