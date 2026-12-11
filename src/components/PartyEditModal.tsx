import React, { useEffect, useState } from 'react';
import { X, User, Truck, ArrowLeftRight, Save } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { Customer, PartyRole, Supplier } from '../types/inventory';
import {
  OpeningBalanceDirectionInput,
  PartyRoleSelector,
  fromSignedOpeningBalance,
  toSignedOpeningBalance
} from './PartyRoleAndOpeningFields';

interface PartyEditModalProps {
  isOpen: boolean;
  partyType: 'customer' | 'supplier';
  party: Customer | Supplier | null;
  onClose: () => void;
  onSaved?: (newPartyType: 'customer' | 'supplier', newPartyId: string) => void;
}

export const PartyEditModal: React.FC<PartyEditModalProps> = ({
  isOpen,
  partyType,
  party,
  onClose,
  onSaved
}) => {
  const { convertPartyRole, shopSettings } = useInventory();

  const [partyRole, setPartyRole] = useState<PartyRole>(partyType);
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [cnic, setCnic] = useState('');
  const [address, setAddress] = useState('');
  const [openingAmount, setOpeningAmount] = useState('0');
  const [openingDir, setOpeningDir] = useState<'get' | 'give'>('get');
  const [customerType, setCustomerType] = useState<'retail' | 'wholesale'>('retail');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen || !party) return;
    setName(party.name || '');
    setPhone(party.phone || '');
    setAddress(party.address || '');
    setNotes(party.notes || '');
    if (partyType === 'customer') {
      const c = party as Customer;
      setPartyRole(c.partyRole || 'customer');
      setCustomerType(c.customerType || 'retail');
      const op = fromSignedOpeningBalance(c.openingBalance ?? 0);
      setOpeningAmount(op.amount);
      setOpeningDir(op.direction);
      setContactPerson('');
      setCnic('');
    } else {
      const s = party as Supplier;
      setPartyRole(s.partyRole || 'supplier');
      setCustomerType('wholesale');
      setContactPerson(s.contactPerson || '');
      setCnic(s.cnic || '');
      const op = fromSignedOpeningBalance(s.openingBalance ?? 0);
      setOpeningAmount(op.amount);
      setOpeningDir(op.direction);
    }
  }, [isOpen, party, partyType]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onClose]);

  if (!isOpen || !party) return null;

  const isSupplierSide = partyRole === 'supplier' || partyRole === 'dual';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const signedOpening = toSignedOpeningBalance(openingAmount, openingDir);
    const result = convertPartyRole(partyType, party.id, partyRole, {
      name: name.trim(),
      phone: phone.trim(),
      contactPerson: contactPerson.trim() || undefined,
      cnic: cnic.trim() || undefined,
      address: address.trim(),
      openingBalance: signedOpening,
      notes: notes.trim() || undefined,
      customerType: partyRole === 'customer' ? customerType : 'wholesale'
    });

    if (onSaved) {
      onSaved(result.newPartyType, result.newPartyId);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              {partyRole === 'dual' ? (
                <ArrowLeftRight className="w-4 h-4" />
              ) : partyRole === 'supplier' ? (
                <Truck className="w-4 h-4" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </span>
            <span>
              Edit{' '}
              {partyRole === 'dual'
                ? 'Dual Party (Buy & Sell)'
                : partyRole === 'supplier'
                ? 'Supplier'
                : 'Customer'}{' '}
              Profile
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 text-xs overflow-y-auto flex-1">
          <PartyRoleSelector value={partyRole} onChange={setPartyRole} />

          {partyRole === 'customer' && (
            <label className="flex items-start gap-2.5 p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={customerType === 'wholesale'}
                onChange={(e) => setCustomerType(e.target.checked ? 'wholesale' : 'retail')}
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <div className="font-semibold text-[#0F172A]">
                  Wholesale / Dealer Account
                </div>
                <div className="text-[11px] text-[#475569]">
                  Auto-switches POS to Wholesale Sale Rates whenever this customer is selected.
                </div>
              </div>
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={!isSupplierSide ? 'sm:col-span-2' : ''}>
              <label className="block text-[#475569] font-semibold mb-1">
                {isSupplierSide ? 'Company / Party Name *' : 'Customer Full Name *'}
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-semibold focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            {isSupplierSide && (
              <div>
                <label className="block text-[#475569] font-semibold mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="e.g. Haji Usman"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-[#475569] font-semibold mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300-1234567"
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            {isSupplierSide && (
              <div>
                <label className="block text-[#475569] font-semibold mb-1">
                  CNIC / Tax ID (Optional)
                </label>
                <input
                  type="text"
                  value={cnic}
                  onChange={(e) => setCnic(e.target.value)}
                  placeholder="35202-1234567-1"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] font-mono focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>
            )}

            <div className={!isSupplierSide ? '' : 'sm:col-span-2'}>
              <label className="block text-[#475569] font-semibold mb-1">
                Address / Shop Location
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Market / Area address"
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>
          </div>

          <OpeningBalanceDirectionInput
            amount={openingAmount}
            onAmountChange={setOpeningAmount}
            direction={openingDir}
            onDirectionChange={setOpeningDir}
            currencySymbol={shopSettings.currencySymbol}
          />

          <div>
            <label className="block text-[#475569] font-semibold mb-1">
              Notes / Remarks (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Credit terms, warranty agreement, or remarks..."
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] focus:outline-none focus:bg-white focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F8FAFC] hover:bg-slate-100 text-[#475569] border border-[#E2E8F0] rounded-xl font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
