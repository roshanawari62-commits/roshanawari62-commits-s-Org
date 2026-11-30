import React, { useRef, useState } from 'react';
import { Home, UtensilsCrossed, ShoppingBag, ClipboardList, Shield, ChefHat, X } from 'lucide-react';
import { useRestaurant } from '../../context/RestaurantContext';

export type CustomerTab = 'home' | 'menu' | 'cart' | 'orders';

interface CustomerLayoutProps {
  activeTab: CustomerTab;
  onNavigate: (tab: CustomerTab) => void;
  onOpenPortal: (path: '/admin' | '/kitchen') => void;
  children: React.ReactNode;
}

export const CustomerLayout: React.FC<CustomerLayoutProps> = ({
  activeTab,
  onNavigate,
  onOpenPortal,
  children,
}) => {
  const { settings, cartCount, tableNumber } = useRestaurant();
  const [staffPickerOpen, setStaffPickerOpen] = useState(false);
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const handleBrandTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      setStaffPickerOpen(true);
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1800);
    onNavigate('home');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF7] text-stone-900 pb-20 md:pb-0">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200/80 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={handleBrandTap}
            className="text-xl font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0 font-display select-none"
          >
            {settings.restaurantName || 'सर्वज्ञ हॉटेल'}
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
            {(
              [
                ['home', 'Home'],
                ['menu', 'Menu'],
                ['orders', 'My Orders'],
              ] as Array<[CustomerTab, string]>
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => onNavigate(tab)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === tab
                    ? 'text-emerald-900 border-emerald-700 font-semibold'
                    : 'border-transparent hover:text-emerald-900 hover:border-stone-300'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0 font-mono-num"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{tableNumber}</span>
              <span aria-hidden="true">·</span>
              <span>Cart ({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Quiet Customer-Only Footer (no Admin/Kitchen links exposed) */}
      <footer className="bg-white border-t border-stone-200 mt-14 py-8 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
          <div>
            <p className="font-semibold text-emerald-950 text-sm">
              {settings.restaurantName || 'सर्वज्ञ हॉटेल'}
            </p>
            <p className="mt-1">
              Pure Vegetarian Kitchen ·{' '}
              {settings.isOpen ? 'Open Today · 8:00 AM – 11:00 PM' : 'Currently Closed'}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-emerald-900 transition-colors"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="hover:text-emerald-900 transition-colors"
            >
              Digital Menu
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="hover:text-emerald-900 transition-colors"
            >
              Track Order
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (under 15% sticky height cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 h-16 px-2 grid grid-cols-4 items-center no-print"
      >
        {(
          [
            ['home', 'Home', Home],
            ['menu', 'Menu', UtensilsCrossed],
            ['cart', 'Cart', ShoppingBag],
            ['orders', 'Orders', ClipboardList],
          ] as const
        ).map(([tab, label, Icon]) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onNavigate(tab)}
              className={`relative flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-emerald-800 font-semibold' : 'text-stone-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
              {tab === 'cart' && cartCount > 0 && (
                <span className="absolute top-1.5 right-4 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
                  {cartCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {staffPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-xs bg-slate-900 text-white border border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-400 font-semibold">Staff Access</p>
                <h2 className="text-base font-bold">Select Portal</h2>
              </div>
              <button
                type="button"
                onClick={() => setStaffPickerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setStaffPickerOpen(false);
                  onOpenPortal('/admin');
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-left font-semibold text-sm transition-colors"
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Admin Panel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStaffPickerOpen(false);
                  onOpenPortal('/kitchen');
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-left font-semibold text-sm transition-colors"
              >
                <ChefHat className="w-4 h-4 shrink-0 text-amber-400" />
                <span>Kitchen Display</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
