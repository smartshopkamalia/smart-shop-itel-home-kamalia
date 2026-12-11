import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Barcode,
  Smartphone,
  Headphones,
  Receipt,
  CheckCircle2,
  User,
  Phone,
  X,
  ChevronDown,
  UserPlus,
  Check,
  RotateCcw,
  Zap,
  Tv,
  Layers,
  ShieldCheck,
  Repeat,
  PackagePlus,
  History,
  Lock,
  Calendar,
  Tag,
  AlertCircle,
  AlertTriangle,
  Camera,
  FileCheck2,
  Upload,
  BellPlus,
  Eye,
  MessageCircle
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  PaymentMethod,
  DeviceItem,
  AccessoryItem,
  SaleInvoice,
  PartyRole,
  TradeInDetail,
  ComboBundle,
  ProductCategory,
  Quotation,
  SellerVerificationRecord
} from '../types/inventory';
import { getUnifiedBalanceMeta } from '../utils/partyLedgerHelpers';
import { findLastSoldPriceForItem, formatPeriodMonthLabel } from '../utils/businessHelpers';
import { BundleManagerModal } from './BundleManagerModal';
import { QuickDemandModal } from './QuickDemandModal';
import { PreviousImeiRecordModal } from './PreviousImeiRecordModal';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import { buildTradeInAffidavitWhatsAppMessage } from '../utils/whatsappMessageHelpers';
import { CustomerHistoryCard } from './CustomerHistoryCard';
import {
  buildCustomerHistorySummary,
  findImeiHistoryMatches,
  ImeiHistoryMatchResult
} from '../utils/imeiAndCustomerHistoryHelpers';
import {
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  resolveAccessoryCategory,
  isUsedPhoneDevice,
  getDeviceIdentifiers,
  getSaleItemIdentifierLines
} from '../utils/categoryHelpers';
import {
  buildDefaultTradeInAffidavitText,
  compressVerificationPhoto,
  countSellerVerificationPhotos,
  formatApproxPhotoKb
} from '../utils/sellerVerificationHelpers';
import {
  OpeningBalanceDirectionInput,
  PartyRoleSelector,
  toSignedOpeningBalance
} from './PartyRoleAndOpeningFields';

interface PosViewProps {
  onSaleComplete: (invoice: SaleInvoice) => void;
  onOpenScanner: () => void;
  onOpenSaleReturn?: () => void;
  onBackToDashboard?: () => void;
  disableEsc?: boolean;
  pendingQuotation?: Quotation | null;
  onQuotationLoaded?: () => void;
}

type SelectedParty =
  | { type: 'walkin' }
  | { type: 'customer'; id: string }
  | { type: 'supplier'; id: string };

type PosPaymentSelection = 'cash' | 'split' | 'credit' | `bank:${string}`;

