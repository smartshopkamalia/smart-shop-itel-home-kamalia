import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  Phone,
  KeyRound,
  Plus,
  MessageSquare,
  Copy,
  Check,
  Package
} from 'lucide-react';
import { RepairTicket, RepairStatus } from '../types/inventory';
import { useInventory } from '../context/InventoryContext';
import { buildWhatsAppShareUrl } from '../utils/businessHelpers';
import {
  appendWhatsAppStoreFooter,
  resolveStoreWhatsAppContact
} from '../utils/whatsappMessageHelpers';

interface RepairDetailModalProps {
  ticket: RepairTicket | null;
  isOpen: boolean;
  onClose: () => void;
}

export const RepairDetailModal: React.FC<RepairDetailModalProps> = ({
  ticket,
  isOpen,
  onClose
}) => {
  const {
    updateRepairTicket,
    completeRepairTicket,
    accessories,
    adjustAccessoryStock,
    shopSettings
  } = useInventory();

  if (!isOpen || !ticket) return null;

  const [status, setStatus] = useState<RepairStatus>(ticket.status);
  const [diagnosisNotes, setDiagnosisNotes] = useState(ticket.diagnosisNotes || '');
  const [selectedPartId, setSelectedPartId] = useState('');
  const [finalCost, setFinalCost] = useState(
    (ticket.finalCost ?? ticket.estimatedCost).toString()
  );
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Available spare parts in accessories
  const spareParts = accessories.filter(
    (a) => a.category === 'Spare Parts' || a.category === 'Screen Protectors'
  );

  const handleStatusChange = (newStatus: RepairStatus) => {
    setStatus(newStatus);
    updateRepairTicket(ticket.id, { status: newStatus });
  };

  const handleAddPart = () => {
    if (!selectedPartId) return;
    const part = accessories.find((a) => a.id === selectedPartId);
    if (!part || part.stockQuantity <= 0) return;

    // Decrement stock
    adjustAccessoryStock(part.id, -1);

    // Add to ticket partsUsed
    const newPartEntry = {
      partId: part.id,
      name: part.name,
      cost: part.costPrice,
      price: part.retailPrice,
      quantity: 1
    };

    const updatedParts = [...ticket.partsUsed, newPartEntry];
    const newEstimated = ticket.estimatedCost + part.retailPrice;

    updateRepairTicket(ticket.id, {
      partsUsed: updatedParts,
      estimatedCost: newEstimated
    });

    setFinalCost(newEstimated.toString());
    setSelectedPartId('');
  };

  const handleSaveNotes = () => {
    updateRepairTicket(ticket.id, {
      diagnosisNotes,
      finalCost: parseFloat(finalCost) || undefined
    });
  };

  const handleMarkComplete = () => {
    const costNum = parseFloat(finalCost) || ticket.estimatedCost;
    completeRepairTicket(ticket.id, costNum);
    setStatus('Completed');
  };

  // Generate WhatsApp / SMS update template with automatic Store Footer
  const totalCostNow = parseFloat(finalCost) || ticket.estimatedCost;
  const balanceDue = Math.max(0, totalCostNow - ticket.advancePaid);
  const storeContact = resolveStoreWhatsAppContact(shopSettings);

  const defaultCustomerMessage = appendWhatsAppStoreFooter(
    `Hi ${ticket.customerName}, this is ${storeContact.storeName}. Your repair ticket #${ticket.id} for ${ticket.deviceModel} is now: ${status.toUpperCase()}.${
      status === 'Ready For Pickup'
        ? ` It is ready for collection at our store! Balance due: ${storeContact.currencySymbol}${balanceDue.toFixed(2)}.`
        : ` Status update: ${diagnosisNotes || 'In progress'}.`
    }`,
    shopSettings
  );

  const [editedCustomerMessage, setEditedCustomerMessage] = useState<string | null>(null);
  const customerMessage = editedCustomerMessage ?? defaultCustomerMessage;
  const repairWaUrl = buildWhatsAppShareUrl(ticket.customerPhone, customerMessage);

  const handleCopyMessage = () => {
    navigator.clipboard.writeText(customerMessage);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[92dvh] pb-safe overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-bold text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded shrink-0">
              {ticket.id}
            </span>
            <h3 className="text-base font-bold text-[#0F172A] truncate">{ticket.deviceModel}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">

        {/* Customer & Device Meta Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-1">
            <span className="font-semibold text-[#475569] block text-[10px] uppercase">
              Customer Details
            </span>
            <div className="font-bold text-[#0F172A] text-sm">{ticket.customerName}</div>
            <div className="text-[#475569] font-mono flex items-center gap-1.5">
              <Phone className="w-3 h-3 text-slate-400" /> {ticket.customerPhone}
            </div>
            {ticket.customerEmail && (
              <div className="text-[#475569]">{ticket.customerEmail}</div>
            )}
          </div>

          <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-1">
            <span className="font-semibold text-[#475569] block text-[10px] uppercase">
              Device Diagnostics Lock & Condition
            </span>
            <div className="text-[#0F172A] font-mono">
              IMEI/SN: <span className="text-indigo-600">{ticket.imeiOrSerial}</span>
            </div>
            {ticket.devicePasscode && (
              <div className="text-amber-700 font-mono font-bold flex items-center gap-1">
                <KeyRound className="w-3 h-3" /> Passcode: {ticket.devicePasscode}
              </div>
            )}
            <div className="text-[#475569] text-[11px]">
              Intake: {ticket.dateReceived} · Tech: {ticket.technician}
            </div>
          </div>
        </div>

        {/* Problem Statement */}
        <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-xs">
          <span className="font-semibold text-[#475569] block text-[10px] uppercase mb-0.5">
            Customer Reported Issue
          </span>
          <p className="text-[#0F172A]">{ticket.problemDescription}</p>
          {ticket.deviceCondition && (
            <p className="text-[#475569] mt-1 text-[11px]">
              Physical Condition: {ticket.deviceCondition}
            </p>
          )}
        </div>

        {/* Service Status Stepper */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#0F172A]">
            Current Service Status:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 sm:gap-1 text-[11px]">
            {(
              [
                'Received',
                'Diagnosing',
                'Waiting For Parts',
                'In Repair',
                'Ready For Pickup',
                'Completed'
              ] as RepairStatus[]
            ).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleStatusChange(s)}
                className={`min-h-[40px] sm:min-h-0 py-1.5 px-2 sm:px-1 rounded font-medium text-center transition-colors truncate ${
                  status === s
                    ? 'bg-indigo-600 text-white font-bold shadow-sm'
                    : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 border border-[#E2E8F0]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Spare Parts Inventory Consumption */}
        <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-indigo-600" />
              Spare Parts & Materials Consumed
            </span>
            <span className="text-[11px] text-[#475569] font-mono">
              Auto-deducts from shop stock
            </span>
          </div>

          {/* Add Part Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <select
              value={selectedPartId}
              onChange={(e) => setSelectedPartId(e.target.value)}
              className="flex-1 min-w-0 bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 sm:py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
            >
              <option value="">-- Select Spare Part / Screen / Battery from Inventory --</option>
              {spareParts.map((p) => (
                <option key={p.id} value={p.id} disabled={p.stockQuantity <= 0}>
                  {p.name} ({p.stockQuantity} in stock) - {shopSettings.currencySymbol}{p.retailPrice}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddPart}
              disabled={!selectedPartId}
              className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Consume Part
            </button>
          </div>

          {/* List of parts already used */}
          {ticket.partsUsed.length > 0 ? (
            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg overflow-hidden">
              {ticket.partsUsed.map((part, idx) => (
                <div
                  key={idx}
                  className="p-2 bg-white flex items-center justify-between text-[11px]"
                >
                  <span className="text-[#0F172A] font-medium">{part.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[#475569]">Qty: {part.quantity}</span>
                    <span className="font-mono font-bold text-emerald-600">
                      {shopSettings.currencySymbol}{part.price.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[#475569] italic">No inventory parts consumed yet.</p>
          )}
        </div>

        {/* Diagnostic Notes */}
        <div className="space-y-1.5 text-xs">
          <label className="block font-semibold text-[#0F172A]">
            Technician Diagnostic Findings & Work Carried Out
          </label>
          <textarea
            rows={2}
            value={diagnosisNotes}
            onChange={(e) => setDiagnosisNotes(e.target.value)}
            placeholder="e.g. Digitizer replaced, thermal paste refreshed, waterproof adhesive cured."
            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Customer Notification WhatsApp / SMS Copy Box */}
        <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              Customer SMS / WhatsApp Notification Message
            </span>
            <div className="flex items-center gap-2">
              {editedCustomerMessage !== null && (
                <button
                  type="button"
                  onClick={() => setEditedCustomerMessage(null)}
                  className="text-[11px] text-slate-500 hover:text-slate-700 font-semibold"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyMessage}
                className="text-[11px] text-indigo-600 hover:text-indigo-700 flex items-center gap-1 font-mono font-semibold"
              >
                {copiedMsg ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" /> Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy Text
                  </>
                )}
              </button>
              <a
                href={repairWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
              >
                WhatsApp
              </a>
            </div>
          </div>
          <textarea
            rows={5}
            value={customerMessage}
            onChange={(e) => setEditedCustomerMessage(e.target.value)}
            className="w-full p-2 bg-white rounded font-mono text-[11px] text-[#475569] border border-[#E2E8F0] focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Financial Settlement & Completion */}
        <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[#475569]">Total Billed Cost:</span>
              <div className="flex items-center">
                <span className="text-[#475569] mr-1">{shopSettings.currencySymbol}</span>
                <input
                  type="number"
                  step="0.01"
                  value={finalCost}
                  onChange={(e) => setFinalCost(e.target.value)}
                  className="w-20 bg-white border border-[#E2E8F0] rounded px-1.5 py-0.5 font-mono font-bold text-[#0F172A] text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="text-[11px] text-[#475569] font-mono">
              Advance Paid: {shopSettings.currencySymbol}{ticket.advancePaid.toFixed(2)} · Balance Due:{' '}
              <strong className="text-amber-700">
                {shopSettings.currencySymbol}{balanceDue.toFixed(2)}
              </strong>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleSaveNotes}
              className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-xs font-medium rounded-lg"
            >
              Save Notes
            </button>

            {status !== 'Completed' && (
              <button
                type="button"
                onClick={handleMarkComplete}
                className="min-h-[44px] sm:min-h-0 px-4 py-2 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Delivered & Paid</span>
              </button>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
