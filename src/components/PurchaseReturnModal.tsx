import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  X,
  Barcode,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Headphones,
  Wallet,
  Building2,
  BookOpen,
  FileText,
  Plus,
  Trash2
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  ProductCategory,
  PurchaseBill,
  PurchaseReturn,
  ReturnLineItem
} from '../types/inventory';
import { getUnifiedBalanceMeta } from '../utils/partyLedgerHelpers';
import {
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  resolveAccessoryCategory,
  getSaleItemIdentifierLines
} from '../utils/categoryHelpers';

interface PurchaseReturnModalProps {
  isOpen: boolean;
  preselectedBillId?: string | null;
  preselectedSupplierId?: string | null;
  onClose: () => void;
  onReturnSaved?: (purchaseReturn: PurchaseReturn) => void;
}

interface PurchaseReturnRow {
  rowKey: string;
  itemType: 'device' | 'accessory';
  itemId: string;
  productCategory?: ProductCategory;
  name: string;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
  maxQty: number;
  returnQty: number;
  unitCost: number;
  returnAmount: number;
  selected: boolean;
  disabledReason?: string;
}

const PURCHASE_RETURN_REASONS = [
  'Defective on Arrival (DOA)',
  'Unsold Stock Return to Supplier',
  'Warranty / PTA Claim Return',
  'Wrong Model / Spec Dispatched',
  'Rate / Margin Adjustment Return'
];

