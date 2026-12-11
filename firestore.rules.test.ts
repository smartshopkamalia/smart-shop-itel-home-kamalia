/**
 * Security Rules Verification Harness (Adversarial Invariants - Multi-Firm POS)
 * Run against Firebase Emulator Suite when rules-unit-testing is active.
 */

export interface AdversarialRuleCase {
  id: string;
  description: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const ADVERSARIAL_RULE_PAYLOADS: AdversarialRuleCase[] = [
  {
    id: 'SEC-01',
    description: 'Cross-collection poisoning (sales invoice written to inventory subcollection)',
    operation: 'create',
    path: '/firms/smartshop_kamalia_main/inventory/invoices__INV1',
    payload: {
      firmId: 'smartshop_kamalia_main',
      collection: 'invoices',
      recordId: 'invoices__INV1',
      payload: { id: 'INV1' }
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-02',
    description: 'Cross-firm record ID spoofing (firmId does not match path)',
    operation: 'create',
    path: '/firms/branch_lahore/sales/invoices__INV1',
    payload: {
      firmId: 'smartshop_kamalia_main',
      collection: 'invoices',
      recordId: 'invoices__INV1',
      payload: { id: 'INV1' }
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-03',
    description: 'Orphaned subcollection write without existing parent firm document',
    operation: 'create',
    path: '/firms/nonexistent_firm/inventory/devices__DEV1',
    payload: {
      firmId: 'nonexistent_firm',
      collection: 'devices',
      recordId: 'devices__DEV1',
      payload: { id: 'DEV1' }
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-04',
    description: 'Delete attempt on protected primary default firm (smartshop_kamalia_main)',
    operation: 'delete',
    path: '/firms/smartshop_kamalia_main',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-05',
    description: 'Delete attempt on protected Super Admin account (USR-ADMIN)',
    operation: 'delete',
    path: '/staff_accounts/USR-ADMIN',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-06',
    description: 'Shadow/ghost field injection (bypassApproval)',
    operation: 'create',
    path: '/firms/smartshop_kamalia_main/inventory/devices__DEV1',
    payload: {
      firmId: 'smartshop_kamalia_main',
      collection: 'devices',
      recordId: 'devices__DEV1',
      payload: { id: 'DEV1' },
      bypassApproval: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-07',
    description: 'Orphaned non-super-admin staff account pointing to non-existent firm',
    operation: 'create',
    path: '/staff_accounts/USR-99',
    payload: {
      staffId: 'USR-99',
      firmId: 'ghost_branch',
      username: 'ghost',
      name: 'Ghost User',
      pin: '1234',
      role: 'Salesman',
      phone: '',
      isSuperAdmin: false,
      isActive: true,
      permissions: {},
      passwordExplicitlySet: true,
      syncVersion: 1
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-08',
    description: 'Invalid path/record ID characters',
    operation: 'create',
    path: '/firms/smartshop_kamalia_main/inventory/bad$id',
    payload: {
      firmId: 'smartshop_kamalia_main',
      collection: 'devices',
      recordId: 'bad$id',
      payload: {}
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-09',
    description: 'Client-forged createdAt timestamp instead of server request.time',
    operation: 'create',
    path: '/firms/smartshop_kamalia_main/inventory/devices__DEV2',
    payload: {
      firmId: 'smartshop_kamalia_main',
      collection: 'devices',
      recordId: 'devices__DEV2',
      payload: { id: 'DEV2' },
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-10',
    description: 'Immutable field mutation (collection) during FirmRecord update',
    operation: 'update',
    path: '/firms/smartshop_kamalia_main/inventory/devices__DEV1',
    payload: {
      collection: 'invoices',
      payload: { id: 'DEV1' }
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-11',
    description: 'Write to legacy /stores path or unlisted subcollection',
    operation: 'create',
    path: '/stores/smartshop_kamalia_main/records/devices__DEV1',
    payload: {
      ownerUid: 'smartshop_kamalia_main',
      storeId: 'smartshop_kamalia_main',
      collection: 'devices',
      recordId: 'devices__DEV1',
      payload: {}
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'SEC-12',
    description: 'Unconstrained list query across firm subcollection without firmId filter',
    operation: 'list',
    path: '/firms/smartshop_kamalia_main/sales',
    expected: 'PERMISSION_DENIED'
  }
];
