import React, { useState } from 'react';
import { Minus, Plus, SlidersHorizontal, X } from 'lucide-react';
import { MenuItem } from '../types/restaurant';
import { formatINR } from '../utils/formatters';
import { FoodImage } from './FoodImage';

interface FoodCardProps {
  item: MenuItem;
  orderingAllowed: boolean;
  onAdd: (item: MenuItem, qty: number, customization: string) => void;
}

const SPICE_OPTIONS = ['Regular Spice', 'Less Spicy (Mild)', 'Extra Spicy', 'Jain (No Onion/Garlic)'];

export const FoodCard: React.FC<FoodCardProps> = ({ item, orderingAllowed, onAdd }) => {
  const [qty, setQty] = useState(1);
  const [showCustom, setShowCustom] = useState(false);
  const [spice, setSpice] = useState('Regular Spice');
  const [extraButter, setExtraButter] = useState(false);
  const [note, setNote] = useState('');

  const handleAdd = () => {
    if (!item.isAvailable || !orderingAllowed) return;
    onAdd(item, qty, '');
    setQty(1);
  };

  const handleConfirmCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = [spice];
    if (extraButter) parts.push('Extra Butter/Ghee');
    if (note.trim()) parts.push(note.trim());
    onAdd(item, qty, parts.join(', '));
    setShowCustom(false);
    setQty(1);
    setNote('');
    setExtraButter(false);
  };

  return (
    <>
      <article className="group flex flex-col bg-white border border-stone-200/90 rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
          <FoodImage
            src={item.imageUrl}
            alt={item.name}
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              !item.isAvailable ? 'grayscale opacity-60' : ''
            }`}
          />
          {!item.isAvailable && (
            <div className="absolute inset-0 bg-stone-950/45 flex items-center justify-center">
              <span className="px-3 py-1 bg-white/95 text-stone-900 text-xs font-semibold rounded-md">
                Currently Unavailable
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col flex-1 p-4 sm:p-5">
          {/* Quiet single-line metadata with typographic separator */}
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span
                title={item.isVeg ? 'Pure Vegetarian' : 'Non-Veg'}
                className={`inline-flex items-center justify-center w-3.5 h-3.5 border rounded-[2px] shrink-0 ${
                  item.isVeg ? 'border-emerald-700' : 'border-red-700'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    item.isVeg ? 'bg-emerald-700' : 'bg-red-700'
                  }`}
                />
              </span>
              <span className="truncate">{item.categoryName}</span>
              {(item.isSpecial || item.isPopular) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-800 font-medium shrink-0">
                    {item.isSpecial ? "Chef's Special" : 'Popular'}
                  </span>
                </>
              )}
            </div>
            {item.prepTimeMinutes && (
              <span className="shrink-0 font-mono-num">{item.prepTimeMinutes}m</span>
            )}
          </div>

          <h3 className="text-base font-semibold text-emerald-950 leading-snug">
            {item.name}
          </h3>
          {item.localName && (
            <p className="text-xs font-medium text-emerald-800/80 mt-0.5">{item.localName}</p>
          )}
          {item.description && (
            <p className="text-sm text-stone-600 mt-1.5 line-clamp-2 flex-1">{item.description}</p>
          )}

          <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
            <span className="text-lg font-bold text-stone-900 font-mono-num">
              {formatINR(item.price)}
            </span>

            <button
              type="button"
              disabled={!item.isAvailable || !orderingAllowed}
              onClick={() => setShowCustom(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-emerald-800 disabled:opacity-40 whitespace-nowrap shrink-0 py-1 px-2 rounded-md hover:bg-stone-100 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Customize
            </button>
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <div className="flex items-center border border-stone-200 rounded-lg bg-stone-50 h-10 shrink-0">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={!item.isAvailable}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-9 h-full flex items-center justify-center text-stone-700 hover:text-emerald-900 disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-7 text-center text-sm font-semibold font-mono-num text-stone-900">
                {qty}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={!item.isAvailable}
                onClick={() => setQty((q) => Math.min(20, q + 1))}
                className="w-9 h-full flex items-center justify-center text-stone-700 hover:text-emerald-900 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={!item.isAvailable || !orderingAllowed}
              onClick={handleAdd}
              className="flex-1 h-10 px-4 text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 active:scale-[0.99] disabled:bg-stone-300 disabled:cursor-not-allowed rounded-lg transition-all whitespace-nowrap shrink-0"
            >
              {!item.isAvailable ? 'Unavailable' : !orderingAllowed ? 'Ordering Paused' : 'Add to Cart'}
            </button>
          </div>
        </div>
      </article>

      {showCustom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Customize ${item.name}`}
        >
          <form
            onSubmit={handleConfirmCustom}
            className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold text-stone-900">{item.name}</h4>
                <p className="text-xs text-stone-500 mt-0.5">
                  {item.localName ? `${item.localName} · ` : ''}
                  {formatINR(item.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustom(false)}
                className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold text-stone-700 mb-2">Preparation Style</p>
              <div className="grid grid-cols-2 gap-2">
                {SPICE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSpice(opt)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                      spice === opt
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <label className="mt-4 flex items-center gap-2.5 text-sm text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={extraButter}
                onChange={(e) => setExtraButter(e.target.checked)}
                className="w-4 h-4 rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Add Extra Butter / Pure Ghee</span>
            </label>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Special Cooking Note (optional)
              </label>
              <input
                type="text"
                maxLength={150}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Less oil, serve hot with extra lemon"
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustom(false)}
                className="px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
              >
                Add {qty} to Cart
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