export const PurchaseReturnModal: React.FC<PurchaseReturnModalProps> = ({
  isOpen,
  preselectedBillId,
  preselectedSupplierId,
  onClose,
  onReturnSaved
}) => {
  const {
    suppliers,
    purchaseBills,
    devices,
    accessories,
    bankAccounts,
    addPurchaseReturn,
    shopSettings
  } = useInventory();

  const [returnDate, setReturnDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [supplierId, setSupplierId] = useState<string>('');
  const [selectedBillId, setSelectedBillId] = useState<string>('');
  const [imeiInput, setImeiInput] = useState('');
  const [selectedAccessoryId, setSelectedAccessoryId] = useState<string>('');
  const [rows, setRows] = useState<PurchaseReturnRow[]>([]);

  const [settlementMode, setSettlementMode] = useState<
    'Adjusted in Khata' | 'Cash' | 'Bank'
  >('Adjusted in Khata');
  const [bankName, setBankName] = useState<string>('');
  const [reason, setReason] = useState<string>(PURCHASE_RETURN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (bankAccounts.length > 0 && !bankName) {
      setBankName(bankAccounts[0].accountName);
    }
  }, [bankAccounts, bankName]);

  const loadPurchaseBill = (bill: PurchaseBill, highlightImei?: string) => {
    setSupplierId(bill.supplierId);
    setSelectedBillId(bill.id);
    setErrorMsg(null);

    const built: PurchaseReturnRow[] = [];

    bill.items.forEach((item, idx) => {
      if (item.itemType === 'device') {
        const linkedDevs = devices.filter(
          (d) =>
            (item.createdDeviceIds && item.createdDeviceIds.includes(d.id)) ||
            (d.purchaseBillId === bill.id && item.imeis.includes(d.imei1)) ||
            item.imeis.includes(d.imei1)
        );

        if (linkedDevs.length > 0) {
          linkedDevs.forEach((dev) => {
            const canReturn = dev.status === 'In Stock';
            const disabledReason = !canReturn
              ? `Status is "${dev.status}" — only In Stock units can be returned`
              : undefined;

            const cat = resolveDeviceCategory(dev);
            built.push({
              rowKey: `bill-${bill.id}-${dev.id}`,
              itemType: 'device',
              itemId: dev.id,
              productCategory: cat,
              name: `${dev.brand} ${dev.modelName} (${dev.variant} · ${dev.color})`,
              imei: cat === 'mobile_phone' ? dev.imei1 : undefined,
              chassisNumber: dev.chassisNumber,
              motorOrBatterySerial: dev.motorOrBatterySerial,
              serialNumber: dev.serialNumber,
              maxQty: 1,
              returnQty: 1,
              unitCost: dev.purchaseCost || item.unitCostPrice,
              returnAmount: dev.purchaseCost || item.unitCostPrice,
              selected:
                canReturn &&
                (highlightImei
                  ? dev.imei1 === highlightImei ||
                    dev.chassisNumber === highlightImei ||
                    dev.serialNumber === highlightImei
                  : bill.items.length === 1 && linkedDevs.length === 1),
              disabledReason
            });
          });
        } else {
          item.imeis.forEach((im) => {
            const dev = devices.find(
              (d) => d.imei1 === im || d.chassisNumber === im || d.serialNumber === im
            );
            const canReturn = dev ? dev.status === 'In Stock' : false;
            const cat =
              (item.productCategory && item.productCategory !== 'accessory'
                ? item.productCategory
                : undefined) || (dev ? resolveDeviceCategory(dev) : 'mobile_phone');
            built.push({
              rowKey: `bill-${bill.id}-${idx}-${im}`,
              itemType: 'device',
              itemId: dev?.id || im,
              productCategory: cat,
              name: `${item.brand} ${item.modelName} (${item.variant})`,
              imei: cat === 'mobile_phone' ? im : undefined,
              chassisNumber: cat === 'ev_bike' ? dev?.chassisNumber || im : undefined,
              motorOrBatterySerial: dev?.motorOrBatterySerial,
              serialNumber: cat === 'home_appliance' ? dev?.serialNumber || im : dev?.serialNumber,
              maxQty: 1,
              returnQty: 1,
              unitCost: item.unitCostPrice,
              returnAmount: item.unitCostPrice,
              selected: canReturn && highlightImei === im,
              disabledReason: !dev
                ? 'Unit record not found in inventory'
                : !canReturn
                ? `Status is "${dev.status}" — cannot return`
                : undefined
            });
          });
        }
      } else {
        const accId = item.createdAccessoryId || item.accessoryId || '';
        const liveAcc = accessories.find((a) => a.id === accId);
        const avail = liveAcc ? liveAcc.stockQuantity : 0;
        const maxReturnable = Math.min(item.quantity, avail);
        built.push({
          rowKey: `bill-acc-${bill.id}-${idx}-${accId}`,
          itemType: 'accessory',
          itemId: accId,
          productCategory:
            (item.productCategory === 'home_appliance' || item.productCategory === 'accessory'
              ? item.productCategory
              : undefined) || (liveAcc ? resolveAccessoryCategory(liveAcc) : 'accessory'),
          name: `${item.brand} ${item.modelName}`,
          maxQty: Math.max(1, maxReturnable),
          returnQty: Math.max(1, Math.min(item.quantity, maxReturnable)),
          unitCost: item.unitCostPrice,
          returnAmount: +(item.unitCostPrice * Math.max(1, Math.min(item.quantity, maxReturnable))).toFixed(2),
          selected: false,
          disabledReason: avail <= 0 ? 'Out of stock (0 available)' : undefined
        });
      }
    });

    setRows(built);
  };

  useEffect(() => {
    if (!isOpen) return;
    setReturnDate(new Date().toISOString().split('T')[0]);
    setImeiInput('');
    setSelectedAccessoryId('');
    setErrorMsg(null);
    setInfoMsg(null);
    setReason(PURCHASE_RETURN_REASONS[0]);
    setNotes('');
    setSettlementMode('Adjusted in Khata');
    if (bankAccounts.length > 0) {
      setBankName(bankAccounts[0].accountName);
    }

    if (preselectedBillId) {
      const foundBill = purchaseBills.find((b) => b.id === preselectedBillId);
      if (foundBill) {
        loadPurchaseBill(foundBill);
        return;
      }
    }

    setSelectedBillId('');
    setSupplierId(preselectedSupplierId || suppliers[0]?.id || '');
    setRows([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectedBillId, preselectedSupplierId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const activeSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const supplierBills = useMemo(() => {
    if (!supplierId) return purchaseBills;
    return purchaseBills.filter((b) => b.supplierId === supplierId);
  }, [purchaseBills, supplierId]);

  const selectedBill = useMemo(
    () => purchaseBills.find((b) => b.id === selectedBillId) || null,
    [purchaseBills, selectedBillId]
  );

  // Available In-Stock devices for selected supplier (when not locked to a single bill)
  const supplierInStockDevices = useMemo(() => {
    return devices.filter(
      (d) =>
        d.status === 'In Stock' &&
        (!supplierId || d.supplierId === supplierId)
    );
  }, [devices, supplierId]);

  const handleScanInStockImei = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const code = imeiInput.trim();
    const clean = code.toLowerCase();
    if (!code) {
      setErrorMsg('Enter or scan an In-Stock IMEI, Chassis #, Serial #, or barcode.');
      return;
    }

    const matchedDev = devices.find(
      (d) =>
        d.imei1.toLowerCase() === clean ||
        (d.imei2 && d.imei2.toLowerCase() === clean) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === clean) ||
        (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === clean) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === clean) ||
        d.barcode.toLowerCase() === clean
    );

    if (!matchedDev) {
      setErrorMsg(`Identifier "${code}" was not found in unit inventory.`);
      return;
    }

    if (matchedDev.status !== 'In Stock') {
      setErrorMsg(
        `Cannot return ${matchedDev.imei1} (${matchedDev.brand} ${matchedDev.modelName}): current status is "${matchedDev.status}". Only In Stock units can be returned to a supplier.`
      );
      return;
    }

    // Align supplier if not chosen or switch cleanly if user has empty list
    if (!supplierId || rows.length === 0) {
      if (matchedDev.supplierId) {
        setSupplierId(matchedDev.supplierId);
      }
    }

    const cat = resolveDeviceCategory(matchedDev);

    // Add to return rows (or check it if already listed)
    setRows((prev) => {
      const exists = prev.find(
        (r) => r.itemId === matchedDev.id || r.imei === matchedDev.imei1
      );
      if (exists) {
        return prev.map((r) =>
          r.itemId === matchedDev.id ? { ...r, selected: true } : r
        );
      }
      const newRow: PurchaseReturnRow = {
        rowKey: `scan-${matchedDev.id}`,
        itemType: 'device',
        itemId: matchedDev.id,
        productCategory: cat,
        name: `${matchedDev.brand} ${matchedDev.modelName} (${matchedDev.variant} · ${matchedDev.color})`,
        imei: cat === 'mobile_phone' ? matchedDev.imei1 : undefined,
        chassisNumber: matchedDev.chassisNumber,
        motorOrBatterySerial: matchedDev.motorOrBatterySerial,
        serialNumber: matchedDev.serialNumber,
        maxQty: 1,
        returnQty: 1,
        unitCost: matchedDev.purchaseCost,
        returnAmount: matchedDev.purchaseCost,
        selected: true
      };
      return [newRow, ...prev];
    });

    setInfoMsg(
      `Added In-Stock unit ${matchedDev.imei1} (${matchedDev.brand} ${matchedDev.modelName}) for supplier return.`
    );
    setImeiInput('');
  };

  const handleLoadSupplierInStockDevices = () => {
    setErrorMsg(null);
    setSelectedBillId('');
    const list: PurchaseReturnRow[] = supplierInStockDevices.map((d) => {
      const cat = resolveDeviceCategory(d);
      return {
        rowKey: `supdev-${d.id}`,
        itemType: 'device',
        itemId: d.id,
        productCategory: cat,
        name: `${d.brand} ${d.modelName} (${d.variant} · ${d.color})`,
        imei: cat === 'mobile_phone' ? d.imei1 : undefined,
        chassisNumber: d.chassisNumber,
        motorOrBatterySerial: d.motorOrBatterySerial,
        serialNumber: d.serialNumber,
        maxQty: 1,
        returnQty: 1,
        unitCost: d.purchaseCost,
        returnAmount: d.purchaseCost,
        selected: false
      };
    });
    setRows(list);
    if (list.length === 0) {
      setInfoMsg('No In-Stock units currently linked to this supplier.');
    }
  };

  const handleAddAccessoryRow = () => {
    if (!selectedAccessoryId) return;
    const acc = accessories.find((a) => a.id === selectedAccessoryId);
    if (!acc || acc.stockQuantity <= 0) {
      setErrorMsg('Selected item has 0 stock available.');
      return;
    }
    setRows((prev) => {
      if (prev.some((r) => r.itemType === 'accessory' && r.itemId === acc.id)) {
        return prev.map((r) =>
          r.itemType === 'accessory' && r.itemId === acc.id
            ? { ...r, selected: true }
            : r
        );
      }
      return [
        {
          rowKey: `acc-${acc.id}-${Date.now()}`,
          itemType: 'accessory',
          itemId: acc.id,
          productCategory: resolveAccessoryCategory(acc),
          name: `${acc.brand} ${acc.name}`,
          maxQty: acc.stockQuantity,
          returnQty: 1,
          unitCost: acc.costPrice,
          returnAmount: acc.costPrice,
          selected: true
        },
        ...prev
      ];
    });
    setSelectedAccessoryId('');
  };

  const toggleRow = (rowKey: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey && !r.disabledReason
          ? { ...r, selected: !r.selected }
          : r
      )
    );
  };

  const updateRowQty = (rowKey: string, qty: number) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const clamped = Math.max(1, Math.min(r.maxQty, Math.floor(qty) || 1));
        return {
          ...r,
          returnQty: clamped,
          returnAmount: +(r.unitCost * clamped).toFixed(2)
        };
      })
    );
  };

  const updateRowAmount = (rowKey: string, amt: number) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey ? { ...r, returnAmount: Math.max(0, amt) } : r
      )
    );
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selected && !r.disabledReason),
    [rows]
  );

  const totalReturnValue = useMemo(
    () =>
      +selectedRows
        .reduce((sum, r) => sum + Math.max(0, r.returnAmount), 0)
        .toFixed(2),
    [selectedRows]
  );

  const handleConfirmPurchaseReturn = () => {
    setErrorMsg(null);

    if (!activeSupplier) {
      setErrorMsg('Please select a Supplier / Distributor.');
      return;
    }

    if (selectedRows.length === 0) {
      setErrorMsg('Please select at least one In-Stock IMEI or item to return.');
      return;
    }

    const lineItems: ReturnLineItem[] = selectedRows.map((r) => ({
      itemType: r.itemType,
      itemId: r.itemId,
      productCategory: r.productCategory,
      name: r.name,
      imei: r.imei,
      chassisNumber: r.chassisNumber,
      motorOrBatterySerial: r.motorOrBatterySerial,
      serialNumber: r.serialNumber,
      quantity: r.returnQty,
      unitPrice: r.unitCost,
      returnAmount: +r.returnAmount.toFixed(2)
    }));

    const result = addPurchaseReturn({
      date: returnDate,
      purchaseBillId: selectedBill?.id,
      purchaseBillNumber: selectedBill?.billNumber,
      supplierId: activeSupplier.id,
      supplierName: activeSupplier.name,
      supplierPhone: activeSupplier.phone,
      items: lineItems,
      settlementMode,
      bankName: settlementMode === 'Bank' ? bankName : undefined,
      reason: reason.trim() || 'Purchase Return to Supplier',
      notes: notes.trim() || undefined
    });

    if (!result.ok || !result.purchaseReturn) {
      setErrorMsg(result.error || 'Could not complete purchase return.');
      return;
    }

    if (onReturnSaved) {
      onReturnSaved(result.purchaseReturn);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col">
      {/* Slim Dedicated Workspace Top Bar */}
      <header className="min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            Purchase Return (To Supplier)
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

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto space-y-5">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {infoMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Supplier, Bill & IMEI Lookup */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Supplier & Purchase Bill Selector */}
            <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1">
                    Supplier / Distributor *
                  </label>
                  <select
                    value={supplierId}
                    onChange={(e) => {
                      setSupplierId(e.target.value);
                      setSelectedBillId('');
                      setRows([]);
                    }}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.phone})
                      </option>
                    ))}
                  </select>
                  {activeSupplier && (() => {
                    const meta = getUnifiedBalanceMeta(activeSupplier.pendingBalance);
                    return (
                      <div className="text-[11px] mt-1 font-medium">
                        Net Ledger Balance:{' '}
                        <span className={`font-mono font-bold ${meta.textClass}`}>
                          {shopSettings.currencySymbol}
                          {Math.abs(activeSupplier.pendingBalance).toLocaleString()} ({meta.label})
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Purchase Bill # (Optional)</span>
                  </label>
                  <select
                    value={selectedBillId}
                    onChange={(e) => {
                      const bill = purchaseBills.find((b) => b.id === e.target.value);
                      if (bill) loadPurchaseBill(bill);
                      else {
                        setSelectedBillId('');
                        setRows([]);
                      }
                    }}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  >
                    <option value="">-- Return by IMEI / Stock (No Specific Bill) --</option>
                    {supplierBills.map((b) => (
                      <option key={b.id} value={b.id}>
                        Bill #{b.billNumber} · {b.date} · {b.totalItems} items (
                        {shopSettings.currencySymbol}
                        {b.grandTotal.toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleLoadSupplierInStockDevices}
                  disabled={!supplierId}
                  className="px-3 py-1.5 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded-lg text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                >
                  Load All In-Stock Phones from Supplier ({supplierInStockDevices.length})
                </button>

                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedAccessoryId}
                    onChange={(e) => setSelectedAccessoryId(e.target.value)}
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] max-w-[200px]"
                  >
                    <option value="">+ Return Accessory...</option>
                    {accessories
                      .filter((a) => a.stockQuantity > 0)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.brand} {a.name} ({a.stockQuantity} avail)
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddAccessoryRow}
                    disabled={!selectedAccessoryId}
                    className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 text-white rounded-lg text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Scan In-Stock IMEI */}
            <form
              onSubmit={handleScanInStockImei}
              className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm space-y-2.5"
            >
              <label className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <Barcode className="w-4 h-4 text-indigo-600" />
                <span>Scan In-Stock IMEI / Chassis # / Serial # to Return</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={imeiInput}
                  onChange={(e) => setImeiInput(e.target.value)}
                  placeholder="Scan In-Stock IMEI, Chassis #, or Serial #..."
                  className="flex-1 min-w-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Unit</span>
                </button>
              </div>
              <p className="text-[11px] text-[#475569]">
                Strict check: Only units with status <strong>In Stock</strong> can be returned to a supplier. Sold units are blocked automatically.
              </p>
            </form>
          </div>

          {/* Items Selection Grid */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#0F172A]">
                Items / IMEIs to Return to Supplier
              </h3>
              <span className="text-[11px] font-mono text-[#475569]">
                {selectedRows.length} selected
              </span>
            </div>

            {rows.length === 0 ? (
              <div className="p-10 text-center">
                <RotateCcw className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
                <p className="text-xs font-semibold text-[#0F172A]">
                  No items loaded for return
                </p>
                <p className="text-[11px] text-[#475569] mt-1 max-w-md mx-auto">
                  Scan an In-Stock IMEI, pick a Purchase Bill #, or click "Load All In-Stock Phones from Supplier".
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Purchase Return Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {rows.map((row) => {
                    const isDisabled = Boolean(row.disabledReason);
                    return (
                      <div
                        key={row.rowKey}
                        className={`p-3.5 space-y-2.5 ${
                          isDisabled
                            ? 'bg-slate-50 opacity-60'
                            : row.selected
                            ? 'bg-rose-50/40'
                            : 'bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={isDisabled}
                              onChange={() => toggleRow(row.rowKey)}
                              className="w-5 h-5 mt-0.5 accent-rose-600 rounded shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-sm text-[#0F172A]">{row.name}</span>
                                {row.productCategory && (
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                      PRODUCT_CATEGORY_META[row.productCategory].badgeClass
                                    }`}
                                  >
                                    {PRODUCT_CATEGORY_META[row.productCategory].shortLabel}
                                  </span>
                                )}
                              </div>
                              {getSaleItemIdentifierLines(row).map((line, lIdx) => (
                                <div key={lIdx} className="text-[11px] font-mono text-indigo-600 mt-0.5 break-all">
                                  {line.label}: {line.value}
                                </div>
                              ))}
                              {row.disabledReason && (
                                <div className="text-[11px] font-semibold text-rose-600 mt-0.5">
                                  {row.disabledReason}
                                </div>
                              )}
                            </div>
                          </label>
                          {!selectedBillId && (
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowKey)}
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#475569] hover:text-rose-600 rounded-lg border border-[#E2E8F0]"
                              title="Remove row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1 text-xs items-end">
                          <div>
                            <div className="text-[10px] text-[#475569] mb-0.5">Qty</div>
                            {row.itemType === 'accessory' && row.maxQty > 1 ? (
                              <input
                                type="number"
                                min={1}
                                max={row.maxQty}
                                value={row.returnQty}
                                disabled={!row.selected}
                                onChange={(e) => updateRowQty(row.rowKey, parseInt(e.target.value, 10))}
                                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1.5 font-mono text-xs"
                              />
                            ) : (
                              <div className="font-mono font-semibold text-[#0F172A] pt-1">{row.returnQty}</div>
                            )}
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475569]">Cost</div>
                            <div className="font-mono text-[#475569] tabular-nums pt-1">
                              {shopSettings.currencySymbol}
                              {row.unitCost.toLocaleString()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475569] mb-0.5">Debit ({shopSettings.currencySymbol})</div>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              disabled={isDisabled || !row.selected}
                              value={row.returnAmount}
                              onChange={(e) =>
                                updateRowAmount(row.rowKey, parseFloat(e.target.value) || 0)
                              }
                              className="w-full text-right bg-white border border-[#E2E8F0] rounded-lg px-2 py-1.5 font-mono font-bold text-xs tabular-nums disabled:bg-slate-100"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                    <tr>
                      <th className="py-2.5 px-4 w-10 text-center">Return</th>
                      <th className="py-2.5 px-4">Item &amp; IMEI</th>
                      <th className="py-2.5 px-4 text-center">Qty</th>
                      <th className="py-2.5 px-4 text-right">Purchase Cost</th>
                      <th className="py-2.5 px-4 text-right w-44">Debit / Refund Amount</th>
                      <th className="py-2.5 px-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {rows.map((row) => {
                      const isDisabled = Boolean(row.disabledReason);
                      return (
                        <tr
                          key={row.rowKey}
                          className={`transition-colors ${
                            isDisabled
                              ? 'bg-slate-50 opacity-60'
                              : row.selected
                              ? 'bg-rose-50/40'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={isDisabled}
                              onChange={() => toggleRow(row.rowKey)}
                              className="w-4 h-4 accent-rose-600 rounded cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 flex-wrap">
                              {row.itemType === 'device' ? (
                                <Smartphone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              ) : (
                                <Headphones className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                              )}
                              <span className="font-semibold text-[#0F172A]">{row.name}</span>
                              {row.productCategory && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                    PRODUCT_CATEGORY_META[row.productCategory].badgeClass
                                  }`}
                                >
                                  {PRODUCT_CATEGORY_META[row.productCategory].shortLabel}
                                </span>
                              )}
                            </div>
                            {getSaleItemIdentifierLines(row).map((line, lIdx) => (
                              <div
                                key={lIdx}
                                className="text-[11px] font-mono text-indigo-600 mt-0.5 pl-5"
                              >
                                {line.label}: {line.value}
                              </div>
                            ))}
                            {row.disabledReason && (
                              <div className="text-[11px] font-semibold text-rose-600 mt-0.5 pl-5">
                                {row.disabledReason}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center">
                            {row.itemType === 'accessory' && row.maxQty > 1 ? (
                              <input
                                type="number"
                                min={1}
                                max={row.maxQty}
                                value={row.returnQty}
                                disabled={!row.selected}
                                onChange={(e) =>
                                  updateRowQty(row.rowKey, parseInt(e.target.value, 10))
                                }
                                className="w-16 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 font-mono text-xs text-[#0F172A]"
                              />
                            ) : (
                              <span className="font-mono font-semibold text-[#0F172A]">
                                {row.returnQty}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#475569]">
                            {shopSettings.currencySymbol}
                            {row.unitCost.toLocaleString()}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <span className="text-[#475569] font-mono text-[11px]">
                                {shopSettings.currencySymbol}
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                disabled={isDisabled || !row.selected}
                                value={row.returnAmount}
                                onChange={(e) =>
                                  updateRowAmount(
                                    row.rowKey,
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="w-28 text-right bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 font-mono font-bold text-xs text-[#0F172A] tabular-nums focus:outline-none focus:border-indigo-500 disabled:bg-slate-100"
                              />
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right">
                            {!selectedBillId && (
                              <button
                                type="button"
                                onClick={() => removeRow(row.rowKey)}
                                className="p-1 text-[#475569] hover:text-rose-600 rounded"
                                title="Remove row"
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

          {/* Reason & Notes */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                Return Reason
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {PURCHASE_RETURN_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                      reason === r
                        ? 'bg-rose-50 border-rose-300 text-rose-700 font-semibold'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter return reason..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                Notes / Dispatch Reference
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Handed over to distributor rider / courier tracking #..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 resize-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pinned Bottom Settlement Footer */}
      <footer className="shrink-0 bg-white border-t border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-3 pb-safe shadow-[0_-2px_10px_rgba(15,23,42,0.04)]">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                Return Date
              </label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 sm:py-1.5 text-xs font-mono text-[#0F172A]"
              />
            </div>

            <div className="w-full sm:w-auto">
              <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                Supplier Settlement Mode
              </label>
              <div className="grid grid-cols-3 sm:inline-flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => setSettlementMode('Adjusted in Khata')}
                  className={`min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    settlementMode === 'Adjusted in Khata'
                      ? 'bg-indigo-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettlementMode('Cash')}
                  className={`min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    settlementMode === 'Cash'
                      ? 'bg-emerald-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettlementMode('Bank')}
                  className={`min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    settlementMode === 'Bank'
                      ? 'bg-blue-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Bank</span>
                </button>
              </div>
            </div>

            {settlementMode === 'Bank' && (
              <div>
                <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                  Receiving Bank
                </label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-2 sm:py-1.5 text-xs text-[#0F172A]"
                >
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.accountName}>
                      {b.accountName}
                    </option>
                  ))}
                  {bankAccounts.length === 0 && (
                    <option value="Bank Transfer">Bank Transfer</option>
                  )}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 sm:gap-4">
            <div className="text-left sm:text-right">
              <div className="text-[11px] text-[#475569]">
                Total Return Credit ({selectedRows.length} item{selectedRows.length === 1 ? '' : 's'})
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-[#0F172A] tabular-nums">
                {shopSettings.currencySymbol}
                {totalReturnValue.toLocaleString()}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-3.5 py-2.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl text-xs font-semibold whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPurchaseReturn}
                disabled={selectedRows.length === 0 || !activeSupplier}
                className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Confirm Purchase Return</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
