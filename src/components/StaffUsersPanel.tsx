import React, { useState } from 'react';
import {
  UserPlus,
  Shield,
  Edit3,
  Trash2,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  Lock,
  X,
  Cloud,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  ROLE_PERMISSION_TEMPLATES,
  useInventory
} from '../context/InventoryContext';
import { StaffUser, UserPermissions, UserRole } from '../types/inventory';
import { DeleteConfirmCodeModal } from './DeleteConfirmCodeModal';
import { ChangeAdminPasswordCard } from './ChangeAdminPasswordCard';

const PERMISSION_GROUPS: Array<{
  group: string;
  items: Array<{ key: keyof UserPermissions; label: string }>;
}> = [
  {
    group: 'Sales & POS Billing',
    items: [
      { key: 'viewSales', label: 'View Sales & Invoices' },
      { key: 'createSales', label: 'Create POS Sales & Sale Returns' },
      { key: 'editDeleteSales', label: 'Edit / Delete Sales Invoices' }
    ]
  },
  {
    group: 'Purchases & Stock-In',
    items: [
      { key: 'viewPurchases', label: 'View Purchase Bills' },
      { key: 'createPurchases', label: 'Create Purchase Bills & Returns' },
      { key: 'editDeletePurchases', label: 'Edit / Delete Purchase Bills' }
    ]
  },
  {
    group: 'Inventory & Pricing Privacy',
    items: [
      { key: 'viewInventory', label: 'View Phones & Accessories Stock' },
      { key: 'editInventory', label: 'Add / Edit / Delete Models & Stock' },
      { key: 'viewCostAndProfit', label: 'View Cost Prices & Profit Margins' }
    ]
  },
  {
    group: 'Ledgers, Cash & Bank',
    items: [
      { key: 'viewKhata', label: 'View Customer & Supplier Ledgers' },
      { key: 'editKhata', label: 'Record Payments & Edit Party Ledgers' },
      { key: 'viewCashBank', label: 'View Cash & Bank Book' },
      { key: 'recordCashBank', label: 'Add / Delete Cash & Bank Entries' }
    ]
  },
  {
    group: 'Reports, Backups & Admin',
    items: [
      { key: 'viewReports', label: 'View Business Reports Hub' },
      { key: 'exportBackup', label: 'Download & Restore JSON Backups' },
      { key: 'editDeleteRecords', label: 'Code-Protected Record Deletion' },
      { key: 'manageSettingsAndUsers', label: 'Manage Staff, Roles & Store Settings' }
    ]
  }
];

interface StaffUsersPanelProps {
  onOpenSwitchModal: () => void;
}

