import React, { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Edit2, Plus, Printer, QrCode, Trash2, Upload, X } from 'lucide-react';
import {
  deleteCategory,
  deleteMenuItem,
  deleteTable,
  saveCategory,
  saveMenuItem,
  saveTable,
  toggleMenuItemAvailability,
} from '../../firebase/services';
import { GENERATED_IMAGES } from '../../data/seedData';
import {
  MenuCategory,
  MenuItem,
  Order,
  RestaurantTable,
  TableStatus,
} from '../../types/restaurant';
import { formatINR } from '../../utils/formatters';
import { compressImageFileToDataUrl } from '../../utils/imageUpload';
import { FoodImage } from '../../components/FoodImage';

interface TablesSectionProps {
  tables: RestaurantTable[];
  orders: Order[];
  pushToast: (t: { title: string; description?: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}

export const AdminTablesSection: React.FC<TablesSectionProps> = ({
  tables,
  orders,
  pushToast,
}) => {
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null);
  const [qrTable, setQrTable] = useState<RestaurantTable | null>(null);
  const [editingTable, setEditingTable] = useState<Partial<RestaurantTable> | null>(null);
  const [isNew, setIsNew] = useState(false);

  const getTableActiveOrder = (table: RestaurantTable): Order | undefined => {
    if (table.currentOrderId) {
      const byId = orders.find((o) => o.id === table.currentOrderId);
      if (byId) return byId;
    }
    return orders.find(
      (o) =>
        o.tableNumber === table.number &&
        !['completed', 'cancelled'].includes(o.orderStatus)
    );
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable?.number || !editingTable?.label) return;
    try {
      await saveTable(
        {
          id: editingTable.id,
          number: editingTable.number.toUpperCase(),
          label: editingTable.label,
          capacity: Number(editingTable.capacity) || 4,
          status: (editingTable.status as TableStatus) || 'available',
          currentOrderId: editingTable.currentOrderId || '',
        },
        isNew
      );
      pushToast({ title: `Table ${editingTable.number} saved`, variant: 'success' });
      setEditingTable(null);
    } catch (err) {
      pushToast({
        title: 'Could not save table',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  const handleStatusChange = async (table: RestaurantTable, status: TableStatus) => {
    try {
      await saveTable(
        {
          ...table,
          status,
          currentOrderId: status === 'available' ? '' : table.currentOrderId,
        },
        false
      );
      setSelectedTable({ ...table, status });
      pushToast({ title: `${table.number} marked ${status}`, variant: 'info' });
    } catch (err) {
      pushToast({
        title: 'Could not update table status',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  const getQrUrl = (tableNum: string) =>
    `${window.location.origin}/?table=${encodeURIComponent(tableNum)}#/menu`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Tables &amp; QR Code Manager</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any table to inspect its live order or generate its scannable QR code
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsNew(true);
            const nextNum = String(tables.length + 1).padStart(2, '0');
            setEditingTable({
              number: `T-${nextNum}`,
              label: `Table ${nextNum}`,
              capacity: 4,
              status: 'available',
            });
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Table
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {tables.map((t) => {
          const activeOrder = getTableActiveOrder(t);
          const colorCls =
            t.status === 'available'
              ? 'border-emerald-200 bg-white dark:bg-slate-900'
              : t.status === 'ready'
              ? 'border-purple-400 bg-purple-50/40 dark:bg-purple-950/20'
              : t.status === 'preparing'
              ? 'border-orange-400 bg-orange-50/40 dark:bg-orange-950/20'
              : t.status === 'ordering'
              ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-950/20'
              : 'border-red-300 bg-red-50/30 dark:bg-red-950/20';

          return (
            <div
              key={t.id}
              className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${colorCls}`}
            >
              <div
                className="cursor-pointer"
                onClick={() => setSelectedTable(t)}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold font-mono-num">{t.number}</span>
                  <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {t.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.label} · {t.capacity} Seats
                </p>
                {activeOrder && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-2 font-mono-num">
                    {activeOrder.orderNumber} · {formatINR(activeOrder.total)}
                  </p>
                )}
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setQrTable(t)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg hover:bg-emerald-100"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Generate QR
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNew(false);
                      setEditingTable(t);
                    }}
                    className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteTable(t.id);
                        pushToast({ title: `Deleted ${t.number}`, variant: 'info' });
                      } catch (err) {
                        pushToast({
                          title: 'Could not delete table',
                          description: err instanceof Error ? err.message : 'Try again.',
                          variant: 'error',
                        });
                      }
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Table Detail Modal */}
      {selectedTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-mono-num">
                {selectedTable.number} — {selectedTable.label}
              </h3>
              <button type="button" onClick={() => setSelectedTable(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                Change Table Status
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['available', 'ordering', 'occupied', 'preparing', 'ready', 'completed'] as TableStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleStatusChange(selectedTable, st)}
                      className={`py-2 px-2 text-xs font-semibold capitalize rounded-lg border ${
                        selectedTable.status === st
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>

            {(() => {
              const ord = getTableActiveOrder(selectedTable);
              if (!ord) return <p className="text-sm text-slate-500">No active order on this table.</p>;
              return (
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-sm">
                  <div className="flex justify-between font-semibold">
                    <span className="font-mono-num">{ord.orderNumber}</span>
                    <span className="capitalize">{ord.orderStatus}</span>
                  </div>
                  <p className="text-xs text-slate-500">Customer: {ord.customerName || 'Guest'}</p>
                  <ul className="text-xs space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                    {ord.items.map((it, idx) => (
                      <li key={idx} className="flex justify-between">
                        <span>{it.name} ×{it.quantity}</span>
                        <span className="font-mono-num">{formatINR(it.price * it.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-between font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span>Order Amount</span>
                    <span className="font-mono-num">{formatINR(ord.total)}</span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* QR Generator Modal */}
      {qrTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog">
          <div className="bg-white text-slate-900 rounded-2xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Table QR Code · {qrTable.number}</h3>
              <button type="button" onClick={() => setQrTable(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 bg-stone-50 border border-stone-200 rounded-2xl inline-block mx-auto">
              <p className="text-sm font-bold text-emerald-950 mb-2">सर्वज्ञ हॉटेल</p>
              <QRCodeSVG value={getQrUrl(qrTable.number)} size={196} level="H" />
              <p className="mt-2 font-mono-num font-bold text-lg text-emerald-900">
                TABLE {qrTable.number}
              </p>
              <p className="text-[11px] text-stone-500">Scan to view menu &amp; order</p>
            </div>
            <p className="text-[11px] text-slate-500 break-all font-mono-num">
              {getQrUrl(qrTable.number)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(getQrUrl(qrTable.number));
                  pushToast({ title: 'Table QR URL copied', variant: 'success' });
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Link
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Table Modal */}
      {editingTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog">
          <form
            onSubmit={handleSaveTable}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold">{isNew ? 'Add Table' : 'Edit Table'}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Table Code</label>
                <input
                  type="text"
                  required
                  value={editingTable.number || ''}
                  onChange={(e) => setEditingTable({ ...editingTable, number: e.target.value })}
                  placeholder="T-11"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Seats</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  required
                  value={editingTable.capacity || 4}
                  onChange={(e) =>
                    setEditingTable({ ...editingTable, capacity: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Display Label</label>
              <input
                type="text"
                required
                value={editingTable.label || ''}
                onChange={(e) => setEditingTable({ ...editingTable, label: e.target.value })}
                placeholder="Garden Table 11"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTable(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
              >
                Save Table
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface MenuSectionProps {
  menuItems: MenuItem[];
  categories: MenuCategory[];
  pushToast: (t: { title: string; description?: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}

export const AdminMenuSection: React.FC<MenuSectionProps> = ({
  menuItems,
  categories,
  pushToast,
}) => {
  const [editing, setEditing] = useState<Partial<MenuItem> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [search, setSearch] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = menuItems.filter((m) =>
    `${m.name} ${m.localName || ''} ${m.categoryName}`.toLowerCase().includes(search.toLowerCase())
  );

  const handleDishPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxWidth: 640,
        maxHeight: 480,
        quality: 0.78,
      });
      setEditing({ ...editing, imageUrl: dataUrl });
      pushToast({ title: 'Dish photo uploaded from gallery', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not upload dish photo',
        description: err instanceof Error ? err.message : 'Try a smaller photo.',
        variant: 'error',
      });
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name || !editing.categoryId) return;
    try {
      const cat = categories.find((c) => c.id === editing.categoryId);
      await saveMenuItem(
        {
          id: editing.id,
          name: editing.name,
          localName: editing.localName || '',
          description: editing.description || '',
          categoryId: editing.categoryId,
          categoryName: cat?.name || editing.categoryName || 'General',
          price: Number(editing.price) || 0,
          imageUrl: editing.imageUrl || GENERATED_IMAGES.PANEER,
          isVeg: editing.isVeg ?? true,
          isAvailable: editing.isAvailable ?? true,
          isPopular: editing.isPopular ?? false,
          isSpecial: editing.isSpecial ?? false,
          isRecommended: editing.isRecommended ?? false,
          prepTimeMinutes: Number(editing.prepTimeMinutes) || 15,
        },
        isNew
      );
      pushToast({ title: `${editing.name} saved`, variant: 'success' });
      setEditing(null);
    } catch (err) {
      pushToast({
        title: 'Could not save menu item',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search menu items..."
          className="px-3.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-64"
        />
        <button
          type="button"
          onClick={() => {
            setIsNew(true);
            setEditing({
              name: '',
              localName: '',
              description: '',
              categoryId: categories[0]?.id || 'main-course',
              price: 150,
              imageUrl: GENERATED_IMAGES.PANEER,
              isVeg: true,
              isAvailable: true,
              isPopular: false,
              isSpecial: false,
              isRecommended: false,
              prepTimeMinutes: 15,
            });
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Food Item
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Dish</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3">Tags</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-9 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                      <FoodImage src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      {item.localName && (
                        <p className="text-xs text-slate-500">{item.localName}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.categoryName}</td>
                <td className="px-4 py-3 text-right font-mono-num font-semibold">
                  {formatINR(item.price)}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await toggleMenuItemAvailability(item.id, !item.isAvailable);
                      } catch (err) {
                        pushToast({
                          title: 'Failed to update availability',
                          description: err instanceof Error ? err.message : 'Try again.',
                          variant: 'error',
                        });
                      }
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                      item.isAvailable
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {item.isAvailable ? 'Available' : 'Disabled'}
                  </button>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {[item.isSpecial && 'Special', item.isPopular && 'Popular', item.isVeg ? 'Veg' : 'Non-Veg']
                    .filter(Boolean)
                    .join(' · ')}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNew(false);
                        setEditing(item);
                      }}
                      className="p-1.5 text-slate-500 hover:text-emerald-700"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteMenuItem(item.id);
                          pushToast({ title: `Deleted ${item.name}`, variant: 'info' });
                        } catch (err) {
                          pushToast({
                            title: 'Could not delete item',
                            description: err instanceof Error ? err.message : 'Try again.',
                            variant: 'error',
                          });
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto" role="dialog">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{isNew ? 'Add Food Item' : 'Edit Food Item'}</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Food Name</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Marathi / Hindi Name</label>
                <input
                  type="text"
                  value={editing.localName || ''}
                  onChange={(e) => setEditing({ ...editing, localName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={editing.categoryId || ''}
                  onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editing.price ?? 0}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold">
                  Dish Photo (Gallery Upload, Preset, or URL)
                </label>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleDishPhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingPhoto ? 'Uploading...' : 'Upload Photo from Gallery'}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-16 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 shrink-0">
                  <FoodImage
                    src={editing.imageUrl || GENERATED_IMAGES.PANEER}
                    alt={editing.name || 'Dish Preview'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <select
                    value={editing.imageUrl?.startsWith('data:') ? '' : editing.imageUrl || ''}
                    onChange={(e) => e.target.value && setEditing({ ...editing, imageUrl: e.target.value })}
                    className="px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  >
                    <option value="">Choose Preset Photo...</option>
                    <option value={GENERATED_IMAGES.THALI}>Veg Thali Photo</option>
                    <option value={GENERATED_IMAGES.PANEER}>Paneer Masala Photo</option>
                    <option value={GENERATED_IMAGES.RICE}>Veg Biryani / Rice Photo</option>
                    <option value={GENERATED_IMAGES.DAL}>Dal Tadka Photo</option>
                    <option value={GENERATED_IMAGES.SNACKS}>Snacks &amp; Chai Photo</option>
                    <option value={GENERATED_IMAGES.HERO}>Restaurant Spread Photo</option>
                  </select>
                  <input
                    type="text"
                    value={editing.imageUrl?.startsWith('data:') ? '' : editing.imageUrl || ''}
                    onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                    placeholder={
                      editing.imageUrl?.startsWith('data:')
                        ? 'Gallery photo selected'
                        : 'Or paste image URL...'
                    }
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-medium">
              {(
                [
                  ['isVeg', 'Pure Veg'],
                  ['isAvailable', 'Available'],
                  ['isPopular', 'Popular'],
                  ['isSpecial', "Today's Special"],
                  ['isRecommended', 'Recommended'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editing[field])}
                    onChange={(e) => setEditing({ ...editing, [field]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
              >
                Save Food
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const AdminCategoriesSection: React.FC<{
  categories: MenuCategory[];
  pushToast: (t: { title: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}> = ({ categories, pushToast }) => {
  const [editing, setEditing] = useState<Partial<MenuCategory> | null>(null);
  const [isNew, setIsNew] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    try {
      await saveCategory(
        {
          id: editing.id,
          name: editing.name,
          localName: editing.localName || '',
          sortOrder: Number(editing.sortOrder) || 0,
          isActive: editing.isActive ?? true,
        },
        isNew
      );
      pushToast({ title: `Category "${editing.name}" saved`, variant: 'success' });
      setEditing(null);
    } catch (err) {
      pushToast({
        title: 'Could not save category',
        variant: 'error',
      });
      console.error(err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Menu Categories</h2>
        <button
          type="button"
          onClick={() => {
            setIsNew(true);
            setEditing({
              name: '',
              localName: '',
              sortOrder: categories.length + 1,
              isActive: true,
            });
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {categories.map((c) => (
          <div key={c.id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <span className="font-mono-num text-xs text-slate-400 mr-2">#{c.sortOrder}</span>
              <span className="font-semibold text-sm">{c.name}</span>
              {c.localName && <span className="text-xs text-slate-500 ml-2">{c.localName}</span>}
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded ${
                  c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {c.isActive ? 'Active' : 'Hidden'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsNew(false);
                  setEditing(c);
                }}
                className="p-1.5 text-slate-500 hover:text-emerald-700"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await deleteCategory(c.id);
                    pushToast({ title: `Deleted ${c.name}`, variant: 'info' });
                  } catch (err) {
                    pushToast({ title: 'Could not delete category', variant: 'error' });
                    console.error(err);
                  }
                }}
                className="p-1.5 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold">{isNew ? 'Add Category' : 'Edit Category'}</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Category Name</label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Marathi / Hindi Name</label>
                <input
                  type="text"
                  value={editing.localName || ''}
                  onChange={(e) => setEditing({ ...editing, localName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Sort Order</label>
                <input
                  type="number"
                  min={0}
                  value={editing.sortOrder ?? 0}
                  onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={editing.isActive ?? true}
                onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
              />
              Active on Digital Menu
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
