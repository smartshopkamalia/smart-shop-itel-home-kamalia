# Firestore Security Rules Specification & Red-Team Payloads (Multi-Firm Architecture)

## 1. Data Invariants
1. **Strict Firm Path Isolation (`/firms/{firmId}/{subcol}/{recordId}`)**: Every firm/branch has its own root workspace `/firms/{firmId}` and 6 domain subcollections (`inventory`, `sales`, `purchases`, `parties`, `cashbook`, `staff`). Every record MUST match the parent `firmId`, valid `recordId == {recordId}`, and an allowlisted `collection` belonging specifically to that subcollection (e.g., `invoices` only in `sales`, `devices` only in `inventory`).
2. **Primary Default Firm Protection & Immutability**: `/firms/smartshop_kamalia_main` (`isDefault == true`) cannot be deleted (`allow delete` rejects default firms). Updates on `/firms/{firmId}` preserve immutable `firmId`, `isDefault`, and `createdAt`.
3. **Parent Integrity (Master Gate)**: Writes to any `/firms/{firmId}/{inventory|sales|purchases|parties|cashbook|staff}/{recordId}` require `exists(/firms/{firmId})`, ensuring orphaned subcollection writes against non-existent firms are impossible.
4. **Query Enforcer & Path Hardening**: All document IDs (`{firmId}`, `{recordId}`, `{staffId}`) MUST match `^[a-zA-Z0-9_\-]+$` (length `1..128`). List queries require `existing().syncVersion >= 1` on `/firms` & `/staff_accounts`, and `existing().firmId == firmId` on every firm subcollection.
5. **Global Staff Directory & Super Admin Protection (`/staff_accounts/{staffId}`)**: Non-super-admin staff MUST carry a valid non-`__ALL__` `firmId` whose parent firm exists (or is created in the same batch via `existsAfter`). `USR-ADMIN` (`isSuperAdmin == true`) cannot be deleted (`staffId != 'USR-ADMIN' && existing().isSuperAdmin == false`).
6. **Master Gate, Strict Field Allowlists & Timestamps**: All entities enforce `hasAll` + `hasOnly` field allowlists, immutable identity fields on update, `affectedKeys().hasOnly(...)`, server `request.time` timestamps, and bounded `customBrands` (`<= 200`). Legacy `/stores/smartshop_kamalia_main` is strictly read-only for one-time migration.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-Collection Poisoning**: Create `collection: 'invoices'` inside `/firms/smartshop_kamalia_main/inventory/invoices__1` -> `PERMISSION_DENIED`.
2. **Cross-Firm Record Spoofing**: Create `/firms/branch_b/sales/invoices__1` with `firmId: 'smartshop_kamalia_main'` -> `PERMISSION_DENIED`.
3. **Orphaned Subcollection Record**: Create `/firms/nonexistent_firm/inventory/devices__DEV1` without parent `/firms/nonexistent_firm` -> `PERMISSION_DENIED`.
4. **Primary Default Firm Delete**: Delete `/firms/smartshop_kamalia_main` -> `PERMISSION_DENIED`.
5. **Delete Global Super Admin Account**: Delete `/staff_accounts/USR-ADMIN` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Create `/firms/smartshop_kamalia_main/sales/invoices__1` with extra `bypassApproval: true` field -> `PERMISSION_DENIED`.
7. **Orphaned Staff Account Creation**: Create `/staff_accounts/USR-99` with `isSuperAdmin: false` and `firmId: 'missing_firm'` -> `PERMISSION_DENIED`.
8. **Invalid Path/Record ID Poisoning**: Write `/firms/smartshop_kamalia_main/inventory/bad$slash` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Create `FirmRecord` with client-forged `createdAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation on Update**: Update `FirmRecord` changing `firmId`, `collection`, or `createdAt` -> `PERMISSION_DENIED`.
11. **Unlisted Collection Read/Write**: Read or write `/admins/123` or `/firms/smartshop_kamalia_main/unknown/doc` -> `PERMISSION_DENIED`.
12. **Unconstrained Subcollection List Scrape**: List `/firms/smartshop_kamalia_main/sales` without `where('firmId', '==', 'smartshop_kamalia_main')` -> `PERMISSION_DENIED`.
