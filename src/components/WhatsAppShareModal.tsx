import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  MessageCircle,
  Copy,
  Check,
  RotateCcw,
  ExternalLink,
  Store,
  Phone
} from 'lucide-react';
import { ShopSettings } from '../types/inventory';
import { buildWhatsAppShareUrl, formatWhatsAppPhone } from '../utils/businessHelpers';
import { resolveStoreWhatsAppContact } from '../utils/whatsappMessageHelpers';

export interface WhatsAppMessageTemplateOption {
  id: string;
  label: string;
  defaultPhone?: string;
  message: string;
}

interface WhatsAppShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  initialPhone?: string;
  initialMessage?: string;
  templates?: WhatsAppMessageTemplateOption[];
  shopSettings?: Partial<ShopSettings> | null;
  onOpenWhatsApp?: (finalMessage: string, finalPhone: string) => void;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({
  isOpen,
  onClose,
  title = 'WhatsApp Receipt Preview',
  subtitle,
  initialPhone = '',
  initialMessage = '',
  templates,
  shopSettings,
  onOpenWhatsApp
}) => {
  const hasTemplates = Boolean(templates && templates.length > 0);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates?.[0]?.id || 'default'
  );
  const [phone, setPhone] = useState(initialPhone);
  const [message, setMessage] = useState(initialMessage);
  const [copied, setCopied] = useState(false);
  const wasOpenRef = useRef(false);

  const activeTemplate = useMemo(() => {
    if (templates && templates.length > 0) {
      return templates.find((t) => t.id === selectedTemplateId) || templates[0];
    }
    return null;
  }, [templates, selectedTemplateId]);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    if (templates && templates.length > 0) {
      const first = templates[0];
      setSelectedTemplateId(first.id);
      setPhone(first.defaultPhone ?? initialPhone ?? '');
      setMessage(first.message);
    } else {
      setSelectedTemplateId('default');
      setPhone(initialPhone || '');
      setMessage(initialMessage || '');
    }
    setCopied(false);
  }, [isOpen, initialPhone, initialMessage, templates]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const storeContact = resolveStoreWhatsAppContact(shopSettings);
  const formattedTarget = formatWhatsAppPhone(phone);
  const waUrl = buildWhatsAppShareUrl(phone, message);

  const handleSelectTemplate = (tpl: WhatsAppMessageTemplateOption) => {
    setSelectedTemplateId(tpl.id);
    setMessage(tpl.message);
    if (tpl.defaultPhone !== undefined) {
      setPhone(tpl.defaultPhone);
    }
    setCopied(false);
  };

  const handleResetDefault = () => {
    if (activeTemplate) {
      setMessage(activeTemplate.message);
      if (activeTemplate.defaultPhone !== undefined) {
        setPhone(activeTemplate.defaultPhone);
      }
    } else {
      setMessage(initialMessage || '');
      setPhone(initialPhone || '');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = message;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[85] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A] truncate">{title}</h3>
              <p className="text-[11px] text-[#475569] truncate">
                {subtitle || 'Preview, edit, copy, or send directly on WhatsApp'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
            aria-label="Close WhatsApp preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Optional Template Switcher (e.g., Sale Invoice vs Trade-In Affidavit) */}
          {hasTemplates && templates && templates.length > 1 && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Message Type
              </label>
              <div className="flex flex-wrap gap-2">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedTemplateId === tpl.id
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-slate-100'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Recipient WhatsApp Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Recipient Mobile / WhatsApp Number
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX (or leave blank to pick in WhatsApp)"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-2 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>
              <p className="text-[10px] text-[#475569] mt-1 font-mono">
                {formattedTarget
                  ? `Target link: wa.me/${formattedTarget}`
                  : 'No number entered — WhatsApp will let you choose a contact'}
              </p>
            </div>

            {/* Active Store Footer Summary */}
            <div className="p-2.5 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-0.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                <Store className="w-3 h-3" />
                <span>Auto-Appended Store Footer</span>
              </div>
              <div className="text-xs font-bold text-[#0F172A] truncate">
                {storeContact.storeName}
              </div>
              <div className="text-[11px] text-[#475569] truncate">
                {storeContact.storeAddress}
              </div>
              <div className="text-[11px] font-mono text-[#475569]">
                Phone: {storeContact.storePhone}
              </div>
            </div>
          </div>

          {/* Live Editable Message Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                WhatsApp Message Preview (Editable Before Sending)
              </label>
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            </div>
            <textarea
              rows={13}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 text-xs font-mono leading-relaxed text-[#0F172A] focus:outline-none focus:bg-white focus:border-emerald-500 resize-y"
              placeholder="WhatsApp message text..."
            />
            <div className="flex items-center justify-between text-[10px] text-[#475569]">
              <span>Any edits made above will be included when copying or opening WhatsApp.</span>
              <span className="font-mono">{message.length} chars</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 min-h-[40px] sm:min-h-0 sm:py-2 bg-white hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl text-xs font-semibold"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 min-h-[40px] sm:min-h-0 sm:py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-xl text-xs font-semibold flex items-center gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Message</span>
                </>
              )}
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onOpenWhatsApp?.(message, phone)}
              className="px-4 min-h-[40px] sm:min-h-0 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Open WhatsApp</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
