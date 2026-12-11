import React from 'react';
import {
  LayoutDashboard,
  Smartphone,
  Receipt,
  Users,
  Menu
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenMobileMenu: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenMobileMenu
}) => {
  const { cart, hasPermission } = useInventory();

  const mainTabs = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard, visible: true },
    {
      id: 'pos',
      label: 'POS',
      icon: Receipt,
      badge: cart.length > 0 ? cart.length : null,
      visible: hasPermission('createSales')
    },
    { id: 'customers', label: 'Parties', icon: Users, visible: hasPermission('viewKhata') },
    { id: 'devices', label: 'Stock', icon: Smartphone, visible: hasPermission('viewInventory') }
  ].filter((t) => t.visible);

  return (
    <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[56px] bg-white/95 backdrop-blur-lg border-t border-[#E2E8F0] px-1 pt-1 flex items-center justify-around select-none shadow-lg safe-area-bottom">
      {mainTabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`relative min-h-[44px] min-w-[52px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all ${
              isActive
                ? 'text-indigo-600 font-semibold'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <div className="relative">
              <Icon className={`w-5 h-5 ${isActive ? 'text-indigo-600' : 'text-[#475569]'}`} />
              {tab.badge && (
                <span className="absolute -top-1.5 -right-2 bg-indigo-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full ring-2 ring-white">
                  {tab.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight whitespace-nowrap">{tab.label}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenMobileMenu}
        className="min-h-[44px] min-w-[52px] flex flex-col items-center justify-center py-1 px-2 rounded-xl text-[#475569] hover:text-[#0F172A]"
      >
        <Menu className="w-5 h-5 text-[#475569]" />
        <span className="text-[10px] mt-0.5 tracking-tight whitespace-nowrap">More</span>
      </button>
    </nav>
  );
};
