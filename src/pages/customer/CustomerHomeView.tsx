import React, { useState } from 'react';
import { ArrowRight, Check, Lock, MapPin, QrCode, Utensils } from 'lucide-react';
import { useRestaurant } from '../../context/RestaurantContext';
import { GENERATED_IMAGES } from '../../data/seedData';
import { FoodCard } from '../../components/FoodCard';
import { CustomerTab } from './CustomerLayout';

interface CustomerHomeViewProps {
  onNavigate: (tab: CustomerTab) => void;
  onSelectCategory: (catId: string) => void;
}

export const CustomerHomeView: React.FC<CustomerHomeViewProps> = ({
  onNavigate,
  onSelectCategory,
}) => {
  const {
    settings,
    categories,
    menuItems,
    tables,
    tableNumber,
    setTableNumber,
    myOrders,
    addToCart,
  } = useRestaurant();

  const [showTablePicker, setShowTablePicker] = useState(false);

  const orderingAllowed = settings.isOpen && settings.orderingEnabled;
  const activeOrder = myOrders.find(
    (o) => !['completed', 'cancelled'].includes(o.orderStatus)
  );
  const specialItems = menuItems.filter((i) => i.isSpecial || i.isPopular).slice(0, 6);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 space-y-12">
      {/* Restaurant Status Alert if closed/paused */}
      {!orderingAllowed && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
          <p className="font-semibold">
            {!settings.isOpen
              ? `${settings.restaurantName} is currently closed.`
              : 'Online table ordering is temporarily paused.'}
          </p>
          <p className="text-xs text-amber-800 mt-0.5">
            You can still browse our complete digital menu. Please check with our dining staff to place an order.
          </p>
        </div>
      )}

      {/* Active Order Banner */}
      {activeOrder && (
        <div className="bg-emerald-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-emerald-300 font-medium">
              Live Order · {activeOrder.tableNumber}
            </p>
            <p className="text-base font-semibold mt-0.5">
              {activeOrder.orderNumber} is currently{' '}
              <span className="capitalize text-amber-300">{activeOrder.orderStatus}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold bg-white text-emerald-950 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
          >
            Track Live Status
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Split Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white border border-stone-200/90 rounded-3xl overflow-hidden shadow-sm">
        <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-between">
          <div>
            {/* Table QR Banner */}
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200/80 rounded-lg px-3 py-1.5 mb-6">
              <QrCode className="w-3.5 h-3.5 text-emerald-700" />
              <span className="font-semibold font-mono-num">Your Table: {tableNumber}</span>
              {settings.allowTableChange ? (
                <button
                  type="button"
                  onClick={() => setShowTablePicker(true)}
                  className="ml-1 underline text-emerald-800 hover:text-emerald-950"
                >
                  Change
                </button>
              ) : (
                <Lock className="w-3 h-3 text-emerald-700/70 ml-1" />
              )}
            </div>

            <h1
              className="text-3xl sm:text-5xl font-bold text-emerald-950 tracking-tight leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Fresh Food, Fast Service at {settings.restaurantName}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-stone-600 max-w-xl leading-relaxed">
              Scan, Order &amp; Enjoy authentic pure vegetarian Maharashtrian thalis, rich paneer curries, and fresh tandoor breads prepared straight to your table.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="inline-flex items-center gap-2 px-6 py-3.5 text-sm sm:text-base font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              View Full Menu
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-emerald-950 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Track My Order
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[420px]">
          <img
            src={GENERATED_IMAGES.HERO}
            alt="सर्वज्ञ हॉटेल Pure Vegetarian Feast"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex items-end p-6">
            <div className="text-white">
              <p className="text-xs font-medium text-emerald-200">
                100% Pure Veg Kitchen · Est. Prep Time {settings.estimatedPrepTime || '15-25 mins'}
              </p>
              <p className="text-lg font-semibold mt-0.5">
                Made fresh on order for {tableNumber}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Strip */}
      <section>
        <div className="flex items-end justify-between mb-5">
          <div>
            <h2 className="text-2xl font-bold text-emerald-950">Browse by Category</h2>
            <p className="text-sm text-stone-500 mt-0.5">
              Tap any category to explore freshly cooked dishes
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="text-sm font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap"
          >
            All Dishes →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {categories
            .filter((c) => c.isActive)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSelectCategory(cat.id);
                  onNavigate('menu');
                }}
                className="flex flex-col items-start p-4 bg-white border border-stone-200/90 rounded-xl hover:border-emerald-700 hover:bg-emerald-50/40 text-left transition-all"
              >
                <Utensils className="w-4 h-4 text-emerald-700 mb-2" />
                <span className="text-sm font-semibold text-stone-900">{cat.name}</span>
                {cat.localName && (
                  <span className="text-xs text-stone-500 mt-0.5">{cat.localName}</span>
                )}
              </button>
            ))}
        </div>
      </section>

      {/* Today's Specials & Popular Items */}
      <section>
        <div className="flex items-end justify-between mb-5">
          <div>
            <h2 className="text-2xl font-bold text-emerald-950">
              Popular &amp; Today&apos;s Specials
            </h2>
            <p className="text-sm text-stone-500 mt-0.5">
              Guest favorites across सर्वज्ञ हॉटेल tables today
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="text-sm font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap"
          >
            See All {menuItems.length} Items →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {specialItems.map((item) => (
            <FoodCard
              key={item.id}
              item={item}
              orderingAllowed={orderingAllowed}
              onAdd={addToCart}
            />
          ))}
        </div>
      </section>

      {/* Table Switch Modal (only when admin permits table change) */}
      {showTablePicker && settings.allowTableChange && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-5 shadow-xl">
            <div className="flex items-center gap-2 text-emerald-950">
              <MapPin className="w-5 h-5 text-emerald-700" />
              <h3 className="text-lg font-bold">Select Your Table</h3>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Confirm the table number printed on your table QR stand.
            </p>
            <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
              {tables.map((t) => {
                const selected = t.number === tableNumber;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTableNumber(t.number);
                      setShowTablePicker(false);
                    }}
                    className={`flex items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-sm font-semibold font-mono-num transition-colors ${
                      selected
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-stone-50 text-stone-800 border-stone-200 hover:border-emerald-600'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    {t.number}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowTablePicker(false)}
                className="px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
