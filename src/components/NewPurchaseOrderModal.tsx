import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ClipboardList,
  Plus,
  Trash2,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Bike,
  Tv,
  Headphones,
  Layers,
  Info
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  AccessoryCategory,
  PartyRole,
  ProductCategory,
  ProductModel,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseStockType
} from '../types/inventory';
import { BrandSearchSelect } from './BrandSearchSelect';
import {
  ACCESSORY_ONLY_CATEGORIES,
  HOME_APPLIANCE_BATCH_CATEGORIES,
  PRODUCT_CATEGORY_META,
  resolveAccessoryCategory,
  resolveModelCategory
} from '../utils/categoryHelpers';
import {
  OpeningBalanceDirectionInput,
  PartyRoleSelector,
  toSignedOpeningBalance
} from './PartyRoleAndOpeningFields';

interface NewPurchaseOrderModalProps {
  isOpen: boolean;
  editingOrder?: PurchaseOrder | null;
  onClose: () => void;
  onOrderSaved?: (order: PurchaseOrder) => void;
}

export const NewPurchaseOrderModal: React.FC<NewPurchaseOrderModalProps> = ({
  isOpen,
  editingOrder = null,
  onClose,
  onOrderSaved
}) => {
  const {
    suppliers,
    addSupplier,
    addCustomer,
    productModels,
    accessories,
    customBrands,
    purchaseOrders,
    addPurchaseOrder,
    updatePurchaseOrder,
    shopSettings
  } = useInventory();

  const todayStr = new Date().toISOString().split('T')[0];

  // PO Header
  const [supplierId, setSupplierId] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [orderDate, setOrderDate] = useState(todayStr);
  const [expectedDate, setExpectedDate] = useState('');
  const [stockType, setStockType] = useState<PurchaseStockType>('new');
  const [poNotes, setPoNotes] = useState('');

  // Quick-add Supplier inline state
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [newSupRole, setNewSupRole] = useState<PartyRole>('supplier');
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupAddress, setNewSupAddress] = useState('');
  const [newSupOpeningAmt, setNewSupOpeningAmt] = useState('0');
  const [newSupOpeningDir, setNewSupOpeningDir] = useState<'get' | 'give'>('give');

  // Item Builder
  const [productCategory, setProductCategory] = useState<ProductCategory>('accessory');
  const [applianceTrackingMode, setApplianceTrackingMode] = useState<'serialized' | 'batch'>(
    'serialized'
  );
  const itemType: 'device' | 'accessory' =
    productCategory === 'accessory' ||
    (productCategory === 'home_appliance' && applianceTrackingMode === 'batch')
      ? 'accessory'
      : 'device';

  const [selectedModelId, setSelectedModelId] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [selectedExistingAccId, setSelectedExistingAccId] = useState('');
  const [brand, setBrand] = useState(customBrands[0] || 'Itel');
  const [modelName, setModelName] = useState('');
  const [variant, setVariant] = useState('');
  const [color, setColor] = useState('');
  const [accessoryCategory, setAccessoryCategory] =
    useState<AccessoryCategory>('Audio & Wearables');
  const [orderedQty, setOrderedQty] = useState('10');
  const [estimatedUnitCost, setEstimatedUnitCost] = useState('');
  const [suggestedWholesalePrice, setSuggestedWholesalePrice] = useState('');
  const [suggestedRetailPrice, setSuggestedRetailPrice] = useState('');
  const [warrantyMonths, setWarrantyMonths] = useState('3');
  const [itemNotes, setItemNotes] = useState('');

  const [poItems, setPoItems] = useState<PurchaseOrderItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingOrder) {
      setPoNumber(editingOrder.poNumber);
      setOrderDate(editingOrder.date);
      setExpectedDate(editingOrder.expectedDate || '');
      setSupplierId(editingOrder.supplierId);
      setStockType(editingOrder.stockType);
      setPoNotes(editingOrder.notes || '');
      setPoItems(editingOrder.items);
    } else {
      const nextSeq = (purchaseOrders.length + 1).toString().padStart(4, '0');
      setPoNumber(`PO-2026-${nextSeq}`);
      setOrderDate(todayStr);
      setExpectedDate('');
      setStockType('new');
      setPoNotes('');
      setPoItems([]);
      if (suppliers.length > 0 && !supplierId) {
        setSupplierId(suppliers[0].id);
      }
    }
    setFormError(null);
  }, [isOpen, editingOrder]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const filteredCatalogModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return productModels.filter((m) => {
      const mCat = resolveModelCategory(m);
      const matchesCat = productCategory === 'accessory' ? true : mCat === productCategory;
      const matchesSearch =
        !q ||
        m.brand.toLowerCase().includes(q) ||
        m.modelName.toLowerCase().includes(q) ||
        m.variant.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [productModels, modelSearch, productCategory]);

  if (!isOpen) return null;

  const handleCategorySwitch = (nextCat: ProductCategory) => {
    setProductCategory(nextCat);
    setSelectedModelId('');
    setSelectedExistingAccId('');
    if (nextCat === 'home_appliance') {
      setApplianceTrackingMode('serialized');
      setAccessoryCategory('Smart Home Appliances');
      setBrand('Itel Home');
    } else if (nextCat === 'ev_bike') {
      setBrand('Yadea');
    } else if (nextCat === 'accessory') {
      setAccessoryCategory('Audio & Wearables');
      setBrand('Itel');
    } else {
      setBrand(customBrands[0] || 'Itel');
    }
    setWarrantyMonths(String(PRODUCT_CATEGORY_META[nextCat].defaultWarrantyMonths));
  };

  const applyCatalogModel = (model: ProductModel) => {
    const mCat = resolveModelCategory(model);
    setProductCategory(mCat);
    if (mCat === 'home_appliance') {
      setApplianceTrackingMode(model.requiresSerial === false ? 'batch' : 'serialized');
    }
    setSelectedModelId(model.id);
    setBrand(model.brand);
    setModelName(model.modelName);
    setVariant(model.variant);
    setColor(model.color);
    setWarrantyMonths(
      String(model.defaultWarrantyMonths ?? PRODUCT_CATEGORY_META[mCat].defaultWarrantyMonths)
    );
    setEstimatedUnitCost(
      model.defaultPurchaseCost !== undefined ? String(model.defaultPurchaseCost) : ''
    );
    setSuggestedWholesalePrice(
      model.defaultWholesalePrice !== undefined ? String(model.defaultWholesalePrice) : ''
    );
    setSuggestedRetailPrice(
      model.defaultSellingPrice !== undefined ? String(model.defaultSellingPrice) : ''
    );
  };

  const handleSelectExistingAccessory = (accId: string) => {
    setSelectedExistingAccId(accId);
    if (!accId) return;
    const found = accessories.find((a) => a.id === accId);
    if (found) {
      const dept = resolveAccessoryCategory(found);
      setProductCategory(dept);
      if (dept === 'home_appliance') setApplianceTrackingMode('batch');
      setBrand(found.brand);
      setModelName(found.name);
      setVariant(found.compatibleModels);
      setAccessoryCategory(found.category);
      setEstimatedUnitCost(String(found.costPrice));
      setSuggestedWholesalePrice(
        found.wholesalePrice !== undefined ? String(found.wholesalePrice) : ''
      );
      setSuggestedRetailPrice(String(found.retailPrice));
      if (found.warrantyMonths !== undefined) {
        setWarrantyMonths(String(found.warrantyMonths));
      }
    }
  };

  const handleQuickAddSupplier = () => {
    if (!newSupName.trim()) {
      setFormError('Please enter Supplier / Party Name.');
      return;
    }
    const signedOpening = toSignedOpeningBalance(newSupOpeningAmt, newSupOpeningDir);
    if (newSupRole === 'customer') {
      addCustomer({
        name: newSupName.trim(),
        phone: newSupPhone.trim(),
        address: newSupAddress.trim(),
        openingBalance: signedOpening,
        currentBalance: signedOpening,
        totalSales: 0,
        createdAt: todayStr,
        partyRole: 'customer'
      });
    } else {
      const created = addSupplier({
        name: newSupName.trim(),
        contactPerson: newSupName.trim(),
        phone: newSupPhone.trim(),
        email: '',
        address: newSupAddress.trim(),
        openingBalance: signedOpening,
        pendingBalance: signedOpening,
        totalPurchases: 0,
        partyRole: newSupRole
      });
      setSupplierId(created.id);
    }
    setNewSupName('');
    setNewSupPhone('');
    setNewSupAddress('');
    setNewSupOpeningAmt('0');
    setIsQuickAddOpen(false);
    setFormError(null);
  };

  const qtyNum = Math.max(0, parseInt(orderedQty, 10) || 0);
  const costNum = Math.max(0, parseFloat(estimatedUnitCost) || 0);
  const wholesaleNum = Math.max(0, parseFloat(suggestedWholesalePrice) || 0);
  const retailNum = Math.max(0, parseFloat(suggestedRetailPrice) || 0);

  const isBuilderReady = Boolean(modelName.trim() && qtyNum > 0);

  const buildCurrentItem = (): PurchaseOrderItem | null => {
    if (!modelName.trim()) {
      setFormError('Please select a Model or enter an Item Name.');
      return null;
    }
    if (qtyNum <= 0) {
      setFormError('Please enter a valid Ordered Quantity.');
      return null;
    }
    const parsedWarr = parseInt(warrantyMonths, 10);
    const resolvedWarr =
      !isNaN(parsedWarr) && parsedWarr >= 0
        ? parsedWarr
        : PRODUCT_CATEGORY_META[productCategory].defaultWarrantyMonths;

    return {
      id: `POI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      itemType,
      productCategory,
      requiresSerial: itemType === 'device',
      productModelId: itemType === 'device' ? selectedModelId || undefined : undefined,
      brand: brand.trim() || 'Other',
      modelName: modelName.trim(),
      variant: variant.trim() || (itemType === 'device' ? 'Standard' : 'Universal'),
      color: color.trim(),
      condition: stockType === 'new' ? 'Brand New' : 'Pre-Owned',
      orderedQty: qtyNum,
      receivedQty: 0,
      estimatedUnitCost: costNum,
      suggestedWholesalePrice: wholesaleNum > 0 ? wholesaleNum : undefined,
      suggestedRetailPrice: retailNum > 0 ? retailNum : costNum,
      lineTotal: +(qtyNum * costNum).toFixed(2),
      warrantyMonths: resolvedWarr,
      accessoryId: itemType === 'accessory' ? selectedExistingAccId || undefined : undefined,
      accessoryCategory: itemType === 'accessory' ? accessoryCategory : undefined,
      notes: itemNotes.trim() || undefined
    };
  };

  const resetBuilder = () => {
    setSelectedModelId('');
    setSelectedExistingAccId('');
    setModelName('');
    setVariant('');
    setColor('');
    setOrderedQty('10');
    setEstimatedUnitCost('');
    setSuggestedWholesalePrice('');
    setSuggestedRetailPrice('');
    setItemNotes('');
    setFormError(null);
  };

  const handleAddItem = () => {
    const item = buildCurrentItem();
    if (!item) return;
    setPoItems((prev) => [...prev, item]);
    resetBuilder();
  };

  const handleUpdateRowQty = (id: string, nextQty: number) => {
    setPoItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const cleanQty = Math.max(1, Math.floor(nextQty));
        return {
          ...it,
          orderedQty: cleanQty,
          lineTotal: +(cleanQty * it.estimatedUnitCost).toFixed(2)
        };
      })
    );
  };

  const handleRemoveRow = (id: string) => {
    setPoItems((prev) => prev.filter((it) => it.id !== id));
  };

  const totalOrderedQty = poItems.reduce((s, it) => s + it.orderedQty, 0);
  const estimatedSubtotal = +poItems.reduce((s, it) => s + it.lineTotal, 0).toFixed(2);

  const handleSavePO = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) {
      setFormError('Please select a Supplier / Company first.');
      return;
    }
    if (!poNumber.trim()) {
      setFormError('Please enter a PO Number.');
      return;
    }

    let finalItems = [...poItems];
    if (finalItems.length === 0) {
      if (isBuilderReady) {
        const built = buildCurrentItem();
        if (built) finalItems = [built];
      } else {
        setFormError('Add at least one item to the Purchase Order.');
        return;
      }
    }

    const payload = {
      poNumber: poNumber.trim(),
      date: orderDate,
      expectedDate: expectedDate || undefined,
      supplierId: sup.id,
      supplierName: sup.name,
      supplierPhone: sup.phone,
      stockType,
      items: finalItems,
      notes: poNotes.trim() || undefined
    };

    if (editingOrder) {
      const res = updatePurchaseOrder(editingOrder.id, payload);
      if (!res.ok) {
        setFormError(res.error || 'Unable to update Purchase Order.');
        return;
      }
      if (onOrderSaved) {
        onOrderSaved({
          ...editingOrder,
          ...payload,
          totalOrderedQty: finalItems.reduce((s, it) => s + it.orderedQty, 0),
          estimatedSubtotal: +finalItems.reduce((s, it) => s + it.lineTotal, 0).toFixed(2)
        });
      }
    } else {
      const created = addPurchaseOrder(payload);
      if (onOrderSaved) onOrderSaved(created);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col">
      {/* Slim Header */}
      <header className="min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <ClipboardList className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            {editingOrder
              ? `Edit PO #${editingOrder.poNumber}`
              : 'New Purchase Order'}
          </h2>
          <span className="hidden md:inline text-xs text-[#475569]">· PO #{poNumber}</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] sm:min-h-0 flex items-center gap-1.5 px-3 py-2 sm:py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#0F172A] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close / Purchases</span>
          <span className="sm:hidden">Close</span>
        </button>
      </header>

      <form onSubmit={handleSavePO} className="flex-1 min-h-0 flex flex-col text-xs">
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
          <div className="max-w-6xl mx-auto space-y-4">
            {/* Zero Impact Notice */}
            <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Pre-Delivery Order:</strong> Saving a Purchase Order marks it as{' '}
                <strong>Ordered / Pending Delivery</strong> and does{' '}
                <strong>not add inventory or affect Supplier Ledger</strong> until you convert it to a Purchase Bill on arrival.
              </span>
            </div>

            {/* 1. Supplier & Order Metadata */}
            <div className="p-4 bg-white rounded-xl border border-[#E2E8F0] shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F172A] uppercase tracking-wide">
                  1. Supplier / Company &amp; Delivery Schedule
                </span>
                <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setStockType('new')}
                    className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                      stockType === 'new'
                        ? 'bg-indigo-600 text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Brand New Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockType('used')}
                    className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                      stockType === 'used'
                        ? 'bg-amber-600 text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Used Stock
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#475569] font-medium">Supplier / Company *</label>
                    <button
                      type="button"
                      onClick={() => setIsQuickAddOpen((p) => !p)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>{isQuickAddOpen ? 'Close' : '+ Quick Add Supplier'}</span>
                    </button>
                  </div>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Select Supplier / Company --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.phone ? `(${s.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[#475569] font-medium mb-1">PO Number *</label>
                  <input
                    type="text"
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[#475569] font-medium mb-1">Order Date *</label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-2 font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[#475569] font-medium mb-1">Expected Delivery</label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-2 font-mono text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {isQuickAddOpen && (
                <div className="p-3 bg-[#F8FAFC] rounded-xl border border-indigo-200 space-y-2.5">
                  <PartyRoleSelector value={newSupRole} onChange={setNewSupRole} compact />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newSupName}
                      onChange={(e) => setNewSupName(e.target.value)}
                      placeholder="Supplier / Company Name *"
                      className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A]"
                    />
                    <input
                      type="text"
                      value={newSupPhone}
                      onChange={(e) => setNewSupPhone(e.target.value)}
                      placeholder="Phone / WhatsApp"
                      className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 font-mono text-[#0F172A]"
                    />
                    <input
                      type="text"
                      value={newSupAddress}
                      onChange={(e) => setNewSupAddress(e.target.value)}
                      placeholder="City / Market"
                      className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A]"
                    />
                  </div>
                  <OpeningBalanceDirectionInput
                    amount={newSupOpeningAmt}
                    onAmountChange={setNewSupOpeningAmt}
                    direction={newSupOpeningDir}
                    onDirectionChange={setNewSupOpeningDir}
                    currencySymbol={shopSettings.currencySymbol}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsQuickAddOpen(false)}
                      className="px-3 py-1.5 bg-white border border-[#E2E8F0] rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleQuickAddSupplier}
                      className="px-3 py-1.5 bg-indigo-600 text-white font-semibold rounded-lg"
                    >
                      Save Supplier
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Add Items to Order */}
            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F172A] uppercase tracking-wide">
                  2. Add Order Items (No IMEIs Required Until Arrival)
                </span>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-lg border border-[#E2E8F0]">
                  {(
                    [
                      { id: 'accessory', label: 'Accessories & Gadgets', icon: Headphones },
                      { id: 'mobile_phone', label: 'Mobile Phones', icon: Smartphone },
                      { id: 'home_appliance', label: 'Home Appliances', icon: Tv },
                      { id: 'ev_bike', label: 'EV Bikes', icon: Bike }
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = productCategory === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => handleCategorySwitch(tab.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {productCategory === 'home_appliance' && (
                <div className="flex items-center justify-between px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                  <span className="text-[11px] font-semibold text-amber-900">
                    Appliance Tracking Mode (Used on Conversion):
                  </span>
                  <div className="inline-flex bg-white border border-amber-200 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setApplianceTrackingMode('serialized')}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                        applianceTrackingMode === 'serialized'
                          ? 'bg-amber-600 text-white'
                          : 'text-[#475569]'
                      }`}
                    >
                      Serialized Units
                    </button>
                    <button
                      type="button"
                      onClick={() => setApplianceTrackingMode('batch')}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                        applianceTrackingMode === 'batch'
                          ? 'bg-amber-600 text-white'
                          : 'text-[#475569]'
                      }`}
                    >
                      Batch Quantity
                    </button>
                  </div>
                </div>
              )}

              {itemType === 'device' && productModels.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-white rounded-xl border border-[#E2E8F0]">
                  <div className="sm:col-span-4 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <input
                      type="text"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      placeholder="Filter catalog models..."
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A]"
                    />
                  </div>
                  <select
                    value={selectedModelId}
                    onChange={(e) => {
                      const found = productModels.find((m) => m.id === e.target.value);
                      if (found) applyCatalogModel(found);
                      else setSelectedModelId('');
                    }}
                    className="sm:col-span-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A]"
                  >
                    <option value="">
                      -- Pick from Catalog ({filteredCatalogModels.length}) or enter below --
                    </option>
                    {filteredCatalogModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.brand} {m.modelName} ({m.variant})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {itemType === 'accessory' && accessories.length > 0 && (
                <div className="p-2.5 bg-white rounded-xl border border-[#E2E8F0]">
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Pick Existing Stock Item to Reorder (Optional)
                  </label>
                  <select
                    value={selectedExistingAccId}
                    onChange={(e) => handleSelectExistingAccessory(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-[#0F172A]"
                  >
                    <option value="">-- Enter New Item / Handsfree / Charger / Cable --</option>
                    {accessories
                      .filter((a) =>
                        productCategory === 'home_appliance'
                          ? resolveAccessoryCategory(a) === 'home_appliance'
                          : resolveAccessoryCategory(a) === 'accessory'
                      )
                      .map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} (In Stock: {acc.stockQuantity} · Cost: {shopSettings.currencySymbol}
                          {acc.costPrice})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Brand *</label>
                  <BrandSearchSelect value={brand} onChange={setBrand} />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Model / Item Name *</label>
                  <input
                    type="text"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="e.g. Handsfree Type-C, 20W Charger, A70"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Spec / Variant</label>
                  <input
                    type="text"
                    value={variant}
                    onChange={(e) => setVariant(e.target.value)}
                    placeholder="e.g. Universal, 8GB/256GB, 1000W"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                  />
                </div>
                {itemType === 'device' ? (
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">Color</label>
                    <input
                      type="text"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="e.g. Black, Titanium"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">Sub-Category</label>
                    <select
                      value={accessoryCategory}
                      onChange={(e) => setAccessoryCategory(e.target.value as AccessoryCategory)}
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                    >
                      {(productCategory === 'home_appliance'
                        ? HOME_APPLIANCE_BATCH_CATEGORIES
                        : ACCESSORY_ONLY_CATEGORIES
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Order Qty *</label>
                  <input
                    type="number"
                    min="1"
                    value={orderedQty}
                    onChange={(e) => setOrderedQty(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold text-[#0F172A] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Est. Unit Cost ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={estimatedUnitCost}
                    onChange={(e) => setEstimatedUnitCost(e.target.value)}
                    placeholder="0"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Wholesale ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={suggestedWholesalePrice}
                    onChange={(e) => setSuggestedWholesalePrice(e.target.value)}
                    placeholder="0"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Retail ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={suggestedRetailPrice}
                    onChange={(e) => setSuggestedRetailPrice(e.target.value)}
                    placeholder="0"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Est. Line Total</label>
                  <div className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold text-indigo-700 tabular-nums">
                    {shopSettings.currencySymbol}
                    {(qtyNum * costNum).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="col-span-2 sm:col-span-1 w-full min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>

            {/* Order Items Table + Mobile Cards */}
            {poItems.length > 0 && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm">
                <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A]">
                    Order Line Items ({totalOrderedQty} Units)
                  </span>
                  <span className="text-[11px] text-[#475569]">
                    Pre-delivery order list · Adjust quantities anytime before delivery
                  </span>
                </div>

                {/* Mobile PO Line Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {poItems.map((it) => {
                    const catMeta = PRODUCT_CATEGORY_META[it.productCategory || 'accessory'];
                    return (
                      <div key={it.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[#0F172A] text-sm">
                                {it.brand} {it.modelName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${catMeta.badgeClass}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#475569] mt-0.5">
                              {it.variant}
                              {it.color ? ` · ${it.color}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(it.id)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#475569] hover:text-rose-600 rounded-lg border border-[#E2E8F0]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1 text-xs items-end">
                          <div>
                            <div className="text-[10px] text-[#475569] mb-0.5">Ordered Qty</div>
                            <input
                              type="number"
                              min="1"
                              value={it.orderedQty}
                              onChange={(e) =>
                                handleUpdateRowQty(it.id, parseInt(e.target.value, 10) || 1)
                              }
                              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1.5 font-mono font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475569]">Est. Cost</div>
                            <div className="font-mono text-[#0F172A] tabular-nums">
                              {shopSettings.currencySymbol}
                              {it.estimatedUnitCost.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] text-[#475569]">Est. Total</div>
                            <div className="font-mono font-bold text-indigo-700 tabular-nums">
                              {shopSettings.currencySymbol}
                              {it.lineTotal.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <tr>
                        <th className="py-2 px-3">Item &amp; Category</th>
                        <th className="py-2 px-3 text-center">Ordered Qty</th>
                        <th className="py-2 px-3 text-right">Est. Cost</th>
                        <th className="py-2 px-3 text-right">Wholesale</th>
                        <th className="py-2 px-3 text-right">Retail</th>
                        <th className="py-2 px-3 text-right">Est. Total</th>
                        <th className="py-2 px-2 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {poItems.map((it) => {
                        const catMeta =
                          PRODUCT_CATEGORY_META[it.productCategory || 'accessory'];
                        return (
                          <tr key={it.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-[#0F172A]">
                                  {it.brand} {it.modelName}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${catMeta.badgeClass}`}
                                >
                                  {catMeta.shortLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#475569]">
                                {it.variant}
                                {it.color ? ` · ${it.color}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="number"
                                min="1"
                                value={it.orderedQty}
                                onChange={(e) =>
                                  handleUpdateRowQty(it.id, parseInt(e.target.value, 10) || 1)
                                }
                                className="w-16 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-1 font-mono font-bold tabular-nums"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {shopSettings.currencySymbol}
                              {it.estimatedUnitCost.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-indigo-700 tabular-nums">
                              {it.suggestedWholesalePrice
                                ? `${shopSettings.currencySymbol}${it.suggestedWholesalePrice.toLocaleString()}`
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#475569] tabular-nums">
                              {shopSettings.currencySymbol}
                              {it.suggestedRetailPrice.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                              {shopSettings.currencySymbol}
                              {it.lineTotal.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(it.id)}
                                className="p-1 text-[#475569] hover:text-rose-600 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Notes */}
            <div className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-sm">
              <label className="block text-[#475569] font-medium mb-1">
                Order Instructions / Supplier Remarks (Optional)
              </label>
              <input
                type="text"
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="e.g. Send via TCS Cargo / Urgent accessories restock..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
              />
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 bg-white border-t border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-3 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {formError ? (
              <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : (
              <div className="text-xs text-[#475569]">
                Total Ordered:{' '}
                <strong className="font-mono text-[#0F172A] tabular-nums">
                  {poItems.length > 0 ? totalOrderedQty : isBuilderReady ? qtyNum : 0} units
                </strong>{' '}
                · Est. Order Value:{' '}
                <strong className="font-mono text-indigo-700 tabular-nums">
                  {shopSettings.currencySymbol}
                  {(poItems.length > 0
                    ? estimatedSubtotal
                    : isBuilderReady
                    ? qtyNum * costNum
                    : 0
                  ).toLocaleString()}
                </strong>
              </div>
            )}

            <div className="flex items-center gap-2 w-full sm:w-auto sm:self-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-3.5 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] font-medium rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{editingOrder ? 'Update Purchase Order' : 'Save Purchase Order'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
