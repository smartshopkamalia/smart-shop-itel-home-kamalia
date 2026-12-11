import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Printer,
  Download,
  Trash2,
  RefreshCw,
  X,
  ScanBarcode,
  ArrowRightLeft,
  BadgeDollarSign,
  UserCheck,
  Clock
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  WarrantyClaimRecord,
  WarrantyClaimSource,
  WarrantyClaimStatus
} from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SOURCE_LABELS: Record<WarrantyClaimSource, string> = {
  customer_warranty: 'Customer Warranty',
  box_opened_doa: 'Box-Opened (DOA)',
  store_stock: 'Store Stock Fault'
};

const STATUS_BADGE: Record<WarrantyClaimStatus, string> = {
  'Pending Claim': 'bg-amber-50 text-amber-800 border-amber-200',
  'Replaced by Supplier': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Credit Note Issued': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Handed Over to Customer': 'bg-teal-50 text-teal-700 border-teal-200'
};

export const WarrantyClaimsView: React.FC = () => {
  const {
    warrantyClaims,
    devices,
    accessories,
    suppliers,
    customers,
    invoices,
    bankAccounts,
    shopSettings,
    hasPermission,
    addWarrantyClaim,
    updateWarrantyClaimStatus,
    deleteWarrantyClaim,
    getLockedPeriodForDate
  } = useInventory();

  const cur = shopSettings.currencySymbol || 'Rs.';
  const canEditClaims =
    hasPermission('editInventory') ||
    hasPermission('createPurchases') ||
    hasPermission('editDeleteRecords');
  const canDelete = hasPermission('editDeleteRecords');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<string>('All');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Create Claim Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [scanCode, setScanCode] = useState('');
  const [claimDate, setClaimDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [itemMode, setItemMode] = useState<'device' | 'accessory'>('device');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [selectedAccessoryId, setSelectedAccessoryId] = useState('');
  const [claimQty, setClaimQty] = useState('1');
  const [claimSource, setClaimSource] = useState<WarrantyClaimSource>('customer_warranty');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [customerPhoneInput, setCustomerPhoneInput] = useState('');
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [claimNotes, setClaimNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Resolve / Update Status Modal State
  const [resolvingClaim, setResolvingClaim] = useState<WarrantyClaimRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<WarrantyClaimStatus>('Replaced by Supplier');
  const [resolutionDate, setResolutionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [repImei, setRepImei] = useState('');
  const [repChassis, setRepChassis] = useState('');
  const [repSerial, setRepSerial] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [creditMode, setCreditMode] = useState<'khata' | 'cash' | 'bank'>('khata');
  const [creditBankName, setCreditBankName] = useState(bankAccounts[0]?.accountName || '');
  const [resolveNotes, setResolveNotes] = useState('');
  const [resolveError, setResolveError] = useState<string | null>(null);

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<WarrantyClaimRecord | null>(null);

  const claimableDevices = useMemo(
    () => devices.filter((d) => d.status === 'In Stock' || d.status === 'Sold'),
    [devices]
  );

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) || null,
    [devices, selectedDeviceId]
  );

  const selectedAccessory = useMemo(
    () => accessories.find((a) => a.id === selectedAccessoryId) || null,
    [accessories, selectedAccessoryId]
  );

  const kpis = useMemo(() => {
    const pending = warrantyClaims.filter((c) => c.status === 'Pending Claim').length;
    const replaced = warrantyClaims.filter((c) => c.status === 'Replaced by Supplier').length;
    const credited = warrantyClaims.filter((c) => c.status === 'Credit Note Issued');
    const creditSum = credited.reduce((s, c) => s + (c.creditNoteAmount || 0), 0);
    const handedOver = warrantyClaims.filter(
      (c) => c.status === 'Handed Over to Customer'
    ).length;
    return { pending, replaced, creditedCount: credited.length, creditSum, handedOver };
  }, [warrantyClaims]);

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return warrantyClaims.filter((c) => {
      const matchesSearch =
        !q ||
        c.claimNumber.toLowerCase().includes(q) ||
        c.brand.toLowerCase().includes(q) ||
        c.modelName.toLowerCase().includes(q) ||
        (c.imei && c.imei.toLowerCase().includes(q)) ||
        (c.chassisNumber && c.chassisNumber.toLowerCase().includes(q)) ||
        (c.serialNumber && c.serialNumber.toLowerCase().includes(q)) ||
        (c.replacementImei && c.replacementImei.toLowerCase().includes(q)) ||
        (c.customerName && c.customerName.toLowerCase().includes(q)) ||
        (c.supplierName && c.supplierName.toLowerCase().includes(q)) ||
        (c.invoiceNumber && c.invoiceNumber.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
      const matchesSource = sourceFilter === 'All' || c.source === sourceFilter;
      return matchesSearch && matchesStatus && matchesSource;
    });
  }, [warrantyClaims, searchQuery, statusFilter, sourceFilter]);

  const openCreateModal = () => {
    setScanCode('');
    setClaimDate(new Date().toISOString().split('T')[0]);
    setItemMode('device');
    setSelectedDeviceId('');
    setSelectedAccessoryId('');
    setClaimQty('1');
    setClaimSource('customer_warranty');
    setSelectedSupplierId(suppliers[0]?.id || '');
    setSelectedCustomerId('');
    setCustomerNameInput('');
    setCustomerPhoneInput('');
    setInvoiceNumberInput('');
    setIssueDescription('');
    setClaimNotes('');
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const applySelectedDevice = (devId: string) => {
    setSelectedDeviceId(devId);
    const dev = devices.find((d) => d.id === devId);
    if (!dev) return;

    if (dev.supplierId) setSelectedSupplierId(dev.supplierId);
    if (dev.status === 'Sold') {
      setClaimSource('customer_warranty');
      const matchedInv = dev.soldInvoiceId
        ? invoices.find(
            (i) => i.invoiceNumber === dev.soldInvoiceId || i.id === dev.soldInvoiceId
          )
        : invoices.find((i) =>
            i.items.some(
              (it) =>
                it.itemId === dev.id ||
                it.imei === dev.imei1 ||
                (dev.chassisNumber && it.chassisNumber === dev.chassisNumber)
            )
          );
      if (matchedInv) {
        setInvoiceNumberInput(matchedInv.invoiceNumber);
        setCustomerNameInput(matchedInv.customerName);
        setCustomerPhoneInput(matchedInv.customerPhone);
        if (matchedInv.partyType === 'customer' && matchedInv.partyId) {
          setSelectedCustomerId(matchedInv.partyId);
        }
      }
    } else {
      setClaimSource('box_opened_doa');
      setInvoiceNumberInput('');
      setCustomerNameInput('');
      setCustomerPhoneInput('');
      setSelectedCustomerId('');
    }
  };

  const handleScanLookup = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setCreateError(null);
    const clean = scanCode.trim().toLowerCase();
    if (!clean) return;

    const matchedDev = devices.find(
      (d) =>
        d.imei1.toLowerCase() === clean ||
        (d.imei2 && d.imei2.toLowerCase() === clean) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === clean) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === clean) ||
        d.barcode.toLowerCase() === clean
    );
    if (matchedDev) {
      setItemMode('device');
      applySelectedDevice(matchedDev.id);
      return;
    }

    const matchedAcc = accessories.find(
      (a) => a.barcode.toLowerCase() === clean || a.sku.toLowerCase() === clean
    );
    if (matchedAcc) {
      setItemMode('accessory');
      setSelectedAccessoryId(matchedAcc.id);
      return;
    }

    setCreateError(`No device IMEI/Serial/Chassis or accessory SKU found matching "${scanCode}".`);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const sup = suppliers.find((s) => s.id === selectedSupplierId);
    const cust = customers.find((c) => c.id === selectedCustomerId);

    if (itemMode === 'device') {
      if (!selectedDevice) {
        setCreateError('Please select or scan a unit (IMEI / Chassis / Serial).');
        return;
      }
      const res = addWarrantyClaim({
        date: claimDate,
        source: claimSource,
        itemType: 'device',
        itemId: selectedDevice.id,
        productCategory: selectedDevice.productCategory || 'mobile_phone',
        brand: selectedDevice.brand,
        modelName: selectedDevice.modelName,
        variant: selectedDevice.variant,
        imei: selectedDevice.imei1,
        chassisNumber: selectedDevice.chassisNumber,
        serialNumber: selectedDevice.serialNumber,
        quantity: 1,
        unitCost: selectedDevice.purchaseCost,
        customerId: cust?.id || selectedCustomerId || undefined,
        customerName: cust?.name || customerNameInput.trim() || undefined,
        customerPhone: cust?.phone || customerPhoneInput.trim() || undefined,
        invoiceNumber: invoiceNumberInput.trim() || undefined,
        supplierId: sup?.id,
        supplierName: sup?.name,
        issueDescription,
        notes: claimNotes
      });
      if (!res.ok) {
        setCreateError(res.error || 'Could not log warranty claim.');
        return;
      }
      setFeedback({
        type: 'success',
        message: `Warranty Claim ${res.claim?.claimNumber} logged for ${selectedDevice.brand} ${selectedDevice.modelName}.`
      });
    } else {
      if (!selectedAccessory) {
        setCreateError('Please select an accessory / spare item.');
        return;
      }
      const qty = Math.max(1, parseInt(claimQty, 10) || 1);
      const res = addWarrantyClaim({
        date: claimDate,
        source: claimSource,
        itemType: 'accessory',
        itemId: selectedAccessory.id,
        productCategory: 'accessory',
        brand: selectedAccessory.brand,
        modelName: selectedAccessory.name,
        quantity: qty,
        unitCost: selectedAccessory.costPrice,
        customerId: cust?.id || selectedCustomerId || undefined,
        customerName: cust?.name || customerNameInput.trim() || undefined,
        customerPhone: cust?.phone || customerPhoneInput.trim() || undefined,
        invoiceNumber: invoiceNumberInput.trim() || undefined,
        supplierId: sup?.id,
        supplierName: sup?.name,
        issueDescription,
        notes: claimNotes
      });
      if (!res.ok) {
        setCreateError(res.error || 'Could not log warranty claim.');
        return;
      }
      setFeedback({
        type: 'success',
        message: `Warranty Claim ${res.claim?.claimNumber} logged for ${qty}x ${selectedAccessory.brand} ${selectedAccessory.name}.`
      });
    }

    setIsCreateOpen(false);
    setTimeout(() => setFeedback(null), 5000);
  };

  const openResolveModal = (claim: WarrantyClaimRecord) => {
    setResolvingClaim(claim);
    setNextStatus(
      claim.status === 'Pending Claim' ? 'Replaced by Supplier' : claim.status
    );
    setResolutionDate(claim.resolutionDate || new Date().toISOString().split('T')[0]);
    setRepImei(claim.replacementImei || '');
    setRepChassis(claim.replacementChassisNumber || '');
    setRepSerial(claim.replacementSerialNumber || '');
    setCreditAmount(
      String(claim.creditNoteAmount ?? +(claim.unitCost * claim.quantity).toFixed(2))
    );
    setCreditMode(claim.creditSettlementMode || 'khata');
    setCreditBankName(bankAccounts[0]?.accountName || '');
    setResolveNotes(claim.notes || '');
    setResolveError(null);
  };

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingClaim) return;
    setResolveError(null);

    if (nextStatus === 'Credit Note Issued') {
      const lock = getLockedPeriodForDate(resolutionDate);
      if (lock) {
        setResolveError(
          `Accounting period ${lock.month} is locked. Unlock it in Settings -> Fiscal Period Lock first.`
        );
        return;
      }
    }

    const res = updateWarrantyClaimStatus({
      claimId: resolvingClaim.id,
      status: nextStatus,
      resolutionDate,
      replacementImei: repImei,
      replacementChassisNumber: repChassis,
      replacementSerialNumber: repSerial,
      creditNoteAmount:
        nextStatus === 'Credit Note Issued' ? parseFloat(creditAmount) || 0 : undefined,
      creditSettlementMode: nextStatus === 'Credit Note Issued' ? creditMode : undefined,
      bankName: creditMode === 'bank' ? creditBankName : undefined,
      notes: resolveNotes
    });

    if (!res.ok) {
      setResolveError(res.error || 'Failed to update warranty claim.');
      return;
    }

    setFeedback({
      type: 'success',
      message: `Claim ${resolvingClaim.claimNumber} updated to "${nextStatus}".`
    });
    setResolvingClaim(null);
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleDownloadHtml = () => {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(shopSettings.shopName)} - Warranty & Replacement Claims</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 28px; color: #0f172a; }
  h1 { margin: 0; font-size: 20px; }
  .sub { font-size: 12px; color: #475569; margin: 4px 0 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
  th { background: #f8fafc; }
  .num { text-align: right; font-family: monospace; }
</style>
</head>
<body>
  <h1>${escapeHtml(shopSettings.shopName)} — Warranty, DOA &amp; Replacement Claims Log</h1>
  <div class="sub">Generated: ${new Date().toLocaleString()} · Records: ${filteredClaims.length}</div>
  <table>
    <thead>
      <tr>
        <th>Claim #</th>
        <th>Date</th>
        <th>Source</th>
        <th>Item &amp; Identifier</th>
        <th>Customer / Supplier</th>
        <th>Fault / Issue</th>
        <th>Status</th>
        <th class="num">Value (${escapeHtml(cur)})</th>
      </tr>
    </thead>
    <tbody>
      ${filteredClaims
        .map(
          (c) => `<tr>
            <td>${escapeHtml(c.claimNumber)}</td>
            <td>${escapeHtml(c.date)}</td>
            <td>${escapeHtml(SOURCE_LABELS[c.source])}</td>
            <td>${escapeHtml(`${c.brand} ${c.modelName}`)} ${escapeHtml(
              c.chassisNumber || c.imei || c.serialNumber || ''
            )} (x${c.quantity})</td>
            <td>${escapeHtml(c.customerName || '-')} / ${escapeHtml(c.supplierName || '-')}</td>
            <td>${escapeHtml(c.issueDescription)}</td>
            <td>${escapeHtml(c.status)}${
              c.replacementImei ? ` (New: ${escapeHtml(c.replacementImei)})` : ''
            }</td>
            <td class="num">${(c.creditNoteAmount ?? c.unitCost * c.quantity).toLocaleString()}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Warranty_Claims_${new Date().toISOString().split('T')[0]}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-indigo-600" />
            <span>Warranty, Box-Opened (DOA) &amp; Replacement Claims</span>
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Track faulty IMEIs, EV Bike chassis, appliances &amp; accessories sent to suppliers or claimed by customers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-xl text-xs font-semibold transition-colors"
          >
            <Printer className="w-3.5 h-3.5 text-[#475569]" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 bg-white hover:bg-slate-50 text-[#0F172A] border border-[#E2E8F0] rounded-xl text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            <span>Download .html</span>
          </button>
          {canEditClaims && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Log Warranty / DOA Claim</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs font-medium text-amber-700">Pending Claims</div>
            <div className="text-xl font-bold font-mono text-[#0F172A] mt-1 tabular-nums">
              {kpis.pending}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">Awaiting brand/supplier action</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs font-medium text-indigo-700">Replaced by Supplier</div>
            <div className="text-xl font-bold font-mono text-indigo-600 mt-1 tabular-nums">
              {kpis.replaced}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">Swapped IMEI / fresh stock</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs font-medium text-emerald-700">Credit Notes Issued</div>
            <div className="text-xl font-bold font-mono text-emerald-600 mt-1 tabular-nums">
              {cur}{kpis.creditSum.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">{kpis.creditedCount} claims credited</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <BadgeDollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs font-medium text-teal-700">Handed Over to Customer</div>
            <div className="text-xl font-bold font-mono text-teal-700 mt-1 tabular-nums">
              {kpis.handedOver}
            </div>
            <div className="text-[10px] text-[#475569] mt-0.5">Completed &amp; closed</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm no-print">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Claim #, IMEI, Chassis, Serial, Customer or Supplier..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
          >
            <option value="All">Status: All</option>
            <option value="Pending Claim">Pending Claim</option>
            <option value="Replaced by Supplier">Replaced by Supplier</option>
            <option value="Credit Note Issued">Credit Note Issued</option>
            <option value="Handed Over to Customer">Handed Over to Customer</option>
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
          >
            <option value="All">Source: All</option>
            <option value="customer_warranty">Customer Warranty</option>
            <option value="box_opened_doa">Box-Opened (DOA)</option>
            <option value="store_stock">Store Stock Fault</option>
          </select>
        </div>
      </div>

      {/* Claims Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm printable-area">
        {filteredClaims.length === 0 ? (
          <div className="p-12 text-center">
            <ShieldAlert className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-[#0F172A]">No Warranty Claims Found</h4>
            <p className="text-xs text-[#475569] mt-1 max-w-md mx-auto">
              Log box-opened DOA phones, customer warranty returns, or defective appliances/EV parts to track supplier replacement &amp; credit notes.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Claim Cards (< 768px) */}
            <div className="md:hidden divide-y divide-[#E2E8F0] no-print">
              {filteredClaims.map((c) => {
                const identifier = c.chassisNumber || c.imei || c.serialNumber;
                const repId =
                  c.replacementChassisNumber || c.replacementImei || c.replacementSerialNumber;
                return (
                  <div key={c.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-indigo-600 text-sm">
                            {c.claimNumber}
                          </span>
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              STATUS_BADGE[c.status]
                            }`}
                          >
                            {c.status}
                          </span>
                        </div>
                        <div className="font-semibold text-sm text-[#0F172A] mt-0.5 truncate">
                          {c.brand} {c.modelName}
                          {c.variant ? ` (${c.variant})` : ''}
                        </div>
                        <div className="text-[11px] text-[#475569]">
                          {c.date} · {SOURCE_LABELS[c.source]} · Qty {c.quantity}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                          {cur}
                          {(c.creditNoteAmount ?? c.unitCost * c.quantity).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 space-y-1">
                      {identifier && (
                        <div className="font-mono text-[11px] text-indigo-700">
                          {c.chassisNumber
                            ? `Chassis: ${c.chassisNumber}`
                            : c.imei
                            ? `IMEI: ${c.imei}`
                            : `S/N: ${c.serialNumber}`}
                        </div>
                      )}
                      <div className="text-[#0F172A]">{c.issueDescription}</div>
                      <div className="text-[11px] text-[#475569]">
                        {c.customerName ? `Cust: ${c.customerName} · ` : ''}
                        Supplier: <strong className="text-[#0F172A]">{c.supplierName || 'N/A'}</strong>
                      </div>
                      {repId && (
                        <div className="text-[11px] font-mono font-semibold text-indigo-700">
                          Replacement ID: {repId}
                        </div>
                      )}
                    </div>

                    {(canEditClaims || canDelete) && (
                      <div className="flex items-center gap-2">
                        {canEditClaims && (
                          <button
                            type="button"
                            onClick={() => openResolveModal(c)}
                            className="flex-1 min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Update Status</span>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            aria-label="Delete Claim"
                            className="min-h-[44px] min-w-[44px] px-3 py-2 text-rose-600 bg-rose-50 border border-rose-200 rounded-lg inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <tr>
                    <th className="py-3 px-4">Claim # &amp; Date</th>
                    <th className="py-3 px-4">Item &amp; Identifier</th>
                    <th className="py-3 px-4">Party / Supplier</th>
                    <th className="py-3 px-4">Fault &amp; Resolution</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Claim Value</th>
                    <th className="py-3 px-4 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredClaims.map((c) => {
                    const identifier = c.chassisNumber || c.imei || c.serialNumber;
                    const repId =
                      c.replacementChassisNumber || c.replacementImei || c.replacementSerialNumber;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-indigo-600">{c.claimNumber}</div>
                          <div className="text-[10px] font-mono text-[#475569]">{c.date}</div>
                          <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] rounded bg-slate-100 text-[#475569] border border-[#E2E8F0]">
                            {SOURCE_LABELS[c.source]}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">
                            {c.brand} {c.modelName}
                            {c.variant ? ` (${c.variant})` : ''}
                          </div>
                          {identifier && (
                            <div className="text-[11px] font-mono text-indigo-700 mt-0.5">
                              {c.chassisNumber
                                ? `Chassis: ${c.chassisNumber}`
                                : c.imei
                                ? `IMEI: ${c.imei}`
                                : `S/N: ${c.serialNumber}`}
                            </div>
                          )}
                          <div className="text-[10px] text-[#475569] mt-0.5">Qty: {c.quantity}</div>
                        </td>

                        <td className="py-3 px-4">
                          {c.customerName && (
                            <div className="text-[11px] font-medium text-[#0F172A]">
                              Cust: {c.customerName}
                              {c.invoiceNumber ? ` (${c.invoiceNumber})` : ''}
                            </div>
                          )}
                          <div className="text-[11px] text-[#475569]">
                            Supplier: <strong className="text-[#0F172A]">{c.supplierName || 'N/A'}</strong>
                          </div>
                        </td>

                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-[#0F172A]">{c.issueDescription}</div>
                          {repId && (
                            <div className="text-[10px] font-mono text-indigo-700 mt-0.5 font-semibold">
                              Replacement ID: {repId}
                            </div>
                          )}
                          {c.creditNoteAmount !== undefined && c.creditNoteAmount > 0 && (
                            <div className="text-[10px] font-mono text-emerald-700 mt-0.5 font-semibold">
                              Credit: {cur}{c.creditNoteAmount.toLocaleString()} ({c.creditSettlementMode === 'cash' ? 'Cash' : c.creditSettlementMode === 'bank' ? 'Bank' : 'Supplier Ledger'})
                            </div>
                          )}
                          {c.resolutionDate && (
                            <div className="text-[10px] text-[#475569]">
                              Resolved: {c.resolutionDate}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              STATUS_BADGE[c.status]
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                          {cur}
                          {(c.creditNoteAmount ?? c.unitCost * c.quantity).toLocaleString()}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1 no-print">
                          {canEditClaims && (
                            <button
                              type="button"
                              onClick={() => openResolveModal(c)}
                              className="px-2.5 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Update</span>
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              className="p-1.5 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors inline-flex"
                              title="Delete Claim"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Create Warranty Claim Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col pb-safe">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-indigo-600" />
                <span>Log Warranty, Box-Opened (DOA) or Replacement Claim</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
              {createError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              {/* Quick Scan Lookup */}
              <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2">
                <label className="block font-semibold text-indigo-900">
                  Quick Scan IMEI / Chassis # / Serial # / Accessory Barcode
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <ScanBarcode className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" />
                    <input
                      type="text"
                      value={scanCode}
                      onChange={(e) => setScanCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleScanLookup();
                        }
                      }}
                      placeholder="Scan or type IMEI, Chassis, Serial or SKU..."
                      className="w-full bg-white border border-indigo-200 rounded-lg pl-9 pr-3 py-2 font-mono text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleScanLookup()}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg"
                  >
                    Find Unit
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Claim Date</label>
                  <input
                    type="date"
                    required
                    value={claimDate}
                    onChange={(e) => setClaimDate(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Claim Source</label>
                  <select
                    value={claimSource}
                    onChange={(e) => setClaimSource(e.target.value as WarrantyClaimSource)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="customer_warranty">Customer Warranty</option>
                    <option value="box_opened_doa">Box-Opened (DOA)</option>
                    <option value="store_stock">Store Stock Fault</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Item Type</label>
                  <select
                    value={itemMode}
                    onChange={(e) => setItemMode(e.target.value as 'device' | 'accessory')}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="device">Unit-Tracked (Phone/EV/Appliance)</option>
                    <option value="accessory">Accessory / Gadget Batch</option>
                  </select>
                </div>
              </div>

              {itemMode === 'device' ? (
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">
                    Select Unit (In Stock or Sold) *
                  </label>
                  <select
                    required
                    value={selectedDeviceId}
                    onChange={(e) => applySelectedDevice(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="">-- Choose IMEI / Chassis / Serial --</option>
                    {claimableDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        [{d.status}] {d.brand} {d.modelName} —{' '}
                        {d.chassisNumber || d.imei1 || d.serialNumber}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[#475569] mb-1 font-medium">
                      Select Accessory / Gadget *
                    </label>
                    <select
                      required
                      value={selectedAccessoryId}
                      onChange={(e) => setSelectedAccessoryId(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                    >
                      <option value="">-- Choose Accessory --</option>
                      {accessories.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.brand} {a.name} (Stock: {a.stockQuantity})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Claim Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={claimQty}
                      onChange={(e) => setClaimQty(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">
                    Supplier / Distributor for Claim
                  </label>
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="">-- Optional / Direct Brand Center --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.phone})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#475569] mb-1 font-medium">
                    Customer Invoice # (if sold)
                  </label>
                  <input
                    type="text"
                    value={invoiceNumberInput}
                    onChange={(e) => setInvoiceNumberInput(e.target.value)}
                    placeholder="e.g. INV-2026-0105"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                  />
                </div>
              </div>

              {claimSource === 'customer_warranty' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Customer Name</label>
                    <input
                      type="text"
                      value={customerNameInput}
                      onChange={(e) => setCustomerNameInput(e.target.value)}
                      placeholder="Customer / Dealer name"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Customer Phone</label>
                    <input
                      type="text"
                      value={customerPhoneInput}
                      onChange={(e) => setCustomerPhoneInput(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[#475569] mb-1 font-medium">
                  Fault / Issue Description *
                </label>
                <input
                  type="text"
                  required
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="e.g. Dead on box open, No display, Battery controller fault..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Notes (Optional)</label>
                <input
                  type="text"
                  value={claimNotes}
                  onChange={(e) => setClaimNotes(e.target.value)}
                  placeholder="Courier receipt #, seal status, accessories included..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-sm"
                >
                  Save Warranty Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve / Update Claim Modal */}
      {resolvingClaim && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Update Claim {resolvingClaim.claimNumber}
              </h3>
              <button
                type="button"
                onClick={() => setResolvingClaim(null)}
                className="p-1 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
              {resolveError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{resolveError}</span>
                </div>
              )}

              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                <div className="font-bold text-[#0F172A]">
                  {resolvingClaim.brand} {resolvingClaim.modelName}
                </div>
                <div className="text-[11px] font-mono text-[#475569] mt-0.5">
                  {resolvingClaim.chassisNumber ||
                    resolvingClaim.imei ||
                    resolvingClaim.serialNumber ||
                    `Qty: ${resolvingClaim.quantity}`}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">New Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as WarrantyClaimStatus)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  >
                    <option value="Pending Claim">Pending Claim</option>
                    <option value="Replaced by Supplier">Replaced by Supplier</option>
                    <option value="Credit Note Issued">Credit Note Issued</option>
                    <option value="Handed Over to Customer">Handed Over to Customer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#475569] mb-1 font-medium">Resolution Date</label>
                  <input
                    type="date"
                    required
                    value={resolutionDate}
                    onChange={(e) => setResolutionDate(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                  />
                </div>
              </div>

              {nextStatus === 'Replaced by Supplier' && resolvingClaim.itemType === 'device' && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2.5">
                  <div className="font-semibold text-indigo-900">
                    Replacement Unit Swap (Leave blank if same IMEI/unit was repaired)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[#475569] mb-1">Replacement IMEI 1</label>
                      <input
                        type="text"
                        value={repImei}
                        onChange={(e) => setRepImei(e.target.value)}
                        placeholder="New IMEI..."
                        className="w-full bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[#475569] mb-1">
                        Replacement Serial / Chassis #
                      </label>
                      <input
                        type="text"
                        value={repSerial || repChassis}
                        onChange={(e) => {
                          if (resolvingClaim.productCategory === 'ev_bike') {
                            setRepChassis(e.target.value);
                          } else {
                            setRepSerial(e.target.value);
                          }
                        }}
                        placeholder="New Serial / Chassis..."
                        className="w-full bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {nextStatus === 'Credit Note Issued' && (
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
                  <div className="font-semibold text-emerald-900">
                    Supplier Credit Note Settlement
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[#475569] mb-1">Credit Amount ({cur})</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={creditAmount}
                        onChange={(e) => setCreditAmount(e.target.value)}
                        className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[#475569] mb-1">Settlement Mode</label>
                      <select
                        value={creditMode}
                        onChange={(e) =>
                          setCreditMode(e.target.value as 'khata' | 'cash' | 'bank')
                        }
                        className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5"
                      >
                        <option value="khata">Adjust in Supplier Ledger</option>
                        <option value="cash">Cash Refund Received</option>
                        <option value="bank">Bank / Wallet Received</option>
                      </select>
                    </div>
                  </div>
                  {creditMode === 'bank' && (
                    <div>
                      <label className="block text-[#475569] mb-1">Receiving Bank Account</label>
                      <select
                        value={creditBankName}
                        onChange={(e) => setCreditBankName(e.target.value)}
                        className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5"
                      >
                        {bankAccounts.map((b) => (
                          <option key={b.id} value={b.accountName}>
                            {b.accountName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[#475569] mb-1 font-medium">Resolution Notes</label>
                <input
                  type="text"
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  placeholder="Optional resolution remarks..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setResolvingClaim(null)}
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-sm"
                >
                  Save Status Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Warranty Claim"
        itemLabel={
          deleteTarget
            ? `${deleteTarget.claimNumber} (${deleteTarget.brand} ${deleteTarget.modelName})`
            : ''
        }
        warningText="Deletes this warranty claim log and restores pending unit/accessory status if still open."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteWarrantyClaim(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
