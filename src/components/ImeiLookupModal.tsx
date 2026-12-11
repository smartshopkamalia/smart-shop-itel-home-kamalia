import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  Smartphone,
  ShieldCheck,
  Calendar,
  Truck,
  Printer,
  ShoppingCart,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Repeat
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import {
  DeviceItem,
  PurchaseBill,
  PurchaseReturn,
  SaleInvoice,
  SaleReturn
} from '../types/inventory';
import { SellerVerificationModal } from './SellerVerificationModal';
import {
  PRODUCT_CATEGORY_META,
  resolveDeviceCategory,
  getDeviceIdentifiers
} from '../utils/categoryHelpers';
import { hasSellerVerificationData } from '../utils/sellerVerificationHelpers';
import { buildCompleteImeiLifecycle } from '../utils/imeiAndCustomerHistoryHelpers';
import { ImeiLifecycleTimeline } from './ImeiLifecycleTimeline';

interface ImeiLookupModalProps {
  initialImei?: string;
  isOpen: boolean;
  onClose: () => void;
  onOpenLabelModal: (device: DeviceItem) => void;
  onViewInvoice: (invoice: SaleInvoice) => void;
  onViewPurchaseBill?: (bill: PurchaseBill) => void;
  onViewSaleReturn?: (saleReturn: SaleReturn) => void;
  onViewPurchaseReturn?: (purchaseReturn: PurchaseReturn) => void;
  setActiveTab: (tab: string) => void;
}