export const StaffUsersPanel: React.FC<StaffUsersPanelProps> = ({
  onOpenSwitchModal
}) => {
  const {
    staffUsers,
    currentUser,
    activeFirm,
    isSuperAdmin,
    shiftSessions,
    hasPermission,
    addStaffUser,
    updateStaffUser,
    deleteStaffUser
  } = useInventory();

  const canManage = hasPermission('manageSettingsAndUsers');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<UserRole>('Cashier');
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<UserPermissions>(
    ROLE_PERMISSION_TEMPLATES.Cashier
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );
  const [userToDelete, setUserToDelete] = useState<StaffUser | null>(null);
  const [showModalPin, setShowModalPin] = useState(false);

  const openCreateForm = () => {
    setEditingUser(null);
    setName('');
    setUsername('');
    setPhone('');
    setPin('');
    setShowModalPin(false);
    setRole('Cashier');
    setIsActive(true);
    setPermissions({ ...ROLE_PERMISSION_TEMPLATES.Cashier });
    setFeedback(null);
    setIsFormOpen(true);
  };

  const openEditForm = (u: StaffUser) => {
    setEditingUser(u);
    setName(u.name);
    setUsername(u.username);
    setPhone(u.phone || '');
    setPin(u.pin);
    setShowModalPin(false);
    setRole(u.role);
    setIsActive(u.isActive);
    setPermissions({ ...u.permissions });
    setFeedback(null);
    setIsFormOpen(true);
  };

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setPermissions({ ...ROLE_PERMISSION_TEMPLATES[newRole] });
  };

  const togglePermission = (key: keyof UserPermissions) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (editingUser) {
      const res = updateStaffUser(editingUser.id, {
        name,
        username,
        phone,
        pin,
        role,
        isActive,
        permissions
      });
      if (!res.ok) {
        setFeedback({ type: 'err', msg: res.error || 'Could not update staff user.' });
        return;
      }
      setFeedback({ type: 'ok', msg: `Updated staff account for ${name}.` });
      setIsFormOpen(false);
    } else {
      const res = addStaffUser({
        name,
        username,
        phone,
        pin,
        role,
        isActive,
        permissions
      });
      if (!res.ok) {
        setFeedback({ type: 'err', msg: res.error || 'Could not create staff user.' });
        return;
      }
      setFeedback({ type: 'ok', msg: `Created ${role} account for ${name}.` });
      setIsFormOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-600" />
            <span>Staff Accounts, Roles & Granular Permissions</span>
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            Create Admin, Manager, Cashier, Accountant, Salesman, or Sales Staff accounts with custom access controls and individual login PINs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSwitchModal}
            className="px-3.5 py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
            <span>Switch User / Lock</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreateForm}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Staff Member</span>
            </button>
          )}
        </div>
      </div>

      {!canManage && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Read-only view: Only users with Admin / Staff Management permission can add, edit, or delete staff accounts.
          </span>
        </div>
      )}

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

      <ChangeAdminPasswordCard />

      {/* Shared Cloud Multi-Device Staff Login Info */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
        <Cloud className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="text-xs text-emerald-950">
          <div className="font-bold">
            Firm-Isolated Staff Accounts — {activeFirm.firmName} ({activeFirm.branchCode})
          </div>
          <p className="text-emerald-800 mt-0.5">
            Staff accounts created here are strictly locked to{' '}
            <strong>{activeFirm.firmName}</strong>. When any branch staff member logs in from any phone or laptop using the shared POS URL, the app automatically loads only this branch&apos;s isolated stock, sales, and ledgers.
          </p>
        </div>
      </div>

      {/* Staff List Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {staffUsers.map((u) => {
          const isOnline =
            currentUser?.id === u.id ||
            shiftSessions.some((s) => s.userId === u.id && s.status === 'online');
          const enabledPermCount = Object.values(u.permissions).filter(Boolean).length;
          const totalPermCount = Object.keys(u.permissions).length;
          const isTargetSuperAdmin = Boolean(
            u.isSuperAdmin || u.id === 'USR-ADMIN' || u.username === 'admin'
          );

          return (
            <div
              key={u.id}
              className={`bg-white border rounded-xl p-4 shadow-sm flex flex-col justify-between gap-3 ${
                currentUser?.id === u.id ? 'border-indigo-300' : 'border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-[#0F172A] truncate">
                      {u.name}
                    </h4>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        isOnline
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-[#475569] border border-[#E2E8F0]'
                      }`}
                    >
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-[#475569] border border-[#E2E8F0]">
                      {isTargetSuperAdmin ? 'All Branches' : activeFirm.branchCode}
                    </span>
                    {!u.isActive && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                        Disabled
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#475569] mt-0.5 font-mono">
                    @{u.username} · {u.role}
                    {u.phone ? ` · ${u.phone}` : ''}
                  </div>
                </div>

                <span className="text-[11px] font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded whitespace-nowrap">
                  {enabledPermCount}/{totalPermCount} perms
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#475569]">
                <span>Cost/Profit: {u.permissions.viewCostAndProfit ? 'Visible' : 'Hidden'}</span>
                <span>·</span>
                <span>Delete: {u.permissions.editDeleteRecords ? 'Allowed' : 'Locked'}</span>
                <span>·</span>
                <span>Reports: {u.permissions.viewReports ? 'Yes' : 'No'}</span>
              </div>

              {canManage && (!isTargetSuperAdmin || isSuperAdmin) && (
                <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div className="text-[11px] text-[#475569] font-mono flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    <span>PIN / Password: ••••••</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(u)}
                      className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-indigo-50 text-[#0F172A] hover:text-indigo-700 border border-[#E2E8F0] rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit & Permissions</span>
                    </button>
                    {currentUser?.id !== u.id && !isTargetSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => setUserToDelete(u)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors"
                        title="Delete Staff Account"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit Staff Modal */}
      {isFormOpen && canManage && (
        <div className="fixed inset-0 z-[75] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl w-full max-w-3xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
            <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                  {editingUser
                    ? `Edit Staff: ${editingUser.name}`
                    : `Create Staff for ${activeFirm.firmName} (${activeFirm.branchCode})`}
                </h3>
                <p className="text-[11px] text-[#475569] truncate">
                  {editingUser?.isSuperAdmin
                    ? 'Global Super Admin can access and switch all firms.'
                    : `Assigned strictly to ${activeFirm.firmName} (${activeFirm.branchCode}). Select a role template below.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg shrink-0"
                aria-label="Close staff modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Full Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ali Raza"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Username *</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. ali_cashier"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">PIN / Password *</label>
                  <div className="relative">
                    <input
                      type={showModalPin ? 'text' : 'password'}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Enter new PIN / password"
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-3 pr-10 min-h-[44px] sm:min-h-0 sm:py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowModalPin((prev) => !prev)}
                      aria-label={showModalPin ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-[#475569] hover:text-[#0F172A] rounded"
                    >
                      {showModalPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Role Template</label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 text-[#0F172A] font-semibold focus:outline-none focus:bg-white focus:border-indigo-500"
                  >
                    <option value="Admin">Admin (Full Access)</option>
                    <option value="Manager">Manager (Sales, Stock, Purchases &amp; Ledgers)</option>
                    <option value="Cashier">Cashier (POS &amp; Sales)</option>
                    <option value="Accountant">Accountant (Ledgers, Cash/Bank, Reports)</option>
                    <option value="Salesman">Salesman (POS Sales &amp; Stock View)</option>
                    <option value="Sales Staff">Sales Staff (Counter Sales &amp; Stock View)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#475569] font-medium mb-1">Phone (Optional)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-end sm:col-span-2 lg:col-span-3">
                  <label className="w-full flex items-center gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span className="font-semibold text-[#0F172A]">Account Active (Can Sign In)</span>
                  </label>
                </div>
              </div>

              {/* Granular Permission Checkboxes */}
              <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#0F172A]">
                    Granular Module Permissions
                  </div>
                  <span className="text-[11px] text-[#475569]">
                    {role === 'Admin'
                      ? 'Admin has full unrestricted access.'
                      : `${role} defaults applied — adjust any checkbox manually if needed.`}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {PERMISSION_GROUPS.map((grp) => (
                    <div
                      key={grp.group}
                      className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 space-y-2"
                    >
                      <div className="text-[11px] font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-1.5">
                        {grp.group}
                      </div>
                      <div className="space-y-1.5">
                        {grp.items.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={permissions[item.key]}
                              onChange={() => togglePermission(item.key)}
                              disabled={role === 'Admin'}
                              className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {feedback?.type === 'err' && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 font-semibold">
                  {feedback.msg}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-0 sm:py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-0 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-sm"
                >
                  {editingUser ? 'Save Staff Changes' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Staff Confirmation Modal */}
      <DeleteConfirmCodeModal
        isOpen={Boolean(userToDelete)}
        title="Delete Staff Account"
        itemLabel={userToDelete ? `${userToDelete.name} (@${userToDelete.username})` : ''}
        warningText="Past invoices and audit logs created by this user will keep their name safely for historical tracking."
        details={
          userToDelete
            ? [
                { label: 'Role', value: userToDelete.role },
                { label: 'Created Date', value: userToDelete.createdAt }
              ]
            : undefined
        }
        onCancel={() => setUserToDelete(null)}
        onConfirm={() => {
          if (userToDelete) {
            const res = deleteStaffUser(userToDelete.id);
            if (!res.ok) {
              setFeedback({ type: 'err', msg: res.error || 'Could not delete account.' });
            } else {
              setFeedback({
                type: 'ok',
                msg: `Deleted staff account ${userToDelete.name}.`
              });
            }
          }
          setUserToDelete(null);
        }}
      />
    </div>
  );
};
