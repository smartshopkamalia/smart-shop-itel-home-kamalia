import React, { useState, useEffect } from 'react';
import { X, Wrench } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

interface NewRepairModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NewRepairModal: React.FC<NewRepairModalProps> = ({ isOpen, onClose }) => {
  const { addRepairTicket, shopSettings } = useInventory();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [imeiOrSerial, setImeiOrSerial] = useState('');
  const [devicePasscode, setDevicePasscode] = useState('');
  const [deviceCondition, setDeviceCondition] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [technician, setTechnician] = useState('Alex Rivera (Lead Tech)');
  const [warrantyDays, setWarrantyDays] = useState(90);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || !deviceModel.trim() || !problemDescription.trim()) {
      return;
    }

    addRepairTicket({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || undefined,
      deviceModel: deviceModel.trim(),
      imeiOrSerial: imeiOrSerial.trim() || 'N/A',
      devicePasscode: devicePasscode.trim() || undefined,
      deviceCondition: deviceCondition.trim() || undefined,
      problemDescription: problemDescription.trim(),
      estimatedCost: parseFloat(estimatedCost) || 0,
      advancePaid: parseFloat(advancePaid) || 0,
      status: 'Received',
      technician,
      partsUsed: [],
      dateReceived: new Date().toISOString().split('T')[0],
      warrantyDays
    });

    onClose();
  };

  const estNum = parseFloat(estimatedCost) || 0;
  const advNum = parseFloat(advancePaid) || 0;
  const remNum = Math.max(0, estNum - advNum);

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col">
      {/* Slim Workspace Header */}
      <header className="min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            New Repair Ticket
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Close & Return to Dashboard (Esc)"
          className="min-h-[44px] sm:min-h-0 flex items-center gap-1.5 px-3 py-2 sm:py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#0F172A] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close / Dashboard</span>
          <span className="sm:hidden">Close</span>
        </button>
      </header>

      <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col text-xs">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-8">
          <div className="max-w-4xl mx-auto space-y-4">
            {/* Customer Information */}
            <div className="p-4 bg-white rounded-xl border border-[#E2E8F0] shadow-sm space-y-3">
              <span className="font-bold text-[#0F172A] block uppercase tracking-wide text-[11px]">
                1. Customer Information
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#475569] mb-1">Customer Full Name *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Robert Martinez"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1">Customer Phone Number *</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+1 (555) 349-1092"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 font-mono focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

                <div>
                  <label className="block text-[#475569] mb-1">Customer Email (Optional)</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="rmartinez@example.com"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Device & Issue */}
            <div className="p-4 bg-white rounded-xl border border-[#E2E8F0] shadow-sm space-y-3">
              <span className="font-bold text-[#0F172A] block uppercase tracking-wide text-[11px]">
                2. Device Details &amp; Diagnostics
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#475569] mb-1">Phone Model *</label>
                <input
                  type="text"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  placeholder="e.g. iPhone 14 Pro Max"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1">IMEI or Serial</label>
                <input
                  type="text"
                  value={imeiOrSerial}
                  onChange={(e) => setImeiOrSerial(e.target.value)}
                  placeholder="359182049182749"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1">Device Passcode / PIN / Pattern</label>
                <input
                  type="text"
                  value={devicePasscode}
                  onChange={(e) => setDevicePasscode(e.target.value)}
                  placeholder="e.g. PIN: 2941 (Required to test speaker/touch)"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-amber-700 placeholder:text-slate-400 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1">Assigned Technician</label>
                <select
                  value={technician}
                  onChange={(e) => setTechnician(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                >
                  <option value="Alex Rivera (Lead Tech)">Alex Rivera (Lead Tech)</option>
                  <option value="Samir Patel (Hardware Spec.)">Samir Patel (Hardware Spec.)</option>
                  <option value="Elena Rostova (Screen Spec.)">Elena Rostova (Screen Spec.)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#475569] mb-1">Physical Condition upon Intake</label>
                <input
                  type="text"
                  value={deviceCondition}
                  onChange={(e) => setDeviceCondition(e.target.value)}
                  placeholder="e.g. Deep crack top right, slight rear casing dent"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#475569] mb-1">Reported Problem Description *</label>
                <textarea
                  rows={2}
                  value={problemDescription}
                  onChange={(e) => setProblemDescription(e.target.value)}
                  placeholder="e.g. Touchscreen glitching after water drop, home speaker quiet"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>
          </div>

            {/* Pricing & Deposit */}
            <div className="p-4 bg-white rounded-xl border border-[#E2E8F0] shadow-sm space-y-3">
              <span className="font-bold text-[#0F172A] block uppercase tracking-wide text-[11px]">
                3. Repair Estimate, Advance Deposit &amp; Warranty
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#475569] mb-1">
                    Estimated Cost ({shopSettings.currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(e.target.value)}
                    placeholder="150.00"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 font-mono focus:bg-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[#475569] mb-1">
                    Advance Deposit ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={advancePaid}
                    onChange={(e) => setAdvancePaid(e.target.value)}
                    placeholder="50.00"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 font-mono focus:bg-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[#475569] mb-1">Service Warranty (Days)</label>
                  <input
                    type="number"
                    min="0"
                    value={warrantyDays}
                    onChange={(e) => setWarrantyDays(parseInt(e.target.value) || 0)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] placeholder:text-slate-400 font-mono focus:bg-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pinned Bottom Payment Summary & Action Bar */}
        <div className="shrink-0 bg-white border-t border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-3 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.05)]">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-[#475569]">Estimate: </span>
                <strong className="font-mono text-[#0F172A] tabular-nums">
                  {shopSettings.currencySymbol}{estNum.toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-emerald-700">Advance Paid: </span>
                <strong className="font-mono text-emerald-700 tabular-nums">
                  {shopSettings.currencySymbol}{advNum.toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-amber-700">Balance Due: </span>
                <strong className="font-mono text-amber-700 tabular-nums">
                  {shopSettings.currencySymbol}{remNum.toLocaleString()}
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto sm:ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-slate-100 hover:text-[#0F172A] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-5 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm whitespace-nowrap"
              >
                Generate Ticket &amp; Intake Device
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
