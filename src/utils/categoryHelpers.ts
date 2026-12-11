import {
  AccessoryCategory,
  AccessoryItem,
  DeviceItem,
  ProductCategory,
  ProductModel,
  SaleInvoiceItem
} from '../types/inventory';

export const PRODUCT_CATEGORY_META: Record<
  ProductCategory,
  {
    id: ProductCategory;
    label: string;
    shortLabel: string;
    badgeClass: string;
    accentTextClass: string;
    defaultWarrantyMonths: number;
  }
> = {
  mobile_phone: {
    id: 'mobile_phone',
    label: 'Mobile Phones',
    shortLabel: 'Phones',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    accentTextClass: 'text-indigo-600',
    defaultWarrantyMonths: 12
  },
  accessory: {
    id: 'accessory',
    label: 'Accessories & Gadgets',
    shortLabel: 'Accessories',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    accentTextClass: 'text-sky-600',
    defaultWarrantyMonths: 3
  },
  home_appliance: {
    id: 'home_appliance',
    label: 'Home Appliances',
    shortLabel: 'Appliances',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    accentTextClass: 'text-amber-700',
    defaultWarrantyMonths: 12
  },
  ev_bike: {
    id: 'ev_bike',
    label: 'EV Bikes',
    shortLabel: 'EV Bikes',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accentTextClass: 'text-emerald-700',
    defaultWarrantyMonths: 24
  }
};

export const ALL_PRODUCT_CATEGORIES: ProductCategory[] = [
  'mobile_phone',
  'accessory',
  'home_appliance',
  'ev_bike'
];

export const ACCESSORY_ONLY_CATEGORIES: AccessoryCategory[] = [
  'Chargers & Cables',
  'Cases & Covers',
  'Screen Protectors',
  'Audio & Wearables',
  'Spare Parts',
  'Power Banks & Batteries',
  'Tools & Supplies',
  'Other Gadgets'
];

export const HOME_APPLIANCE_BATCH_CATEGORIES: AccessoryCategory[] = [
  'LED TVs & Displays',
  'Fans & Cooling',
  'Kitchen Appliances',
  'Smart Home Appliances'
];

export const ALL_ACCESSORY_AND_APPLIANCE_CATEGORIES: AccessoryCategory[] = [
  ...ACCESSORY_ONLY_CATEGORIES,
  ...HOME_APPLIANCE_BATCH_CATEGORIES
];

export function resolveModelCategory(
  model?: Pick<ProductModel, 'productCategory'> | null
): 'mobile_phone' | 'ev_bike' | 'home_appliance' {
  return model?.productCategory || 'mobile_phone';
}

export function resolveDeviceCategory(
  device?: Pick<DeviceItem, 'productCategory' | 'chassisNumber' | 'motorOrBatterySerial'> | null
): 'mobile_phone' | 'ev_bike' | 'home_appliance' {
  if (device?.productCategory) return device.productCategory;
  if (device?.chassisNumber || device?.motorOrBatterySerial) return 'ev_bike';
  return 'mobile_phone';
}

export function isUsedPhoneDevice(
  device?: Pick<
    DeviceItem,
    | 'productCategory'
    | 'chassisNumber'
    | 'motorOrBatterySerial'
    | 'condition'
    | 'isTradeIn'
    | 'sellerVerification'
  > | null
): boolean {
  if (!device) return false;
  if (resolveDeviceCategory(device) !== 'mobile_phone') return false;
  return Boolean(
    device.isTradeIn ||
      device.sellerVerification?.sourceType === 'used_purchase' ||
      device.condition === 'Pre-Owned' ||
      device.condition === 'Open Box' ||
      device.condition === 'Refurbished Grade A' ||
      device.condition === 'Refurbished Grade B'
  );
}

export function resolveAccessoryCategory(
  acc?: Pick<AccessoryItem, 'productCategory' | 'category'> | null
): 'accessory' | 'home_appliance' {
  if (acc?.productCategory) return acc.productCategory;
  if (acc?.category && HOME_APPLIANCE_BATCH_CATEGORIES.includes(acc.category)) {
    return 'home_appliance';
  }
  return 'accessory';
}

export function resolveSaleItemCategory(
  item: Pick<
    SaleInvoiceItem,
    'type' | 'itemId' | 'imei' | 'productCategory' | 'chassisNumber' | 'serialNumber'
  >,
  deviceById?: Map<string, DeviceItem>,
  deviceByImei?: Map<string, DeviceItem>,
  accById?: Map<string, AccessoryItem>
): ProductCategory {
  if (item.productCategory) return item.productCategory;
  if (item.chassisNumber) return 'ev_bike';
  if (item.type === 'device') {
    const dev =
      deviceById?.get(item.itemId) ||
      (item.imei ? deviceByImei?.get(item.imei.toLowerCase()) : undefined);
    if (dev) return resolveDeviceCategory(dev);
    return item.serialNumber && !item.imei ? 'home_appliance' : 'mobile_phone';
  }
  if (item.type === 'accessory') {
    const acc = accById?.get(item.itemId);
    if (acc) return resolveAccessoryCategory(acc);
    return 'accessory';
  }
  return 'accessory';
}

export interface UnitIdentifierDisplay {
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel?: string;
  secondaryValue?: string;
  tertiaryLabel?: string;
  tertiaryValue?: string;
}

export function getDeviceIdentifiers(device: DeviceItem): UnitIdentifierDisplay {
  const cat = resolveDeviceCategory(device);

  if (cat === 'ev_bike') {
    const chassis = device.chassisNumber || device.imei1 || device.barcode;
    const motor = device.motorOrBatterySerial || device.serialNumber;
    return {
      primaryLabel: 'Chassis #',
      primaryValue: chassis,
      secondaryLabel: motor ? 'Motor/Battery #' : undefined,
      secondaryValue: motor || undefined
    };
  }

  if (cat === 'home_appliance') {
    const sn = device.serialNumber || device.imei1 || device.barcode;
    return {
      primaryLabel: 'Serial #',
      primaryValue: sn
    };
  }

  return {
    primaryLabel: 'IMEI 1',
    primaryValue: device.imei1,
    secondaryLabel: device.imei2 ? 'IMEI 2' : undefined,
    secondaryValue: device.imei2 || undefined,
    tertiaryLabel: device.serialNumber ? 'SN' : undefined,
    tertiaryValue: device.serialNumber || undefined
  };
}

export function getSaleItemIdentifierLines(item: {
  productCategory?: ProductCategory;
  imei?: string;
  chassisNumber?: string;
  motorOrBatterySerial?: string;
  serialNumber?: string;
}): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];
  const cat = item.productCategory;

  if (cat === 'ev_bike' || item.chassisNumber) {
    if (item.chassisNumber || item.imei) {
      lines.push({ label: 'Chassis #', value: item.chassisNumber || item.imei || '' });
    }
    if (item.motorOrBatterySerial) {
      lines.push({ label: 'Motor / Battery #', value: item.motorOrBatterySerial });
    }
    return lines;
  }

  if (cat === 'home_appliance' || (item.serialNumber && !item.imei)) {
    if (item.serialNumber || item.imei) {
      lines.push({ label: 'Serial #', value: item.serialNumber || item.imei || '' });
    }
    return lines;
  }

  if (item.imei) {
    lines.push({ label: 'IMEI', value: item.imei });
  }
  if (item.serialNumber) {
    lines.push({ label: 'Serial #', value: item.serialNumber });
  }
  return lines;
}
