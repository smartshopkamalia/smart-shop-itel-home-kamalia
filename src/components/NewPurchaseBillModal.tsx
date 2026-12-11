import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  ShoppingBag,
  Plus,
  Trash2,
  Barcode,
  UserPlus,
  Wallet,
  Building2,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Headphones,
  Layers,
  BadgePercent,
  Bike,
  Tv,
  Camera,
  Upload,
  FileCheck2,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Eye,
  MessageCircle
} from 'lucide-react';
import { PreviousImeiRecordModal } from './PreviousImeiRecordModal';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import { buildTradeInAffidavitWhatsAppMessage } from '../utils/whatsappMessageHelpers';
import {
  findImeiHistoryMatches,
  ImeiHistoryMatchResult
} from '../utils/imeiAndCustomerHistoryHelpers';
import { useInventory } from '../context/InventoryContext';
import {
  AccessoryCategory,
  DeviceCondition,
  PartyRole,
  ProductCategory,
  ProductModel,
  PurchaseBill,
  PurchaseBillItem,
  PurchaseImeiEntry,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseStockType,
  SellerVerificationRecord,
  UnitTrackedCategory
} from '../types/inventory';
import { BrandSearchSelect } from './BrandSearchSelect';
import { getUnifiedBalanceMeta } from '../utils/partyLedgerHelpers';
import {
  OpeningBalanceDirectionInput,
  PartyRoleSelector,
  toSignedOpeningBalance
} from './PartyRoleAndOpeningFields';
import {
  ACCESSORY_ONLY_CATEGORIES,
  HOME_APPLIANCE_BATCH_CATEGORIES,
  PRODUCT_CATEGORY_META,
  resolveAccessoryCategory,
  resolveModelCategory
} from '../utils/categoryHelpers';
import { formatPeriodMonthLabel } from '../utils/businessHelpers';
import {
  buildDefaultUsedPurchaseAffidavitText,
  compressVerificationPhoto,
  formatApproxPhotoKb
} from '../utils/sellerVerificationHelpers';

interface NewPurchaseBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBillSaved?: (bill: PurchaseBill) => void;
  defaultStockType?: PurchaseStockType;
  preselectedModelId?: string | null;
  sourcePurchaseOrder?: PurchaseOrder | null;
}

const ACCESSORY_CATEGORIES: AccessoryCategory[] = ACCESSORY_ONLY_CATEGORIES;

const DEFAULT_BANK_OPTIONS = [
  'EasyPaisa',
  'JazzCash',
  'Meezan Bank',
  'Habib Bank (HBL)',
  'Bank Alfalah',
  'UBL',
  'MCB Bank',
  'Bank Transfer'
];

