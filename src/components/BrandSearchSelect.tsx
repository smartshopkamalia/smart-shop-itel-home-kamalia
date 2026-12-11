import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Plus, Check } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

interface BrandSearchSelectProps {
  value: string;
  onChange: (brand: string) => void;
  placeholder?: string;
}

export const BrandSearchSelect: React.FC<BrandSearchSelectProps> = ({
  value,
  onChange,
  placeholder = 'Select or search brand...'
}) => {
  const { customBrands, addCustomBrand } = useInventory();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newBrandInput, setNewBrandInput] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsAddingNew(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredBrands = customBrands.filter((b) =>
    b.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const exactMatchExists = customBrands.some(
    (b) => b.toLowerCase() === searchTerm.trim().toLowerCase()
  );

  const handleSaveBrand = (brandToSave: string) => {
    const clean = brandToSave.trim();
    if (!clean) return;
    const saved = addCustomBrand(clean);
    onChange(saved);
    setNewBrandInput('');
    setSearchTerm('');
    setIsAddingNew(false);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full bg-[#F8FAFC] hover:bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-left text-xs text-[#0F172A] flex items-center justify-between gap-2 focus:outline-none focus:bg-white focus:border-indigo-500 transition-colors"
      >
        <span className={value ? 'font-medium text-[#0F172A] truncate' : 'text-slate-400 truncate'}>
          {value || placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-[#475569] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-1.5 w-full bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden">
          {/* Search Input */}
          <div className="p-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]" />
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search brand (e.g. Itel, Tecno, Vivo)..."
                className="w-full bg-white border border-[#E2E8F0] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Brands List */}
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
            {filteredBrands.length === 0 ? (
              <div className="px-3 py-2.5 text-[11px] text-[#475569] text-center">
                No matching brand found.
              </div>
            ) : (
              filteredBrands.map((b) => {
                const isSelected = value.toLowerCase() === b.toLowerCase();
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      onChange(b);
                      setIsOpen(false);
                      setSearchTerm('');
                      setIsAddingNew(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 text-indigo-700 font-semibold'
                        : 'text-[#0F172A] hover:bg-slate-50'
                    }`}
                  >
                    <span>{b}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                  </button>
                );
              })
            )}

            {/* Quick-add directly from search text if not already in list */}
            {searchTerm.trim() !== '' && !exactMatchExists && (
              <button
                type="button"
                onClick={() => handleSaveBrand(searchTerm)}
                className="w-full px-3 py-2 text-left text-xs font-semibold text-indigo-600 bg-indigo-50/70 hover:bg-indigo-100 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add &quot;{searchTerm.trim()}&quot; as new brand</span>
              </button>
            )}
          </div>

          {/* "+ Add New Brand" Footer Action */}
          <div className="p-2 border-t border-[#E2E8F0] bg-[#F8FAFC]">
            {!isAddingNew ? (
              <button
                type="button"
                onClick={() => {
                  setIsAddingNew(true);
                  setNewBrandInput(searchTerm.trim());
                }}
                className="w-full py-1.5 px-2.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-600 border border-indigo-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add New Brand</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newBrandInput}
                  onChange={(e) => setNewBrandInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveBrand(newBrandInput);
                    }
                  }}
                  placeholder="Enter brand name..."
                  className="flex-1 min-w-0 bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => handleSaveBrand(newBrandInput)}
                  className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                >
                  Save
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