export const ImeiLookupModal: React.FC<ImeiLookupModalProps> = ({
  initialImei = '',
  isOpen,
  onClose,
  onOpenLabelModal,
  onViewInvoice,
  onViewPurchaseBill,
  onViewSaleReturn,
  onViewPurchaseReturn,
  setActiveTab
}) => {
  const {
    devices,
    invoices,
    purchaseBills,
    saleReturns,
    purchaseReturns,
    warrantyClaims,
    repairs,
    addToCart,
    hasPermission,
    shopSettings
  } = useInventory();
  const canViewCostAndProfit = hasPermission('viewCostAndProfit');
  const [query, setQuery] = useState(initialImei);
  const [activeQuery, setActiveQuery] = useState(initialImei);
  const [searchedDevice, setSearchedDevice] = useState<DeviceItem | null>(null);
  const [searched, setSearched] = useState(false);
  const [showVerificationPrint, setShowVerificationPrint] = useState(false);

  const doSearch = (code: string) => {
    const clean = code.trim().toLowerCase();
    setActiveQuery(code.trim());
    if (!clean) {
      setSearchedDevice(null);
      setSearched(false);
      return;
    }

    const found = devices.find(
      (d) =>
        d.imei1.toLowerCase() === clean ||
        (d.imei2 && d.imei2.toLowerCase() === clean) ||
        (d.chassisNumber && d.chassisNumber.toLowerCase() === clean) ||
        (d.motorOrBatterySerial && d.motorOrBatterySerial.toLowerCase() === clean) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === clean) ||
        d.barcode.toLowerCase() === clean
    );

    setSearchedDevice(found || null);
    setSearched(true);
  };

  useEffect(() => {
    if (isOpen && initialImei) {
      setQuery(initialImei);
      doSearch(initialImei);
    } else if (isOpen && !initialImei) {
      setQuery('');
      setActiveQuery('');
      setSearchedDevice(null);
      setSearched(false);
    }
  }, [initialImei, isOpen]);

  const lifecycle = useMemo(() => {
    if (!searched || !activeQuery) return null;
    return buildCompleteImeiLifecycle(activeQuery, {
      devices,
      invoices,
      purchaseBills,
      saleReturns,
      purchaseReturns,
      warrantyClaims,
      repairs
    });
  }, [
    searched,
    activeQuery,
    devices,
    invoices,
    purchaseBills,
    saleReturns,
    purchaseReturns,
    warrantyClaims,
    repairs
  ]);

  if (!isOpen) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doSearch(query);
  };

  // Find active invoice if currently marked Sold
  const soldInvoice = searchedDevice?.soldInvoiceId
    ? invoices.find((inv) => inv.invoiceNumber === searchedDevice.soldInvoiceId)
    : null;

  // Calculate warranty expiry if sold
  let daysLeftInWarranty = 0;
  if (searchedDevice?.soldDate && searchedDevice?.warrantyMonths) {
    const soldTime = new Date(searchedDevice.soldDate).getTime();
    const expiryTime = soldTime + searchedDevice.warrantyMonths * 30 * 24 * 60 * 60 * 1000;
    const now = new Date().getTime();
    daysLeftInWarranty = Math.max(0, Math.ceil((expiryTime - now) / (1000 * 60 * 60 * 24)));
  }

  const handleSellNow = () => {
    if (!searchedDevice) return;
    const cat = resolveDeviceCategory(searchedDevice);
    addToCart({
      id: `cart-${searchedDevice.id}`,
      type: 'device',
      itemId: searchedDevice.id,
      productCategory: cat,
      title: `${searchedDevice.brand} ${searchedDevice.modelName}`,
      subtitle: `${searchedDevice.variant} · ${searchedDevice.color}`,
      imei: cat === 'mobile_phone' ? searchedDevice.imei1 : undefined,
      chassisNumber:
        cat === 'ev_bike' ? searchedDevice.chassisNumber || searchedDevice.imei1 : undefined,
      motorOrBatterySerial:
        cat === 'ev_bike' ? searchedDevice.motorOrBatterySerial : undefined,
      serialNumber:
        cat === 'home_appliance'
          ? searchedDevice.serialNumber || searchedDevice.imei1
          : searchedDevice.serialNumber,
      unitPrice: searchedDevice.sellingPrice,
      costPrice: searchedDevice.purchaseCost,
      quantity: 1,
      discount: 0,
      warrantyMonths: searchedDevice.warrantyMonths,
      availableStock: 1
    });
    onClose();
    setActiveTab('pos');
  };

  const hasAnyLifecycleEvents = Boolean(lifecycle && lifecycle.events.length > 0);

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">
                IMEI, Chassis &amp; Serial Verification
              </h3>
              <p className="text-xs text-[#475569] truncate">
                Complete multi-cycle history across Purchase, Sale, Returns &amp; Re-Sales
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="Close IMEI lookup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Search input */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter IMEI, Chassis #, Serial # or barcode..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl pl-9 pr-24 min-h-[46px] sm:min-h-0 sm:py-2.5 text-xs sm:text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500"
              autoFocus
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 min-h-[36px] sm:min-h-0 sm:py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs rounded-lg transition-colors"
            >
              Verify
            </button>
          </form>

          {/* Search Results */}
          {searched && (
            <div className="space-y-4">
              {searchedDevice ? (
                <div className="space-y-4">
                  {/* Status Header Banner */}
                  <div
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      searchedDevice.status === 'In Stock'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : searchedDevice.status === 'Sold'
                        ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-xs uppercase tracking-wide">
                          Current Status: {searchedDevice.status}
                        </div>
                        <div className="text-[11px] opacity-80">
                          {lifecycle && lifecycle.summary.saleReturnCount > 0
                            ? `Returned ${lifecycle.summary.saleReturnCount}x · Sold ${lifecycle.summary.saleCount}x across store history`
                            : 'Verified authentic record in store ledger'}
                        </div>
                      </div>
                    </div>

                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#0F172A] shrink-0">
                      {searchedDevice.condition}
                    </span>
                  </div>

                  {/* Device Details Grid */}
                  <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-2 border-b border-[#E2E8F0] pb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#0F172A]">
                            {searchedDevice.brand} {searchedDevice.modelName}
                          </span>
                          {(() => {
                            const cat = resolveDeviceCategory(searchedDevice);
                            const catMeta = PRODUCT_CATEGORY_META[cat];
                            return (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${catMeta.badgeClass}`}
                              >
                                {catMeta.label}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="text-[#475569] mt-0.5">
                          {searchedDevice.variant} · {searchedDevice.color}
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0">
                        {(() => {
                          const soldLine = soldInvoice?.items.find(
                            (it) =>
                              it.itemId === searchedDevice.id ||
                              (it.imei && it.imei.toLowerCase() === searchedDevice.imei1.toLowerCase())
                          );
                          const effectiveSale =
                            searchedDevice.status === 'Sold' && soldLine
                              ? soldLine.quantity > 0
                                ? soldLine.total / soldLine.quantity
                                : soldLine.unitPrice
                              : searchedDevice.sellingPrice;
                          const profit = +(effectiveSale - searchedDevice.purchaseCost).toFixed(2);
                          return (
                            <>
                              <div className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                                {shopSettings.currencySymbol}
                                {effectiveSale.toFixed(2)}
                              </div>
                              {canViewCostAndProfit && (
                                <>
                                  <div className="text-[11px] font-mono text-[#475569] tabular-nums">
                                    {searchedDevice.isTradeIn ? 'Trade-In Cost' : 'Cost'}:{' '}
                                    {shopSettings.currencySymbol}
                                    {searchedDevice.purchaseCost.toFixed(2)}
                                  </div>
                                  <div
                                    className={`text-[11px] font-mono font-bold tabular-nums ${
                                      profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {searchedDevice.status === 'Sold' ? 'Realized Profit' : 'Est. Profit'}:{' '}
                                    {profit >= 0 ? '+' : ''}
                                    {shopSettings.currencySymbol}
                                    {profit.toFixed(2)}
                                  </div>
                                </>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Identifiers */}
                    {(() => {
                      const cat = resolveDeviceCategory(searchedDevice);
                      const idInfo = getDeviceIdentifiers(searchedDevice);
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px]">
                          <div className="p-2 bg-white rounded border border-[#E2E8F0] break-all">
                            <span className="text-[#475569] block text-[10px] uppercase">
                              {idInfo.primaryLabel}
                            </span>
                            <span className="text-indigo-600 font-bold">{idInfo.primaryValue}</span>
                          </div>

                          <div className="p-2 bg-white rounded border border-[#E2E8F0] break-all">
                            <span className="text-[#475569] block text-[10px] uppercase">
                              {idInfo.secondaryLabel ||
                                (cat === 'ev_bike' ? 'Motor / Battery #' : 'IMEI 2 / EID')}
                            </span>
                            <span className="text-[#0F172A]">
                              {idInfo.secondaryValue || 'Not recorded'}
                            </span>
                          </div>

                          <div className="p-2 bg-white rounded border border-[#E2E8F0] break-all">
                            <span className="text-[#475569] block text-[10px]">BARCODE / REF</span>
                            <span className="text-[#0F172A]">{searchedDevice.barcode || 'N/A'}</span>
                          </div>

                          <div className="p-2 bg-white rounded border border-[#E2E8F0]">
                            <span className="text-[#475569] block text-[10px]">
                              {cat === 'mobile_phone' ? 'BATTERY HEALTH' : 'WARRANTY COVERAGE'}
                            </span>
                            <span className="text-emerald-600 font-bold">
                              {cat === 'mobile_phone'
                                ? searchedDevice.batteryHealth !== undefined
                                  ? `${searchedDevice.batteryHealth}% Capacity`
                                  : '100% (New)'
                                : `${searchedDevice.warrantyMonths} Months`}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Provenance */}
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5 text-[#475569]">
                      <div className="flex justify-between gap-2">
                        <span className="flex items-center gap-1.5 shrink-0">
                          <Truck className="w-3.5 h-3.5 text-slate-400" /> Distributor / Supplier:
                        </span>
                        <span className="text-[#0F172A] font-medium text-right truncate">
                          {searchedDevice.supplierName || 'Wholesale Supplier'}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2">
                        <span className="flex items-center gap-1.5 shrink-0">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" /> Received On:
                        </span>
                        <span className="font-mono text-[#0F172A]">
                          {searchedDevice.purchaseDate}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2">
                        <span className="flex items-center gap-1.5 shrink-0">
                          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> Store Warranty:
                        </span>
                        <span className="font-mono text-[#0F172A]">
                          {searchedDevice.warrantyMonths} Months Coverage
                        </span>
                      </div>
                    </div>

                    {/* Trade-In / Used Phone Seller Verification & Affidavit */}
                    {hasSellerVerificationData(searchedDevice) && (
                      <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5 text-[#0F172A]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-amber-900">
                            {searchedDevice.isTradeIn ? (
                              <Repeat className="w-3.5 h-3.5 text-amber-700" />
                            ) : (
                              <FileCheck2 className="w-3.5 h-3.5 text-amber-700" />
                            )}
                            <span>Seller Verification &amp; Ownership Affidavit</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowVerificationPrint(true)}
                            className="min-h-[36px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" />
                            <span>View / Print Affidavit</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                          <div className="bg-white rounded-lg p-2 border border-amber-200/80">
                            <span className="text-[10px] text-[#475569] block">Seller Name</span>
                            <span className="font-semibold text-[#0F172A]">
                              {searchedDevice.sellerVerification?.sellerName ||
                                searchedDevice.tradeInCustomerName ||
                                'Not Recorded'}
                            </span>
                          </div>
                          <div className="bg-white rounded-lg p-2 border border-amber-200/80">
                            <span className="text-[10px] text-[#475569] block">CNIC #</span>
                            <span className="font-mono font-semibold text-[#0F172A]">
                              {searchedDevice.sellerVerification?.sellerCnic ||
                                searchedDevice.sellerCnic ||
                                'Not Recorded'}
                            </span>
                          </div>
                          <div className="bg-white rounded-lg p-2 border border-amber-200/80">
                            <span className="text-[10px] text-[#475569] block">Affidavit Status</span>
                            <span
                              className={`font-bold ${
                                searchedDevice.sellerVerification?.affidavitConfirmed
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {searchedDevice.sellerVerification?.affidavitConfirmed
                                ? 'Signed & Verified ✓'
                                : 'Pending'}
                            </span>
                          </div>
                        </div>

                        {(searchedDevice.sellerVerification?.cnicFrontPhoto ||
                          searchedDevice.sellerVerification?.cnicBackPhoto ||
                          searchedDevice.sellerVerification?.customerPhoto) && (
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              {
                                label: 'CNIC Front',
                                src: searchedDevice.sellerVerification?.cnicFrontPhoto
                              },
                              {
                                label: 'CNIC Back',
                                src: searchedDevice.sellerVerification?.cnicBackPhoto
                              },
                              {
                                label: 'Customer',
                                src: searchedDevice.sellerVerification?.customerPhoto
                              }
                            ]
                              .filter((p) => Boolean(p.src))
                              .map((p, idx) => (
                                <div
                                  key={idx}
                                  onClick={() => setShowVerificationPrint(true)}
                                  className="cursor-pointer bg-white border border-amber-200 rounded-lg p-1 text-center hover:border-indigo-400 transition-colors"
                                >
                                  <img
                                    src={p.src}
                                    alt={p.label}
                                    className="w-full h-14 object-cover rounded"
                                  />
                                  <div className="text-[9px] font-semibold text-[#475569] mt-0.5">
                                    {p.label}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Active Sale Snapshot if currently Sold */}
                    {searchedDevice.status === 'Sold' && (
                      <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg space-y-1 text-[#0F172A]">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-indigo-700 font-bold">
                          <span>Active Sale Summary</span>
                          {soldInvoice && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onViewInvoice(soldInvoice);
                              }}
                              className="text-[11px] underline flex items-center gap-1 hover:text-indigo-800"
                            >
                              View Invoice #{soldInvoice.invoiceNumber} <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        <div className="flex justify-between text-[11px] text-[#475569]">
                          <span>Sold On Date:</span>
                          <span className="font-mono text-[#0F172A]">{searchedDevice.soldDate}</span>
                        </div>

                        {soldInvoice && (
                          <div className="flex justify-between text-[11px] text-[#475569] gap-2">
                            <span>Purchased By:</span>
                            <span className="text-[#0F172A] text-right">
                              {soldInvoice.customerName} ({soldInvoice.customerPhone})
                            </span>
                          </div>
                        )}

                        <div className="flex justify-between text-[11px] text-[#475569] pt-1 border-t border-indigo-200">
                          <span>Warranty Remaining:</span>
                          <span className="font-mono font-bold text-emerald-600">
                            {daysLeftInWarranty > 0
                              ? `${daysLeftInWarranty} Days Remaining`
                              : 'Warranty Expired'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Complete Multi-Cycle Timeline (ALWAYS visible for all states: In Stock, Sold, Returned, etc.) */}
                  {lifecycle && hasAnyLifecycleEvents && (
                    <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <ImeiLifecycleTimeline
                        lifecycle={lifecycle}
                        currencySymbol={shopSettings.currencySymbol}
                        canViewCost={canViewCostAndProfit}
                        onViewInvoice={(inv) => {
                          onClose();
                          onViewInvoice(inv);
                        }}
                        onViewPurchaseBill={
                          onViewPurchaseBill
                            ? (bill) => {
                                onClose();
                                onViewPurchaseBill(bill);
                              }
                            : undefined
                        }
                        onViewSaleReturn={
                          onViewSaleReturn
                            ? (sr) => {
                                onClose();
                                onViewSaleReturn(sr);
                              }
                            : undefined
                        }
                        onViewPurchaseReturn={
                          onViewPurchaseReturn
                            ? (pr) => {
                                onClose();
                                onViewPurchaseReturn(pr);
                              }
                            : undefined
                        }
                      />
                    </div>
                  )}

                  {/* Bottom Action buttons */}
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-2">
                    {hasSellerVerificationData(searchedDevice) && (
                      <button
                        type="button"
                        onClick={() => setShowVerificationPrint(true)}
                        className="w-full sm:w-auto px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Verification &amp; Affidavit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onOpenLabelModal(searchedDevice);
                        onClose();
                      }}
                      className="w-full sm:w-auto px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] text-xs font-medium rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Box Sticker</span>
                    </button>

                    {searchedDevice.status === 'In Stock' && (
                      <button
                        type="button"
                        onClick={handleSellNow}
                        className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 shadow-sm shadow-indigo-600/20"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>Sell in POS Cart</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : hasAnyLifecycleEvents && lifecycle ? (
                <div className="space-y-4">
                  <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 text-xs text-amber-950">
                    <div className="font-bold">
                      Historical System Records Found ({lifecycle.summary.totalEvents} event
                      {lifecycle.summary.totalEvents === 1 ? '' : 's'})
                    </div>
                    <div className="text-[11px] text-amber-900 mt-0.5">
                      No active inventory unit record currently exists, but the complete transaction history is preserved below.
                    </div>
                  </div>

                  <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                    <ImeiLifecycleTimeline
                      lifecycle={lifecycle}
                      currencySymbol={shopSettings.currencySymbol}
                      canViewCost={canViewCostAndProfit}
                      onViewInvoice={(inv) => {
                        onClose();
                        onViewInvoice(inv);
                      }}
                      onViewPurchaseBill={
                        onViewPurchaseBill
                          ? (bill) => {
                              onClose();
                              onViewPurchaseBill(bill);
                            }
                          : undefined
                      }
                      onViewSaleReturn={
                        onViewSaleReturn
                          ? (sr) => {
                              onClose();
                              onViewSaleReturn(sr);
                            }
                          : undefined
                      }
                      onViewPurchaseReturn={
                        onViewPurchaseReturn
                          ? (pr) => {
                              onClose();
                              onViewPurchaseReturn(pr);
                            }
                          : undefined
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                  <AlertCircle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                  <h4 className="text-sm font-semibold text-[#0F172A]">
                    No Record for IMEI / Serial
                  </h4>
                  <p className="text-xs text-[#475569] mt-1 max-w-sm mx-auto">
                    &ldquo;{query}&rdquo; does not exist in your store database. It may not have been inwarded yet.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <SellerVerificationModal
        device={showVerificationPrint ? searchedDevice : null}
        onClose={() => setShowVerificationPrint(false)}
      />
    </div>
  );
};