export const NewPurchaseBillModal: React.FC<NewPurchaseBillModalProps> = ({
  isOpen,
  onClose,
  onBillSaved,
  defaultStockType = 'new',
  preselectedModelId = null,
  sourcePurchaseOrder = null
}) => {
  const {
    suppliers,
    addSupplier,
    addCustomer,
    productModels,
    addProductModel,
    customBrands,
    devices,
    accessories,
    invoices,
    bankAccounts,
    purchaseBills,
    saleReturns,
    addPurchaseBill,
    getLockedPeriodForDate,
    shopSettings
  } = useInventory();

  // Header fields
  const [supplierId, setSupplierId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [stockType, setStockType] = useState<PurchaseStockType>(defaultStockType);
  const [sellerCnic, setSellerCnic] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [billNotes, setBillNotes] = useState('');

  // Dedicated Used / Second-Hand Seller Verification & Affidavit state (isolated from Suppliers list)
  const [usedSellerName, setUsedSellerName] = useState('');
  const [usedSellerPhone, setUsedSellerPhone] = useState('');
  const [usedSellerCnic, setUsedSellerCnic] = useState('');
  const [usedCnicFrontPhoto, setUsedCnicFrontPhoto] = useState('');
  const [usedCnicBackPhoto, setUsedCnicBackPhoto] = useState('');
  const [usedSellerPhoto, setUsedSellerPhoto] = useState('');
  const [usedPhotoLoading, setUsedPhotoLoading] = useState<
    'cnic_front' | 'cnic_back' | 'customer' | null
  >(null);
  const [usedPhotoError, setUsedPhotoError] = useState<string | null>(null);
  const [usedAffidavitText, setUsedAffidavitText] = useState('');
  const [usedAffidavitEdited, setUsedAffidavitEdited] = useState(false);
  const [usedAffidavitSignedName, setUsedAffidavitSignedName] = useState('');
  const [usedAffidavitConfirmed, setUsedAffidavitConfirmed] = useState(false);
  const [isAffidavitPreviewOpen, setIsAffidavitPreviewOpen] = useState(false);
  const [isWhatsAppAffidavitOpen, setIsWhatsAppAffidavitOpen] = useState(false);
  const [repeatImeiConfirmed, setRepeatImeiConfirmed] = useState(false);
  const [previousImeiPreview, setPreviousImeiPreview] = useState<{
    match: ImeiHistoryMatchResult;
    code: string;
  } | null>(null);

  // Quick-add Supplier / Seller inline state
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [newSupRole, setNewSupRole] = useState<PartyRole>('supplier');
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupCnic, setNewSupCnic] = useState('');
  const [newSupAddress, setNewSupAddress] = useState('');
  const [newSupOpeningAmt, setNewSupOpeningAmt] = useState('0');
  const [newSupOpeningDir, setNewSupOpeningDir] = useState<'get' | 'give'>('give');
  const [quickAddNote, setQuickAddNote] = useState<string | null>(null);

  // Quick-add Product Model inline state
  const [isQuickAddModelOpen, setIsQuickAddModelOpen] = useState(false);
  const [quickBrand, setQuickBrand] = useState(customBrands[0] || 'Apple');
  const [quickModelName, setQuickModelName] = useState('');
  const [quickVariant, setQuickVariant] = useState('8GB/256GB');
  const [quickColor, setQuickColor] = useState('');
  const [quickDefaultCost, setQuickDefaultCost] = useState('');
  const [quickDefaultWholesale, setQuickDefaultWholesale] = useState('');
  const [quickDefaultRetail, setQuickDefaultRetail] = useState('');

  // Item entry builder state (4-Category Multi-Store)
  const [productCategory, setProductCategory] = useState<ProductCategory>('mobile_phone');
  const [applianceTrackingMode, setApplianceTrackingMode] = useState<'serialized' | 'batch'>('serialized');
  const itemType: 'device' | 'accessory' =
    productCategory === 'accessory' ||
    (productCategory === 'home_appliance' && applianceTrackingMode === 'batch')
      ? 'accessory'
      : 'device';

  const [selectedModelId, setSelectedModelId] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [brand, setBrand] = useState(customBrands[0] || 'Apple');
  const [modelName, setModelName] = useState('');
  const [variant, setVariant] = useState('');
  const [color, setColor] = useState('');

  // Used Phone & Warranty optional fields
  const [usedCondition, setUsedCondition] = useState<DeviceCondition>('Pre-Owned');
  const [batteryHealth, setBatteryHealth] = useState('');
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [boxIncluded, setBoxIncluded] = useState(true);
  const [chargerIncluded, setChargerIncluded] = useState(false);

  // Unit Identifier scanner state (IMEI 1/2, EV Chassis/Motor, Appliance Serial #)
  const [imei1Input, setImei1Input] = useState('');
  const [imei2Input, setImei2Input] = useState('');
  const [chassisInput, setChassisInput] = useState('');
  const [motorInput, setMotorInput] = useState('');
  const [serialInput, setSerialInput] = useState('');
  const [bulkImeiText, setBulkImeiText] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [scannedUnits, setScannedUnits] = useState<PurchaseImeiEntry[]>([]);
  const [imeiError, setImeiError] = useState<string | null>(null);
  const imei1Ref = useRef<HTMLInputElement>(null);

  // Accessory / Batch Appliance builder state
  const [selectedExistingAccId, setSelectedExistingAccId] = useState('');
  const [accessoryCategory, setAccessoryCategory] = useState<AccessoryCategory>('Chargers & Cables');
  const [accessoryBarcode, setAccessoryBarcode] = useState('');
  const [manualQuantity, setManualQuantity] = useState('1');

  // Cost, Wholesale & Retail price + Optional Brand Activation Scheme %
  const [unitCostPrice, setUnitCostPrice] = useState('');
  const [suggestedWholesalePrice, setSuggestedWholesalePrice] = useState('');
  const [suggestedRetailPrice, setSuggestedRetailPrice] = useState('');
  const [activationSchemeEnabled, setActivationSchemeEnabled] = useState(false);
  const [defaultSchemePercent, setDefaultSchemePercent] = useState('4');
  const [itemSchemePercent, setItemSchemePercent] = useState('');
  const [activeSourcePOItemId, setActiveSourcePOItemId] = useState<string | null>(null);

  // Added line items in the bill
  const [billItems, setBillItems] = useState<PurchaseBillItem[]>([]);

  // Payment & Accounting fields
  const [discountReceived, setDiscountReceived] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentAccount, setPaymentAccount] = useState<'cash' | 'bank'>('cash');
  const [bankName, setBankName] = useState('EasyPaisa');
  const [formError, setFormError] = useState<string | null>(null);

  const applyCatalogModel = (model: ProductModel) => {
    const modelCat = resolveModelCategory(model);
    setProductCategory(modelCat);
    if (modelCat === 'home_appliance') {
      setApplianceTrackingMode(model.requiresSerial === false ? 'batch' : 'serialized');
    }
    setSelectedModelId(model.id);
    setBrand(model.brand);
    setModelName(model.modelName);
    setVariant(model.variant);
    setColor(model.color);
    setWarrantyMonths(
      String(
        model.defaultWarrantyMonths ?? PRODUCT_CATEGORY_META[modelCat].defaultWarrantyMonths
      )
    );
    if (model.defaultPurchaseCost !== undefined) {
      setUnitCostPrice(model.defaultPurchaseCost.toString());
    }
    if (model.defaultWholesalePrice !== undefined) {
      setSuggestedWholesalePrice(model.defaultWholesalePrice.toString());
    } else {
      setSuggestedWholesalePrice('');
    }
    if (model.defaultSellingPrice !== undefined) {
      setSuggestedRetailPrice(model.defaultSellingPrice.toString());
    }
    setFormError(null);
  };

  const loadPOUnitLineIntoBuilder = (poItem: PurchaseOrderItem) => {
    const cat: ProductCategory = poItem.productCategory || 'mobile_phone';
    setProductCategory(cat);
    if (cat === 'home_appliance') {
      setApplianceTrackingMode('serialized');
    }
    setSelectedModelId(poItem.productModelId || '');
    setBrand(poItem.brand);
    setModelName(poItem.modelName);
    setVariant(poItem.variant);
    setColor(poItem.color);
    setUnitCostPrice(poItem.estimatedUnitCost > 0 ? poItem.estimatedUnitCost.toString() : '');
    setSuggestedWholesalePrice(
      poItem.suggestedWholesalePrice && poItem.suggestedWholesalePrice > 0
        ? poItem.suggestedWholesalePrice.toString()
        : ''
    );
    setSuggestedRetailPrice(
      poItem.suggestedRetailPrice > 0 ? poItem.suggestedRetailPrice.toString() : ''
    );
    setWarrantyMonths(
      String(poItem.warrantyMonths ?? PRODUCT_CATEGORY_META[cat].defaultWarrantyMonths)
    );
    setScannedUnits([]);
    setActiveSourcePOItemId(poItem.id);
    setFormError(null);
    setImeiError(null);
  };

  // Initialize defaults when modal opens
  useEffect(() => {
    if (isOpen) {
      const nextSeq = (purchaseBills.length + 1).toString().padStart(4, '0');
      setBillNumber(`PB-2026-${nextSeq}`);
      setPurchaseDate(new Date().toISOString().split('T')[0]);
      setStockType(sourcePurchaseOrder?.stockType || defaultStockType);
      setBatteryHealth('');
      setWarrantyMonths(
        (sourcePurchaseOrder?.stockType || defaultStockType) === 'used'
          ? '0'
          : String(PRODUCT_CATEGORY_META[productCategory].defaultWarrantyMonths)
      );
      setActiveSourcePOItemId(null);

      if (sourcePurchaseOrder) {
        setSupplierId(sourcePurchaseOrder.supplierId);
        const supObj = suppliers.find((s) => s.id === sourcePurchaseOrder.supplierId);
        setSellerPhone(supObj?.phone || sourcePurchaseOrder.supplierPhone || '');
        setSellerCnic(supObj?.cnic || '');
        setBillNotes(
          sourcePurchaseOrder.notes
            ? `From PO #${sourcePurchaseOrder.poNumber} · ${sourcePurchaseOrder.notes}`
            : `From PO #${sourcePurchaseOrder.poNumber}`
        );

        const pendingBatchItems: PurchaseBillItem[] = sourcePurchaseOrder.items
          .filter(
            (poIt) =>
              poIt.orderedQty - poIt.receivedQty > 0 &&
              (poIt.itemType === 'accessory' || poIt.requiresSerial === false)
          )
          .map((poIt, idx) => {
            const remQty = Math.max(1, poIt.orderedQty - poIt.receivedQty);
            const batchCat: 'accessory' | 'home_appliance' =
              poIt.productCategory === 'home_appliance' ? 'home_appliance' : 'accessory';
            return {
              id: `PBI-PO-${Date.now()}-${idx}`,
              itemType: 'accessory',
              productCategory: batchCat,
              requiresSerial: false,
              brand: poIt.brand,
              modelName: poIt.modelName,
              variant: poIt.variant || 'Universal',
              color: poIt.color || '',
              condition: poIt.condition,
              imeis: [],
              quantity: remQty,
              unitCostPrice: poIt.estimatedUnitCost,
              suggestedWholesalePrice: poIt.suggestedWholesalePrice,
              suggestedRetailPrice: poIt.suggestedRetailPrice,
              lineTotal: +(remQty * poIt.estimatedUnitCost).toFixed(2),
              warrantyMonths: poIt.warrantyMonths,
              accessoryId: poIt.accessoryId,
              accessoryCategory: poIt.accessoryCategory,
              accessoryBarcode: poIt.accessoryBarcode,
              sourcePurchaseOrderItemId: poIt.id
            };
          });

        setBillItems(pendingBatchItems);

        const firstUnitLine = sourcePurchaseOrder.items.find(
          (poIt) =>
            poIt.orderedQty - poIt.receivedQty > 0 &&
            poIt.itemType === 'device' &&
            poIt.requiresSerial !== false
        );
        if (firstUnitLine) {
          loadPOUnitLineIntoBuilder(firstUnitLine);
        }
      } else {
        setBillItems([]);
        setBillNotes('');
        if (!supplierId && suppliers.length > 0) {
          setSupplierId(suppliers[0].id);
          setSellerPhone(suppliers[0].phone || '');
          setSellerCnic(suppliers[0].cnic || '');
        }
        if (preselectedModelId) {
          const matchedModel = productModels.find((m) => m.id === preselectedModelId);
          if (matchedModel) {
            applyCatalogModel(matchedModel);
          }
        }
      }

      setActivationSchemeEnabled(false);
      setDefaultSchemePercent('4');
      setItemSchemePercent('');
      setUsedSellerName('');
      setUsedSellerPhone('');
      setUsedSellerCnic('');
      setUsedCnicFrontPhoto('');
      setUsedCnicBackPhoto('');
      setUsedSellerPhoto('');
      setUsedPhotoLoading(null);
      setUsedPhotoError(null);
      setUsedAffidavitText('');
      setUsedAffidavitEdited(false);
      setUsedAffidavitSignedName('');
      setUsedAffidavitConfirmed(false);
      setIsAffidavitPreviewOpen(false);
      setFormError(null);
      setImeiError(null);
    }
  }, [isOpen, preselectedModelId, sourcePurchaseOrder]);

  // Sync seller phone/cnic when supplier selection changes (only in Brand New supplier mode)
  useEffect(() => {
    if (stockType !== 'new') return;
    const sup = suppliers.find((s) => s.id === supplierId);
    if (sup) {
      setSellerPhone(sup.phone || '');
      if (sup.cnic) setSellerCnic(sup.cnic);
    }
  }, [supplierId, suppliers, stockType]);

  // Keep used fields clean when stockType toggles
  const handleStockTypeChange = (nextType: PurchaseStockType) => {
    setStockType(nextType);
    setFormError(null);
    if (nextType === 'new') {
      setBatteryHealth('');
      setWarrantyMonths(String(PRODUCT_CATEGORY_META[productCategory].defaultWarrantyMonths));
      if (!supplierId && suppliers.length > 0) {
        setSupplierId(suppliers[0].id);
      }
    } else {
      setWarrantyMonths('0');
      setActivationSchemeEnabled(false);
      setIsQuickAddOpen(false);
      setQuickAddNote(null);
    }
  };

  const handleUsedPhotoSelect = async (
    slot: 'cnic_front' | 'cnic_back' | 'customer',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUsedPhotoError(null);
    setUsedPhotoLoading(slot);
    try {
      const compressed = await compressVerificationPhoto(file, 520, 0.58);
      if (slot === 'cnic_front') setUsedCnicFrontPhoto(compressed);
      else if (slot === 'cnic_back') setUsedCnicBackPhoto(compressed);
      else setUsedSellerPhoto(compressed);
    } catch (err) {
      setUsedPhotoError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      setUsedPhotoLoading(null);
    }
  };

  const handleCategorySwitch = (nextCat: ProductCategory) => {
    setProductCategory(nextCat);
    setSelectedModelId('');
    setSelectedExistingAccId('');
    setScannedUnits([]);
    setImei1Input('');
    setImei2Input('');
    setChassisInput('');
    setMotorInput('');
    setSerialInput('');
    setImeiError(null);
    setShowBulkPaste(false);
    if (nextCat === 'home_appliance') {
      setApplianceTrackingMode('serialized');
      setAccessoryCategory('Smart Home Appliances');
      setBrand('Itel Home');
    } else if (nextCat === 'ev_bike') {
      setBrand('Yadea');
    } else if (nextCat === 'accessory') {
      setAccessoryCategory('Chargers & Cables');
      setBrand('Itel');
    } else {
      setBrand(customBrands[0] || 'Itel');
    }
    setWarrantyMonths(
      stockType === 'used' && nextCat === 'mobile_phone'
        ? '0'
        : String(PRODUCT_CATEGORY_META[nextCat].defaultWarrantyMonths)
    );
  };

  // Filtered product catalog models
  const filteredCatalogModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return productModels.filter((m) => {
      const mCat = resolveModelCategory(m);
      const matchesCat =
        productCategory === 'accessory' ? true : mCat === productCategory;
      const matchesSearch =
        !q ||
        m.brand.toLowerCase().includes(q) ||
        m.modelName.toLowerCase().includes(q) ||
        m.variant.toLowerCase().includes(q) ||
        m.color.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [productModels, modelSearch, productCategory]);

  // Bank list combining user bankAccounts + standard wallets/banks
  const availableBanks = useMemo(() => {
    const names = new Set<string>(DEFAULT_BANK_OPTIONS);
    bankAccounts.forEach((b) => names.add(b.accountName));
    return Array.from(names);
  }, [bankAccounts]);

  // Identifiers already in the current draft bill (billItems + scannedUnits)
  const currentDraftImeiSet = useMemo(() => {
    const set = new Set<string>();
    billItems.forEach((item) => {
      item.imeis.forEach((im) => set.add(im.trim().toLowerCase()));
      (item.imeiEntries || []).forEach((ent) => {
        if (ent.imei1) set.add(ent.imei1.trim().toLowerCase());
        if (ent.imei2) set.add(ent.imei2.trim().toLowerCase());
        if (ent.chassisNumber) set.add(ent.chassisNumber.trim().toLowerCase());
        if (ent.serialNumber) set.add(ent.serialNumber.trim().toLowerCase());
      });
    });
    scannedUnits.forEach((u) => {
      if (u.imei1) set.add(u.imei1.trim().toLowerCase());
      if (u.imei2) set.add(u.imei2.trim().toLowerCase());
      if (u.chassisNumber) set.add(u.chassisNumber.trim().toLowerCase());
      if (u.serialNumber) set.add(u.serialNumber.trim().toLowerCase());
    });
    return set;
  }, [billItems, scannedUnits]);

  const activeIdentifierQuery = useMemo(() => {
    if (productCategory === 'ev_bike') return chassisInput.trim();
    if (productCategory === 'home_appliance') return serialInput.trim();
    return imei1Input.trim();
  }, [productCategory, chassisInput, serialInput, imei1Input]);

  const primaryImeiHistoryMatch = useMemo(() => {
    return findImeiHistoryMatches(activeIdentifierQuery, {
      devices,
      invoices,
      purchaseBills,
      saleReturns,
      currentDraftCodes: Array.from(currentDraftImeiSet)
    });
  }, [activeIdentifierQuery, devices, invoices, purchaseBills, saleReturns, currentDraftImeiSet]);

  const secondaryImeiHistoryMatch = useMemo(() => {
    if (productCategory !== 'mobile_phone' || imei2Input.trim().length < 4) {
      return null;
    }
    const res = findImeiHistoryMatches(imei2Input.trim(), {
      devices,
      invoices,
      purchaseBills,
      saleReturns,
      currentDraftCodes: Array.from(currentDraftImeiSet)
    });
    return res.hasMatch ? res : null;
  }, [productCategory, imei2Input, devices, invoices, purchaseBills, saleReturns, currentDraftImeiSet]);

  const activeImeiConflict = primaryImeiHistoryMatch.hasMatch
    ? { match: primaryImeiHistoryMatch, code: activeIdentifierQuery }
    : secondaryImeiHistoryMatch
    ? { match: secondaryImeiHistoryMatch, code: imei2Input.trim() }
    : null;

  const resolvedBrand = brand.trim() || 'Other';
  const currentQty =
    itemType === 'device' ? scannedUnits.length : Math.max(0, parseInt(manualQuantity) || 0);
  const currentCost = parseFloat(unitCostPrice) || 0;
  const currentWholesale = parseFloat(suggestedWholesalePrice) || 0;
  const currentRetail = parseFloat(suggestedRetailPrice) || 0;

  const isCurrentBuilderValid =
    itemType === 'device'
      ? Boolean(modelName.trim() && scannedUnits.length > 0 && currentCost > 0)
      : Boolean(modelName.trim() && currentQty > 0 && currentCost > 0);

  const subtotal = useMemo(() => {
    if (billItems.length === 0 && isCurrentBuilderValid) {
      return +(currentQty * currentCost).toFixed(2);
    }
    const addedSum = billItems.reduce((sum, item) => sum + item.lineTotal, 0);
    return +addedSum.toFixed(2);
  }, [billItems, isCurrentBuilderValid, currentQty, currentCost]);

  const resolvedDefaultSchemePct = activationSchemeEnabled
    ? Math.max(0, parseFloat(defaultSchemePercent) || 0)
    : 0;
  const effectiveBuilderSchemePct =
    itemType === 'device' && productCategory === 'mobile_phone'
      ? itemSchemePercent.trim() !== ''
        ? Math.max(0, parseFloat(itemSchemePercent) || 0)
        : resolvedDefaultSchemePct
      : 0;

  const discountNum = Math.max(0, parseFloat(discountReceived) || 0);
  const grandTotal = Math.max(0, +(subtotal - discountNum).toFixed(2));
  const paidNum = Math.max(0, Math.min(grandTotal, parseFloat(paidAmount) || 0));
  const remainingBalance = Math.max(0, +(grandTotal - paidNum).toFixed(2));

  const estimatedTotalSchemePool = useMemo(() => {
    if (billItems.length === 0 && isCurrentBuilderValid) {
      if (
        itemType === 'device' &&
        productCategory === 'mobile_phone' &&
        effectiveBuilderSchemePct > 0
      ) {
        return +((currentQty * currentCost * effectiveBuilderSchemePct) / 100).toFixed(2);
      }
      return 0;
    }
    return +billItems
      .reduce((sum, it) => {
        if (it.itemType !== 'device' || (it.productCategory || 'mobile_phone') !== 'mobile_phone') {
          return sum;
        }
        const pct =
          it.schemePercent !== undefined ? it.schemePercent : resolvedDefaultSchemePct;
        return sum + (it.lineTotal * Math.max(0, pct)) / 100;
      }, 0)
      .toFixed(2);
  }, [
    billItems,
    isCurrentBuilderValid,
    itemType,
    productCategory,
    currentQty,
    currentCost,
    effectiveBuilderSchemePct,
    resolvedDefaultSchemePct
  ]);

  const selectedSupplierObj = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const generatedUsedAffidavit = useMemo(() => {
    const firstBillItem = billItems[0];
    const previewBrand = firstBillItem ? firstBillItem.brand : resolvedBrand;
    const previewModel = firstBillItem ? firstBillItem.modelName : modelName;
    const previewImei = firstBillItem
      ? firstBillItem.imeiEntries?.[0]?.imei1 || firstBillItem.imeis[0] || ''
      : scannedUnits[0]?.imei1 || scannedUnits[0]?.serialNumber || '';
    const previewPrice = grandTotal > 0 ? grandTotal : currentQty * currentCost;
    return buildDefaultUsedPurchaseAffidavitText({
      shopName: shopSettings.shopName,
      sellerName: usedSellerName,
      sellerCnic: usedSellerCnic,
      sellerPhone: usedSellerPhone,
      brand: previewBrand,
      modelName: previewModel,
      imei1: previewImei,
      purchasePrice: previewPrice,
      currencySymbol: shopSettings.currencySymbol
    });
  }, [
    billItems,
    resolvedBrand,
    modelName,
    scannedUnits,
    grandTotal,
    currentQty,
    currentCost,
    shopSettings.shopName,
    shopSettings.currencySymbol,
    usedSellerName,
    usedSellerCnic,
    usedSellerPhone
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleQuickAddSupplier = () => {
    if (!newSupName.trim()) {
      setFormError('Please enter Party / Supplier name.');
      return;
    }

    const signedOpening = toSignedOpeningBalance(newSupOpeningAmt, newSupOpeningDir);

    if (newSupRole === 'customer') {
      const createdCust = addCustomer({
        name: newSupName.trim(),
        phone: newSupPhone.trim(),
        address: newSupAddress.trim(),
        openingBalance: signedOpening,
        currentBalance: signedOpening,
        totalSales: 0,
        createdAt: new Date().toISOString().split('T')[0],
        partyRole: 'customer'
      });
      setQuickAddNote(
        `Customer "${createdCust.name}" saved to Customer Ledgers. Select Dual Party or Supplier to link Purchase Bills.`
      );
    } else {
      const created = addSupplier({
        name: newSupName.trim(),
        contactPerson: newSupName.trim(),
        phone: newSupPhone.trim(),
        cnic: newSupCnic.trim() || undefined,
        email: '',
        address: newSupAddress.trim(),
        openingBalance: signedOpening,
        pendingBalance: signedOpening,
        totalPurchases: 0,
        partyRole: newSupRole
      });
      setSupplierId(created.id);
      setSellerPhone(created.phone || '');
      setSellerCnic(created.cnic || '');
      setQuickAddNote(null);
    }

    setNewSupRole('supplier');
    setNewSupName('');
    setNewSupPhone('');
    setNewSupCnic('');
    setNewSupAddress('');
    setNewSupOpeningAmt('0');
    setNewSupOpeningDir('give');
    setIsQuickAddOpen(false);
    setFormError(null);
  };

  const handleQuickAddModel = () => {
    if (!quickBrand.trim() || !quickModelName.trim()) {
      setFormError('Please enter Brand and Model Name to add a catalog model.');
      return;
    }
    const costVal = parseFloat(quickDefaultCost);
    const wholesaleVal = parseFloat(quickDefaultWholesale);
    const retailVal = parseFloat(quickDefaultRetail);
    const targetCat: UnitTrackedCategory =
      productCategory === 'ev_bike'
        ? 'ev_bike'
        : productCategory === 'home_appliance'
        ? 'home_appliance'
        : 'mobile_phone';

    const createdModel = addProductModel({
      productCategory: targetCat,
      brand: quickBrand.trim(),
      modelName: quickModelName.trim(),
      variant: quickVariant.trim() || 'Standard',
      color: quickColor.trim() || 'Assorted',
      defaultPurchaseCost: !isNaN(costVal) && costVal > 0 ? costVal : undefined,
      defaultWholesalePrice: !isNaN(wholesaleVal) && wholesaleVal > 0 ? wholesaleVal : undefined,
      defaultSellingPrice: !isNaN(retailVal) && retailVal > 0 ? retailVal : undefined,
      defaultWarrantyMonths: PRODUCT_CATEGORY_META[targetCat].defaultWarrantyMonths,
      requiresSerial: targetCat === 'home_appliance' ? applianceTrackingMode === 'serialized' : true
    });

    applyCatalogModel(createdModel);
    setQuickModelName('');
    setQuickColor('');
    setQuickDefaultCost('');
    setQuickDefaultWholesale('');
    setQuickDefaultRetail('');
    setIsQuickAddModelOpen(false);
  };

  const handleSelectCatalogModel = (modelId: string) => {
    setSelectedModelId(modelId);
    if (!modelId) return;
    const found = productModels.find((m) => m.id === modelId);
    if (found) {
      applyCatalogModel(found);
    }
  };

  const checkIdentifierForAdd = (code: string, label: string): string | null => {
    const cleanLower = code.trim().toLowerCase();
    if (currentDraftImeiSet.has(cleanLower)) {
      return `Duplicate ${label} "${code}": Already added in this Purchase Bill.`;
    }
    const histMatch = findImeiHistoryMatches(code, {
      devices,
      invoices,
      purchaseBills,
      saleReturns
    });
    if (histMatch.hasInStockDevice) {
      return `Duplicate ${label} "${code}": Already marked "In Stock" in inventory. Click "View Previous Record" below.`;
    }
    if (histMatch.hasMatch && !repeatImeiConfirmed) {
      return `Repeat ${label} "${code}" (${histMatch.primaryStatusLabel}): Review the previous record and tick the verification checkbox below to proceed.`;
    }
    return null;
  };

  const validateAndAddUnit = () => {
    if (productCategory === 'ev_bike') {
      const cleanChassis = chassisInput.trim();
      const cleanMotor = motorInput.trim();
      if (!cleanChassis) {
        setImeiError('Enter or scan the EV Bike Chassis Number.');
        return;
      }
      const chassisIssue = checkIdentifierForAdd(cleanChassis, 'Chassis #');
      if (chassisIssue) {
        setImeiError(chassisIssue);
        return;
      }
      setScannedUnits((prev) => [
        ...prev,
        {
          imei1: cleanChassis,
          chassisNumber: cleanChassis,
          motorOrBatterySerial: cleanMotor || undefined
        }
      ]);
      setChassisInput('');
      setMotorInput('');
      setRepeatImeiConfirmed(false);
      setImeiError(null);
      return;
    }

    if (productCategory === 'home_appliance') {
      const cleanSerial = serialInput.trim();
      if (!cleanSerial) {
        setImeiError('Enter or scan the Appliance Serial Number (or click Auto SN).');
        return;
      }
      const serialIssue = checkIdentifierForAdd(cleanSerial, 'Serial #');
      if (serialIssue) {
        setImeiError(serialIssue);
        return;
      }
      setScannedUnits((prev) => [
        ...prev,
        {
          imei1: cleanSerial,
          serialNumber: cleanSerial
        }
      ]);
      setSerialInput('');
      setRepeatImeiConfirmed(false);
      setImeiError(null);
      return;
    }

    const clean1 = imei1Input.replace(/\D/g, '').trim();
    const clean2 = imei2Input.replace(/\D/g, '').trim();

    if (!clean1) {
      setImeiError('Enter or scan a 15-digit Primary IMEI 1.');
      return;
    }
    if (clean1.length !== 15) {
      setImeiError(`Invalid IMEI 1 "${clean1}": Must be exactly 15 digits (got ${clean1.length}).`);
      return;
    }
    const imei1Issue = checkIdentifierForAdd(clean1, 'IMEI 1');
    if (imei1Issue) {
      setImeiError(imei1Issue);
      return;
    }

    if (clean2) {
      if (clean2.length !== 15) {
        setImeiError(`Invalid IMEI 2 "${clean2}": Must be exactly 15 digits (got ${clean2.length}).`);
        return;
      }
      if (clean2 === clean1) {
        setImeiError('IMEI 2 cannot be identical to IMEI 1.');
        return;
      }
      const imei2Issue = checkIdentifierForAdd(clean2, 'IMEI 2');
      if (imei2Issue) {
        setImeiError(imei2Issue);
        return;
      }
    }

    setScannedUnits((prev) => [
      ...prev,
      { imei1: clean1, imei2: clean2 || undefined }
    ]);
    setImei1Input('');
    setImei2Input('');
    setRepeatImeiConfirmed(false);
    setImeiError(null);
    imei1Ref.current?.focus();
  };

  const handleGenerateApplianceSn = () => {
    const sn = `SN-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
    setSerialInput(sn);
    setRepeatImeiConfirmed(false);
    setImeiError(null);
  };

  const handleBulkAddImeis = () => {
    const rawLines = bulkImeiText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      setImeiError('Paste or scan one or more 15-digit IMEIs first.');
      return;
    }

    const validToAdd: PurchaseImeiEntry[] = [];
    const errors: string[] = [];
    const localSeen = new Set<string>(currentDraftImeiSet);

    const checkHistoryReason = (tok: string): string | null => {
      const m = findImeiHistoryMatches(tok, { devices, invoices, purchaseBills, saleReturns });
      if (!m.hasMatch) return null;
      if (m.hasInStockDevice) return 'already in stock';
      return `${m.primaryStatusLabel.toLowerCase()} — verify in Single Mode`;
    };

    rawLines.forEach((line) => {
      const parts = line
        .split(/[,;\t/| ]+/)
        .map((p) => p.replace(/\D/g, '').trim())
        .filter(Boolean);

      if (parts.length === 0) return;

      if (parts.length === 2 && (line.includes('/') || line.includes('\t') || line.includes('|') || line.includes(','))) {
        const [im1, im2] = parts;
        const r1 = checkHistoryReason(im1);
        const r2 = checkHistoryReason(im2);
        if (im1.length !== 15 || im2.length !== 15) {
          errors.push(`${im1}/${im2} (must be 15 digits)`);
        } else if (im1 === im2 || localSeen.has(im1.toLowerCase()) || localSeen.has(im2.toLowerCase())) {
          errors.push(`${im1}/${im2} (duplicate in bill)`);
        } else if (r1 || r2) {
          errors.push(`${im1}/${im2} (${r1 || r2})`);
        } else {
          localSeen.add(im1.toLowerCase());
          localSeen.add(im2.toLowerCase());
          validToAdd.push({ imei1: im1, imei2: im2 });
        }
      } else {
        parts.forEach((tok) => {
          const histReason = checkHistoryReason(tok);
          if (tok.length !== 15) {
            errors.push(`${tok} (${tok.length} digits)`);
          } else if (localSeen.has(tok.toLowerCase())) {
            errors.push(`${tok} (duplicate in bill)`);
          } else if (histReason) {
            errors.push(`${tok} (${histReason})`);
          } else {
            localSeen.add(tok.toLowerCase());
            validToAdd.push({ imei1: tok });
          }
        });
      }
    });

    if (validToAdd.length > 0) {
      setScannedUnits((prev) => [...prev, ...validToAdd]);
      setBulkImeiText('');
    }

    if (errors.length > 0) {
      setImeiError(
        `Skipped ${errors.length} invalid/duplicate entry(s): ${errors.slice(0, 3).join(', ')}${
          errors.length > 3 ? '...' : ''
        }`
      );
    } else {
      setImeiError(null);
      setShowBulkPaste(false);
    }
  };

  const handleRemoveUnit = (imei1ToRemove: string) => {
    setScannedUnits((prev) => prev.filter((u) => u.imei1 !== imei1ToRemove));
  };

  const handleSelectExistingAccessory = (accId: string) => {
    setSelectedExistingAccId(accId);
    if (!accId) return;
    const found = accessories.find((a) => a.id === accId);
    if (found) {
      const dept = resolveAccessoryCategory(found);
      setProductCategory(dept);
      if (dept === 'home_appliance') {
        setApplianceTrackingMode('batch');
      }
      setBrand(found.brand);
      setModelName(found.name);
      setVariant(found.compatibleModels);
      setAccessoryCategory(found.category);
      setAccessoryBarcode(found.barcode);
      setUnitCostPrice(found.costPrice.toString());
      setSuggestedWholesalePrice(
        found.wholesalePrice !== undefined && found.wholesalePrice > 0
          ? found.wholesalePrice.toString()
          : ''
      );
      setSuggestedRetailPrice(found.retailPrice.toString());
      if (found.warrantyMonths !== undefined) {
        setWarrantyMonths(String(found.warrantyMonths));
      }
    }
  };

  const buildCurrentItem = (): PurchaseBillItem | null => {
    if (!modelName.trim()) {
      setFormError('Please select a Product Model or enter Model / Item Name.');
      return null;
    }
    if (currentCost <= 0) {
      setFormError('Please enter a valid Unit Purchase Cost Price.');
      return null;
    }

    const parsedWarranty = parseInt(warrantyMonths, 10);
    const resolvedWarranty =
      !isNaN(parsedWarranty) && parsedWarranty >= 0
        ? parsedWarranty
        : stockType === 'used' && productCategory === 'mobile_phone'
        ? 0
        : PRODUCT_CATEGORY_META[productCategory].defaultWarrantyMonths;

    if (itemType === 'device') {
      if (scannedUnits.length === 0) {
        setFormError(
          productCategory === 'ev_bike'
            ? 'Add at least one EV Bike Chassis Number.'
            : productCategory === 'home_appliance'
            ? 'Scan or add at least one Product Serial Number.'
            : 'Scan or add at least one 15-digit IMEI for smartphone stock.'
        );
        return null;
      }

      const parsedBattery = parseInt(batteryHealth);

      const allImeisList: string[] = [];
      scannedUnits.forEach((u) => {
        allImeisList.push(u.chassisNumber || u.serialNumber || u.imei1);
        if (u.imei2) allImeisList.push(u.imei2);
      });

      return {
        id: `PBI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        itemType: 'device',
        productCategory,
        requiresSerial: true,
        productModelId: selectedModelId || undefined,
        brand: resolvedBrand,
        modelName: modelName.trim(),
        variant: variant.trim() || 'Standard',
        color: color.trim() || 'Black',
        condition: stockType === 'new' ? 'Brand New' : usedCondition,
        imeis: allImeisList,
        imeiEntries: [...scannedUnits],
        quantity: scannedUnits.length,
        unitCostPrice: currentCost,
        suggestedWholesalePrice: currentWholesale > 0 ? currentWholesale : undefined,
        suggestedRetailPrice: currentRetail > 0 ? currentRetail : currentCost,
        lineTotal: +(scannedUnits.length * currentCost).toFixed(2),
        warrantyMonths: resolvedWarranty,
        batteryHealth:
          stockType === 'used' && productCategory === 'mobile_phone'
            ? !isNaN(parsedBattery)
              ? Math.min(100, Math.max(1, parsedBattery))
              : undefined
            : productCategory === 'mobile_phone'
            ? 100
            : undefined,
        boxIncluded: stockType === 'new' ? true : boxIncluded,
        chargerIncluded: stockType === 'new' ? true : chargerIncluded,
        schemePercent:
          productCategory === 'mobile_phone' && effectiveBuilderSchemePct > 0
            ? effectiveBuilderSchemePct
            : undefined,
        sourcePurchaseOrderItemId: activeSourcePOItemId || undefined
      };
    }

    if (currentQty <= 0) {
      setFormError('Please enter a valid quantity.');
      return null;
    }

    const batchCat: 'accessory' | 'home_appliance' =
      productCategory === 'home_appliance' ? 'home_appliance' : 'accessory';

    return {
      id: `PBI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      itemType: 'accessory',
      productCategory: batchCat,
      requiresSerial: false,
      brand: resolvedBrand,
      modelName: modelName.trim(),
      variant: variant.trim() || 'Universal',
      color: color.trim(),
      condition: stockType === 'new' ? 'Brand New' : 'Pre-Owned',
      imeis: [],
      quantity: currentQty,
      unitCostPrice: currentCost,
      suggestedWholesalePrice: currentWholesale > 0 ? currentWholesale : undefined,
      suggestedRetailPrice: currentRetail > 0 ? currentRetail : currentCost,
      lineTotal: +(currentQty * currentCost).toFixed(2),
      warrantyMonths: resolvedWarranty,
      accessoryId: selectedExistingAccId || undefined,
      accessoryCategory:
        batchCat === 'home_appliance' && !HOME_APPLIANCE_BATCH_CATEGORIES.includes(accessoryCategory)
          ? 'Smart Home Appliances'
          : accessoryCategory,
      accessoryBarcode: accessoryBarcode.trim() || undefined,
      sourcePurchaseOrderItemId: activeSourcePOItemId || undefined
    };
  };

  const resetItemBuilder = () => {
    setSelectedModelId('');
    setModelSearch('');
    setModelName('');
    setVariant('');
    setColor('');
    setScannedUnits([]);
    setImei1Input('');
    setImei2Input('');
    setChassisInput('');
    setMotorInput('');
    setSerialInput('');
    setBulkImeiText('');
    setRepeatImeiConfirmed(false);
    setImeiError(null);
    setUnitCostPrice('');
    setSuggestedWholesalePrice('');
    setSuggestedRetailPrice('');
    setManualQuantity('1');
    setSelectedExistingAccId('');
    setAccessoryBarcode('');
    setBatteryHealth('');
    setWarrantyMonths(String(PRODUCT_CATEGORY_META[productCategory].defaultWarrantyMonths));
    setItemSchemePercent('');
    setActiveSourcePOItemId(null);
    setFormError(null);
  };

  const handleAddItemToBill = () => {
    const newItem = buildCurrentItem();
    if (!newItem) return;
    setBillItems((prev) => [...prev, newItem]);
    resetItemBuilder();
  };

  const handleRemoveBillItem = (id: string) => {
    setBillItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateBillBatchItem = (
    id: string,
    updates: { quantity?: number; unitCostPrice?: number; suggestedWholesalePrice?: number; suggestedRetailPrice?: number }
  ) => {
    setBillItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextQty =
          updates.quantity !== undefined ? Math.max(1, Math.floor(updates.quantity)) : item.quantity;
        const nextCost =
          updates.unitCostPrice !== undefined
            ? Math.max(0, updates.unitCostPrice)
            : item.unitCostPrice;
        return {
          ...item,
          ...updates,
          quantity: nextQty,
          unitCostPrice: nextCost,
          lineTotal: +(nextQty * nextCost).toFixed(2)
        };
      })
    );
  };

  const handleSavePurchaseBill = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const periodLock = getLockedPeriodForDate(purchaseDate);
    if (periodLock) {
      setFormError(
        `${formatPeriodMonthLabel(periodLock.month)} is locked. Choose another date or unlock the fiscal month in Settings.`
      );
      return;
    }

    const selectedSupplier =
      stockType === 'new' ? suppliers.find((s) => s.id === supplierId) : undefined;
    if (stockType === 'new' && !selectedSupplier) {
      setFormError('Please select a Supplier or Quick-Add a new Supplier first.');
      return;
    }

    if (stockType === 'used' && !usedSellerName.trim()) {
      setFormError('Please enter the Used Phone Seller Name.');
      return;
    }

    if (!billNumber.trim()) {
      setFormError('Please enter a Bill / Invoice Number.');
      return;
    }

    let finalItems = [...billItems];
    if (finalItems.length === 0) {
      if (isCurrentBuilderValid) {
        const built = buildCurrentItem();
        if (built) finalItems = [built];
      } else {
        setFormError('Add at least one device (with scanned IMEI) or accessory item to the bill.');
        return;
      }
    }

    const finalSubtotal = +finalItems
      .reduce((sum, item) => sum + item.lineTotal, 0)
      .toFixed(2);
    const finalDiscount = Math.max(0, parseFloat(discountReceived) || 0);
    const finalGrandTotal = Math.max(0, +(finalSubtotal - finalDiscount).toFixed(2));
    const finalPaid = Math.max(0, Math.min(finalGrandTotal, parseFloat(paidAmount) || 0));
    const finalBalance = Math.max(0, +(finalGrandTotal - finalPaid).toFixed(2));
    const totalItems = finalItems.reduce((sum, item) => sum + item.quantity, 0);

    const usedPhotoCount =
      (usedCnicFrontPhoto ? 1 : 0) +
      (usedCnicBackPhoto ? 1 : 0) +
      (usedSellerPhoto ? 1 : 0);

    const usedVerificationPayload: SellerVerificationRecord | undefined =
      stockType === 'used'
        ? {
            sellerName: usedSellerName.trim(),
            sellerPhone: usedSellerPhone.trim() || undefined,
            sellerCnic: usedSellerCnic.trim() || undefined,
            cnicFrontPhoto: usedCnicFrontPhoto || undefined,
            cnicBackPhoto: usedCnicBackPhoto || undefined,
            customerPhoto: usedSellerPhoto || undefined,
            affidavitConfirmed: usedAffidavitConfirmed,
            affidavitSignedName:
              usedAffidavitSignedName.trim() || usedSellerName.trim() || undefined,
            affidavitText:
              (usedAffidavitEdited
                ? usedAffidavitText.trim()
                : generatedUsedAffidavit) || generatedUsedAffidavit,
            affidavitSignedAt: usedAffidavitConfirmed
              ? new Date().toISOString()
              : undefined,
            sourceType: 'used_purchase',
            hasPhotos: usedPhotoCount > 0,
            photoCount: usedPhotoCount
          }
        : undefined;

    const savedBill = addPurchaseBill({
      billNumber: billNumber.trim(),
      date: purchaseDate,
      supplierId: selectedSupplier ? selectedSupplier.id : 'WALKIN-USED-SELLER',
      supplierName: selectedSupplier ? selectedSupplier.name : usedSellerName.trim(),
      supplierPhone: selectedSupplier
        ? sellerPhone.trim() || selectedSupplier.phone
        : usedSellerPhone.trim() || undefined,
      sellerCnic:
        stockType === 'used' ? usedSellerCnic.trim() || undefined : undefined,
      sellerVerification: usedVerificationPayload,
      stockType,
      items: finalItems,
      totalItems,
      subtotal: finalSubtotal,
      discountReceived: finalDiscount,
      grandTotal: finalGrandTotal,
      paidAmount: finalPaid,
      paymentAccount,
      bankName: paymentAccount === 'bank' ? bankName : undefined,
      remainingBalance: finalBalance,
      activationSchemeEnabled:
        stockType === 'new' &&
        (activationSchemeEnabled || finalItems.some((it) => (it.schemePercent || 0) > 0)),
      defaultSchemePercent:
        stockType === 'new' && activationSchemeEnabled ? resolvedDefaultSchemePct : undefined,
      sourcePurchaseOrderId: sourcePurchaseOrder?.id,
      sourcePurchaseOrderNumber: sourcePurchaseOrder?.poNumber,
      notes: billNotes.trim() || undefined
    });

    setBillItems([]);
    resetItemBuilder();
    setActivationSchemeEnabled(false);
    setDefaultSchemePercent('4');
    setDiscountReceived('0');
    setPaidAmount('0');
    setBillNotes('');
    setUsedSellerName('');
    setUsedSellerPhone('');
    setUsedSellerCnic('');
    setUsedCnicFrontPhoto('');
    setUsedCnicBackPhoto('');
    setUsedSellerPhoto('');
    setUsedAffidavitText('');
    setUsedAffidavitEdited(false);
    setUsedAffidavitSignedName('');
    setUsedAffidavitConfirmed(false);
    setIsAffidavitPreviewOpen(false);
    if (onBillSaved) onBillSaved(savedBill);
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-50 h-[100dvh] bg-slate-50 flex flex-col ${
        isAffidavitPreviewOpen ? 'print:bg-white' : ''
      }`}
    >
      {/* Slim Dedicated Workspace Header */}
      <header className="no-print min-h-12 shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] truncate">
            {sourcePurchaseOrder
              ? `Convert PO #${sourcePurchaseOrder.poNumber} to Purchase Bill`
              : 'New Purchase Bill'}
          </h2>
          <span className="hidden md:inline text-xs text-[#475569]">
            · Bill #{billNumber}
          </span>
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

      <form
        onSubmit={handleSavePurchaseBill}
        className={`flex-1 min-h-0 flex flex-col overflow-y-auto md:overflow-hidden text-xs ${
          isAffidavitPreviewOpen ? 'print:hidden' : ''
        }`}
      >
        {/* Middle Workspace (Scrolls with footer on mobile <md, independently scrollable on desktop md+) */}
        <div className="shrink-0 md:shrink p-3 sm:p-5 md:flex-1 md:min-h-0 md:overflow-y-auto">
          <div className="max-w-6xl mx-auto space-y-4">
            {/* 1. Supplier / Used Phone Seller & Stock Type */}
            <div className="p-4 bg-white rounded-xl border border-[#E2E8F0] shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A] text-xs uppercase tracking-wide">
                {stockType === 'used'
                  ? '1. Used Phone Seller & Stock Type'
                  : '1. Supplier & Stock Type'}
              </span>

              {/* Stock Type Segmented Toggle */}
              <div className="flex items-center gap-1 p-1 bg-white rounded-lg border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => handleStockTypeChange('new')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    stockType === 'new'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Brand New (Box-Packed)
                </button>
                <button
                  type="button"
                  onClick={() => handleStockTypeChange('used')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    stockType === 'used'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Used / Second-Hand
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {stockType === 'new' ? (
                /* Brand New Mode: Supplier Selector + Quick Add Toggle */
                <div className="sm:col-span-6">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#475569] font-medium">
                      Supplier / Distributor *
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsQuickAddOpen((prev) => !prev)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>{isQuickAddOpen ? 'Close Quick Add' : '+ Quick Add Supplier'}</span>
                    </button>
                  </div>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Select Supplier / Dual Party from Ledger --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.partyRole === 'dual' ? ' [Dual Party · Buy & Sell]' : ''}{' '}
                        {s.phone ? `(${s.phone})` : ''}
                      </option>
                    ))}
                  </select>

                  {selectedSupplierObj && (() => {
                    const balMeta = getUnifiedBalanceMeta(selectedSupplierObj.pendingBalance);
                    return (
                      <div className="mt-1.5 px-2.5 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#475569] flex items-center gap-1.5">
                          <span>Net Ledger Balance:</span>
                          {selectedSupplierObj.partyRole === 'dual' && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[9px] uppercase">
                              Dual Party · Buy &amp; Sell
                            </span>
                          )}
                        </span>
                        <span className={`font-mono font-bold tabular-nums ${balMeta.textClass}`}>
                          {balMeta.direction === 'settled'
                            ? 'Settled (0)'
                            : `${balMeta.label}: ${shopSettings.currencySymbol}${Math.abs(
                                selectedSupplierObj.pendingBalance
                              ).toLocaleString()}`}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                /* Used / Second-Hand Mode: Direct Walk-In Seller Info (No General Supplier/Customer Dropdown) */
                <div className="sm:col-span-6">
                  <label className="block text-amber-900 font-semibold mb-1">
                    Used Phone Seller Name *
                  </label>
                  <input
                    type="text"
                    value={usedSellerName}
                    onChange={(e) => setUsedSellerName(e.target.value)}
                    placeholder="Enter seller full name (e.g. Muhammad Bilal)"
                    className="w-full bg-white border border-amber-300 rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              {/* Bill Number */}
              <div className="sm:col-span-3">
                <label className="block text-[#475569] font-medium mb-1">Bill / Invoice # *</label>
                <input
                  type="text"
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="PB-2026-0001"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              {/* Purchase Date */}
              <div className="sm:col-span-3">
                <label className="block text-[#475569] font-medium mb-1">Purchase Date *</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            {stockType === 'new' && quickAddNote && (
              <div className="px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg text-[11px] text-indigo-800 flex items-center justify-between gap-2">
                <span>{quickAddNote}</span>
                <button
                  type="button"
                  onClick={() => setQuickAddNote(null)}
                  className="text-indigo-700 hover:text-indigo-900 font-semibold"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Inline Quick-Add Supplier / Dual Party Box (New Stock Mode Only) */}
            {stockType === 'new' && isQuickAddOpen && (
              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-indigo-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-700">
                    Quick Add Party / Supplier to Ledger
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsQuickAddOpen(false)}
                    className="p-1 text-[#475569] hover:text-[#0F172A] rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <PartyRoleSelector value={newSupRole} onChange={setNewSupRole} compact />

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newSupName}
                    onChange={(e) => setNewSupName(e.target.value)}
                    placeholder="Party / Supplier Name *"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newSupPhone}
                    onChange={(e) => setNewSupPhone(e.target.value)}
                    placeholder="Phone (e.g. 0300-1234567)"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newSupCnic}
                    onChange={(e) => setNewSupCnic(e.target.value)}
                    placeholder="CNIC (Optional)"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newSupAddress}
                    onChange={(e) => setNewSupAddress(e.target.value)}
                    placeholder="City / Market"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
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
                    className="px-3 py-1.5 bg-white border border-[#E2E8F0] text-[#475569] rounded-lg font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickAddSupplier}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg whitespace-nowrap"
                  >
                    Save Party
                  </button>
                </div>
              </div>
            )}

            {/* Used Phone Specific Seller Verification, CNIC/Seller Photos & Ownership Affidavit */}
            {stockType === 'used' && (
              <div className="p-3.5 sm:p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-amber-700" />
                    <span>Used Phone Seller Verification &amp; Ownership Affidavit</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-amber-800 font-medium hidden sm:inline">
                      Linked automatically to Used Phones inventory
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAffidavitPreviewOpen(true)}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print Affidavit</span>
                    </button>
                  </div>
                </div>

                {/* Seller Mobile & CNIC Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-amber-900 font-semibold mb-1">
                      Seller Mobile / Phone Number
                    </label>
                    <input
                      type="text"
                      value={usedSellerPhone}
                      onChange={(e) => setUsedSellerPhone(e.target.value)}
                      placeholder="e.g. 0300-1234567"
                      className="w-full bg-white border border-amber-200 rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-amber-900 font-semibold mb-1">
                      Seller CNIC Number
                    </label>
                    <input
                      type="text"
                      value={usedSellerCnic}
                      onChange={(e) => setUsedSellerCnic(e.target.value)}
                      placeholder="e.g. 35202-1234567-1"
                      className="w-full bg-white border border-amber-200 rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* CNIC Front / CNIC Back / Seller Photo Uploads */}
                <div>
                  <div className="text-[11px] font-semibold text-[#475569] mb-1.5">
                    Verification Photos (Auto-compressed for live sync &amp; printing)
                  </div>
                  {usedPhotoError && (
                    <div className="mb-2 px-2.5 py-1.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-700">
                      {usedPhotoError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          slot: 'cnic_front' as const,
                          label: 'CNIC Front Photo',
                          value: usedCnicFrontPhoto,
                          clear: () => setUsedCnicFrontPhoto('')
                        },
                        {
                          slot: 'cnic_back' as const,
                          label: 'CNIC Back Photo',
                          value: usedCnicBackPhoto,
                          clear: () => setUsedCnicBackPhoto('')
                        },
                        {
                          slot: 'customer' as const,
                          label: 'Seller Photo',
                          value: usedSellerPhoto,
                          clear: () => setUsedSellerPhoto('')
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
                                  onChange={(e) => handleUsedPhotoSelect(photoSlot.slot, e)}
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
                          <label className="h-24 border border-dashed border-amber-300 hover:border-amber-500 rounded-lg bg-[#F8FAFC] hover:bg-amber-50/40 flex flex-col items-center justify-center gap-1 cursor-pointer text-center p-2 transition-colors">
                            {usedPhotoLoading === photoSlot.slot ? (
                              <span className="text-[10px] font-semibold text-amber-700">
                                Compressing photo...
                              </span>
                            ) : (
                              <>
                                <div className="flex items-center gap-1 text-amber-700">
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
                              onChange={(e) => handleUsedPhotoSelect(photoSlot.slot, e)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Seller Affidavit / Ownership Agreement */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-[#0F172A]">
                      Seller Affidavit / Ownership Agreement
                    </label>
                    {usedAffidavitEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsedAffidavitEdited(false);
                          setUsedAffidavitText('');
                        }}
                        className="text-[10px] font-semibold text-indigo-600 hover:underline"
                      >
                        Reset Default Text
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={usedAffidavitEdited ? usedAffidavitText : generatedUsedAffidavit}
                    onChange={(e) => {
                      setUsedAffidavitEdited(true);
                      setUsedAffidavitText(e.target.value);
                    }}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[11px] text-[#0F172A] leading-relaxed focus:outline-none focus:border-amber-500"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <div>
                      <label className="block text-[#475569] mb-1 font-medium">
                        Signed By (Seller Signature Name)
                      </label>
                      <input
                        type="text"
                        value={usedAffidavitSignedName}
                        onChange={(e) => setUsedAffidavitSignedName(e.target.value)}
                        placeholder={usedSellerName || 'Typed seller signature'}
                        className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 font-semibold text-[#0F172A] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <label className="flex items-start gap-2 p-2.5 bg-white border border-[#E2E8F0] rounded-lg cursor-pointer sm:mt-5">
                      <input
                        type="checkbox"
                        checked={usedAffidavitConfirmed}
                        onChange={(e) => setUsedAffidavitConfirmed(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-amber-600 mt-0.5"
                      />
                      <span className="text-[11px] font-semibold text-[#0F172A]">
                        Affidavit signed &amp; seller identity verified
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Wholesale Brand Activation Scheme Batch Toggle (Brand New Stock Only) */}
            {stockType === 'new' && (
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activationSchemeEnabled}
                    onChange={(e) => setActivationSchemeEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="flex items-center gap-1.5">
                    <BadgePercent className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-[#0F172A]">
                      Wholesale Brand Activation Scheme
                    </span>
                  </div>
                  <span className="hidden sm:inline text-[11px] text-[#475569]">
                    (Track distributor activation rebate per IMEI across months)
                  </span>
                </label>

                {activationSchemeEnabled && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-[#475569]">
                      Default Batch Scheme %:
                    </span>
                    <div className="flex items-center bg-white border border-emerald-300 rounded-lg px-2 py-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={defaultSchemePercent}
                        onChange={(e) => setDefaultSchemePercent(e.target.value)}
                        className="w-14 text-right font-mono font-bold text-emerald-700 focus:outline-none tabular-nums"
                      />
                      <span className="text-xs font-mono font-bold text-emerald-700 ml-1">%</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pending PO Unit-Tracked Lines (shown when converting a Purchase Order) */}
          {sourcePurchaseOrder && (() => {
            const pendingUnitLines = sourcePurchaseOrder.items.filter(
              (poIt) =>
                poIt.orderedQty - poIt.receivedQty > 0 &&
                poIt.itemType === 'device' &&
                poIt.requiresSerial !== false
            );
            if (pendingUnitLines.length === 0) return null;
            return (
              <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-indigo-900">
                      Converting from PO #{sourcePurchaseOrder.poNumber} — Serialized / IMEI Lines Pending Scan
                    </div>
                    <div className="text-[11px] text-indigo-700">
                      Batch items are pre-loaded below (edit qty for partial delivery). Load unit-tracked items below to scan IMEI / Chassis / Serial numbers:
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {pendingUnitLines.map((poIt) => {
                    const addedInBill = billItems
                      .filter((bi) => bi.sourcePurchaseOrderItemId === poIt.id)
                      .reduce((s, bi) => s + bi.quantity, 0);
                    const remainingToReceive = Math.max(
                      0,
                      poIt.orderedQty - poIt.receivedQty - addedInBill
                    );
                    const isLoaded = activeSourcePOItemId === poIt.id;
                    return (
                      <div
                        key={poIt.id}
                        className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 bg-white ${
                          isLoaded ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-indigo-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] truncate">
                            {poIt.brand} {poIt.modelName} {poIt.variant ? `(${poIt.variant})` : ''}
                          </div>
                          <div className="text-[11px] text-[#475569] font-mono tabular-nums">
                            Ordered: {poIt.orderedQty} · Already Recv: {poIt.receivedQty} ·{' '}
                            <span className="font-bold text-indigo-700">
                              {remainingToReceive} left
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => loadPOUnitLineIntoBuilder(poIt)}
                          disabled={remainingToReceive <= 0}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                            remainingToReceive <= 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isLoaded
                              ? 'bg-indigo-600 text-white'
                              : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {remainingToReceive <= 0
                            ? 'Loaded in Bill'
                            : isLoaded
                            ? `Scanning (${remainingToReceive} left)`
                            : `Load into Scanner (${remainingToReceive} left)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* 2. Category, Product Model & Identifier Entry Builder */}
          <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A] text-xs uppercase tracking-wide">
                2. Select Category, Product Model &amp; Identifiers
              </span>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-lg border border-[#E2E8F0]">
                {(
                  [
                    { id: 'mobile_phone', label: 'Mobile Phones', icon: Smartphone },
                    { id: 'ev_bike', label: 'EV Bikes', icon: Bike },
                    { id: 'home_appliance', label: 'Home Appliances', icon: Tv },
                    { id: 'accessory', label: 'Accessories & Gadgets', icon: Headphones }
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

            {/* Home Appliance Tracking Toggle: Serialized Units vs Batch Quantity */}
            {productCategory === 'home_appliance' && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                <span className="text-[11px] font-semibold text-amber-900">
                  Home Appliance Tracking Mode:
                </span>
                <div className="inline-flex bg-white border border-amber-200 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setApplianceTrackingMode('serialized')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      applianceTrackingMode === 'serialized'
                        ? 'bg-amber-600 text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Serialized Units (Serial #)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApplianceTrackingMode('batch');
                      setAccessoryCategory('Smart Home Appliances');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      applianceTrackingMode === 'batch'
                        ? 'bg-amber-600 text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Batch Quantity (No Serial)
                  </button>
                </div>
              </div>
            )}

            {/* Saved Product Catalog Picker for Devices */}
            {itemType === 'device' && (
              <div className="p-3 bg-white rounded-xl border border-[#E2E8F0] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[#0F172A] font-semibold flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Pick Saved Product Model (Catalog)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsQuickAddModelOpen((prev) => !prev)}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>
                      {isQuickAddModelOpen ? 'Close Quick Add Model' : '+ Quick Add New Phone Model'}
                    </span>
                  </button>
                </div>

                {productModels.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      placeholder="Filter catalog models..."
                      className="sm:col-span-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <select
                      value={selectedModelId}
                      onChange={(e) => handleSelectCatalogModel(e.target.value)}
                      className="sm:col-span-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-[#0F172A] focus:bg-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">-- Select from Product Catalog ({filteredCatalogModels.length}) or enter below --</option>
                      {filteredCatalogModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.brand} {m.modelName} ({m.variant}{m.color ? ` · ${m.color}` : ''})
                          {m.defaultPurchaseCost ? ` — Cost: ${shopSettings.currencySymbol}${m.defaultPurchaseCost.toLocaleString()}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#475569] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] px-3 py-2 rounded-lg border border-dashed border-[#E2E8F0]">
                    <span>No saved phone models in your Product Catalog yet. Use &quot;+ Quick Add New Phone Model&quot; or type specs below.</span>
                  </div>
                )}

                {/* Inline Quick-Add Product Model Box */}
                {isQuickAddModelOpen && (
                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-indigo-200 space-y-2.5">
                    <div className="text-[11px] font-bold text-indigo-700">
                      Quick Add &amp; Save Phone Model to Product Catalog
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                      <div className="sm:col-span-2">
                        <BrandSearchSelect value={quickBrand} onChange={setQuickBrand} />
                      </div>
                      <input
                        type="text"
                        value={quickModelName}
                        onChange={(e) => setQuickModelName(e.target.value)}
                        placeholder="Model Name (e.g. A70) *"
                        className="sm:col-span-2 bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="text"
                        value={quickVariant}
                        onChange={(e) => setQuickVariant(e.target.value)}
                        placeholder="Variant (e.g. 8GB/256GB)"
                        className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="text"
                        value={quickColor}
                        onChange={(e) => setQuickColor(e.target.value)}
                        placeholder="Color"
                        className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={quickDefaultCost}
                        onChange={(e) => setQuickDefaultCost(e.target.value)}
                        placeholder={`Purchase Cost (${shopSettings.currencySymbol})`}
                        className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={quickDefaultWholesale}
                        onChange={(e) => setQuickDefaultWholesale(e.target.value)}
                        placeholder={`Wholesale Price (${shopSettings.currencySymbol})`}
                        className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={quickDefaultRetail}
                        onChange={(e) => setQuickDefaultRetail(e.target.value)}
                        placeholder={`Retail Price (${shopSettings.currencySymbol})`}
                        className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={handleQuickAddModel}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg whitespace-nowrap"
                      >
                        Save &amp; Select Model
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {itemType === 'accessory' && accessories.length > 0 && (
              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Restock Existing {productCategory === 'home_appliance' ? 'Batch Appliance' : 'Accessory'} (Optional)
                </label>
                <select
                  value={selectedExistingAccId}
                  onChange={(e) => handleSelectExistingAccessory(e.target.value)}
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                >
                  <option value="">
                    -- Create New {productCategory === 'home_appliance' ? 'Batch Appliance' : 'Accessory / Gadget'} --
                  </option>
                  {accessories
                    .filter((acc) =>
                      productCategory === 'home_appliance'
                        ? resolveAccessoryCategory(acc) === 'home_appliance'
                        : resolveAccessoryCategory(acc) === 'accessory'
                    )
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.stockQuantity} currently in stock · Cost: {shopSettings.currencySymbol}
                        {acc.costPrice})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Model / Specs Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[#475569] font-medium mb-1">Brand *</label>
                <BrandSearchSelect value={brand} onChange={setBrand} />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  {itemType === 'device' ? 'Model Name *' : 'Item / Product Name *'}
                </label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder={
                    productCategory === 'ev_bike'
                      ? 'e.g. T5 Pro, E8S'
                      : productCategory === 'home_appliance'
                      ? 'e.g. 43" Smart LED TV, Ceiling Fan'
                      : itemType === 'device'
                      ? 'e.g. A70, Spark 20, Reno 14'
                      : 'e.g. 20W Fast Charger, TWS Earbuds'
                  }
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  {productCategory === 'ev_bike'
                    ? 'Battery / Motor Spec'
                    : productCategory === 'home_appliance'
                    ? 'Size / Capacity / Wattage'
                    : itemType === 'device'
                    ? 'Variant (RAM / Storage)'
                    : 'Compatible Models'}
                </label>
                <input
                  type="text"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  placeholder={
                    productCategory === 'ev_bike'
                      ? 'e.g. 60V 20Ah / 1000W'
                      : productCategory === 'home_appliance'
                      ? 'e.g. 43" 4K or 220V'
                      : itemType === 'device'
                      ? 'e.g. 8GB/256GB'
                      : 'e.g. Type-C / Universal'
                  }
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
              </div>

              {itemType === 'device' ? (
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Color / Finish</label>
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="e.g. Titanium Black, Matte Grey"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Sub-Category</label>
                  <select
                    value={accessoryCategory}
                    onChange={(e) => setAccessoryCategory(e.target.value as AccessoryCategory)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                  >
                    {(productCategory === 'home_appliance'
                      ? HOME_APPLIANCE_BATCH_CATEGORIES
                      : ACCESSORY_CATEGORIES
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Warranty, Battery Health, Physical Condition & Kit Checkboxes (ONLY shown when "Used / Second-Hand" is selected) */}
            {itemType === 'device' && stockType === 'used' && (
              <div className="p-3 bg-white rounded-xl border border-amber-200 space-y-3">
                <div className="text-[11px] font-bold text-amber-800">
                  Used / Second-Hand Device Details (Optional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center">
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">Physical Condition</label>
                    <select
                      value={usedCondition}
                      onChange={(e) => setUsedCondition(e.target.value as DeviceCondition)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:outline-none focus:border-indigo-500"
                    >
                      <option value="Pre-Owned">Pre-Owned (Used)</option>
                      <option value="Open Box">Open Box</option>
                      <option value="Refurbished Grade A">Grade A (10/10)</option>
                      <option value="Refurbished Grade B">Grade B (Good)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Battery Health % (Opt.)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={batteryHealth}
                      onChange={(e) => setBatteryHealth(e.target.value)}
                      placeholder="e.g. 92"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Warranty (Months, Opt.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="36"
                      value={warrantyMonths}
                      onChange={(e) => setWarrantyMonths(e.target.value)}
                      placeholder="0"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer pt-3 sm:pt-5">
                    <input
                      type="checkbox"
                      checked={boxIncluded}
                      onChange={(e) => setBoxIncluded(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-semibold text-[#0F172A]">Box Included</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer pt-3 sm:pt-5">
                    <input
                      type="checkbox"
                      checked={chargerIncluded}
                      onChange={(e) => setChargerIncluded(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-semibold text-[#0F172A]">Charger Included</span>
                  </label>
                </div>
              </div>
            )}

            {/* Unit Identifiers (Mobile IMEI / EV Bike Chassis & Motor / Appliance Serial #) OR Batch Quantity */}
            {itemType === 'device' ? (
              <div className="p-3 bg-white rounded-xl border border-[#E2E8F0] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <Barcode className="w-4 h-4 text-indigo-600" />
                    <span>
                      {productCategory === 'ev_bike'
                        ? 'Enter EV Bike Chassis # & Motor / Battery Serial # (Qty Auto-Calculated)'
                        : productCategory === 'home_appliance'
                        ? 'Scan / Enter Product Serial Number (Qty Auto-Calculated)'
                        : 'Scan / Enter IMEI 1 & Optional IMEI 2 (15 Digits · Qty Auto-Calculated)'}
                    </span>
                  </label>
                  {productCategory === 'mobile_phone' && (
                    <button
                      type="button"
                      onClick={() => setShowBulkPaste((prev) => !prev)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {showBulkPaste ? 'Single Unit Scan Mode' : 'Multi-IMEI Bulk Paste'}
                    </button>
                  )}
                </div>

                {productCategory === 'ev_bike' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={chassisInput}
                      onChange={(e) => {
                        setChassisInput(e.target.value);
                        setRepeatImeiConfirmed(false);
                        if (imeiError) setImeiError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          validateAndAddUnit();
                        }
                      }}
                      placeholder="EV Chassis Number * (e.g. CHS-YAD-2026-01)"
                      className="sm:col-span-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      value={motorInput}
                      onChange={(e) => {
                        setMotorInput(e.target.value);
                        if (imeiError) setImeiError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          validateAndAddUnit();
                        }
                      }}
                      placeholder="Motor / Battery Serial # (Optional)"
                      className="sm:col-span-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={validateAndAddUnit}
                      className="sm:col-span-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Bike</span>
                    </button>
                  </div>
                ) : productCategory === 'home_appliance' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={serialInput}
                      onChange={(e) => {
                        setSerialInput(e.target.value);
                        setRepeatImeiConfirmed(false);
                        if (imeiError) setImeiError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          validateAndAddUnit();
                        }
                      }}
                      placeholder="Appliance Serial Number * (e.g. SN-ITL-43TV-01)"
                      className="sm:col-span-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateApplianceSn}
                      className="sm:col-span-2 px-2.5 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] font-semibold rounded-lg whitespace-nowrap"
                    >
                      Auto SN
                    </button>
                    <button
                      type="button"
                      onClick={validateAndAddUnit}
                      className="sm:col-span-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Unit</span>
                    </button>
                  </div>
                ) : !showBulkPaste ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      ref={imei1Ref}
                      type="text"
                      maxLength={15}
                      value={imei1Input}
                      onChange={(e) => {
                        setImei1Input(e.target.value.replace(/\D/g, ''));
                        setRepeatImeiConfirmed(false);
                        if (imeiError) setImeiError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          validateAndAddUnit();
                        }
                      }}
                      placeholder="Primary IMEI 1 (15 digits) *"
                      className="sm:col-span-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      maxLength={15}
                      value={imei2Input}
                      onChange={(e) => {
                        setImei2Input(e.target.value.replace(/\D/g, ''));
                        setRepeatImeiConfirmed(false);
                        if (imeiError) setImeiError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          validateAndAddUnit();
                        }
                      }}
                      placeholder="Secondary IMEI 2 / eSIM (Optional)"
                      className="sm:col-span-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={validateAndAddUnit}
                      className="sm:col-span-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Unit</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={bulkImeiText}
                      onChange={(e) => setBulkImeiText(e.target.value)}
                      placeholder="Paste 15-digit IMEIs (one per line, or 'IMEI1, IMEI2' on a line for dual-SIM phones)..."
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 font-mono text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleBulkAddImeis}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg"
                      >
                        Validate &amp; Add All Units
                      </button>
                    </div>
                  </div>
                )}

                {activeImeiConflict && (
                  <div
                    className={`p-3 rounded-xl border space-y-2 text-[11px] ${
                      activeImeiConflict.match.hasInStockDevice ||
                      activeImeiConflict.match.inCurrentDraft
                        ? 'bg-rose-50 border-rose-300 text-rose-950'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            activeImeiConflict.match.hasInStockDevice ||
                            activeImeiConflict.match.inCurrentDraft
                              ? 'text-rose-600'
                              : 'text-amber-700'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-bold">
                            {activeImeiConflict.match.primaryStatusLabel} ·{' '}
                            {activeImeiConflict.match.headline}
                          </div>
                          {activeImeiConflict.match.detailLine && (
                            <div className="text-[10px] opacity-90 mt-0.5">
                              {activeImeiConflict.match.detailLine}
                            </div>
                          )}
                        </div>
                      </div>
                      {!activeImeiConflict.match.inCurrentDraft && (
                        <button
                          type="button"
                          onClick={() => setPreviousImeiPreview(activeImeiConflict)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#E2E8F0] text-[#0F172A] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-600" />
                          <span>View Previous Record</span>
                        </button>
                      )}
                    </div>

                    {!activeImeiConflict.match.hasInStockDevice &&
                      !activeImeiConflict.match.inCurrentDraft && (
                        <label className="flex items-start gap-2 pt-1.5 border-t border-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={repeatImeiConfirmed}
                            onChange={(e) => {
                              setRepeatImeiConfirmed(e.target.checked);
                              if (e.target.checked && imeiError) setImeiError(null);
                            }}
                            className="w-4 h-4 rounded border-amber-400 text-amber-600 mt-0.5"
                          />
                          <span className="font-semibold text-amber-950">
                            Verified previous history — allow repeat buyback / stock-in
                          </span>
                        </label>
                      )}
                  </div>
                )}

                {imeiError && (
                  <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-[11px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{imeiError}</span>
                  </div>
                )}

                {scannedUnits.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {scannedUnits.map((unit, idx) => (
                      <span
                        key={unit.imei1}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg font-mono text-[11px] font-semibold"
                      >
                        <span className="text-indigo-400">#{idx + 1}</span>
                        <span>
                          {unit.chassisNumber
                            ? `Chassis: ${unit.chassisNumber}`
                            : unit.serialNumber
                            ? `SN: ${unit.serialNumber}`
                            : unit.imei1}
                        </span>
                        {unit.motorOrBatterySerial && (
                          <span className="text-[10px] text-emerald-700 border-l border-indigo-200 pl-1.5">
                            Motor: {unit.motorOrBatterySerial}
                          </span>
                        )}
                        {unit.imei2 && (
                          <span className="text-[10px] text-indigo-500 border-l border-indigo-200 pl-1.5">
                            IMEI2: {unit.imei2}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveUnit(unit.imei1)}
                          className="text-indigo-500 hover:text-rose-600"
                          title="Remove Unit"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={manualQuantity}
                    onChange={(e) => setManualQuantity(e.target.value)}
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Barcode / SKU (Optional)
                  </label>
                  <input
                    type="text"
                    value={accessoryBarcode}
                    onChange={(e) => setAccessoryBarcode(e.target.value)}
                    placeholder="Auto-generated if left blank"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Pricing, Warranty & Add Line Action */}
            <div
              className={`grid grid-cols-2 ${
                stockType === 'used' && itemType === 'device' && productCategory === 'mobile_phone'
                  ? 'sm:grid-cols-6'
                  : 'sm:grid-cols-7'
              } gap-3 items-end pt-1`}
            >
              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Qty {itemType === 'device' ? '(Auto)' : ''}
                </label>
                <div className="w-full bg-slate-100 border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono font-bold tabular-nums">
                  {currentQty}
                </div>
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Unit Cost ({shopSettings.currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={unitCostPrice}
                  onChange={(e) => setUnitCostPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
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
                  placeholder="0.00"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[#475569] font-medium mb-1">
                  Retail Sale ({shopSettings.currencySymbol})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={suggestedRetailPrice}
                  onChange={(e) => setSuggestedRetailPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              {itemType === 'device' && productCategory === 'mobile_phone' ? (
                stockType === 'new' ? (
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      Scheme % {activationSchemeEnabled ? `(Def ${resolvedDefaultSchemePct}%)` : '(Opt)'}
                    </label>
                    <div className="flex items-center bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-2 focus-within:border-emerald-500">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={itemSchemePercent}
                        onChange={(e) => setItemSchemePercent(e.target.value)}
                        placeholder={activationSchemeEnabled ? defaultSchemePercent : '0'}
                        className="w-full bg-transparent text-[#0F172A] font-mono focus:outline-none tabular-nums"
                      />
                      <span className="text-[11px] font-mono text-[#475569]">%</span>
                    </div>
                  </div>
                ) : null
              ) : (
                <div>
                  <label className="block text-[#475569] font-medium mb-1">
                    Warranty (Months)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    placeholder="12"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-[#475569] font-medium mb-1">Line Total</label>
                <div className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-indigo-700 font-mono font-bold tabular-nums">
                  {shopSettings.currencySymbol}{(currentQty * currentCost).toLocaleString()}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddItemToBill}
                className="col-span-2 sm:col-span-1 w-full min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add to Bill</span>
              </button>
            </div>
          </div>

          {/* Bill Items Table + Mobile Cards */}
          {billItems.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F172A]">
                  Bill Items ({billItems.reduce((s, i) => s + i.quantity, 0)} Units)
                </span>
                <span className="text-[11px] text-[#475569]">
                  Will be added to Inventory on Save
                </span>
              </div>

              {/* Mobile Bill Item Cards */}
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {billItems.map((item) => {
                  const itemCat: ProductCategory =
                    item.productCategory ||
                    (item.itemType === 'accessory' ? 'accessory' : 'mobile_phone');
                  const catMeta = PRODUCT_CATEGORY_META[itemCat];
                  const isEditableBatch = item.itemType === 'accessory';
                  return (
                    <div key={item.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#0F172A] text-sm">
                              {item.brand} {item.modelName}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#475569] mt-0.5">
                            {item.variant} {item.color ? `· ${item.color}` : ''}
                            {item.warrantyMonths > 0 ? ` · ${item.warrantyMonths}m warr.` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBillItem(item.id)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#475569] hover:text-rose-600 rounded-lg border border-[#E2E8F0]"
                          title="Remove line item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {item.itemType === 'device' && (
                        <div className="text-[11px] font-mono text-indigo-700 bg-indigo-50/60 border border-indigo-100 rounded-lg p-2 break-all">
                          {item.quantity} Unit{item.quantity > 1 ? 's' : ''}:{' '}
                          {(item.imeiEntries && item.imeiEntries.length > 0
                            ? item.imeiEntries.map((u) =>
                                u.chassisNumber
                                  ? `Chassis: ${u.chassisNumber}`
                                  : u.serialNumber
                                  ? `SN: ${u.serialNumber}`
                                  : u.imei2
                                  ? `${u.imei1}/${u.imei2}`
                                  : u.imei1
                              )
                            : item.imeis
                          ).join(', ')}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                        <div>
                          <div className="text-[10px] text-[#475569]">Qty</div>
                          {isEditableBatch ? (
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateBillBatchItem(item.id, {
                                  quantity: parseInt(e.target.value, 10) || 1
                                })
                              }
                              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1.5 font-mono font-bold tabular-nums"
                            />
                          ) : (
                            <div className="font-mono font-bold text-[#0F172A] pt-1">{item.quantity}</div>
                          )}
                        </div>
                        <div>
                          <div className="text-[10px] text-[#475569]">Unit Cost</div>
                          {isEditableBatch ? (
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.unitCostPrice}
                              onChange={(e) =>
                                handleUpdateBillBatchItem(item.id, {
                                  unitCostPrice: parseFloat(e.target.value) || 0
                                })
                              }
                              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1.5 font-mono tabular-nums"
                            />
                          ) : (
                            <div className="font-mono text-[#0F172A] pt-1 tabular-nums">
                              {shopSettings.currencySymbol}{item.unitCostPrice.toLocaleString()}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-[#475569]">Line Total</div>
                          <div className="font-mono font-bold text-indigo-700 pt-1 tabular-nums">
                            {shopSettings.currencySymbol}{item.lineTotal.toLocaleString()}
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
                      <th className="py-2 px-3">Item &amp; Specs</th>
                      <th className="py-2 px-3">IMEIs / Details</th>
                      <th className="py-2 px-3 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Cost</th>
                      <th className="py-2 px-3 text-right">Wholesale</th>
                      <th className="py-2 px-3 text-right">Retail</th>
                      <th className="py-2 px-3 text-right">Line Total</th>
                      <th className="py-2 px-2 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {billItems.map((item) => {
                      const itemCat: ProductCategory =
                        item.productCategory ||
                        (item.itemType === 'accessory' ? 'accessory' : 'mobile_phone');
                      const catMeta = PRODUCT_CATEGORY_META[itemCat];
                      const isEditableBatch = item.itemType === 'accessory';
                      return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#0F172A]">
                              {item.brand} {item.modelName}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#475569] flex items-center gap-1.5 flex-wrap">
                            <span>
                              {item.variant} {item.color ? `· ${item.color}` : ''}
                            </span>
                            {item.warrantyMonths > 0 && (
                              <span className="font-mono text-indigo-600">
                                · {item.warrantyMonths}m warr.
                              </span>
                            )}
                            {item.itemType === 'device' &&
                              itemCat === 'mobile_phone' &&
                              (item.schemePercent ?? resolvedDefaultSchemePct) > 0 && (
                                <span className="px-1.5 py-0.2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded text-[10px] font-mono font-semibold">
                                  {item.schemePercent ?? resolvedDefaultSchemePct}% Scheme
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {item.itemType === 'device' ? (
                            <div className="space-y-0.5">
                              <div className="font-mono text-[11px] text-indigo-700 font-semibold">
                                {item.quantity} Unit{item.quantity > 1 ? 's' : ''}
                              </div>
                              <div className="text-[10px] font-mono text-[#475569] truncate max-w-[260px]">
                                {(item.imeiEntries && item.imeiEntries.length > 0
                                  ? item.imeiEntries.map((u) => {
                                      if (u.chassisNumber) {
                                        return u.motorOrBatterySerial
                                          ? `Chassis: ${u.chassisNumber} / Motor: ${u.motorOrBatterySerial}`
                                          : `Chassis: ${u.chassisNumber}`;
                                      }
                                      if (u.serialNumber) return `SN: ${u.serialNumber}`;
                                      return u.imei2 ? `${u.imei1} / ${u.imei2}` : u.imei1;
                                    })
                                  : item.imeis
                                ).join(', ')}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#475569]">
                              {item.accessoryCategory}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums">
                          {isEditableBatch ? (
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateBillBatchItem(item.id, {
                                  quantity: parseInt(e.target.value, 10) || 1
                                })
                              }
                              className="w-16 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-1 font-mono font-bold tabular-nums focus:bg-white focus:outline-none focus:border-indigo-500"
                            />
                          ) : (
                            item.quantity
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {isEditableBatch ? (
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.unitCostPrice}
                              onChange={(e) =>
                                handleUpdateBillBatchItem(item.id, {
                                  unitCostPrice: parseFloat(e.target.value) || 0
                                })
                              }
                              className="w-24 text-right bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 font-mono tabular-nums focus:bg-white focus:outline-none focus:border-indigo-500"
                            />
                          ) : (
                            `${shopSettings.currencySymbol}${item.unitCostPrice.toLocaleString()}`
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-indigo-700 tabular-nums">
                          {item.suggestedWholesalePrice && item.suggestedWholesalePrice > 0
                            ? `${shopSettings.currencySymbol}${item.suggestedWholesalePrice.toLocaleString()}`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#475569] tabular-nums">
                          {shopSettings.currencySymbol}{item.suggestedRetailPrice.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                          {shopSettings.currencySymbol}{item.lineTotal.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveBillItem(item.id)}
                            className="p-1 text-[#475569] hover:text-rose-600 rounded"
                            title="Remove line item"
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

            {/* Bill Notes */}
            <div className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-sm">
              <label className="block text-[#475569] font-medium mb-1">
                Bill Notes / Remarks (Optional)
              </label>
              <input
                type="text"
                value={billNotes}
                onChange={(e) => setBillNotes(e.target.value)}
                placeholder="e.g. PTA Approved stock, 7 days checking warranty..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            {billItems.length === 0 && isCurrentBuilderValid && (
              <div className="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg p-2.5">
                Ready item ({resolvedBrand} {modelName} × {currentQty}) will be added automatically when you click Save Purchase Bill, or click &quot;Add to Bill&quot; above to add more models.
              </div>
            )}
          </div>
        </div>

        {/* Payment Summary & Action Footer (Bottom of scrollable form on mobile <md, pinned bottom bar on desktop md+) */}
        <div className="shrink-0 bg-white border-t border-[#E2E8F0] px-3 sm:px-4 md:px-6 py-4 md:py-3 pb-safe mt-2 md:mt-0 md:shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
          <div className="max-w-6xl mx-auto space-y-2.5">
            {formError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
              {/* Payment Mode & Paid Amount Controls */}
              <div className="lg:col-span-7 flex flex-wrap items-center gap-2.5">
                {/* Payment Account Selector */}
                <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setPaymentAccount('cash')}
                    className={`py-1.5 px-2.5 rounded-md font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                      paymentAccount === 'cash'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Cash in Hand</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentAccount('bank')}
                    className={`py-1.5 px-2.5 rounded-md font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                      paymentAccount === 'bank'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Bank / Wallet</span>
                  </button>
                </div>

                {paymentAccount === 'bank' && paidNum > 0 && (
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[#0F172A] focus:bg-white focus:outline-none focus:border-indigo-500"
                  >
                    {availableBanks.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                )}

                {/* Discount Received */}
                <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1">
                  <span className="text-[#475569] whitespace-nowrap">Disc:</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={discountReceived}
                    onChange={(e) => setDiscountReceived(e.target.value)}
                    className="w-20 bg-transparent text-right font-mono font-semibold text-emerald-700 focus:outline-none tabular-nums"
                  />
                </div>

                {/* Paid Amount Input + Shortcuts */}
                <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1">
                  <span className="text-[#475569] whitespace-nowrap">Paid:</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder="0"
                    className="w-24 bg-transparent text-right font-mono font-bold text-[#0F172A] focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setPaidAmount(grandTotal.toString())}
                    className="text-[10px] font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    Full
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidAmount('0')}
                    className="text-[10px] font-semibold text-rose-600 hover:underline whitespace-nowrap"
                  >
                    Credit
                  </button>
                </div>
              </div>

              {/* Totals + Save Purchase Bill CTA */}
              <div className="lg:col-span-5 flex flex-wrap items-center justify-between lg:justify-end gap-3">
                <div className="flex items-center gap-3 text-xs">
                  {estimatedTotalSchemePool > 0 && (
                    <div className="hidden md:block">
                      <div className="text-[10px] text-emerald-700 font-semibold">Scheme Pool</div>
                      <div className="text-xs font-bold font-mono text-emerald-600 tabular-nums">
                        +{shopSettings.currencySymbol}{estimatedTotalSchemePool.toLocaleString()}
                      </div>
                    </div>
                  )}
                  <div className="hidden sm:block">
                    <div className="text-[10px] text-[#475569]">Subtotal</div>
                    <div className="text-xs font-bold font-mono text-[#0F172A] tabular-nums">
                      {shopSettings.currencySymbol}{subtotal.toLocaleString()}
                    </div>
                  </div>
                  <div className="sm:border-l sm:border-[#E2E8F0] sm:pl-3">
                    <div className="text-[10px] text-[#475569]">Grand Total</div>
                    <div className="text-base font-bold font-mono text-indigo-700 tabular-nums">
                      {shopSettings.currencySymbol}{grandTotal.toLocaleString()}
                    </div>
                  </div>
                  <div className="border-l border-[#E2E8F0] pl-3">
                    <div className="text-[10px] text-rose-600 font-semibold">Remaining Balance</div>
                    <div className="text-sm font-bold font-mono text-rose-600 tabular-nums">
                      {shopSettings.currencySymbol}{remainingBalance.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto lg:ml-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] sm:min-h-0 px-3.5 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] font-medium rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save Purchase Bill</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Printable Used Phone Seller Affidavit Preview Modal */}
      {isAffidavitPreviewOpen && stockType === 'used' && (
        <div className="fixed inset-0 z-[75] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-3xl w-full flex flex-col shadow-2xl overflow-hidden max-h-[94dvh] pb-safe print:max-h-none print:shadow-none print:border-0 print:rounded-none">
            <div className="no-print px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileCheck2 className="w-4 h-4 text-amber-600 shrink-0" />
                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                  Used Phone Seller Affidavit Preview
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsWhatsAppAffidavitOpen(true)}
                  className="px-3.5 min-h-[40px] sm:min-h-0 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 min-h-[40px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Affidavit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAffidavitPreviewOpen(false)}
                  className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 p-4 sm:p-6 bg-slate-100 print:p-0 print:bg-white">
              <div className="printable-area bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-5 text-xs text-slate-800 print:border-0 print:rounded-none">
                <div className="flex flex-col sm:flex-row justify-between gap-3 pb-4 border-b-2 border-slate-800">
                  <div>
                    <h1 className="text-lg font-extrabold text-slate-900">
                      {shopSettings.shopName}
                    </h1>
                    {shopSettings.address && (
                      <p className="text-[11px] text-slate-600 mt-0.5">{shopSettings.address}</p>
                    )}
                    {shopSettings.phone && (
                      <p className="text-[11px] font-mono text-slate-600">
                        Tel: {shopSettings.phone}
                      </p>
                    )}
                  </div>
                  <div className="sm:text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-bold text-[11px] uppercase">
                      Used Phone Purchase Affidavit
                    </span>
                    <div className="text-[11px] font-mono text-slate-500 mt-1.5">
                      Bill #{billNumber} · Date: {purchaseDate}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Seller Identity
                    </div>
                    <div className="font-bold text-sm text-slate-900">
                      {usedSellerName.trim() || 'Not Entered'}
                    </div>
                    <div className="font-mono text-slate-700">
                      CNIC: {usedSellerCnic.trim() || 'Not Entered'}
                    </div>
                    <div className="font-mono text-slate-700">
                      Phone: {usedSellerPhone.trim() || 'Not Entered'}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Device &amp; Purchase Price
                    </div>
                    <div className="font-bold text-sm text-slate-900">
                      {billItems[0]
                        ? `${billItems[0].brand} ${billItems[0].modelName}`
                        : `${resolvedBrand} ${modelName || 'Used Phone'}`}
                    </div>
                    <div className="font-mono text-indigo-700 font-bold">
                      IMEI:{' '}
                      {billItems[0]
                        ? billItems[0].imeis.join(', ')
                        : scannedUnits.map((u) => u.imei1).join(', ') || 'Pending IMEI'}
                    </div>
                    <div className="font-mono font-bold text-slate-900">
                      Price: {shopSettings.currencySymbol}
                      {(grandTotal > 0 ? grandTotal : currentQty * currentCost).toLocaleString()}
                    </div>
                  </div>
                </div>

                {(usedCnicFrontPhoto || usedCnicBackPhoto || usedSellerPhoto) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      { label: 'CNIC Front Photo', src: usedCnicFrontPhoto },
                      { label: 'CNIC Back Photo', src: usedCnicBackPhoto },
                      { label: 'Seller Photo', src: usedSellerPhoto }
                    ].map((ph, idx) => (
                      <div
                        key={idx}
                        className="border border-slate-200 rounded-xl p-2 bg-slate-50 space-y-1"
                      >
                        <div className="text-[10px] font-bold text-slate-700">{ph.label}</div>
                        {ph.src ? (
                          <img
                            src={ph.src}
                            alt={ph.label}
                            className="w-full h-32 object-contain bg-white rounded-lg border border-slate-200"
                          />
                        ) : (
                          <div className="w-full h-32 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center text-[11px] text-slate-400">
                            Not Uploaded
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-4 bg-slate-50 border border-slate-300 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      OWNERSHIP &amp; NON-STOLEN AFFIDAVIT DECLARATION
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        usedAffidavitConfirmed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {usedAffidavitConfirmed ? 'Verified & Signed' : 'Pending Confirmation'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                    {usedAffidavitEdited ? usedAffidavitText : generatedUsedAffidavit}
                  </p>
                </div>

                <div className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-600">
                  <div>
                    <div className="font-bold text-slate-900">
                      Seller Signature:{' '}
                      {usedAffidavitSignedName.trim() || usedSellerName.trim() || '__________________'}
                    </div>
                    <div className="mt-6 border-t border-slate-400 pt-1 text-[11px]">
                      Seller Signature / Thumb Impression
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="font-bold text-slate-900">{shopSettings.shopName}</div>
                    <div className="mt-6 border-t border-slate-400 pt-1 text-[11px]">
                      Authorized Verification Officer
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <PreviousImeiRecordModal
        isOpen={Boolean(previousImeiPreview)}
        onClose={() => setPreviousImeiPreview(null)}
        match={previousImeiPreview?.match || null}
        queriedCode={previousImeiPreview?.code}
      />

      <WhatsAppShareModal
        isOpen={isWhatsAppAffidavitOpen}
        onClose={() => setIsWhatsAppAffidavitOpen(false)}
        title="WhatsApp Used Phone Affidavit Preview"
        subtitle={`Bill #${billNumber} · Seller: ${usedSellerName.trim() || 'Not Entered'}`}
        initialPhone={usedSellerPhone.trim()}
        initialMessage={buildTradeInAffidavitWhatsAppMessage(
          {
            mode: 'used_purchase',
            referenceLabel: `Bill #${billNumber}`,
            date: purchaseDate,
            sellerName: usedSellerName.trim() || 'Not Entered',
            sellerPhone: usedSellerPhone.trim(),
            sellerCnic: usedSellerCnic.trim(),
            brand: billItems[0]?.brand || resolvedBrand,
            modelName: billItems[0]?.modelName || modelName || 'Used Phone',
            variant: billItems[0]?.variant || variant,
            color: billItems[0]?.color || color,
            condition: billItems[0]?.condition || usedCondition,
            imei1: billItems[0]
              ? billItems[0].imeiEntries?.[0]?.imei1 || billItems[0].imeis[0] || ''
              : scannedUnits[0]?.imei1 || scannedUnits[0]?.serialNumber || '',
            agreedValue: grandTotal > 0 ? grandTotal : currentQty * currentCost,
            affidavitText: usedAffidavitEdited ? usedAffidavitText : generatedUsedAffidavit,
            affidavitConfirmed: usedAffidavitConfirmed,
            affidavitSignedName: usedAffidavitSignedName.trim() || usedSellerName.trim(),
            notes: billNotes.trim()
          },
          shopSettings
        )}
        shopSettings={shopSettings}
      />
    </div>
  );
};
