import React, { useMemo, useState } from 'react';
import {
  PackagePlus,
  Plus,
  Trash2,
  X,
  Edit3,
  AlertCircle,
  CheckCircle2,
  Layers,
  Tag
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { ComboBundle, ComboBundleItemTemplate } from '../types/inventory';

interface BundleManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BundleManagerModal: React.FC<BundleManagerModalProps> = ({ isOpen, onClose }) => {
  const {
    comboBundles,
    productModels,
    accessories,
    shopSettings,
    addComboBundle,
    updateComboBundle,
    deleteComboBundle
  } = useInventory();

  const cur = shopSettings.currencySymbol || 'Rs.';

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [comboPrice, setComboPrice] = useState('');
  const [items, setItems] = useState<ComboBundleItemTemplate[]>([]);
  const [pickModelId, setPickModelId] = useState('');
  const [pickAccId, setPickAccId] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const regularTotal = useMemo(() => {
    return items.reduce((sum, it) => {
      if (it.itemType === 'device_model' && it.modelId) {
        const m = productModels.find((pm) => pm.id === it.modelId);
        return sum + (m?.defaultSellingPrice ?? it.allocatedPrice) * it.quantity;
      }
      if (it.itemType === 'accessory' && it.accessoryId) {
        const a = accessories.find((ac) => ac.id === it.accessoryId);
        return sum + (a?.retailPrice ?? it.allocatedPrice) * it.quantity;
      }
      return sum + it.allocatedPrice * it.quantity;
    }, 0);
  }, [items, productModels, accessories]);

  const allocatedSum = useMemo(
    () => items.reduce((sum, it) => sum + it.allocatedPrice * it.quantity, 0),
    [items]
  );

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCode(`CMB-${Math.floor(1000 + Math.random() * 9000)}`);
    setDescription('');
    setComboPrice('');
    setItems([]);
    setPickModelId('');
    setPickAccId('');
  };

  const loadForEdit = (b: ComboBundle) => {
    setEditingId(b.id);
    setName(b.name);
    setCode(b.code);
    setDescription(b.description || '');
    setComboPrice(String(b.comboPrice));
    setItems(b.items.map((it) => ({ ...it })));
    setFeedback(null);
  };

  const handleAddModelItem = () => {
    const m = productModels.find((pm) => pm.id === pickModelId);
    if (!m) return;
    const defaultPrice = m.defaultSellingPrice ?? 0;
    setItems((prev) => [
      ...prev,
      {
        itemType: 'device_model',
        modelId: m.id,
        productCategory: m.productCategory,
        brand: m.brand,
        modelName: m.modelName,
        variant: m.variant,
        quantity: 1,
        allocatedPrice: defaultPrice
      }
    ]);
    setPickModelId('');
  };

  const handleAddAccItem = () => {
    const a = accessories.find((ac) => ac.id === pickAccId);
    if (!a) return;
    setItems((prev) => [
      ...prev,
      {
        itemType: 'accessory',
        accessoryId: a.id,
        productCategory: 'accessory',
        brand: a.brand,
        modelName: a.name,
        quantity: 1,
        allocatedPrice: a.retailPrice
      }
    ]);
    setPickAccId('');
  };

  const handleAutoDistribute = () => {
    const target = parseFloat(comboPrice) || 0;
    if (target <= 0 || items.length === 0) return;
    const currentSum = items.reduce((s, it) => s + it.allocatedPrice * it.quantity, 0);
    if (currentSum <= 0) {
      const each = +(target / items.reduce((s, i) => s + i.quantity, 0)).toFixed(2);
      setItems((prev) => prev.map((it) => ({ ...it, allocatedPrice: each })));
      return;
    }
    const factor = target / currentSum;
    const updated = items.map((it) => ({
      ...it,
      allocatedPrice: +(it.allocatedPrice * factor).toFixed(2)
    }));
    // Fix rounding diff on last item
    const newSum = updated.reduce((s, it) => s + it.allocatedPrice * it.quantity, 0);
    const diff = +(target - newSum).toFixed(2);
    if (Math.abs(diff) > 0 && updated.length > 0) {
      const last = updated[updated.length - 1];
      last.allocatedPrice = Math.max(0, +(last.allocatedPrice + diff / last.quantity).toFixed(2));
    }
    setItems(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanCombo = parseFloat(comboPrice) || allocatedSum;
    if (cleanCombo <= 0) {
      setFeedback({ type: 'error', message: 'Enter a valid Combo Offer Price greater than 0.' });
      return;
    }
    if (items.length === 0) {
      setFeedback({ type: 'error', message: 'Add at least one item to the combo bundle.' });
      return;
    }

    const finalCode = code.trim() || `CMB-${Math.floor(1000 + Math.random() * 9000)}`;

    if (editingId) {
      const res = updateComboBundle(editingId, {
        name: name.trim(),
        code: finalCode,
        description: description.trim() || undefined,
        comboPrice: +cleanCombo.toFixed(2),
        items
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error || 'Could not update bundle.' });
        return;
      }
      setFeedback({ type: 'success', message: `Combo bundle "${name}" updated.` });
      resetForm();
    } else {
      const res = addComboBundle({
        name: name.trim(),
        code: finalCode,
        description: description.trim() || undefined,
        comboPrice: +cleanCombo.toFixed(2),
        items,
        isActive: true
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error || 'Could not create bundle.' });
        return;
      }
      setFeedback({ type: 'success', message: `Combo bundle "${name}" created.` });
      resetForm();
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-2xl max-w-5xl w-full shadow-2xl overflow-hidden max-h-[94dvh] sm:max-h-[92dvh] flex flex-col pb-safe">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC] shrink-0">
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Bundle &amp; Combo Offer Builder</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1 flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-lg"
            aria-label="Close bundle manager"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Left: Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-6 space-y-3.5">
            {feedback && (
              <div
                className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                  feedback.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                {feedback.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[#475569] mb-1 font-medium">Bundle Title *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Itel A70 + Power Bank + Buds"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-[#475569] mb-1 font-medium">Scan Code *</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="CMB-1001"
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[#475569] mb-1 font-medium">
                Offer Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ramzan Bundle / Back-to-College Deal..."
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A]"
              />
            </div>

            {/* Add Components */}
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-2.5">
              <div className="font-semibold text-[#0F172A]">Add Items to Bundle</div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={pickModelId}
                  onChange={(e) => setPickModelId(e.target.value)}
                  className="flex-1 min-w-0 bg-white border border-[#E2E8F0] rounded-lg px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5"
                >
                  <option value="">-- Pick Phone / Appliance / EV Model --</option>
                  {productModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.brand} {m.modelName} ({m.variant}) · {cur}
                      {(m.defaultSellingPrice ?? 0).toLocaleString()}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddModelItem}
                  disabled={!pickModelId}
                  className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-indigo-600 disabled:opacity-40 text-white rounded-lg font-semibold shrink-0"
                >
                  + Add Model
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={pickAccId}
                  onChange={(e) => setPickAccId(e.target.value)}
                  className="flex-1 min-w-0 bg-white border border-[#E2E8F0] rounded-lg px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5"
                >
                  <option value="">-- Pick Accessory / Gadget --</option>
                  {accessories.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.brand} {a.name} · {cur}{a.retailPrice.toLocaleString()}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddAccItem}
                  disabled={!pickAccId}
                  className="px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 bg-emerald-600 disabled:opacity-40 text-white rounded-lg font-semibold shrink-0"
                >
                  + Add Accessory
                </button>
              </div>
            </div>

            {/* Components List */}
            {items.length > 0 && (
              <div className="border border-[#E2E8F0] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <tr>
                      <th className="py-2 px-2.5">Item</th>
                      <th className="py-2 px-2 w-14">Qty</th>
                      <th className="py-2 px-2 w-24 text-right">Combo Rate</th>
                      <th className="py-2 px-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2.5 font-medium text-[#0F172A]">
                          {it.brand} {it.modelName}
                          {it.variant ? ` (${it.variant})` : ''}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={1}
                            value={it.quantity}
                            onChange={(e) => {
                              const q = Math.max(1, parseInt(e.target.value, 10) || 1);
                              setItems((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, quantity: q } : x))
                              );
                            }}
                            className="w-12 bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-0.5 font-mono text-center"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={it.allocatedPrice}
                            onChange={(e) => {
                              const p = Math.max(0, parseFloat(e.target.value) || 0);
                              setItems((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, allocatedPrice: p } : x))
                              );
                            }}
                            className="w-20 bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-0.5 font-mono text-right"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[#475569] mb-1 font-medium">
                  Bundle Offer Price ({cur}) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={comboPrice}
                  onChange={(e) => setComboPrice(e.target.value)}
                  placeholder={String(regularTotal || 0)}
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 min-h-[44px] sm:min-h-0 sm:py-2 font-mono font-bold text-indigo-700"
                />
              </div>
              <button
                type="button"
                onClick={handleAutoDistribute}
                disabled={!comboPrice || items.length === 0}
                className="w-full px-3 min-h-[44px] sm:min-h-0 sm:py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-[#0F172A] rounded-lg font-semibold"
              >
                Auto-Split Price Across Items
              </button>
            </div>

            {items.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-3 py-2 bg-slate-50 border border-[#E2E8F0] rounded-lg">
                <span>
                  Regular: <strong className="font-mono">{cur}{regularTotal.toLocaleString()}</strong>
                </span>
                <span>
                  Allocated: <strong className="font-mono">{cur}{allocatedSum.toLocaleString()}</strong>
                </span>
                <span className="text-emerald-700 font-semibold">
                  Saves: {cur}
                  {Math.max(0, regularTotal - (parseFloat(comboPrice) || allocatedSum)).toLocaleString()}
                </span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full sm:w-auto px-3 min-h-[44px] sm:min-h-0 sm:py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg font-semibold text-[#475569]"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-0 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-sm inline-flex items-center justify-center gap-1.5"
              >
                <PackagePlus className="w-4 h-4" />
                <span>{editingId ? 'Save Bundle Changes' : 'Create Combo Bundle'}</span>
              </button>
            </div>
          </form>

          {/* Right: Existing Bundles */}
          <div className="lg:col-span-6 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[#0F172A]">
                Saved Combo Offers ({comboBundles.length})
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="text-indigo-600 hover:underline font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Bundle</span>
              </button>
            </div>

            {comboBundles.length === 0 ? (
              <div className="p-8 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-[#475569]">
                No combo offers configured yet. Build a phone + accessory combo on the left.
              </div>
            ) : (
              <div className="space-y-2.5">
                {comboBundles.map((b) => (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      b.isActive
                        ? 'bg-white border-[#E2E8F0]'
                        : 'bg-slate-50 border-slate-200 opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0F172A]">{b.name}</span>
                          <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded font-mono text-[10px]">
                            <Tag className="w-2.5 h-2.5 inline mr-0.5" />
                            {b.code}
                          </span>
                        </div>
                        {b.description && (
                          <div className="text-[11px] text-[#475569] mt-0.5">{b.description}</div>
                        )}
                      </div>
                      <div className="text-right font-mono font-bold text-indigo-600 text-sm whitespace-nowrap">
                        {cur}{b.comboPrice.toLocaleString()}
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {b.items.map((it, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-[10px] text-[#475569]"
                        >
                          {it.quantity}x {it.brand} {it.modelName} ({cur}{it.allocatedPrice})
                        </span>
                      ))}
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[#E2E8F0] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => updateComboBundle(b.id, { isActive: !b.isActive })}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          b.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {b.isActive ? 'Active in POS' : 'Paused'}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadForEdit(b)}
                          className="px-2 py-1 bg-[#F8FAFC] hover:bg-indigo-50 text-indigo-600 border border-[#E2E8F0] rounded text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteComboBundle(b.id)}
                          className="p-1 text-[#475569] hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Delete Bundle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
