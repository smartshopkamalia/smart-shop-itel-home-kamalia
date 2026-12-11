import React, { useState } from 'react';
import {
  Building2,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ArrowRightLeft,
  MapPin,
  Phone,
  Mail,
  Receipt,
  Users,
  Cloud,
  X,
  Save,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { DEFAULT_PRIMARY_FIRM_ID } from '../data/initialData';
import { FirmBranch } from '../types/inventory';

interface FirmFormState {
  firmName: string;
  branchCode: string;
  address: string;
  phone: string;
  email: string;
  tagline: string;
  headerText: string;
  taxNumber: string;
  currencySymbol: string;
  taxRatePercent: string;
  isActive: boolean;
}

const EMPTY_FIRM_FORM: FirmFormState = {
  firmName: '',
  branchCode: '',
  address: '',
  phone: '',
  email: '',
  tagline: 'Mobile Phones, Home Appliances & Accessories',
  headerText: '',
  taxNumber: '',
  currencySymbol: 'Rs.',
  taxRatePercent: '0',
  isActive: true
};

export const FirmsManagementPanel: React.FC = () => {
  const {
    firms,
    activeFirmId,
    activeFirm,
    isSuperAdmin,
    globalStaffAccounts,
    switchActiveFirm,
    createFirm,
    updateFirm,
    deleteFirm
  } = useInventory();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFirm, setEditingFirm] = useState<FirmBranch | null>(null);
  const [form, setForm] = useState<FirmFormState>(EMPTY_FIRM_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [firmToDelete, setFirmToDelete] = useState<FirmBranch | null>(null);
  const [deleteConfirmCode, setDeleteConfirmCode] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  if (!isSuperAdmin) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-xs text-amber-900 flex items-center gap-3">
        <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
        <div>
          <div className="font-bold">Super Admin Access Required</div>
          <p className="mt-0.5 text-amber-800">
            Multi-firm and branch management is restricted to the global Super Admin account.
          </p>
        </div>
      </div>
    );
  }

  const openCreateModal = () => {
    setEditingFirm(null);
    const nextIdx = firms.length + 1;
    setForm({
      ...EMPTY_FIRM_FORM,
      branchCode: `BR-${String(nextIdx).padStart(2, '0')}`,
      currencySymbol: activeFirm?.currencySymbol || 'Rs.',
      taxRatePercent: String(activeFirm?.taxRatePercent ?? 0)
    });
    setModalError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (firm: FirmBranch) => {
    setEditingFirm(firm);
    setForm({
      firmName: firm.firmName,
      branchCode: firm.branchCode,
      address: firm.address,
      phone: firm.phone,
      email: firm.email,
      tagline: firm.tagline,
      headerText: firm.headerText,
      taxNumber: firm.taxNumber,
      currencySymbol: firm.currencySymbol,
      taxRatePercent: String(firm.taxRatePercent ?? 0),
      isActive: firm.isActive !== false
    });
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanName = form.firmName.trim();
    const cleanCode = form.branchCode.trim().toUpperCase();
    if (!cleanName || !cleanCode) {
      setModalError('Firm Name and Branch Code are required.');
      return;
    }

    setIsSaving(true);
    const parsedTax = Number.parseFloat(form.taxRatePercent);
    const payload = {
      firmName: cleanName,
      branchCode: cleanCode,
      address: form.address.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      tagline: form.tagline.trim() || 'Mobile Phones, Home Appliances & Accessories',
      headerText: form.headerText.trim(),
      taxNumber: form.taxNumber.trim(),
      currencySymbol: form.currencySymbol.trim() || 'Rs.',
      taxRatePercent: Number.isFinite(parsedTax) ? Math.min(100, Math.max(0, parsedTax)) : 0,
      isActive: form.isActive
    };

    if (editingFirm) {
      const res = await updateFirm(editingFirm.id, payload);
      setIsSaving(false);
      if (!res.ok) {
        setModalError(res.error || 'Could not update firm profile.');
        return;
      }
      setFeedback({
        type: 'ok',
        msg: `Updated profile for ${payload.firmName} (${payload.branchCode}).`
      });
      setIsModalOpen(false);
    } else {
      const res = await createFirm(payload);
      setIsSaving(false);
      if (!res.ok || !res.firm) {
        setModalError(res.error || 'Could not create new firm/branch.');
        return;
      }
      setFeedback({
        type: 'ok',
        msg: `Created isolated branch "${res.firm.firmName}" (${res.firm.branchCode}).`
      });
      setIsModalOpen(false);
    }
  };

  const handleSwitchBranch = (firm: FirmBranch) => {
    if (firm.id === activeFirmId) return;
    const res = switchActiveFirm(firm.id);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Could not switch branch.' });
      return;
    }
    setFeedback({
      type: 'ok',
      msg: `Switched workspace to ${firm.firmName} (${firm.branchCode}). Loading isolated cloud data...`
    });
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firmToDelete) return;
    if (deleteConfirmCode.trim().toUpperCase() !== firmToDelete.branchCode.trim().toUpperCase()) {
      return;
    }
    setIsDeleting(true);
    const res = await deleteFirm(firmToDelete.id);
    setIsDeleting(false);
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Failed to delete branch.' });
    } else {
      setFeedback({
        type: 'ok',
        msg: `Deleted branch "${firmToDelete.firmName}" (${firmToDelete.branchCode}) and its isolated data.`
      });
    }
    setFirmToDelete(null);
    setDeleteConfirmCode('');
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span>Manage Firms &amp; Branches (Multi-Branch Isolation)</span>
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            Create unlimited branches under the same POS URL. Each firm keeps 100% separate stock, IMEIs, invoices, party ledgers, cashbook, invoice headers, and branch-locked staff.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Firm / Branch</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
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

      {/* Firms Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {firms.map((firm) => {
          const isCurrent = firm.id === activeFirmId;
          const isDefault = firm.isDefault || firm.id === DEFAULT_PRIMARY_FIRM_ID;
          const branchStaffCount = globalStaffAccounts.filter(
            (s) => s.firmId === firm.id && !s.isSuperAdmin && s.id !== 'USR-ADMIN'
          ).length;

          return (
            <div
              key={firm.id}
              className={`bg-white border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 transition-all ${
                isCurrent
                  ? 'border-indigo-500 ring-1 ring-indigo-500/20'
                  : 'border-[#E2E8F0]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-base font-bold text-[#0F172A] truncate">
                        {firm.firmName}
                      </h4>
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-[#0F172A] border border-[#E2E8F0]">
                        {firm.branchCode}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-600 text-white">
                          Active Workspace
                        </span>
                      )}
                      {isDefault && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Primary
                        </span>
                      )}
                      {!firm.isActive && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                          Inactive
                        </span>
                      )}
                    </div>
                    {firm.tagline && (
                      <p className="text-xs text-[#475569] mt-0.5 truncate">{firm.tagline}</p>
                    )}
                  </div>
                </div>

                {firm.headerText && (
                  <div className="px-3 py-2 bg-indigo-50/70 border border-indigo-200/80 rounded-lg text-[11px] text-indigo-900">
                    <span className="font-semibold text-indigo-700">Invoice Banner: </span>
                    <span className="font-medium">{firm.headerText}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#475569]">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="truncate">{firm.address || 'No address set'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono truncate">{firm.phone || 'No phone set'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{firm.email || 'No email set'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Receipt className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono truncate">
                      {firm.currencySymbol || 'Rs.'} · Tax {firm.taxRatePercent ?? 0}%
                      {firm.taxNumber ? ` · ${firm.taxNumber}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] text-[11px] text-[#475569]">
                  <div className="flex items-center gap-1.5 font-mono truncate">
                    <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">firms/{firm.id}</span>
                  </div>
                  <div className="flex items-center gap-1 font-semibold text-[#0F172A]">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{branchStaffCount} branch staff</span>
                  </div>
                </div>
              </div>

              {/* Card Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => handleSwitchBranch(firm)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    isCurrent
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 cursor-default'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{isCurrent ? 'Currently Viewing' : 'Switch to Branch'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(firm)}
                    className="min-h-[38px] px-3 py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Edit Profile</span>
                  </button>

                  {!isDefault && (
                    <button
                      type="button"
                      onClick={() => {
                        setFirmToDelete(firm);
                        setDeleteConfirmCode('');
                      }}
                      title="Delete Branch"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Firm Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
            <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                  {editingFirm ? `Edit Branch: ${editingFirm.firmName}` : 'Add New Firm / Branch'}
                </h3>
                <p className="text-[11px] text-[#475569] truncate">
                  Configure legal profile, branch code, currency, and custom invoice header text.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isSaving && setIsModalOpen(false)}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg"
                aria-label="Close firm modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[#475569] font-semibold mb-1">
                    Firm / Branch Name *
                  </label>
                  <input
                    type="text"
                    value={form.firmName}
                    onChange={(e) => setForm((p) => ({ ...p, firmName: e.target.value }))}
                    placeholder="e.g. Smart Shop - Lahore Branch"
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Branch Code *
                  </label>
                  <input
                    type="text"
                    value={form.branchCode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, branchCode: e.target.value.toUpperCase() }))
                    }
                    placeholder="e.g. LHR-02"
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold text-[#0F172A] uppercase focus:outline-none focus:bg-white focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Contact Phone Number
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="0300-1234567"
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Branch Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="lahore@smartshop.pk"
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#475569] font-semibold mb-1">
                  Physical Address (Printed on Invoices)
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Shop #12, Hall Road Mobile Market, Lahore"
                  className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-semibold mb-1">
                  Logo / Header Banner Text for Thermal &amp; A4 Invoices
                </label>
                <input
                  type="text"
                  value={form.headerText}
                  onChange={(e) => setForm((p) => ({ ...p, headerText: e.target.value }))}
                  placeholder="e.g. AUTHORIZED ITEL & TECNO FRANCHISE"
                  className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-semibold mb-1">
                  Tagline / Subtitle
                </label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
                  placeholder="Mobile Phones, Home Appliances & Accessories"
                  className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Currency Symbol
                  </label>
                  <input
                    type="text"
                    value={form.currencySymbol}
                    onChange={(e) => setForm((p) => ({ ...p, currencySymbol: e.target.value }))}
                    placeholder="Rs."
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Default Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    value={form.taxRatePercent}
                    onChange={(e) => setForm((p) => ({ ...p, taxRatePercent: e.target.value }))}
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-semibold mb-1">
                    Tax / NTN / GSTIN
                  </label>
                  <input
                    type="text"
                    value={form.taxNumber}
                    onChange={(e) => setForm((p) => ({ ...p, taxNumber: e.target.value }))}
                    placeholder="Optional"
                    className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                />
                <span className="font-semibold text-[#0F172A]">
                  Branch Active (Available in Header Switcher)
                </span>
              </label>

              {modalError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto px-4 min-h-[42px] bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full sm:w-auto px-4 min-h-[42px] bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving to Cloud...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>{editingFirm ? 'Save Branch Changes' : 'Create Isolated Branch'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Firm Confirmation Modal */}
      {firmToDelete && (
        <div className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-rose-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                <Trash2 className="w-4 h-4 text-rose-600" />
                <span>Delete Branch &amp; Isolated Data</span>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setFirmToDelete(null)}
                className="p-1 text-rose-700 hover:bg-rose-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmDelete(e)} className="p-5 space-y-4 text-xs">
              <p className="text-[#0F172A] leading-relaxed">
                This will permanently remove <strong>{firmToDelete.firmName}</strong> (
                <span className="font-mono font-bold">{firmToDelete.branchCode}</span>), all of its isolated cloud records (stock, sales, purchases, ledgers, cashbook), and branch-locked staff logins.
              </p>

              <div>
                <label className="block text-[#475569] font-semibold mb-1.5">
                  Type branch code{' '}
                  <span className="font-mono font-bold text-rose-700">{firmToDelete.branchCode}</span>{' '}
                  to confirm deletion:
                </label>
                <input
                  type="text"
                  value={deleteConfirmCode}
                  onChange={(e) => setDeleteConfirmCode(e.target.value)}
                  placeholder={firmToDelete.branchCode}
                  autoFocus
                  className="w-full min-h-[40px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold text-[#0F172A] uppercase focus:outline-none focus:bg-white focus:border-rose-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setFirmToDelete(null)}
                  className="px-4 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isDeleting ||
                    deleteConfirmCode.trim().toUpperCase() !==
                      firmToDelete.branchCode.trim().toUpperCase()
                  }
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isDeleting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <span>Permanently Delete Branch</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