export const PosView: React.FC<PosViewProps> = ({
  onSaleComplete,
  onOpenScanner,
  onOpenSaleReturn,
  onBackToDashboard,
  disableEsc = false,
  pendingQuotation,
  onQuotationLoaded
}) => {
  const {
    devices,
    accessories,
    customers,
    suppliers,
    invoices,
    purchaseBills,
    saleReturns,
    demandEntries,
    comboBundles,
    bankAccounts,
    addCustomer,
    addSupplier,
    cart,
    addToCart,
    removeFromCart,
    updateCartItem,
    clearCart,
    cartTotal,
    completeCheckout,
    findItemByImeiOrBarcode,
    getLockedPeriodForDate,
    updateQuotationStatus,
    hasPermission,
    currentUser,
    shopSettings
  } = useInventory();

  // Search and catalog tabs
  const [mobilePosPane, setMobilePosPane] = useState<'catalog' | 'bill'>('catalog');
  const [catalogTab, setCatalogTab] = useState<
    | 'all'
    | 'phones'
    | 'used_phones'
    | 'accessories'
    | 'appliances'
    | 'ev_bikes'
    | 'combos'
    | 'custom'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('All');
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Unified Party Selection (Walk-in / Customer / Supplier)
  const [selectedParty, setSelectedParty] = useState<SelectedParty>({ type: 'walkin' });
  const [isPartyDropdownOpen, setIsPartyDropdownOpen] = useState(false);
  const [partySearch, setPartySearch] = useState('');
  const partyDropdownRef = useRef<HTMLDivElement>(null);

  // Walk-in optional fields
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');

  // Quick-add new party state
  const [isQuickAddPartyOpen, setIsQuickAddPartyOpen] = useState(false);
  const [newPartyRole, setNewPartyRole] = useState<PartyRole>('customer');
  const [newPartyCustomerType, setNewPartyCustomerType] = useState<'retail' | 'wholesale'>('retail');
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [newPartyAddress, setNewPartyAddress] = useState('');
  const [newPartyOpeningAmt, setNewPartyOpeningAmt] = useState('0');
  const [newPartyOpeningDir, setNewPartyOpeningDir] = useState<'get' | 'give'>('get');

  // Price Mode (Retail vs Wholesale)
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale'>('retail');

  // Bundle Manager & Combo Picker state
  const [isBundleManagerOpen, setIsBundleManagerOpen] = useState(false);
  const [isQuickDemandOpen, setIsQuickDemandOpen] = useState(false);
  const [pendingCombo, setPendingCombo] = useState<ComboBundle | null>(null);
  const [comboUnitSelections, setComboUnitSelections] = useState<Record<number, string>>({});

  // Trade-In / Exchange state
  const [tradeInItems, setTradeInItems] = useState<TradeInDetail[]>([]);
  const [isTradeInModalOpen, setIsTradeInModalOpen] = useState(false);
  const [tiCategory, setTiCategory] = useState<ProductCategory>('mobile_phone');
  const [tiBrand, setTiBrand] = useState('');
  const [tiModel, setTiModel] = useState('');
  const [tiVariant, setTiVariant] = useState('');
  const [tiColor, setTiColor] = useState('');
  const [tiImei, setTiImei] = useState('');
  const [tiCondition, setTiCondition] = useState('Good / Used');
  const [tiBattery, setTiBattery] = useState('');
  const [tiBox, setTiBox] = useState(false);
  const [tiCharger, setTiCharger] = useState(false);
  const [tiValue, setTiValue] = useState('');
  const [tiResale, setTiResale] = useState('');
  const [tiNotes, setTiNotes] = useState('');
  const [tiSellerName, setTiSellerName] = useState('');
  const [tiSellerPhone, setTiSellerPhone] = useState('');
  const [tiSellerCnic, setTiSellerCnic] = useState('');
  const [tiCnicFrontPhoto, setTiCnicFrontPhoto] = useState<string>('');
  const [tiCnicBackPhoto, setTiCnicBackPhoto] = useState<string>('');
  const [tiCustomerPhoto, setTiCustomerPhoto] = useState<string>('');
  const [tiAffidavitConfirmed, setTiAffidavitConfirmed] = useState(true);
  const [tiAffidavitSignedName, setTiAffidavitSignedName] = useState('');
  const [tiAffidavitText, setTiAffidavitText] = useState('');
  const [tiAffidavitEdited, setTiAffidavitEdited] = useState(false);
  const [tiPhotoError, setTiPhotoError] = useState<string | null>(null);
  const [tiPhotoLoading, setTiPhotoLoading] = useState<string | null>(null);
  const [isWhatsAppAffidavitOpen, setIsWhatsAppAffidavitOpen] = useState(false);

  // Payment details & Due Date
  const [paymentSelection, setPaymentSelection] = useState<PosPaymentSelection>('cash');
  const [splitCashInput, setSplitCashInput] = useState<string>('');
  const [splitBankAccount, setSplitBankAccount] = useState<string>('');
  const [splitBankInput, setSplitBankInput] = useState<string>('');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [creditDueDate, setCreditDueDate] = useState<string>('');
  const [saleNotes, setSaleNotes] = useState('');
  const [linkedQuotationId, setLinkedQuotationId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [previousImeiPreview, setPreviousImeiPreview] = useState<{
    match: ImeiHistoryMatchResult;
    code: string;
  } | null>(null);
  const [tiDuplicateConfirmed, setTiDuplicateConfirmed] = useState(false);
  const [tiError, setTiError] = useState<string | null>(null);

  const availableBankNames = useMemo(() => {
    const names = bankAccounts.map((b) => b.accountName).filter(Boolean);
    return names.length > 0 ? names : ['Bank Transfer'];
  }, [bankAccounts]);

  useEffect(() => {
    if (!splitBankAccount || !availableBankNames.includes(splitBankAccount)) {
      setSplitBankAccount(availableBankNames[0]);
    }
  }, [availableBankNames, splitBankAccount]);

  const todayStr = new Date().toISOString().split('T')[0];
  const todayPeriodLock = getLockedPeriodForDate(todayStr);

  // Hydrate POS cart & customer when converting a Quotation
  useEffect(() => {
    if (!pendingQuotation) return;
    clearCart();
    if (pendingQuotation.partyType === 'customer' && pendingQuotation.partyId) {
      setSelectedParty({ type: 'customer', id: pendingQuotation.partyId });
    } else if (pendingQuotation.partyType === 'supplier' && pendingQuotation.partyId) {
      setSelectedParty({ type: 'supplier', id: pendingQuotation.partyId });
    } else {
      setSelectedParty({ type: 'walkin' });
      setWalkinName(pendingQuotation.customerName || '');
      setWalkinPhone(pendingQuotation.customerPhone === '—' ? '' : pendingQuotation.customerPhone || '');
    }
    setPriceMode(pendingQuotation.priceMode || 'retail');
    setSaleNotes(
      pendingQuotation.notes
        ? `From ${pendingQuotation.quoteNumber}: ${pendingQuotation.notes}`
        : `Converted from ${pendingQuotation.quoteNumber}`
    );
    setLinkedQuotationId(pendingQuotation.id);

    const claimedDeviceIds = new Set<string>();
    pendingQuotation.items.forEach((qi) => {
      if (qi.type === 'device') {
        const dev = devices.find((d) => d.id === qi.itemId && d.status === 'In Stock');
        if (dev) {
          claimedDeviceIds.add(dev.id);
          addToCart({
            id: `cart-${dev.id}`,
            type: 'device',
            itemId: dev.id,
            title: `${dev.brand} ${dev.modelName}`,
            subtitle: `${dev.variant} · ${dev.color}`,
            productCategory: resolveDeviceCategory(dev),
            imei: dev.imei1,
            chassisNumber: dev.chassisNumber,
            motorOrBatterySerial: dev.motorOrBatterySerial,
            serialNumber: dev.serialNumber,
            unitPrice: qi.unitPrice,
            retailPrice: dev.sellingPrice,
            wholesalePrice: dev.wholesalePrice,
            priceTier: pendingQuotation.priceMode,
            costPrice: dev.purchaseCost,
            quantity: 1,
            discount: qi.discount,
            warrantyMonths: qi.warrantyMonths,
            availableStock: 1
          });
          return;
        }
      }
      if (qi.type === 'model') {
        const matchingInStock = devices.filter(
          (d) =>
            d.status === 'In Stock' &&
            !claimedDeviceIds.has(d.id) &&
            (d.productModelId === qi.productModelId ||
              qi.name.toLowerCase().includes(`${d.brand} ${d.modelName}`.toLowerCase()))
        );
        for (let idx = 0; idx < qi.quantity; idx++) {
          const matchedDev = matchingInStock[idx];
          if (matchedDev) {
            claimedDeviceIds.add(matchedDev.id);
            addToCart({
              id: `cart-${matchedDev.id}`,
              type: 'device',
              itemId: matchedDev.id,
              title: `${matchedDev.brand} ${matchedDev.modelName}`,
              subtitle: `${matchedDev.variant} · ${matchedDev.color}`,
              productCategory: resolveDeviceCategory(matchedDev),
              imei: matchedDev.imei1,
              chassisNumber: matchedDev.chassisNumber,
              motorOrBatterySerial: matchedDev.motorOrBatterySerial,
              serialNumber: matchedDev.serialNumber,
              unitPrice: qi.unitPrice,
              retailPrice: matchedDev.sellingPrice,
              wholesalePrice: matchedDev.wholesalePrice,
              priceTier: pendingQuotation.priceMode,
              costPrice: matchedDev.purchaseCost,
              quantity: 1,
              discount: idx === 0 ? qi.discount : 0,
              warrantyMonths: qi.warrantyMonths,
              availableStock: 1
            });
          } else {
            addToCart({
              id: `cart-q-${qi.id}-${idx}`,
              type: 'repair',
              itemId: qi.itemId,
              title: qi.name,
              subtitle: 'From Quotation (Assign stock or bill directly)',
              productCategory: qi.productCategory,
              unitPrice: qi.unitPrice,
              costPrice: qi.costPrice,
              quantity: 1,
              discount: idx === 0 ? qi.discount : 0,
              warrantyMonths: qi.warrantyMonths
            });
          }
        }
        return;
      }
      if (qi.type === 'accessory') {
        const acc = accessories.find((a) => a.id === qi.itemId);
        addToCart({
          id: `cart-${qi.itemId}`,
          type: 'accessory',
          itemId: qi.itemId,
          title: qi.name,
          productCategory: qi.productCategory || 'accessory',
          unitPrice: qi.unitPrice,
          retailPrice: acc?.retailPrice ?? qi.unitPrice,
          wholesalePrice: acc?.wholesalePrice,
          priceTier: pendingQuotation.priceMode,
          costPrice: acc?.costPrice ?? qi.costPrice,
          quantity: qi.quantity,
          discount: qi.discount,
          warrantyMonths: qi.warrantyMonths,
          availableStock: acc?.stockQuantity ?? 999
        });
        return;
      }
      addToCart({
        id: `cart-custom-${qi.id}`,
        type: 'repair',
        itemId: qi.itemId,
        title: qi.name,
        productCategory: qi.productCategory,
        unitPrice: qi.unitPrice,
        costPrice: qi.costPrice,
        quantity: qi.quantity,
        discount: qi.discount,
        warrantyMonths: qi.warrantyMonths
      });
    });

    setScanFeedback({
      type: 'success',
      message: `Loaded ${pendingQuotation.quoteNumber} (${pendingQuotation.items.length} line item${pendingQuotation.items.length === 1 ? '' : 's'}) into POS Cart.`
    });
    onQuotationLoaded?.();
  }, [pendingQuotation]);

  // Close party dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        partyDropdownRef.current &&
        !partyDropdownRef.current.contains(e.target as Node)
      ) {
        setIsPartyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Esc key closes dropdown first, otherwise returns to Dashboard
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || disableEsc) return;
      if (isPartyDropdownOpen) {
        setIsPartyDropdownOpen(false);
      } else if (isQuickAddPartyOpen) {
        setIsQuickAddPartyOpen(false);
      } else if (onBackToDashboard) {
        onBackToDashboard();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disableEsc, isPartyDropdownOpen, isQuickAddPartyOpen, onBackToDashboard]);

  // Resolve selected customer / supplier object
  const activeCustomer = useMemo(
    () =>
      selectedParty.type === 'customer'
        ? customers.find((c) => c.id === selectedParty.id) || null
        : null,
    [selectedParty, customers]
  );

  const activeSupplier = useMemo(
    () =>
      selectedParty.type === 'supplier'
        ? suppliers.find((s) => s.id === selectedParty.id) || null
        : null,
    [selectedParty, suppliers]
  );

  const isAutoWholesaleParty = Boolean(
    selectedParty.type === 'supplier' ||
      (selectedParty.type === 'customer' && activeCustomer?.customerType === 'wholesale')
  );

  const applyPriceMode = (nextMode: 'retail' | 'wholesale') => {
    setPriceMode(nextMode);
    cart.forEach((ci) => {
      let rPrice = ci.retailPrice;
      let wPrice = ci.wholesalePrice;
      if (rPrice === undefined && ci.type === 'device') {
        const d = devices.find((dev) => dev.id === ci.itemId);
        if (d) {
          rPrice = d.sellingPrice;
          wPrice = d.wholesalePrice;
        }
      } else if (rPrice === undefined && ci.type === 'accessory') {
        const a = accessories.find((acc) => acc.id === ci.itemId);
        if (a) {
          rPrice = a.retailPrice;
          wPrice = a.wholesalePrice;
        }
      }
      if (rPrice === undefined) return;
      const targetRate =
        nextMode === 'wholesale' && wPrice !== undefined && wPrice > 0 ? wPrice : rPrice;
      updateCartItem(ci.id, {
        unitPrice: targetRate,
        retailPrice: rPrice,
        wholesalePrice: wPrice,
        priceTier: nextMode
      });
    });
  };

  const tradeInTotal = useMemo(
    () =>
      +tradeInItems
        .reduce((sum, t) => sum + Math.max(0, Number(t.tradeInValue) || 0), 0)
        .toFixed(2),
    [tradeInItems]
  );

  const netPayableAfterTradeIn = useMemo(
    () => Math.max(0, +(cartTotal.grandTotal - tradeInTotal).toFixed(2)),
    [cartTotal.grandTotal, tradeInTotal]
  );

  // Auto-default paidAmountInput to full netPayable when cartTotal/tradeIn/party changes
  useEffect(() => {
    if (selectedParty.type !== 'walkin') {
      setPaidAmountInput(netPayableAfterTradeIn > 0 ? netPayableAfterTradeIn.toString() : '0');
    } else {
      setPaidAmountInput('');
    }
  }, [netPayableAfterTradeIn, selectedParty.type, selectedParty.type === 'walkin' ? 'w' : selectedParty.id]);

  // Filtered party options for dropdown
  const filteredCustomers = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, partySearch]);

  const filteredSuppliers = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q)
    );
  }, [suppliers, partySearch]);

  // In-stock unit-tracked devices & batch items by category
  const inStockDevices = useMemo(
    () => devices.filter((d) => d.status === 'In Stock'),
    [devices]
  );

  const categoryCounts = useMemo(() => {
    const phones = inStockDevices.filter((d) => resolveDeviceCategory(d) === 'mobile_phone').length;
    const usedPhones = inStockDevices.filter((d) => isUsedPhoneDevice(d)).length;
    const evBikes = inStockDevices.filter((d) => resolveDeviceCategory(d) === 'ev_bike').length;
    const serializedAppliances = inStockDevices.filter(
      (d) => resolveDeviceCategory(d) === 'home_appliance'
    ).length;
    const batchAppliances = accessories.filter(
      (a) => resolveAccessoryCategory(a) === 'home_appliance'
    ).length;
    const pureAccessories = accessories.filter(
      (a) => resolveAccessoryCategory(a) === 'accessory'
    ).length;

    return {
      all: inStockDevices.length + accessories.length,
      phones,
      usedPhones,
      evBikes,
      appliances: serializedAppliances + batchAppliances,
      accessories: pureAccessories
    };
  }, [inStockDevices, accessories]);

  const activeComboBundles = useMemo(
    () => comboBundles.filter((b) => b.isActive),
    [comboBundles]
  );

  const filteredUnits = useMemo(() => {
    if (catalogTab === 'accessories' || catalogTab === 'custom' || catalogTab === 'combos') {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return inStockDevices.filter((unit) => {
      const cat = resolveDeviceCategory(unit);
      if (catalogTab === 'phones' && cat !== 'mobile_phone') return false;
      if (catalogTab === 'used_phones' && !isUsedPhoneDevice(unit)) return false;
      if (catalogTab === 'ev_bikes' && cat !== 'ev_bike') return false;
      if (catalogTab === 'appliances' && cat !== 'home_appliance') return false;

      const matchesQuery =
        q === '' ||
        unit.modelName.toLowerCase().includes(q) ||
        unit.brand.toLowerCase().includes(q) ||
        unit.variant.toLowerCase().includes(q) ||
        unit.color.toLowerCase().includes(q) ||
        unit.imei1.toLowerCase().includes(q) ||
        (unit.imei2 && unit.imei2.toLowerCase().includes(q)) ||
        (unit.chassisNumber && unit.chassisNumber.toLowerCase().includes(q)) ||
        (unit.motorOrBatterySerial && unit.motorOrBatterySerial.toLowerCase().includes(q)) ||
        (unit.serialNumber && unit.serialNumber.toLowerCase().includes(q)) ||
        unit.barcode.toLowerCase().includes(q);

      const matchesBrand = brandFilter === 'All' || unit.brand === brandFilter;
      return matchesQuery && matchesBrand;
    });
  }, [inStockDevices, catalogTab, searchQuery, brandFilter]);

  const filteredBatchItems = useMemo(() => {
    if (
      catalogTab === 'phones' ||
      catalogTab === 'used_phones' ||
      catalogTab === 'ev_bikes' ||
      catalogTab === 'custom' ||
      catalogTab === 'combos'
    ) {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return accessories.filter((acc) => {
      const cat = resolveAccessoryCategory(acc);
      if (catalogTab === 'accessories' && cat !== 'accessory') return false;
      if (catalogTab === 'appliances' && cat !== 'home_appliance') return false;

      const matchesQuery =
        q === '' ||
        acc.name.toLowerCase().includes(q) ||
        acc.brand.toLowerCase().includes(q) ||
        acc.sku.toLowerCase().includes(q) ||
        acc.barcode.toLowerCase().includes(q) ||
        acc.category.toLowerCase().includes(q) ||
        acc.compatibleModels.toLowerCase().includes(q);

      const matchesBrand = brandFilter === 'All' || acc.brand === brandFilter;
      return matchesQuery && matchesBrand;
    });
  }, [accessories, catalogTab, searchQuery, brandFilter]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    inStockDevices.forEach((p) => {
      const cat = resolveDeviceCategory(p);
      if (
        catalogTab === 'all' ||
        (catalogTab === 'phones' && cat === 'mobile_phone') ||
        (catalogTab === 'used_phones' && isUsedPhoneDevice(p)) ||
        (catalogTab === 'ev_bikes' && cat === 'ev_bike') ||
        (catalogTab === 'appliances' && cat === 'home_appliance')
      ) {
        set.add(p.brand);
      }
    });
    accessories.forEach((a) => {
      const cat = resolveAccessoryCategory(a);
      if (
        catalogTab === 'all' ||
        (catalogTab === 'accessories' && cat === 'accessory') ||
        (catalogTab === 'appliances' && cat === 'home_appliance')
      ) {
        set.add(a.brand);
      }
    });
    return ['All', ...Array.from(set)];
  }, [inStockDevices, accessories, catalogTab]);

  const posSearchImeiMatch = useMemo(() => {
    const clean = searchQuery.trim();
    if (clean.length < 4) return null;
    const match = findImeiHistoryMatches(clean, {
      devices,
      invoices,
      purchaseBills,
      saleReturns
    });
    if (!match.hasMatch) return null;
    // Show alert banner when no available in-stock unit remains (e.g. already sold / in repair / traded in / all in cart)
    const hasAvailableInStock = match.matchedDevices.some(
      (d) => d.status === 'In Stock' && !cart.some((ci) => ci.itemId === d.id)
    );
    if (hasAvailableInStock) return null;
    return match;
  }, [searchQuery, devices, invoices, purchaseBills, saleReturns, cart]);

  const tiImeiHistoryMatch = useMemo(() => {
    return findImeiHistoryMatches(tiImei, {
      devices,
      invoices,
      purchaseBills,
      saleReturns,
      currentDraftCodes: tradeInItems.map((t) => t.imei1)
    });
  }, [tiImei, devices, invoices, purchaseBills, saleReturns, tradeInItems]);

  const customerHistorySummary = useMemo(
    () =>
      buildCustomerHistorySummary({
        selectedParty,
        walkinName,
        walkinPhone,
        customers,
        suppliers,
        invoices,
        devices,
        accessories,
        demandEntries
      }),
    [
      selectedParty,
      walkinName,
      walkinPhone,
      customers,
      suppliers,
      invoices,
      devices,
      accessories,
      demandEntries
    ]
  );

  const showScanFeedback = (type: 'success' | 'error', message: string) => {
    setScanFeedback({ type, message });
    setTimeout(() => {
      setScanFeedback((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  };

  const handleAddPhoneToCart = (phone: DeviceItem) => {
    const cat = resolveDeviceCategory(phone);
    const activeUnitRate =
      priceMode === 'wholesale' && phone.wholesalePrice && phone.wholesalePrice > 0
        ? phone.wholesalePrice
        : phone.sellingPrice;
    addToCart({
      id: `cart-${phone.id}`,
      type: 'device',
      itemId: phone.id,
      productCategory: cat,
      title: `${phone.brand} ${phone.modelName}`,
      subtitle: `${phone.variant} · ${phone.color}`,
      imei: cat === 'mobile_phone' ? phone.imei1 : undefined,
      chassisNumber: cat === 'ev_bike' ? phone.chassisNumber || phone.imei1 : undefined,
      motorOrBatterySerial: cat === 'ev_bike' ? phone.motorOrBatterySerial : undefined,
      serialNumber:
        cat === 'home_appliance' ? phone.serialNumber || phone.imei1 : phone.serialNumber,
      unitPrice: activeUnitRate,
      retailPrice: phone.sellingPrice,
      wholesalePrice: phone.wholesalePrice,
      priceTier: priceMode,
      costPrice: phone.purchaseCost,
      quantity: 1,
      discount: 0,
      warrantyMonths: phone.warrantyMonths,
      availableStock: 1
    });
  };

  const handleAddAccessoryToCart = (acc: AccessoryItem) => {
    if (acc.stockQuantity <= 0) return;
    const cat = resolveAccessoryCategory(acc);
    const activeAccRate =
      priceMode === 'wholesale' && acc.wholesalePrice && acc.wholesalePrice > 0
        ? acc.wholesalePrice
        : acc.retailPrice;
    addToCart({
      id: `cart-${acc.id}`,
      type: 'accessory',
      itemId: acc.id,
      productCategory: cat,
      title: acc.name,
      subtitle: `${acc.brand} · ${acc.category} · Shelf: ${acc.locationShelf}`,
      unitPrice: activeAccRate,
      retailPrice: acc.retailPrice,
      wholesalePrice: acc.wholesalePrice,
      priceTier: priceMode,
      costPrice: acc.costPrice,
      quantity: 1,
      discount: 0,
      warrantyMonths:
        acc.warrantyMonths !== undefined
          ? acc.warrantyMonths
          : cat === 'home_appliance'
          ? 12
          : acc.category === 'Chargers & Cables'
          ? 12
          : 3,
      availableStock: acc.stockQuantity
    });
  };

  const commitComboToCart = (
    bundle: ComboBundle,
    pickedUnits: Record<number, string>
  ) => {
    bundle.items.forEach((tpl, idx) => {
      if (tpl.itemType === 'device_model') {
        const chosenDevId = pickedUnits[idx];
        const phone = inStockDevices.find((d) => d.id === chosenDevId);
        if (!phone) return;
        const cat = resolveDeviceCategory(phone);
        addToCart({
          id: `cart-${phone.id}`,
          type: 'device',
          itemId: phone.id,
          productCategory: cat,
          title: `${phone.brand} ${phone.modelName}`,
          subtitle: `${phone.variant} · ${phone.color}`,
          imei: cat === 'mobile_phone' ? phone.imei1 : undefined,
          chassisNumber: cat === 'ev_bike' ? phone.chassisNumber || phone.imei1 : undefined,
          motorOrBatterySerial: cat === 'ev_bike' ? phone.motorOrBatterySerial : undefined,
          serialNumber:
            cat === 'home_appliance' ? phone.serialNumber || phone.imei1 : phone.serialNumber,
          unitPrice: tpl.allocatedPrice,
          retailPrice: phone.sellingPrice,
          wholesalePrice: phone.wholesalePrice,
          priceTier: priceMode,
          costPrice: phone.purchaseCost,
          quantity: 1,
          discount: 0,
          warrantyMonths: phone.warrantyMonths,
          availableStock: 1,
          bundleId: bundle.id,
          bundleName: bundle.name
        });
      } else if (tpl.accessoryId) {
        const acc = accessories.find((a) => a.id === tpl.accessoryId);
        if (!acc || acc.stockQuantity < tpl.quantity) return;
        const cat = resolveAccessoryCategory(acc);
        addToCart({
          id: `cart-${acc.id}-bnd-${bundle.id}-${idx}`,
          type: 'accessory',
          itemId: acc.id,
          productCategory: cat,
          title: acc.name,
          subtitle: `${acc.brand} · ${acc.category}`,
          unitPrice: tpl.allocatedPrice,
          retailPrice: acc.retailPrice,
          wholesalePrice: acc.wholesalePrice,
          priceTier: priceMode,
          costPrice: acc.costPrice,
          quantity: tpl.quantity,
          discount: 0,
          warrantyMonths: acc.warrantyMonths ?? 3,
          availableStock: acc.stockQuantity,
          bundleId: bundle.id,
          bundleName: bundle.name
        });
      }
    });
    showScanFeedback('success', `Added combo "${bundle.name}" to bill.`);
  };

  const handleSelectCombo = (bundle: ComboBundle) => {
    const unitIndices = bundle.items
      .map((it, idx) => ({ it, idx }))
      .filter((x) => x.it.itemType === 'device_model');

    // Verify accessory stock
    for (const tpl of bundle.items) {
      if (tpl.itemType === 'accessory' && tpl.accessoryId) {
        const acc = accessories.find((a) => a.id === tpl.accessoryId);
        if (!acc || acc.stockQuantity < tpl.quantity) {
          showScanFeedback(
            'error',
            `Insufficient stock for ${tpl.brand} ${tpl.modelName} in combo "${bundle.name}".`
          );
          return;
        }
      }
    }

    if (unitIndices.length === 0) {
      commitComboToCart(bundle, {});
      return;
    }

    // Pre-select first available matching in-stock unit per model item
    const prefilled: Record<number, string> = {};
    const usedIds = new Set(cart.map((c) => c.itemId));
    for (const { it, idx } of unitIndices) {
      const candidates = inStockDevices.filter(
        (d) =>
          !usedIds.has(d.id) &&
          ((it.modelId && d.productModelId === it.modelId) ||
            (d.brand.toLowerCase() === it.brand.toLowerCase() &&
              d.modelName.toLowerCase() === it.modelName.toLowerCase()))
      );
      if (candidates.length === 0) {
        showScanFeedback(
          'error',
          `No in-stock unit available for ${it.brand} ${it.modelName} in combo "${bundle.name}".`
        );
        return;
      }
      prefilled[idx] = candidates[0].id;
      usedIds.add(candidates[0].id);
    }

    setComboUnitSelections(prefilled);
    setPendingCombo(bundle);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !searchQuery.trim()) return;
    e.preventDefault();
    const cleanQ = searchQuery.trim().toLowerCase();
    const matchedBundle = activeComboBundles.find(
      (b) => b.code.toLowerCase() === cleanQ
    );
    if (matchedBundle) {
      handleSelectCombo(matchedBundle);
      setSearchQuery('');
      return;
    }

    const { device, accessory } = findItemByImeiOrBarcode(searchQuery);
    if (device) {
      if (device.status !== 'In Stock') {
        showScanFeedback(
          'error',
          `${device.brand} ${device.modelName} is "${device.status}" and cannot be sold.`
        );
        return;
      }
      if (cart.some((ci) => ci.itemId === device.id)) {
        showScanFeedback('error', `${device.brand} ${device.modelName} is already in the bill.`);
        setSearchQuery('');
        return;
      }
      handleAddPhoneToCart(device);
      showScanFeedback('success', `Added ${device.brand} ${device.modelName} to bill.`);
      setSearchQuery('');
      return;
    }
    if (accessory) {
      if (accessory.stockQuantity <= 0) {
        showScanFeedback('error', `${accessory.name} is out of stock.`);
        return;
      }
      handleAddAccessoryToCart(accessory);
      showScanFeedback('success', `Added ${accessory.name} to bill.`);
      setSearchQuery('');
      return;
    }
    const histMatch = findImeiHistoryMatches(searchQuery, {
      devices,
      invoices,
      purchaseBills,
      saleReturns
    });
    if (histMatch.hasMatch) {
      showScanFeedback('error', `${histMatch.headline} (${histMatch.primaryStatusLabel}).`);
    }
  };

  // Custom misc line item
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(customPrice);
    if (!customTitle.trim() || isNaN(priceNum) || priceNum <= 0) return;

    addToCart({
      id: `custom-${Date.now()}`,
      type: 'accessory',
      itemId: `custom-${Date.now()}`,
      title: customTitle.trim(),
      subtitle: 'Miscellaneous Store Service / Part',
      unitPrice: priceNum,
      costPrice: +(priceNum * 0.5).toFixed(2),
      quantity: 1,
      discount: 0,
      warrantyMonths: 1
    });
    setCustomTitle('');
    setCustomPrice('');
  };

  // Quick Add New Party handler
  const handleQuickCreateParty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartyName.trim()) return;

    const signedOpening = toSignedOpeningBalance(newPartyOpeningAmt, newPartyOpeningDir);

    if (newPartyRole === 'customer') {
      const created = addCustomer({
        name: newPartyName.trim(),
        phone: newPartyPhone.trim(),
        address: newPartyAddress.trim(),
        openingBalance: signedOpening,
        currentBalance: signedOpening,
        totalSales: 0,
        createdAt: new Date().toISOString().split('T')[0],
        partyRole: 'customer',
        customerType: newPartyCustomerType
      });
      setSelectedParty({ type: 'customer', id: created.id });
      applyPriceMode(newPartyCustomerType === 'wholesale' ? 'wholesale' : 'retail');
    } else {
      const created = addSupplier({
        name: newPartyName.trim(),
        contactPerson: newPartyName.trim(),
        phone: newPartyPhone.trim(),
        email: '',
        address: newPartyAddress.trim(),
        openingBalance: signedOpening,
        pendingBalance: signedOpening,
        totalPurchases: 0,
        partyRole: newPartyRole
      });
      setSelectedParty({ type: 'supplier', id: created.id });
      applyPriceMode('wholesale');
    }

    setNewPartyRole('customer');
    setNewPartyCustomerType('retail');
    setNewPartyName('');
    setNewPartyPhone('');
    setNewPartyAddress('');
    setNewPartyOpeningAmt('0');
    setNewPartyOpeningDir('get');
    setIsQuickAddPartyOpen(false);
    setIsPartyDropdownOpen(false);
  };

  // Payment calculations (net after Trade-In)
  const isSplitPayment = paymentSelection === 'split';
  const isCreditPayment = paymentSelection === 'credit';
  const selectedSingleBankName = paymentSelection.startsWith('bank:')
    ? paymentSelection.slice(5)
    : null;

  const resolvedPaymentMethod: PaymentMethod = isSplitPayment
    ? 'Split Payment'
    : isCreditPayment
    ? 'Credit / Ledger'
    : selectedSingleBankName
    ? selectedSingleBankName
    : 'Cash';

  const splitCashNum = Math.max(0, parseFloat(splitCashInput) || 0);
  const splitBankNum = Math.max(0, parseFloat(splitBankInput) || 0);
  const splitTotalReceived = +(splitCashNum + splitBankNum).toFixed(2);
  const splitRemainingToCover = Math.max(
    0,
    +(netPayableAfterTradeIn - splitTotalReceived).toFixed(2)
  );
  const splitChangeDue = Math.max(0, +(splitTotalReceived - netPayableAfterTradeIn).toFixed(2));

  const parsedPaidAmount = isCreditPayment
    ? 0
    : isSplitPayment
    ? Math.min(netPayableAfterTradeIn, splitTotalReceived)
    : selectedParty.type === 'walkin'
    ? netPayableAfterTradeIn
    : Math.max(0, Math.min(netPayableAfterTradeIn, parseFloat(paidAmountInput) || 0));

  const creditDue = Math.max(0, +(netPayableAfterTradeIn - parsedPaidAmount).toFixed(2));

  const tenderedNum = isSplitPayment
    ? splitTotalReceived
    : isCreditPayment
    ? 0
    : selectedParty.type === 'walkin' && paymentSelection === 'cash'
    ? parseFloat(cashTendered) || 0
    : parsedPaidAmount;

  const changeDue =
    paymentSelection === 'cash' && selectedParty.type === 'walkin'
      ? Math.max(0, +(tenderedNum - netPayableAfterTradeIn).toFixed(2))
      : isSplitPayment && selectedParty.type === 'walkin'
      ? splitChangeDue
      : 0;

  const handlePaymentSelectionChange = (nextVal: PosPaymentSelection) => {
    setPaymentSelection(nextVal);
    setCheckoutError(null);
    if (nextVal === 'credit' && selectedParty.type !== 'walkin') {
      setPaidAmountInput('0');
    } else if (nextVal !== 'credit' && nextVal !== 'split' && selectedParty.type !== 'walkin') {
      setPaidAmountInput(netPayableAfterTradeIn > 0 ? netPayableAfterTradeIn.toString() : '0');
    }
  };

  const generatedTradeInAffidavit = useMemo(
    () =>
      buildDefaultTradeInAffidavitText({
        shopName: shopSettings.shopName,
        sellerName: tiSellerName,
        sellerCnic: tiSellerCnic,
        sellerPhone: tiSellerPhone,
        brand: tiBrand,
        modelName: tiModel,
        imei1: tiImei,
        tradeInValue: parseFloat(tiValue) || 0,
        currencySymbol: shopSettings.currencySymbol
      }),
    [
      shopSettings.shopName,
      shopSettings.currencySymbol,
      tiSellerName,
      tiSellerCnic,
      tiSellerPhone,
      tiBrand,
      tiModel,
      tiImei,
      tiValue
    ]
  );

  const openTradeInModal = () => {
    const defaultSellerName =
      selectedParty.type === 'customer' && activeCustomer
        ? activeCustomer.name
        : selectedParty.type === 'supplier' && activeSupplier
        ? activeSupplier.name
        : walkinName.trim();
    const defaultSellerPhone =
      selectedParty.type === 'customer' && activeCustomer
        ? activeCustomer.phone
        : selectedParty.type === 'supplier' && activeSupplier
        ? activeSupplier.phone
        : walkinPhone.trim();
    const defaultSellerCnic =
      selectedParty.type === 'supplier' && activeSupplier?.cnic ? activeSupplier.cnic : '';

    setTiSellerName(defaultSellerName);
    setTiSellerPhone(defaultSellerPhone);
    setTiSellerCnic(defaultSellerCnic);
    setTiAffidavitSignedName(defaultSellerName);
    setTiAffidavitConfirmed(true);
    setTiAffidavitEdited(false);
    setTiAffidavitText('');
    setTiPhotoError(null);
    setTiDuplicateConfirmed(false);
    setTiError(null);
    setIsTradeInModalOpen(true);
  };

  const handleTradeInPhotoSelect = async (
    slot: 'cnic_front' | 'cnic_back' | 'customer',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTiPhotoError(null);
    setTiPhotoLoading(slot);
    try {
      const compressed = await compressVerificationPhoto(file, 520, 0.58);
      if (slot === 'cnic_front') setTiCnicFrontPhoto(compressed);
      else if (slot === 'cnic_back') setTiCnicBackPhoto(compressed);
      else setTiCustomerPhoto(compressed);
    } catch (err) {
      setTiPhotoError(
        err instanceof Error ? err.message : 'Unable to process photo. Please try another image.'
      );
    } finally {
      setTiPhotoLoading(null);
    }
  };

  const handleAddTradeInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTiError(null);
    const val = Math.max(0, parseFloat(tiValue) || 0);
    if (!tiBrand.trim() || !tiModel.trim() || !tiImei.trim() || val <= 0) {
      setTiError('Enter Brand, Model, IMEI/Serial, and Agreed Trade-In Value.');
      return;
    }

    if (tiImeiHistoryMatch.inCurrentDraft) {
      setTiError('This IMEI / Serial is already added to the current Trade-In list.');
      return;
    }
    if (tiImeiHistoryMatch.hasInStockDevice) {
      setTiError(
        'This IMEI / Serial is currently marked "In Stock" in inventory and cannot be traded in again.'
      );
      return;
    }
    if (tiImeiHistoryMatch.hasMatch && !tiDuplicateConfirmed) {
      setTiError(
        'This IMEI / Serial already exists in system history. View the previous record and tick the confirmation box to proceed.'
      );
      return;
    }

    const resolvedSellerName =
      tiSellerName.trim() ||
      (selectedParty.type === 'customer' && activeCustomer
        ? activeCustomer.name
        : selectedParty.type === 'supplier' && activeSupplier
        ? activeSupplier.name
        : walkinName.trim() || 'Walk-in Customer');

    const finalAffidavitText = (tiAffidavitEdited ? tiAffidavitText : generatedTradeInAffidavit).trim();
    const photoCount =
      (tiCnicFrontPhoto ? 1 : 0) + (tiCnicBackPhoto ? 1 : 0) + (tiCustomerPhoto ? 1 : 0);

    const verification: SellerVerificationRecord = {
      sellerName: resolvedSellerName,
      sellerPhone: tiSellerPhone.trim() || undefined,
      sellerCnic: tiSellerCnic.trim() || undefined,
      cnicFrontPhoto: tiCnicFrontPhoto || undefined,
      cnicBackPhoto: tiCnicBackPhoto || undefined,
      customerPhoto: tiCustomerPhoto || undefined,
      affidavitConfirmed: tiAffidavitConfirmed,
      affidavitSignedName: tiAffidavitSignedName.trim() || resolvedSellerName,
      affidavitText: finalAffidavitText,
      affidavitSignedAt: tiAffidavitConfirmed ? new Date().toISOString() : undefined,
      sourceType: 'trade_in',
      hasPhotos: photoCount > 0,
      photoCount
    };

    const resale = parseFloat(tiResale) || Math.round(val * 1.15);
    const entry: TradeInDetail = {
      productCategory: tiCategory === 'accessory' ? 'mobile_phone' : tiCategory,
      brand: tiBrand.trim(),
      modelName: tiModel.trim(),
      variant: tiVariant.trim() || undefined,
      color: tiColor.trim() || undefined,
      imei1: tiImei.trim(),
      conditionGrade: tiCondition.trim() || 'Used',
      batteryHealth: tiBattery.trim() || undefined,
      includesBox: tiBox,
      includesCharger: tiCharger,
      tradeInValue: val,
      targetResalePrice: resale,
      notes: tiNotes.trim() || undefined,
      sellerVerification: verification
    };
    setTradeInItems((prev) => [...prev, entry]);
    setTiBrand('');
    setTiModel('');
    setTiVariant('');
    setTiColor('');
    setTiImei('');
    setTiBattery('');
    setTiBox(false);
    setTiCharger(false);
    setTiValue('');
    setTiResale('');
    setTiNotes('');
    setTiSellerName('');
    setTiSellerPhone('');
    setTiSellerCnic('');
    setTiCnicFrontPhoto('');
    setTiCnicBackPhoto('');
    setTiCustomerPhoto('');
    setTiAffidavitConfirmed(true);
    setTiAffidavitSignedName('');
    setTiAffidavitText('');
    setTiAffidavitEdited(false);
    setTiPhotoError(null);
    setTiDuplicateConfirmed(false);
    setTiError(null);
    setIsTradeInModalOpen(false);
  };

  // Handle Checkout
  const handleCompleteSale = () => {
    if (cart.length === 0) return;
    setCheckoutError(null);
    if (todayPeriodLock) {
      setCheckoutError(
        `Accounting period ${formatPeriodMonthLabel(todayPeriodLock.month)} (${todayPeriodLock.month}) is locked. Unlock it in Settings -> Fiscal Period Lock to complete sales.`
      );
      return;
    }

    if (isCreditPayment && selectedParty.type === 'walkin') {
      setCheckoutError(
        'Please select a saved Customer or Supplier above before completing a Credit / Ledger sale.'
      );
      return;
    }

    if (isSplitPayment) {
      if (netPayableAfterTradeIn > 0 && splitTotalReceived <= 0) {
        setCheckoutError('Enter Cash and/or Bank amounts for Split Payment.');
        return;
      }
      if (splitBankNum > netPayableAfterTradeIn + 0.001) {
        setCheckoutError('Bank amount cannot exceed Net Payable.');
        return;
      }
      if (
        selectedParty.type === 'walkin' &&
        splitTotalReceived + 0.001 < netPayableAfterTradeIn
      ) {
        setCheckoutError(
          `Split Cash + Bank total (${shopSettings.currencySymbol}${splitTotalReceived.toLocaleString()}) must cover Net Payable (${shopSettings.currencySymbol}${netPayableAfterTradeIn.toLocaleString()}) for a Walk-in sale.`
        );
        return;
      }
    }

    const resolvedName =
      selectedParty.type === 'customer' && activeCustomer
        ? activeCustomer.name
        : selectedParty.type === 'supplier' && activeSupplier
        ? activeSupplier.name
        : walkinName.trim() || 'Walk-in Customer';

    const resolvedPhone =
      selectedParty.type === 'customer' && activeCustomer
        ? activeCustomer.phone
        : selectedParty.type === 'supplier' && activeSupplier
        ? activeSupplier.phone
        : walkinPhone.trim();

    const paymentDetailsPayload = isSplitPayment
      ? {
          cashAmount: +splitCashNum.toFixed(2),
          bankAmount: +splitBankNum.toFixed(2),
          bankName: splitBankAccount || availableBankNames[0]
        }
      : selectedSingleBankName
      ? {
          bankName: selectedSingleBankName,
          bankAmount: parsedPaidAmount
        }
      : paymentSelection === 'cash' && cashTendered
      ? { cashAmount: parseFloat(cashTendered) || parsedPaidAmount }
      : undefined;

    const invoice = completeCheckout({
      partyType: selectedParty.type,
      partyId:
        selectedParty.type === 'customer'
          ? selectedParty.id
          : selectedParty.type === 'supplier'
          ? selectedParty.id
          : undefined,
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      paymentMethod: resolvedPaymentMethod,
      paidAmount: parsedPaidAmount,
      paymentDetails: paymentDetailsPayload,
      priceMode,
      tradeInItems: tradeInItems.length > 0 ? tradeInItems : undefined,
      dueDate: creditDue > 0 && creditDueDate ? creditDueDate : undefined,
      cashierName: currentUser?.name || 'Admin',
      notes: saleNotes || undefined
    });

    if (invoice) {
      if (linkedQuotationId) {
        updateQuotationStatus(linkedQuotationId, 'Converted', invoice.invoiceNumber);
        setLinkedQuotationId(null);
      }
      onSaleComplete(invoice);
      setSelectedParty({ type: 'walkin' });
      setPriceMode('retail');
      setWalkinName('');
      setWalkinPhone('');
      setTradeInItems([]);
      setPaymentSelection('cash');
      setSplitCashInput('');
      setSplitBankInput('');
      setPaidAmountInput('');
      setCashTendered('');
      setCreditDueDate('');
      setSaleNotes('');
    }
  };

  // Helper text for dropdown trigger
  const getPartyTriggerLabel = () => {
    if (selectedParty.type === 'customer' && activeCustomer) {
      return activeCustomer.name;
    }
    if (selectedParty.type === 'supplier' && activeSupplier) {
      return activeSupplier.partyRole === 'dual'
        ? `${activeSupplier.name} [Dual Party · Buy & Sell]`
        : `${activeSupplier.name} [Supplier]`;
    }
    return 'Walk-in Customer (Cash Sale)';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col">
      {/* Slim Dedicated Workspace Header */}
      <header className="h-14 lg:h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-2.5 sm:px-4 flex items-center justify-between gap-2 pt-safe">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 lg:w-7 lg:h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
            POS — New Sale Bill
          </h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsQuickDemandOpen(true)}
            title="Log Customer Demand (Out-of-Stock Request)"
            className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition-colors whitespace-nowrap"
          >
            <BellPlus className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            <span className="hidden sm:inline">Log Demand</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBundleManagerOpen(true)}
            title="Manage Combos"
            className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors whitespace-nowrap"
          >
            <PackagePlus className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            <span className="hidden sm:inline">Manage Combos</span>
          </button>

          {onOpenSaleReturn && (
            <button
              type="button"
              onClick={onOpenSaleReturn}
              title="Sale Return"
              className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold rounded-lg border border-amber-200 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              <span className="hidden sm:inline">Sale Return</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenScanner}
            title="Scan IMEI / Barcode"
            className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 text-xs font-semibold rounded-lg border border-[#E2E8F0] transition-colors whitespace-nowrap"
          >
            <Barcode className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            <span className="hidden sm:inline">Scan IMEI</span>
          </button>

          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              title="Close POS & Return to Dashboard (Esc)"
              className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#F8FAFC] hover:bg-rose-50 text-[#0F172A] hover:text-rose-700 border border-[#E2E8F0] hover:border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close / Dashboard</span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile / Tablet Quick Switcher: Catalog vs Current Bill */}
      <div className="lg:hidden shrink-0 bg-white border-b border-[#E2E8F0] px-2.5 py-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMobilePosPane('catalog')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            mobilePosPane === 'catalog'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Catalog Items</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePosPane('bill')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            mobilePosPane === 'bill'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0]'
          }`}
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span className="truncate">
            Bill ({cartTotal.itemCount}) · {shopSettings.currencySymbol}
            {netPayableAfterTradeIn.toLocaleString()}
          </span>
        </button>
      </div>

      {/* Full-Height POS Workspace Body (bounded grid track with zero parent overflow-hidden clipping) */}
      <div className="flex-1 min-h-0 p-2 sm:p-3 md:p-4 flex flex-col">
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 grid-rows-[minmax(0,1fr)] gap-4">
          {/* Left Column: Product Catalog & Fast Picker (50% = 6 cols on desktop) */}
          <div
            className={`${
              mobilePosPane === 'catalog' ? 'flex' : 'hidden lg:flex'
            } lg:col-span-6 flex-col bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-sm h-full min-h-0`}
          >
            {/* Catalog Header & Search */}
            <div className="p-3 sm:p-3.5 border-b border-[#E2E8F0] space-y-2.5 bg-[#F8FAFC] shrink-0">
              <div className="flex items-center gap-1 p-1 bg-white rounded-lg border border-[#E2E8F0] overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('all');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'all'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>All ({categoryCounts.all})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('phones');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'phones'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Phones ({categoryCounts.phones})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('used_phones');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'used_phones'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-amber-800 hover:bg-amber-50'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Used Phones ({categoryCounts.usedPhones})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('accessories');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'accessories'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Accessories ({categoryCounts.accessories})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('appliances');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'appliances'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>Appliances ({categoryCounts.appliances})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('ev_bikes');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'ev_bikes'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>EV Bikes ({categoryCounts.evBikes})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('combos');
                    setBrandFilter('All');
                  }}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'combos'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>Combos ({activeComboBundles.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCatalogTab('custom')}
                  className={`min-h-[40px] md:min-h-0 flex items-center gap-1 px-2.5 py-1.5 md:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogTab === 'custom'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom</span>
                </button>
              </div>

              {/* Search & Scan-to-Cart bar */}
              {catalogTab !== 'custom' && (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={handleSearchKeyDown}
                      placeholder="Search or scan IMEI, Chassis #, Motor #, Serial #, SKU or Barcode (Enter to add)..."
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg pl-9 pr-8 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {scanFeedback && (
                    <div
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 ${
                        scanFeedback.type === 'success'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{scanFeedback.message}</span>
                    </div>
                  )}
                  {posSearchImeiMatch && (
                    <div
                      className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                        posSearchImeiMatch.hasInStockDevice
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-rose-50 border-rose-300 text-rose-950'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <div className="min-w-0">
                          <div className="font-bold">
                            {posSearchImeiMatch.hasInStockDevice
                              ? `Already in Current Bill · ${posSearchImeiMatch.headline}`
                              : `${posSearchImeiMatch.primaryStatusLabel} · ${posSearchImeiMatch.headline}`}
                          </div>
                          {posSearchImeiMatch.detailLine && (
                            <div className="text-[10px] opacity-90 truncate">
                              {posSearchImeiMatch.detailLine}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviousImeiPreview({
                            match: posSearchImeiMatch,
                            code: searchQuery.trim()
                          })
                        }
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#E2E8F0] text-[#0F172A] font-bold inline-flex items-center gap-1 shrink-0 shadow-xs"
                      >
                        <Eye className="w-3.5 h-3.5 text-indigo-600" />
                        <span>View Previous Record</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Brand Filter Buttons */}
              {catalogTab !== 'custom' && brands.length > 2 && (
                <div className="flex items-center gap-1 overflow-x-auto py-0.5">
                  {brands.map((b) => (
                    <button
                      type="button"
                      key={b}
                      onClick={() => setBrandFilter(b)}
                      className={`px-2.5 py-1 text-[11px] rounded-md font-medium whitespace-nowrap transition-colors ${
                        brandFilter === b
                          ? 'bg-[#0F172A] text-white font-semibold'
                          : 'bg-white text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0]'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Catalog Items Grid */}
            <div className="flex-1 min-h-0 p-4 overflow-y-auto bg-white">
              {catalogTab === 'combos' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-[#0F172A]">
                      Active Bundle &amp; Combo Offers ({activeComboBundles.length})
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBundleManagerOpen(true)}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>Create / Edit Combos</span>
                    </button>
                  </div>
                  {activeComboBundles.length === 0 ? (
                    <div className="p-10 text-center border border-dashed border-[#E2E8F0] rounded-xl text-[#475569] text-xs">
                      No active combo offers yet. Click "Create / Edit Combos" to bundle phones &amp; accessories.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activeComboBundles.map((bundle) => (
                        <div
                          key={bundle.id}
                          onClick={() => handleSelectCombo(bundle)}
                          className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-indigo-400 hover:bg-white cursor-pointer transition-all shadow-sm flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-xs text-[#0F172A]">
                                {bundle.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] shrink-0">
                                <Tag className="w-2.5 h-2.5 inline mr-0.5" />
                                {bundle.code}
                              </span>
                            </div>
                            {bundle.description && (
                              <div className="text-[11px] text-[#475569] mt-0.5">
                                {bundle.description}
                              </div>
                            )}
                            <div className="mt-2 flex flex-wrap gap-1">
                              {bundle.items.map((it, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 bg-white border border-[#E2E8F0] rounded text-[10px] text-[#475569]"
                                >
                                  {it.quantity}x {it.brand} {it.modelName}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between">
                            <span className="font-mono font-bold text-sm text-indigo-700">
                              {shopSettings.currencySymbol}
                              {bundle.comboPrice.toLocaleString()}
                            </span>
                            <button
                              type="button"
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-semibold inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" /> Add Combo
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {catalogTab !== 'custom' && catalogTab !== 'combos' && (
                <>
                  {filteredUnits.length === 0 && filteredBatchItems.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#475569] space-y-3">
                      <Layers className="w-10 h-10 text-slate-300" />
                      <div>
                        <p className="text-xs font-semibold text-[#0F172A]">
                          No matching in-stock items found
                        </p>
                        <p className="text-[11px] text-[#475569] mt-1">
                          Add stock via Purchases &amp; Bills, switch category tab, or log a customer demand request.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsQuickDemandOpen(true)}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <BellPlus className="w-4 h-4" />
                        <span>
                          {searchQuery.trim()
                            ? `Log Customer Demand for "${searchQuery.trim()}"`
                            : 'Log Out-of-Stock Customer Demand'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                      {filteredUnits.map((unit) => {
                        const inCart = cart.some((ci) => ci.itemId === unit.id);
                        const cat = resolveDeviceCategory(unit);
                        const catMeta = PRODUCT_CATEGORY_META[cat];
                        const idInfo = getDeviceIdentifiers(unit);

                        return (
                          <div
                            key={unit.id}
                            onClick={() => !inCart && handleAddPhoneToCart(unit)}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              inCart
                                ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-60 cursor-not-allowed'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-indigo-400 hover:bg-white cursor-pointer shadow-sm'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold border ${catMeta.badgeClass}`}
                                >
                                  {catMeta.shortLabel}
                                </span>
                                {unit.isTradeIn && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                                    Trade-In
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] font-mono text-[#475569] shrink-0">
                                {unit.condition}
                              </span>
                            </div>

                            <div className="font-semibold text-xs text-[#0F172A] truncate mt-1.5">
                              {unit.brand} {unit.modelName}
                            </div>

                            <div className="text-[11px] text-[#475569] mt-0.5 flex items-center gap-1.5 truncate">
                              <span>{unit.variant}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#0F172A]">{unit.color}</span>
                            </div>

                            <div className="text-[10px] font-mono text-[#475569] mt-1 truncate">
                              {idInfo.primaryLabel}:{' '}
                              <span className="text-indigo-600 font-semibold">
                                {idInfo.primaryValue}
                              </span>
                            </div>
                            {idInfo.secondaryLabel && idInfo.secondaryValue && (
                              <div className="text-[10px] font-mono text-[#475569] truncate">
                                {idInfo.secondaryLabel}: {idInfo.secondaryValue}
                              </div>
                            )}

                            <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#E2E8F0]">
                              <div>
                                {(() => {
                                  const hasWholesale =
                                    unit.wholesalePrice !== undefined && unit.wholesalePrice > 0;
                                  const showWs = priceMode === 'wholesale' && hasWholesale;
                                  const displayPrice = showWs
                                    ? unit.wholesalePrice!
                                    : unit.sellingPrice;
                                  return (
                                    <>
                                      <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums flex items-center gap-1">
                                        <span>
                                          {shopSettings.currencySymbol}
                                          {displayPrice.toLocaleString()}
                                        </span>
                                        {showWs && (
                                          <span className="text-[9px] font-sans font-bold px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            W/S
                                          </span>
                                        )}
                                      </div>
                                      {hasWholesale && (
                                        <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                                          {showWs
                                            ? `Retail: ${shopSettings.currencySymbol}${unit.sellingPrice.toLocaleString()}`
                                            : `W/S: ${shopSettings.currencySymbol}${unit.wholesalePrice!.toLocaleString()}`}
                                        </div>
                                      )}
                                      {unit.warrantyMonths > 0 && (
                                        <div className="text-[9px] text-emerald-700 font-medium">
                                          {unit.warrantyMonths}m warranty
                                        </div>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                              {inCart ? (
                                <span className="text-[10px] font-semibold text-emerald-600 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> In Cart
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-semibold flex items-center gap-1"
                                >
                                  <Plus className="w-3 h-3" /> Add
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {filteredBatchItems.map((acc) => {
                        const inCart = cart.find((ci) => ci.itemId === acc.id);
                        const outOfStock = acc.stockQuantity <= 0;
                        const cat = resolveAccessoryCategory(acc);
                        const catMeta = PRODUCT_CATEGORY_META[cat];

                        return (
                          <div
                            key={acc.id}
                            onClick={() => !outOfStock && handleAddAccessoryToCart(acc)}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              outOfStock
                                ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-50 cursor-not-allowed'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-indigo-400 hover:bg-white cursor-pointer shadow-sm'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold border ${catMeta.badgeClass}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                              <span className="text-[10px] font-mono text-[#475569] truncate">
                                SKU: {acc.sku}
                              </span>
                            </div>

                            <div className="font-semibold text-xs text-[#0F172A] truncate mt-1.5">
                              {acc.name}
                            </div>

                            <div className="text-[11px] text-[#475569] mt-0.5 flex items-center gap-1.5 truncate">
                              <span>{acc.brand}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{acc.category}</span>
                            </div>

                            <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#E2E8F0]">
                              <div>
                                {(() => {
                                  const hasWholesale =
                                    acc.wholesalePrice !== undefined && acc.wholesalePrice > 0;
                                  const showWs = priceMode === 'wholesale' && hasWholesale;
                                  const displayPrice = showWs ? acc.wholesalePrice! : acc.retailPrice;
                                  return (
                                    <>
                                      <div className="font-mono font-bold text-sm text-[#0F172A] tabular-nums flex items-center gap-1">
                                        <span>
                                          {shopSettings.currencySymbol}
                                          {displayPrice.toLocaleString()}
                                        </span>
                                        {showWs && (
                                          <span className="text-[9px] font-sans font-bold px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            W/S
                                          </span>
                                        )}
                                      </div>
                                      {hasWholesale && (
                                        <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                                          {showWs
                                            ? `Retail: ${shopSettings.currencySymbol}${acc.retailPrice.toLocaleString()}`
                                            : `W/S: ${shopSettings.currencySymbol}${acc.wholesalePrice!.toLocaleString()}`}
                                        </div>
                                      )}
                                    </>
                                  );
                                })()}
                                <div className="text-[10px] font-mono">
                                  {outOfStock ? (
                                    <span className="text-rose-600 font-semibold">Out of Stock</span>
                                  ) : (
                                    <span className="text-emerald-600 font-semibold">
                                      {acc.stockQuantity} in stock
                                    </span>
                                  )}
                                  {acc.warrantyMonths ? ` · ${acc.warrantyMonths}m war.` : ''}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={outOfStock}
                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded text-[10px] font-semibold flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                {inCart ? `Add (${inCart.quantity})` : 'Add'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

          {catalogTab === 'custom' && (
            <div className="max-w-md mx-auto p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-4">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Add Custom Charge or Ad-Hoc Service
              </h3>
              <form onSubmit={handleAddCustom} className="space-y-3">
                <div>
                  <label className="block text-[11px] text-[#475569] font-medium mb-1">
                    Item Description / Service Name
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Tempered Glass Installation / Back Glass Polish"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#475569] font-medium mb-1">
                    Charge Amount ({shopSettings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.5"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    placeholder="25.00"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[44px] md:min-h-0 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg transition-colors"
                >
                  Add Custom Line to Cart
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Mobile Quick Checkout Bar inside Catalog view */}
        {cart.length > 0 && (
          <div className="lg:hidden shrink-0 border-t border-indigo-200 bg-indigo-600 text-white px-3.5 py-2 flex items-center justify-between gap-2 pb-safe">
            <div className="min-w-0">
              <div className="text-[11px] text-indigo-100 font-medium">
                {cartTotal.itemCount} {cartTotal.itemCount === 1 ? 'item' : 'items'} in current bill
              </div>
              <div className="font-mono font-extrabold text-sm tabular-nums">
                {shopSettings.currencySymbol}
                {netPayableAfterTradeIn.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobilePosPane('bill')}
              className="min-h-[44px] px-4 py-2 bg-white text-indigo-700 hover:bg-indigo-50 rounded-xl font-bold text-xs shadow-sm whitespace-nowrap shrink-0"
            >
              Review &amp; Pay →
            </button>
          </div>
        )}
      </div>

      {/* Right Column: Current Bill / Checkout Panel (Scrollable on both desktop & mobile — zero cut-offs) */}
      <div
        className={`${
          mobilePosPane === 'bill' ? 'flex' : 'hidden lg:flex'
        } lg:col-span-6 flex-col bg-white border border-[#E2E8F0] rounded-xl shadow-sm h-full min-h-0`}
      >
        {/* Cart Header with Retail / Wholesale Price Mode Toggle */}
        <div className="px-3.5 sm:px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 shrink-0 rounded-t-xl">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs font-bold text-[#0F172A] tracking-wide">
              Current Bill / Checkout
            </h3>
            <span className="text-[11px] font-mono text-[#475569]">
              · {cartTotal.itemCount} {cartTotal.itemCount === 1 ? 'item' : 'items'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="inline-flex items-center p-0.5 bg-white border border-[#E2E8F0] rounded-lg">
              <button
                type="button"
                onClick={() => applyPriceMode('retail')}
                className={`min-h-[36px] lg:min-h-0 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  priceMode === 'retail'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Retail Rate
              </button>
              <button
                type="button"
                onClick={() => applyPriceMode('wholesale')}
                className={`min-h-[36px] lg:min-h-0 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  priceMode === 'wholesale'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Wholesale Rate
              </button>
            </div>
            {isAutoWholesaleParty && priceMode === 'wholesale' && (
              <span className="hidden xl:inline text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                Auto: Dealer
              </span>
            )}
            <button
              type="button"
              onClick={openTradeInModal}
              className="min-h-[38px] lg:min-h-0 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Repeat className="w-3 h-3" />
              <span>Trade-In{tradeInItems.length > 0 ? ` (${tradeInItems.length})` : ''}</span>
            </button>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="min-h-[38px] lg:min-h-0 px-2 py-1 text-[11px] text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Single Smooth Scrollable Checkout Body (Party + Items + Totals + Payment Type + Split + Tendered + CTA) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col">
        {/* Unified Customer & Supplier Party Selector */}
        <div className="p-3.5 border-b border-[#E2E8F0] bg-white space-y-2.5 shrink-0">
          <div className="flex items-center gap-2">
            {/* Searchable Party Dropdown */}
            <div ref={partyDropdownRef} className="relative flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setIsPartyDropdownOpen((prev) => !prev)}
                className="w-full min-h-[44px] lg:min-h-0 bg-[#F8FAFC] hover:bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-left text-xs text-[#0F172A] flex items-center justify-between gap-2 focus:outline-none focus:border-indigo-500 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="font-semibold truncate">{getPartyTriggerLabel()}</span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#475569] shrink-0 transition-transform ${
                    isPartyDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isPartyDropdownOpen && (
                <div className="mt-1.5 w-full bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
                  {/* Search Filter */}
                  <div className="p-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                      <input
                        type="text"
                        autoFocus
                        value={partySearch}
                        onChange={(e) => setPartySearch(e.target.value)}
                        placeholder="Search Customer or [Supplier] by name or phone..."
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Unified Party List */}
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {/* Walk-in Default Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedParty({ type: 'walkin' });
                        applyPriceMode('retail');
                        setIsPartyDropdownOpen(false);
                        setPartySearch('');
                      }}
                      className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between transition-colors ${
                        selectedParty.type === 'walkin'
                          ? 'bg-indigo-50 text-indigo-700 font-semibold'
                          : 'text-[#0F172A] hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">Walk-in Customer (Cash Sale)</div>
                        <div className="text-[10px] text-[#475569]">
                          Quick counter cash/card checkout without party ledger
                        </div>
                      </div>
                      {selectedParty.type === 'walkin' && (
                        <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      )}
                    </button>

                    {/* Customers Group */}
                    {filteredCustomers.length > 0 && (
                      <div className="px-3 py-1 bg-[#F8FAFC] text-[10px] font-bold text-[#475569]">
                        Customer Ledgers ({filteredCustomers.length})
                      </div>
                    )}
                    {filteredCustomers.map((c) => {
                      const isSel = selectedParty.type === 'customer' && selectedParty.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedParty({ type: 'customer', id: c.id });
                            applyPriceMode(c.customerType === 'wholesale' ? 'wholesale' : 'retail');
                            setIsPartyDropdownOpen(false);
                            setPartySearch('');
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            isSel ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-slate-50 text-[#0F172A]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate flex items-center gap-1.5">
                              <span>{c.name}</span>
                              {c.customerType === 'wholesale' && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Dealer
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#475569] font-mono">
                              {c.phone || 'No Phone'}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono font-bold text-[11px] tabular-nums ${
                                c.currentBalance > 0
                                  ? 'text-emerald-600'
                                  : c.currentBalance < 0
                                  ? 'text-rose-600'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {shopSettings.currencySymbol}{Math.abs(c.currentBalance).toLocaleString()}
                            </div>
                            <div className="text-[9px] text-[#475569]">
                              {c.currentBalance > 0
                                ? 'You Will Get'
                                : c.currentBalance < 0
                                ? 'You Will Give'
                                : 'Settled'}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {/* Suppliers / Dual Parties Group */}
                    {filteredSuppliers.length > 0 && (
                      <div className="px-3 py-1 bg-[#F8FAFC] text-[10px] font-bold text-[#475569]">
                        Dual Parties &amp; Suppliers ({filteredSuppliers.length})
                      </div>
                    )}
                    {filteredSuppliers.map((s) => {
                      const isSel = selectedParty.type === 'supplier' && selectedParty.id === s.id;
                      const balMeta = getUnifiedBalanceMeta(s.pendingBalance);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSelectedParty({ type: 'supplier', id: s.id });
                            applyPriceMode('wholesale');
                            setIsPartyDropdownOpen(false);
                            setPartySearch('');
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            isSel ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-slate-50 text-[#0F172A]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate flex items-center gap-1.5">
                              <span>{s.name}</span>
                              {s.partyRole === 'dual' ? (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                                  [Dual Party · Buy &amp; Sell]
                                </span>
                              ) : (
                                <span className="text-[10px] font-mono font-bold text-indigo-600">
                                  [Supplier]
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#475569] font-mono">
                              {s.phone || s.contactPerson || 'Wholesale Dealer'}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono font-bold text-[11px] tabular-nums ${balMeta.textClass}`}
                            >
                              {shopSettings.currencySymbol}{Math.abs(s.pendingBalance).toLocaleString()}
                            </div>
                            <div className={`text-[9px] font-semibold ${balMeta.darkTextClass}`}>
                              {balMeta.label}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Add New Party Button */}
            <button
              type="button"
              onClick={() => setIsQuickAddPartyOpen((prev) => !prev)}
              className="min-h-[44px] md:min-h-0 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">+ Quick Add New Party</span>
              <span className="sm:hidden">+ Party</span>
            </button>
          </div>

          {/* Inline Quick Add Party Form (Tick Role + Opening Balance Direction) */}
          {isQuickAddPartyOpen && (
            <form
              onSubmit={handleQuickCreateParty}
              className="p-3 bg-[#F8FAFC] border border-indigo-200 rounded-xl space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-700">Quick Add New Party to Ledger</span>
                <button
                  type="button"
                  onClick={() => setIsQuickAddPartyOpen(false)}
                  className="p-1 text-[#475569] hover:text-[#0F172A] rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <PartyRoleSelector
                value={newPartyRole}
                onChange={setNewPartyRole}
                compact
              />

              {newPartyRole === 'customer' && (
                <label className="flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPartyCustomerType === 'wholesale'}
                    onChange={(e) =>
                      setNewPartyCustomerType(e.target.checked ? 'wholesale' : 'retail')
                    }
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-semibold text-[#0F172A]">
                    Wholesale / Dealer Customer (Auto-uses Wholesale Rate)
                  </span>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={newPartyName}
                  onChange={(e) => setNewPartyName(e.target.value)}
                  placeholder="Party Name *"
                  className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={newPartyPhone}
                  onChange={(e) => setNewPartyPhone(e.target.value)}
                  placeholder="Phone (0300-1234567)"
                  className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={newPartyAddress}
                  onChange={(e) => setNewPartyAddress(e.target.value)}
                  placeholder="Address (Opt.)"
                  className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
              </div>

              <OpeningBalanceDirectionInput
                amount={newPartyOpeningAmt}
                onAmountChange={setNewPartyOpeningAmt}
                direction={newPartyOpeningDir}
                onDirectionChange={setNewPartyOpeningDir}
                currencySymbol={shopSettings.currencySymbol}
              />

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsQuickAddPartyOpen(false)}
                  className="px-3 py-1.5 bg-white border border-[#E2E8F0] text-[#475569] rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg whitespace-nowrap"
                >
                  Save &amp; Select Party
                </button>
              </div>
            </form>
          )}

          {/* Walk-in optional Name/Phone OR Selected Party Phone & Khata Balance Strip */}
          {selectedParty.type === 'walkin' ? (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="relative">
                <User className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                <input
                  type="text"
                  value={walkinName}
                  onChange={(e) => setWalkinName(e.target.value)}
                  placeholder="Walk-in Name (Optional)"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
              <div className="relative">
                <Phone className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                <input
                  type="text"
                  value={walkinPhone}
                  onChange={(e) => setWalkinPhone(e.target.value)}
                  placeholder="Phone Number (Optional)"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>
          ) : activeCustomer ? (
            (() => {
              const cMeta = getUnifiedBalanceMeta(activeCustomer.currentBalance);
              return (
                <div className="px-3 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#475569]">
                    <Phone className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {activeCustomer.phone || 'No Phone'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Customer Ledger</span>
                  </div>
                  <div className={`font-mono font-bold tabular-nums ${cMeta.textClass}`}>
                    {cMeta.direction === 'settled'
                      ? 'Balance Settled (0)'
                      : `${cMeta.label}: ${shopSettings.currencySymbol}${Math.abs(
                          activeCustomer.currentBalance
                        ).toLocaleString()}`}
                  </div>
                </div>
              );
            })()
          ) : activeSupplier ? (
            (() => {
              const sMeta = getUnifiedBalanceMeta(activeSupplier.pendingBalance);
              return (
                <div className="px-3 py-2 bg-indigo-50/50 border border-indigo-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#475569]">
                    <Phone className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {activeSupplier.phone || 'No Phone'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-indigo-700">
                      {activeSupplier.partyRole === 'dual'
                        ? '[Dual Party · Buy & Sell] Unified Ledger'
                        : '[Supplier] Unified Ledger'}
                    </span>
                  </div>
                  <div className={`font-mono font-bold tabular-nums ${sMeta.textClass}`}>
                    {sMeta.direction === 'settled'
                      ? 'Net Balance: Settled (0)'
                      : `${sMeta.label}: ${shopSettings.currencySymbol}${Math.abs(
                          activeSupplier.pendingBalance
                        ).toLocaleString()}`}
                  </div>
                </div>
              );
            })()
          ) : null}

          {/* Compact Quick Customer History Card (Bills, Khata, Recent Items, Trade-Ins, Open Demands) */}
          <CustomerHistoryCard
            summary={customerHistorySummary}
            currencySymbol={shopSettings.currencySymbol}
            canViewKhata={hasPermission('viewKhata')}
            canViewSales={hasPermission('viewSales')}
            onQuickSelectParty={(party) => {
              setSelectedParty(party);
              if (party.type === 'supplier') {
                applyPriceMode('wholesale');
              } else {
                const c = customers.find((cust) => cust.id === party.id);
                applyPriceMode(c?.customerType === 'wholesale' ? 'wholesale' : 'retail');
              }
            }}
          />
        </div>

        {/* Spacious Added Cart Items List (never squeezed or clipped) */}
        <div className="p-3.5 sm:p-4 space-y-3 bg-white shrink-0">
          {cart.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center text-center p-6 text-[#475569]">
              <ShoppingCart className="w-12 h-12 mb-3 text-indigo-200" />
              <p className="text-sm font-semibold text-[#0F172A]">Current Bill is Empty</p>
              <p className="text-xs text-[#475569] mt-1 max-w-xs">
                Tap any phone or accessory in the catalog or scan an IMEI barcode to add items here.
              </p>
            </div>
          ) : (
            cart.map((item, index) => {
              const lineTotal = Math.max(0, item.unitPrice * item.quantity - (item.discount || 0));
              const idLines = getSaleItemIdentifierLines(item);
              const catMeta = item.productCategory
                ? PRODUCT_CATEGORY_META[item.productCategory]
                : null;
              const CatIcon =
                item.productCategory === 'ev_bike'
                  ? Zap
                  : item.productCategory === 'home_appliance'
                  ? Tv
                  : item.productCategory === 'accessory'
                  ? Headphones
                  : item.productCategory === 'mobile_phone'
                  ? Smartphone
                  : Tag;

              return (
                <div
                  key={item.id}
                  className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                          catMeta?.badgeClass || 'bg-indigo-50 text-indigo-600 border-indigo-200'
                        }`}
                      >
                        <CatIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-[#0F172A] leading-snug break-words">
                            {index + 1}. {item.title}
                          </span>
                          {catMeta && (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold border shrink-0 ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          )}
                          {item.bundleName && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                              Combo: {item.bundleName}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#475569] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          {item.subtitle && <span>{item.subtitle}</span>}
                          {idLines.map((idLine, i) => (
                            <React.Fragment key={i}>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-indigo-600 break-all">
                                {idLine.label}: {idLine.value}
                              </span>
                            </React.Fragment>
                          ))}
                          {item.warrantyMonths > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono inline-flex items-center gap-0.5 text-emerald-700 whitespace-nowrap">
                                <ShieldCheck className="w-3 h-3" />
                                {item.warrantyMonths}m warranty
                              </span>
                            </>
                          )}
                        </div>
                        {(() => {
                          const lastSold = findLastSoldPriceForItem({
                            invoices,
                            devices,
                            accessories,
                            partyType: selectedParty.type,
                            partyId: selectedParty.type !== 'walkin' ? selectedParty.id : undefined,
                            partyName:
                              selectedParty.type === 'customer'
                                ? activeCustomer?.name
                                : selectedParty.type === 'supplier'
                                  ? activeSupplier?.name
                                  : undefined,
                            itemType: item.type,
                            itemId: item.itemId,
                            itemTitle: item.title
                          });
                          const matched = lastSold.partyLast || lastSold.overallLast;
                          if (!matched) return null;
                          const differs = Math.abs(matched.price - item.unitPrice) > 0.01;
                          return (
                            <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] text-sky-900">
                              <History className="w-3 h-3 text-sky-600 shrink-0" />
                              <span>
                                {lastSold.partyLast
                                  ? `Last sold to party: `
                                  : `Store last sold: `}
                                <strong className="font-mono">
                                  {shopSettings.currencySymbol}
                                  {matched.price.toLocaleString()}
                                </strong>{' '}
                                ({matched.date}, {matched.quantity}x)
                              </span>
                              {differs && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCartItem(item.id, { unitPrice: matched.price })
                                  }
                                  className="px-1.5 py-0.2 bg-sky-600 hover:bg-sky-700 text-white rounded text-[9px] font-bold"
                                >
                                  Apply
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        <div className="font-mono font-extrabold text-sm text-[#0F172A] tabular-nums whitespace-nowrap">
                          {shopSettings.currencySymbol}
                          {lineTotal.toLocaleString('en-US', {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 2
                          })}
                        </div>
                        <div className="text-[10px] font-mono text-[#475569] tabular-nums whitespace-nowrap">
                          {item.quantity} × {shopSettings.currencySymbol}
                          {item.unitPrice.toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="min-w-[38px] min-h-[38px] md:min-w-0 md:min-h-0 flex items-center justify-center text-[#475569] hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors shrink-0"
                        title="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quantity, Unit Rate, Discount */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-2 items-center pt-2.5 border-t border-[#E2E8F0] text-xs">
                    <div className="sm:col-span-4 flex items-center justify-between sm:justify-start gap-2">
                      <span className="text-[11px] font-medium text-[#475569] sm:hidden">Qty:</span>
                      {item.type === 'accessory' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartItem(item.id, { quantity: item.quantity - 1 })}
                            className="w-9 h-9 md:w-7 md:h-7 flex items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-slate-100"
                          >
                            <Minus className="w-3.5 h-3.5 md:w-3 md:h-3" />
                          </button>
                          <span className="font-mono font-bold text-[#0F172A] tabular-nums px-1.5">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartItem(item.id, { quantity: item.quantity + 1 })}
                            className="w-9 h-9 md:w-7 md:h-7 flex items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-slate-100"
                          >
                            <Plus className="w-3.5 h-3.5 md:w-3 md:h-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-mono font-semibold text-[#475569] bg-white border border-[#E2E8F0] rounded-md px-2 py-1">
                          Qty: 1 Unit
                        </span>
                      )}
                    </div>

                    <div className="sm:col-span-4 flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#475569] shrink-0">Rate:</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateCartItem(item.id, {
                            unitPrice: Math.max(0, parseFloat(e.target.value) || 0)
                          })
                        }
                        className="w-full min-w-0 min-h-[38px] md:min-h-[32px] bg-white border border-[#E2E8F0] rounded-lg px-2 py-1 font-mono font-semibold text-right text-xs text-[#0F172A] tabular-nums focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="sm:col-span-4 flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#475569] shrink-0">Disc:</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.discount || ''}
                        onChange={(e) =>
                          updateCartItem(item.id, { discount: parseFloat(e.target.value) || 0 })
                        }
                        placeholder="0"
                        className="w-full min-w-0 min-h-[38px] md:min-h-[32px] bg-white border border-[#E2E8F0] rounded-lg px-2 py-1 font-mono font-semibold text-right text-xs text-amber-700 tabular-nums focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Open Bottom Totals, Single Payment Type Dropdown & Checkout Action */}
        <div className="mt-auto p-3.5 sm:p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3.5 shrink-0 pb-6 pb-safe">
          {todayPeriodLock && (
            <div className="px-3 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Period {formatPeriodMonthLabel(todayPeriodLock.month)} is locked. Unlock it in Settings -&gt; Fiscal Period Lock to complete sales.
              </span>
            </div>
          )}
          {checkoutError && !todayPeriodLock && (
            <div className="px-3 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{checkoutError}</span>
            </div>
          )}

          {/* Trade-In Summary Strip */}
          {tradeInItems.length > 0 && (
            <div className="p-2.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                <span className="flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5" />
                  Trade-In / Exchange Credit ({tradeInItems.length} item{tradeInItems.length > 1 ? 's' : ''})
                </span>
                <span className="font-mono tabular-nums">
                  -{shopSettings.currencySymbol}
                  {tradeInTotal.toLocaleString()}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tradeInItems.map((ti, idx) => {
                  const photoCount = countSellerVerificationPhotos(ti.sellerVerification);
                  return (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-amber-200 rounded-lg text-[10px] text-amber-900"
                    >
                      <span>
                        {ti.brand} {ti.modelName} [{ti.imei1}] (-{shopSettings.currencySymbol}
                        {ti.tradeInValue.toLocaleString()})
                      </span>
                      {ti.sellerVerification?.affidavitConfirmed && (
                        <span className="px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          Affidavit ✓
                        </span>
                      )}
                      {photoCount > 0 && (
                        <span className="px-1 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                          {photoCount} Photo{photoCount > 1 ? 's' : ''}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setTradeInItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 hover:text-rose-800"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clean Spacious Totals Breakdown */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 sm:p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[#475569]">
              <span>Subtotal</span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {shopSettings.currencySymbol}
                {cartTotal.subtotal.toLocaleString()}
              </span>
            </div>

            {cartTotal.discountTotal > 0 && (
              <div className="flex items-center justify-between text-amber-700">
                <span>Discount / Adj</span>
                <span className="font-mono font-semibold tabular-nums">
                  -{shopSettings.currencySymbol}
                  {cartTotal.discountTotal.toLocaleString()}
                </span>
              </div>
            )}

            {cartTotal.taxAmount > 0 && (
              <div className="flex items-center justify-between text-[#475569]">
                <span>Tax ({shopSettings.taxRatePercent}%)</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {shopSettings.currencySymbol}
                  {cartTotal.taxAmount.toLocaleString()}
                </span>
              </div>
            )}

            {tradeInTotal > 0 && (
              <>
                <div className="flex items-center justify-between text-[#475569]">
                  <span>Bill Total</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {shopSettings.currencySymbol}
                    {cartTotal.grandTotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-amber-700">
                  <span>Trade-In Credit</span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{shopSettings.currencySymbol}
                    {tradeInTotal.toLocaleString()}
                  </span>
                </div>
              </>
            )}

            <div className="pt-2 mt-1 border-t border-[#E2E8F0] flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A]">
                {tradeInTotal > 0 ? 'Net Payable' : 'Grand Total'}
              </span>
              <span className="font-mono font-extrabold text-indigo-600 text-xl sm:text-lg tabular-nums">
                {shopSettings.currencySymbol}
                {netPayableAfterTradeIn.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Single Payment Type Dropdown + Dynamic Split / Credit Controls */}
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="pos-payment-type"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-1"
              >
                Payment Type
              </label>
              <select
                id="pos-payment-type"
                value={paymentSelection}
                onChange={(e) =>
                  handlePaymentSelectionChange(e.target.value as PosPaymentSelection)
                }
                className="w-full min-h-[46px] lg:min-h-[38px] bg-white border border-[#E2E8F0] rounded-xl px-3 py-2 text-sm lg:text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-indigo-500 shadow-xs"
              >
                <option value="cash">Cash</option>
                {availableBankNames.map((bankName) => (
                  <option key={bankName} value={`bank:${bankName}`}>
                    {bankName}
                  </option>
                ))}
                <option value="split">Split Payment (Cash + Bank)</option>
                <option value="credit">Credit / Ledger</option>
              </select>
            </div>

            {/* Dynamic Split Payment (Cash + Bank) Fields */}
            {isSplitPayment && (
              <div className="p-3 bg-white border border-indigo-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-indigo-700">
                    Split Payment Breakdown
                  </span>
                  <span className="font-mono text-[#475569] tabular-nums">
                    Target: {shopSettings.currencySymbol}
                    {netPayableAfterTradeIn.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="pos-split-cash"
                        className="text-[11px] font-semibold text-[#475569]"
                      >
                        Cash Amount
                      </label>
                      {splitRemainingToCover > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitCashInput(
                              +(splitCashNum + splitRemainingToCover).toFixed(2) + ''
                            )
                          }
                          className="text-[10px] font-semibold text-indigo-600 hover:underline"
                        >
                          +Rest
                        </button>
                      )}
                    </div>
                    <input
                      id="pos-split-cash"
                      type="number"
                      step="any"
                      min="0"
                      value={splitCashInput}
                      onChange={(e) => setSplitCashInput(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[44px] lg:min-h-[36px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 font-mono font-bold text-sm lg:text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pos-split-bank-account"
                      className="block text-[11px] font-semibold text-[#475569] mb-1"
                    >
                      Bank Account
                    </label>
                    <select
                      id="pos-split-bank-account"
                      value={splitBankAccount || availableBankNames[0]}
                      onChange={(e) => setSplitBankAccount(e.target.value)}
                      className="w-full min-h-[44px] lg:min-h-[36px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-sm lg:text-xs font-semibold text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    >
                      {availableBankNames.map((bankName) => (
                        <option key={bankName} value={bankName}>
                          {bankName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="pos-split-bank-amount"
                        className="text-[11px] font-semibold text-[#475569]"
                      >
                        Bank Amount
                      </label>
                      {splitRemainingToCover > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitBankInput(
                              +(splitBankNum + splitRemainingToCover).toFixed(2) + ''
                            )
                          }
                          className="text-[10px] font-semibold text-indigo-600 hover:underline"
                        >
                          +Rest
                        </button>
                      )}
                    </div>
                    <input
                      id="pos-split-bank-amount"
                      type="number"
                      step="any"
                      min="0"
                      value={splitBankInput}
                      onChange={(e) => setSplitBankInput(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[44px] lg:min-h-[36px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 font-mono font-bold text-sm lg:text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 tabular-nums"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#475569]">
                    Cash ({shopSettings.currencySymbol}
                    {splitCashNum.toLocaleString()}) + {splitBankAccount || availableBankNames[0]} (
                    {shopSettings.currencySymbol}
                    {splitBankNum.toLocaleString()})
                  </span>
                  {splitRemainingToCover > 0 ? (
                    <span className="font-mono font-bold text-amber-700 tabular-nums">
                      {selectedParty.type === 'walkin'
                        ? `Short by ${shopSettings.currencySymbol}${splitRemainingToCover.toLocaleString()}`
                        : `Balance to Ledger: ${shopSettings.currencySymbol}${splitRemainingToCover.toLocaleString()}`}
                    </span>
                  ) : splitChangeDue > 0 ? (
                    <span className="font-mono font-bold text-emerald-600 tabular-nums">
                      Change Due: {shopSettings.currencySymbol}
                      {splitChangeDue.toLocaleString()}
                    </span>
                  ) : (
                    <span className="font-semibold text-emerald-700">
                      Exact Total Matched
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Credit / Ledger Warning if Walk-in Customer is Active */}
            {isCreditPayment && selectedParty.type === 'walkin' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <div className="font-medium">
                  Select a saved Customer or Supplier to post this bill to Credit / Ledger.
                </div>
                <button
                  type="button"
                  onClick={() => setIsPartyDropdownOpen(true)}
                  className="min-h-[36px] px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg text-xs whitespace-nowrap"
                >
                  Choose Party
                </button>
              </div>
            )}

            {/* Received / Tendered Amount Row */}
            {isSplitPayment ? (
              <div className="flex items-center justify-between gap-3 bg-white border border-[#E2E8F0] rounded-xl px-3 py-2.5 min-h-[46px] lg:min-h-[38px]">
                <span className="text-xs font-semibold text-[#475569]">
                  Total Received (Cash + Bank)
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                    {shopSettings.currencySymbol}
                    {splitTotalReceived.toLocaleString()}
                  </span>
                  {changeDue > 0 && (
                    <span className="text-[11px] font-mono font-bold text-emerald-600 tabular-nums">
                      (Chg: {shopSettings.currencySymbol}
                      {changeDue.toLocaleString()})
                    </span>
                  )}
                </div>
              </div>
            ) : isCreditPayment ? (
              <div className="flex items-center justify-between gap-3 bg-white border border-[#E2E8F0] rounded-xl px-3 py-2.5 min-h-[46px] lg:min-h-[38px]">
                <span className="text-xs font-semibold text-[#475569]">
                  Received / Tendered Amount
                </span>
                <span className="font-mono font-bold text-xs text-rose-700 tabular-nums">
                  {shopSettings.currencySymbol}0 · Full Credit to Ledger
                </span>
              </div>
            ) : selectedParty.type !== 'walkin' ? (
              <div className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-xl px-3 py-2 min-h-[46px] lg:min-h-[38px]">
                <label
                  htmlFor="pos-received-party"
                  className="text-xs font-semibold text-[#475569] whitespace-nowrap"
                >
                  Received ({selectedSingleBankName || 'Cash'}):
                </label>
                <input
                  id="pos-received-party"
                  type="number"
                  step="any"
                  min="0"
                  max={netPayableAfterTradeIn}
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  className="w-full min-w-0 font-mono font-bold text-sm lg:text-xs text-right text-[#0F172A] focus:outline-none tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setPaidAmountInput(netPayableAfterTradeIn.toString())}
                  className="min-h-[34px] lg:min-h-0 px-2 text-xs lg:text-[11px] font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                >
                  Full
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaidAmountInput('0');
                  }}
                  className="min-h-[34px] lg:min-h-0 px-2 text-xs lg:text-[11px] font-semibold text-rose-600 hover:underline whitespace-nowrap"
                >
                  Credit
                </button>
              </div>
            ) : paymentSelection === 'cash' ? (
              <div className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-xl px-3 py-2 min-h-[46px] lg:min-h-[38px]">
                <label
                  htmlFor="pos-tendered-cash"
                  className="text-xs font-semibold text-[#475569] whitespace-nowrap"
                >
                  Received / Tendered Amount:
                </label>
                <input
                  id="pos-tendered-cash"
                  type="number"
                  step="any"
                  min="0"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={netPayableAfterTradeIn.toFixed(0)}
                  className="w-full min-w-0 font-mono font-bold text-sm lg:text-xs text-right text-[#0F172A] focus:outline-none tabular-nums"
                />
                {tenderedNum > 0 && changeDue > 0 && (
                  <span className="text-xs lg:text-[11px] font-mono font-bold text-emerald-600 whitespace-nowrap tabular-nums">
                    Chg: {shopSettings.currencySymbol}
                    {changeDue.toLocaleString()}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 bg-white border border-[#E2E8F0] rounded-xl px-3 py-2.5 min-h-[46px] lg:min-h-[38px]">
                <span className="text-xs font-semibold text-[#475569] truncate">
                  Received ({selectedSingleBankName})
                </span>
                <span className="font-mono font-bold text-sm lg:text-xs text-[#0F172A] tabular-nums shrink-0">
                  {shopSettings.currencySymbol}
                  {netPayableAfterTradeIn.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* Live Credit / Netting Indicator + Promise/Due Date for Saved Parties */}
          {selectedParty.type !== 'walkin' && cart.length > 0 && creditDue > 0 && (
            <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-amber-800">
                  {selectedParty.type === 'supplier'
                    ? 'Credit Sale (Netted to Ledger):'
                    : 'Credit Added to Ledger:'}
                </span>
                <span className="font-mono font-bold text-amber-900 tabular-nums">
                  {shopSettings.currencySymbol}{creditDue.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                <span className="text-amber-800 font-medium">Due Date:</span>
                <input
                  type="date"
                  value={creditDueDate}
                  onChange={(e) => setCreditDueDate(e.target.value)}
                  className="bg-white border border-amber-300 rounded-lg px-2 py-1 font-mono text-xs text-[#0F172A]"
                />
              </div>
            </div>
          )}

          {/* Complete Sale CTA */}
          <button
            type="button"
            disabled={cart.length === 0 || Boolean(todayPeriodLock)}
            onClick={handleCompleteSale}
            className="w-full min-h-[50px] py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs sm:text-sm uppercase tracking-wider rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span>
              {cart.length === 0
                ? 'Add Items to Complete Sale'
                : creditDue > 0 && selectedParty.type !== 'walkin'
                ? `Complete Sale (${shopSettings.currencySymbol}${creditDue.toLocaleString()} to Ledger) & Print`
                : 'Complete Sale & Print Invoice'}
            </span>
          </button>
        </div>
        </div>
      </div>
        </div>
      </div>

      {/* Bundle Manager Modal */}
      <BundleManagerModal
        isOpen={isBundleManagerOpen}
        onClose={() => setIsBundleManagerOpen(false)}
      />

      {/* Combo Unit IMEI Picker Modal */}
      {pendingCombo && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC] shrink-0">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Select IMEI / Serial for "{pendingCombo.name}"
              </h3>
              <button
                type="button"
                onClick={() => setPendingCombo(null)}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1 text-[#475569] hover:text-[#0F172A] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1">
              {pendingCombo.items.map((tpl, idx) => {
                if (tpl.itemType !== 'device_model') {
                  return (
                    <div
                      key={idx}
                      className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex justify-between"
                    >
                      <span className="font-medium text-[#0F172A]">
                        {tpl.quantity}x {tpl.brand} {tpl.modelName}
                      </span>
                      <span className="font-mono text-indigo-700">
                        {shopSettings.currencySymbol}{tpl.allocatedPrice.toLocaleString()}
                      </span>
                    </div>
                  );
                }
                const matchingUnits = inStockDevices.filter(
                  (d) =>
                    !cart.some((ci) => ci.itemId === d.id) &&
                    ((tpl.modelId && d.productModelId === tpl.modelId) ||
                      (d.brand.toLowerCase() === tpl.brand.toLowerCase() &&
                        d.modelName.toLowerCase() === tpl.modelName.toLowerCase()))
                );
                return (
                  <div key={idx} className="space-y-1">
                    <label className="block font-semibold text-[#0F172A]">
                      Select In-Stock Unit for {tpl.brand} {tpl.modelName}
                    </label>
                    <select
                      value={comboUnitSelections[idx] || ''}
                      onChange={(e) =>
                        setComboUnitSelections((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-xs"
                    >
                      {matchingUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.chassisNumber || u.imei1 || u.serialNumber} · {u.color} ({u.variant})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setPendingCombo(null)}
                  className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg font-semibold text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitComboToCart(pendingCombo, comboUnitSelections);
                    setPendingCombo(null);
                  }}
                  className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold"
                >
                  Add Combo to Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Trade-In / Exchange Modal (Auto-adds to Used Phones Stock + Seller Verification & Affidavit) */}
      {isTradeInModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] pb-safe">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC] shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-amber-600" />
                  <span>Add Customer Trade-In / Used Phone Exchange</span>
                </h3>
                <p className="text-[11px] text-[#475569] mt-0.5">
                  Automatically adds unit to Used Phones inventory &amp; saves Seller Verification + Affidavit
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTradeInModalOpen(false)}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1 text-[#475569] hover:text-[#0F172A] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddTradeInSubmit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Device Specifications */}
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  1. Traded-In Device Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Category</label>
                    <select
                      value={tiCategory}
                      onChange={(e) => setTiCategory(e.target.value as ProductCategory)}
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    >
                      <option value="mobile_phone">Mobile Phone (Used Stock)</option>
                      <option value="home_appliance">Home Appliance</option>
                      <option value="ev_bike">EV Bike</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Brand *</label>
                    <input
                      type="text"
                      required
                      value={tiBrand}
                      onChange={(e) => setTiBrand(e.target.value)}
                      placeholder="e.g. Apple / Samsung / Oppo"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Model Name *</label>
                    <input
                      type="text"
                      required
                      value={tiModel}
                      onChange={(e) => setTiModel(e.target.value)}
                      placeholder="e.g. iPhone 13 Pro"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Storage / Variant</label>
                    <input
                      type="text"
                      value={tiVariant}
                      onChange={(e) => setTiVariant(e.target.value)}
                      placeholder="e.g. 256GB / PTA"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Color / Finish</label>
                    <input
                      type="text"
                      value={tiColor}
                      onChange={(e) => setTiColor(e.target.value)}
                      placeholder="e.g. Sierra Blue"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#475569] mb-1 font-medium">
                    IMEI / Serial / Chassis # *
                  </label>
                  <input
                    type="text"
                    required
                    value={tiImei}
                    onChange={(e) => {
                      setTiImei(e.target.value);
                      setTiDuplicateConfirmed(false);
                      if (tiError) setTiError(null);
                    }}
                    placeholder="Scan or enter old unit IMEI / Serial..."
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono"
                  />

                  {tiImeiHistoryMatch.hasMatch && (
                    <div
                      className={`mt-2 p-3 rounded-xl border space-y-2 text-[11px] ${
                        tiImeiHistoryMatch.hasInStockDevice || tiImeiHistoryMatch.inCurrentDraft
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              tiImeiHistoryMatch.hasInStockDevice || tiImeiHistoryMatch.inCurrentDraft
                                ? 'text-rose-600'
                                : 'text-amber-700'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-bold">
                              {tiImeiHistoryMatch.primaryStatusLabel} · {tiImeiHistoryMatch.headline}
                            </div>
                            {tiImeiHistoryMatch.detailLine && (
                              <div className="text-[10px] opacity-90 mt-0.5">
                                {tiImeiHistoryMatch.detailLine}
                              </div>
                            )}
                          </div>
                        </div>
                        {!tiImeiHistoryMatch.inCurrentDraft && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviousImeiPreview({
                                match: tiImeiHistoryMatch,
                                code: tiImei.trim()
                              })
                            }
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#E2E8F0] text-[#0F172A] font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-indigo-600" />
                            <span>View Previous Record</span>
                          </button>
                        )}
                      </div>

                      {!tiImeiHistoryMatch.hasInStockDevice &&
                        !tiImeiHistoryMatch.inCurrentDraft && (
                          <label className="flex items-start gap-2 pt-1.5 border-t border-amber-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tiDuplicateConfirmed}
                              onChange={(e) => {
                                setTiDuplicateConfirmed(e.target.checked);
                                if (e.target.checked && tiError) setTiError(null);
                              }}
                              className="w-4 h-4 rounded border-amber-400 text-amber-600 mt-0.5"
                            />
                            <span className="font-semibold text-amber-950">
                              Verified previous record — confirm customer buyback / repeat trade-in
                            </span>
                          </label>
                        )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Condition Grade</label>
                    <input
                      type="text"
                      value={tiCondition}
                      onChange={(e) => setTiCondition(e.target.value)}
                      placeholder="Mint / 9.5/10 / Good / Fair"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Battery Health</label>
                    <input
                      type="text"
                      value={tiBattery}
                      onChange={(e) => setTiBattery(e.target.value)}
                      placeholder="e.g. 88%"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 py-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tiBox}
                      onChange={(e) => setTiBox(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Original Box Included</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tiCharger}
                      onChange={(e) => setTiCharger(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Charger Included</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">
                      Agreed Trade-In Value / Cost ({shopSettings.currencySymbol}) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={tiValue}
                      onChange={(e) => setTiValue(e.target.value)}
                      placeholder="e.g. 45000"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono font-bold text-amber-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">
                      Target Resale Price ({shopSettings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={tiResale}
                      onChange={(e) => setTiResale(e.target.value)}
                      placeholder="Auto (+15% if blank)"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#475569] mb-1 font-medium">
                    Inspection &amp; Condition Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={tiNotes}
                    onChange={(e) => setTiNotes(e.target.value)}
                    placeholder="e.g. TrueTone OK, FaceID working, minor frame scratch..."
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              {/* Seller Verification & Affidavit Section */}
              <div className="p-3.5 bg-indigo-50/40 border border-indigo-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>2. Seller Verification &amp; Ownership Affidavit</span>
                  </div>
                  <span className="text-[10px] text-indigo-700 font-medium">
                    Linked to Used Stock History
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Seller Full Name</label>
                    <input
                      type="text"
                      value={tiSellerName}
                      onChange={(e) => setTiSellerName(e.target.value)}
                      placeholder="Seller / Customer Name"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Seller CNIC #</label>
                    <input
                      type="text"
                      value={tiSellerCnic}
                      onChange={(e) => setTiSellerCnic(e.target.value)}
                      placeholder="e.g. 35202-1234567-1"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] mb-1 font-medium">Seller Phone</label>
                    <input
                      type="text"
                      value={tiSellerPhone}
                      onChange={(e) => setTiSellerPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                {/* CNIC Front / CNIC Back / Customer Photo Uploads */}
                <div>
                  <div className="text-[11px] font-semibold text-[#475569] mb-1.5">
                    Verification Photos (Auto-compressed for live sync &amp; printing)
                  </div>
                  {tiPhotoError && (
                    <div className="mb-2 px-2.5 py-1.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-700">
                      {tiPhotoError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          slot: 'cnic_front' as const,
                          label: 'CNIC Front Photo',
                          value: tiCnicFrontPhoto,
                          clear: () => setTiCnicFrontPhoto('')
                        },
                        {
                          slot: 'cnic_back' as const,
                          label: 'CNIC Back Photo',
                          value: tiCnicBackPhoto,
                          clear: () => setTiCnicBackPhoto('')
                        },
                        {
                          slot: 'customer' as const,
                          label: 'Customer / Seller Photo',
                          value: tiCustomerPhoto,
                          clear: () => setTiCustomerPhoto('')
                        }
                      ] as const
                    ).map((photoSlot) => (
                      <div
                        key={photoSlot.slot}
                        className="p-2.5 bg-white border border-[#E2E8F0] rounded-xl flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#0F172A]">
                          <span>{photoSlot.label}</span>
                          {photoSlot.value && (
                            <span className="text-[10px] font-mono text-emerald-700">
                              {formatApproxPhotoKb(photoSlot.value)}
                            </span>
                          )}
                        </div>
                        {photoSlot.value ? (
                          <div className="space-y-1.5">
                            <img
                              src={photoSlot.value}
                              alt={photoSlot.label}
                              className="w-full h-24 object-cover rounded-lg border border-[#E2E8F0] bg-slate-100"
                            />
                            <div className="flex items-center gap-1.5">
                              <label className="flex-1 text-center py-1 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] rounded-md text-[10px] font-semibold text-[#0F172A] cursor-pointer">
                                Retake / Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  onChange={(e) => handleTradeInPhotoSelect(photoSlot.slot, e)}
                                  className="hidden"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={photoSlot.clear}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md text-[10px] font-semibold"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label className="h-24 border border-dashed border-indigo-300 hover:border-indigo-500 rounded-lg bg-[#F8FAFC] hover:bg-indigo-50/40 flex flex-col items-center justify-center gap-1 cursor-pointer text-center p-2 transition-colors">
                            {tiPhotoLoading === photoSlot.slot ? (
                              <span className="text-[10px] font-semibold text-indigo-600">
                                Compressing photo...
                              </span>
                            ) : (
                              <>
                                <div className="flex items-center gap-1 text-indigo-600">
                                  <Camera className="w-4 h-4" />
                                  <Upload className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[10px] font-semibold text-[#475569]">
                                  Capture / Upload
                                </span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => handleTradeInPhotoSelect(photoSlot.slot, e)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Affidavit Text + Signed Name + Confirmation */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-[#0F172A]">
                      Seller Ownership &amp; Non-Stolen Affidavit
                    </label>
                    {tiAffidavitEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setTiAffidavitEdited(false);
                          setTiAffidavitText('');
                        }}
                        className="text-[10px] font-semibold text-indigo-600 hover:underline"
                      >
                        Reset Default Text
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={tiAffidavitEdited ? tiAffidavitText : generatedTradeInAffidavit}
                    onChange={(e) => {
                      setTiAffidavitEdited(true);
                      setTiAffidavitText(e.target.value);
                    }}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[11px] text-[#0F172A] leading-relaxed focus:outline-none focus:border-indigo-500"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <div>
                      <label className="block text-[#475569] mb-1 font-medium">
                        Signed By (Seller Signature Name)
                      </label>
                      <input
                        type="text"
                        value={tiAffidavitSignedName}
                        onChange={(e) => setTiAffidavitSignedName(e.target.value)}
                        placeholder={tiSellerName || 'Typed seller signature'}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-semibold"
                      />
                    </div>
                    <label className="flex items-start gap-2 p-2.5 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer sm:mt-5">
                      <input
                        type="checkbox"
                        checked={tiAffidavitConfirmed}
                        onChange={(e) => setTiAffidavitConfirmed(e.target.checked)}
                        className="rounded border-slate-300 mt-0.5"
                      />
                      <span className="text-[11px] font-semibold text-[#0F172A]">
                        Affidavit signed &amp; seller identity verified
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {tiError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{tiError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsWhatsAppAffidavitOpen(true)}
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Affidavit</span>
                </button>
                <div className="flex flex-col-reverse sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTradeInModalOpen(false)}
                    className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg font-semibold text-[#475569]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      tiImeiHistoryMatch.hasInStockDevice || tiImeiHistoryMatch.inCurrentDraft
                    }
                    className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-lg font-bold"
                  >
                    Apply Trade-In Deduction
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <QuickDemandModal
        isOpen={isQuickDemandOpen}
        onClose={() => setIsQuickDemandOpen(false)}
        initialRequestedItem={searchQuery.trim()}
        initialBrand={brandFilter !== 'All' ? brandFilter : ''}
        initialCategory={
          catalogTab === 'used_phones'
            ? 'used_phone'
            : catalogTab === 'accessories'
            ? 'accessory'
            : catalogTab === 'appliances'
            ? 'home_appliance'
            : catalogTab === 'ev_bikes'
            ? 'ev_bike'
            : 'mobile_phone'
        }
      />

      <PreviousImeiRecordModal
        isOpen={Boolean(previousImeiPreview)}
        onClose={() => setPreviousImeiPreview(null)}
        match={previousImeiPreview?.match || null}
        queriedCode={previousImeiPreview?.code}
      />

      <WhatsAppShareModal
        isOpen={isWhatsAppAffidavitOpen}
        onClose={() => setIsWhatsAppAffidavitOpen(false)}
        title="WhatsApp Trade-In Affidavit Preview"
        subtitle={`Seller: ${tiSellerName.trim() || 'Not Entered'} · ${tiBrand} ${tiModel}`}
        initialPhone={tiSellerPhone.trim()}
        initialMessage={buildTradeInAffidavitWhatsAppMessage(
          {
            mode: 'trade_in',
            date: new Date().toISOString().split('T')[0],
            sellerName: tiSellerName.trim() || 'Not Entered',
            sellerPhone: tiSellerPhone.trim(),
            sellerCnic: tiSellerCnic.trim(),
            brand: tiBrand,
            modelName: tiModel,
            variant: tiVariant,
            color: tiColor,
            condition: tiCondition,
            imei1: tiImei.trim(),
            agreedValue: parseFloat(tiValue) || 0,
            affidavitText: tiAffidavitEdited ? tiAffidavitText : generatedTradeInAffidavit,
            affidavitConfirmed: tiAffidavitConfirmed,
            affidavitSignedName: tiAffidavitSignedName.trim() || tiSellerName.trim(),
            notes: tiNotes.trim()
          },
          shopSettings
        )}
        shopSettings={shopSettings}
      />
    </div>
  );
};
