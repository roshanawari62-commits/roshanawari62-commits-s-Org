import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useRestaurant } from '../../context/RestaurantContext';
import { FoodCard } from '../../components/FoodCard';

interface MenuCatalogViewProps {
  selectedCategory: string;
  onSelectCategory: (catId: string) => void;
}

type PriceFilter = 'all' | 'under100' | '100to200' | 'above200';
type HighlightFilter = 'all' | 'popular' | 'special' | 'recommended';

export const MenuCatalogView: React.FC<MenuCatalogViewProps> = ({
  selectedCategory,
  onSelectCategory,
}) => {
  const { categories, menuItems, settings, addToCart } = useRestaurant();
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [highlightFilter, setHighlightFilter] = useState<HighlightFilter>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyVeg, setOnlyVeg] = useState(false);

  const orderingAllowed = settings.isOpen && settings.orderingEnabled;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (onlyAvailable && !item.isAvailable) return false;
      if (onlyVeg && !item.isVeg) return false;
      if (highlightFilter === 'popular' && !item.isPopular) return false;
      if (highlightFilter === 'special' && !item.isSpecial) return false;
      if (highlightFilter === 'recommended' && !item.isRecommended) return false;

      if (priceFilter === 'under100' && item.price >= 100) return false;
      if (priceFilter === '100to200' && (item.price < 100 || item.price > 200)) return false;
      if (priceFilter === 'above200' && item.price <= 200) return false;

      if (q) {
        const hay = `${item.name} ${item.localName || ''} ${item.description || ''} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    menuItems,
    selectedCategory,
    searchQuery,
    priceFilter,
    highlightFilter,
    onlyAvailable,
    onlyVeg,
  ]);

  const resetFilters = () => {
    setSearchQuery('');
    onSelectCategory('all');
    setPriceFilter('all');
    setHighlightFilter('all');
    setOnlyAvailable(false);
    setOnlyVeg(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      {/* Header + Instant Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-emerald-950">Digital Menu</h1>
          <p className="text-sm text-stone-500 mt-0.5">
            {filteredItems.length} dishes shown · Pure vegetarian fresh kitchen
          </p>
        </div>

        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Paneer, Thali, पनीर, Roti..."
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => onSelectCategory('all')}
          className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            selectedCategory === 'all'
              ? 'bg-emerald-800 text-white'
              : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
          }`}
        >
          All Categories
        </button>
        {categories
          .filter((c) => c.isActive)
          .map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-emerald-800 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
      </div>

      {/* Secondary Filters Row */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-white border border-stone-200/90 rounded-xl p-3">
        {/* Highlight Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
          {(
            [
              ['all', 'All'],
              ['popular', 'Popular'],
              ['special', 'Special'],
              ['recommended', 'Recommended'],
            ] as Array<[HighlightFilter, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setHighlightFilter(val)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                highlightFilter === val
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Price Filter */}
        <select
          aria-label="Filter by price"
          value={priceFilter}
          onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
          className="px-3 py-1.5 text-xs font-medium bg-stone-50 border border-stone-200 rounded-lg text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
        >
          <option value="all">Any Price</option>
          <option value="under100">Under ₹100</option>
          <option value="100to200">₹100 – ₹200</option>
          <option value="above200">Above ₹200</option>
        </select>

        <button
          type="button"
          onClick={() => setOnlyVeg((v) => !v)}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            onlyVeg
              ? 'bg-emerald-50 border-emerald-700 text-emerald-900'
              : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
          }`}
        >
          Pure Veg Only
        </button>

        <button
          type="button"
          onClick={() => setOnlyAvailable((a) => !a)}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            onlyAvailable
              ? 'bg-emerald-50 border-emerald-700 text-emerald-900'
              : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
          }`}
        >
          Available Now
        </button>

        {(searchQuery ||
          selectedCategory !== 'all' ||
          priceFilter !== 'all' ||
          highlightFilter !== 'all' ||
          onlyAvailable ||
          onlyVeg) && (
          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto text-xs font-semibold text-orange-600 hover:text-orange-700 px-2 py-1"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Menu Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center">
          <p className="text-base font-semibold text-stone-900">No matching dishes found</p>
          <p className="text-sm text-stone-500 mt-1">
            Try clearing your search or switching categories.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
          >
            Show Full Menu
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => (
            <FoodCard
              key={item.id}
              item={item}
              orderingAllowed={orderingAllowed}
              onAdd={addToCart}
            />
          ))}
        </div>
      )}
    </div>
  );
};
