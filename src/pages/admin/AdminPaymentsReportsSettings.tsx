import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Printer, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import {
  deleteCoupon,
  markNotificationRead,
  saveCoupon,
  saveSettings,
  saveStaffMember,
  seedInitialRestaurantData,
  updateOrderPaymentStatus,
} from '../../firebase/services';
import {
  AppNotification,
  Coupon,
  MenuItem,
  Order,
  PaymentStatus,
  RestaurantSettings,
  StaffRecord,
  UserProfile,
} from '../../types/restaurant';
import {
  exportRowsToCsv,
  formatFirestoreDateTime,
  formatINR,
  toDateSafe,
} from '../../utils/formatters';
import { compressImageFileToDataUrl } from '../../utils/imageUpload';

export const AdminCustomersSection: React.FC<{
  users: UserProfile[];
  orders: Order[];
}> = ({ users, orders }) => {
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        email: string;
        phone: string;
        totalOrders: number;
        totalSpending: number;
        lastOrder?: Order;
        currentOrder?: Order;
      }
    >();

    users.forEach((u) => {
      map.set(u.uid, {
        uid: u.uid,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        totalOrders: 0,
        totalSpending: 0,
      });
    });

    orders.forEach((o) => {
      const existing = map.get(o.customerId) || {
        uid: o.customerId,
        name: o.customerName || 'Guest',
        email: '',
        phone: o.customerPhone || '',
        totalOrders: 0,
        totalSpending: 0,
      };
      if (o.customerPhone && !existing.phone) existing.phone = o.customerPhone;
      if (o.orderStatus !== 'cancelled') {
        existing.totalOrders += 1;
        existing.totalSpending += o.total;
      }
      if (!existing.lastOrder) existing.lastOrder = o;
      if (!['completed', 'cancelled'].includes(o.orderStatus) && !existing.currentOrder) {
        existing.currentOrder = o;
      }
      map.set(o.customerId, existing);
    });

    const q = search.trim().toLowerCase();
    return Array.from(map.values()).filter((c) =>
      `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q)
    );
  }, [users, orders, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Customers Directory</h2>
        <div className="relative w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name or phone..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3 text-right">Total Orders</th>
              <th className="px-4 py-3 text-right">Total Spending</th>
              <th className="px-4 py-3">Last Order</th>
              <th className="px-4 py-3">Current Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((c) => (
              <tr key={c.uid}>
                <td className="px-4 py-3">
                  <p className="font-semibold">{c.name}</p>
                  {c.email && <p className="text-xs text-slate-500">{c.email}</p>}
                </td>
                <td className="px-4 py-3 font-mono-num">{c.phone || '—'}</td>
                <td className="px-4 py-3 text-right font-mono-num font-semibold">
                  {c.totalOrders}
                </td>
                <td className="px-4 py-3 text-right font-mono-num font-semibold">
                  {formatINR(c.totalSpending)}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {c.lastOrder
                    ? `${c.lastOrder.orderNumber} (${formatFirestoreDateTime(c.lastOrder.createdAt)})`
                    : '—'}
                </td>
                <td className="px-4 py-3 text-xs">
                  {c.currentOrder ? (
                    <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                      {c.currentOrder.orderNumber} · {c.currentOrder.orderStatus}
                    </span>
                  ) : (
                    'None'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminPaymentsSection: React.FC<{
  orders: Order[];
  settings: RestaurantSettings;
  coupons: Coupon[];
  pushToast: (t: { title: string; description?: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}> = ({ orders, settings, coupons, pushToast }) => {
  const [form, setForm] = useState(settings);
  const [uploadingQr, setUploadingQr] = useState(false);
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const [newCode, setNewCode] = useState('');
  const [newVal, setNewVal] = useState(10);
  const [newMin, setNewMin] = useState(200);
  const [newType, setNewType] = useState<'percent' | 'flat'>('percent');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxWidth: 480,
        maxHeight: 480,
        quality: 0.88,
      });
      const updated = { ...form, qrImageUrl: dataUrl };
      setForm(updated);
      await saveSettings(updated);
      pushToast({
        title: 'PhonePe / UPI QR uploaded & saved',
        description: 'Customers will now see this QR code during checkout.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not upload QR image',
        description: err instanceof Error ? err.message : 'Try a smaller image.',
        variant: 'error',
      });
    } finally {
      setUploadingQr(false);
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  };

  const handleRemoveQr = async () => {
    try {
      const updated = { ...form, qrImageUrl: '' };
      setForm(updated);
      await saveSettings(updated);
      pushToast({ title: 'Custom QR removed (using auto-generated UPI QR)', variant: 'info' });
    } catch (err) {
      pushToast({
        title: 'Failed to remove QR',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveSettings(form);
      pushToast({ title: 'Payment & Tax settings saved', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed to save payment settings', variant: 'error' });
      console.error(err);
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim()) return;
    try {
      await saveCoupon(
        {
          code: newCode.trim().toUpperCase(),
          description: `${newType === 'percent' ? `${newVal}%` : `₹${newVal}`} off above ₹${newMin}`,
          discountType: newType,
          discountValue: Number(newVal) || 0,
          minOrderAmount: Number(newMin) || 0,
          isActive: true,
        },
        true
      );
      setNewCode('');
      pushToast({ title: 'Coupon created', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Could not create coupon', variant: 'error' });
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSavePaymentSettings}
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-base font-bold">PhonePe / UPI QR &amp; Tax Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">UPI ID</label>
              <input
                type="text"
                value={form.upiId || ''}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">UPI Merchant Name</label>
              <input
                type="text"
                value={form.upiName || ''}
                onChange={(e) => setForm({ ...form, upiName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">GST / Tax %</label>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={form.taxPercent}
                onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service Charge %</label>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={form.serviceChargePercent}
                onChange={(e) =>
                  setForm({ ...form, serviceChargePercent: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold">PhonePe / UPI QR Code Image</p>
                <p className="text-[11px] text-slate-500">
                  Upload your PhonePe QR directly from gallery or paste an image URL
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingQr}
                  onClick={() => qrInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingQr ? 'Uploading...' : 'Upload PhonePe QR from Gallery'}
                </button>
                {form.qrImageUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveQr()}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              {form.qrImageUrl ? (
                <div className="w-28 h-28 rounded-lg border border-slate-200 bg-white p-1.5 shrink-0 flex items-center justify-center">
                  <img
                    src={form.qrImageUrl}
                    alt="PhonePe QR Preview"
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-28 h-28 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-400 text-center p-2 shrink-0">
                  Auto Dynamic UPI QR Active
                </div>
              )}
              <div className="flex-1 w-full">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Or paste QR Image URL
                </label>
                <input
                  type="text"
                  value={form.qrImageUrl?.startsWith('data:') ? '' : form.qrImageUrl || ''}
                  onChange={(e) => setForm({ ...form, qrImageUrl: e.target.value })}
                  placeholder={
                    form.qrImageUrl?.startsWith('data:')
                      ? 'Gallery QR image uploaded (click Remove to clear)'
                      : 'Leave blank to auto-generate dynamic UPI QR'
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-900 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Payment Instructions</label>
            <textarea
              rows={2}
              value={form.paymentInstructions || ''}
              onChange={(e) => setForm({ ...form, paymentInstructions: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
          >
            Save Payment Configuration
          </button>
        </form>

        {/* Discount Coupons */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold">Discount Coupons</h2>
          <form onSubmit={handleAddCoupon} className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Code (e.g. SAVE20)"
              className="col-span-2 px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg uppercase font-mono-num"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as 'percent' | 'flat')}
              className="px-2 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            >
              <option value="percent">Percent (%)</option>
              <option value="flat">Flat (₹)</option>
            </select>
            <input
              type="number"
              min={1}
              value={newVal}
              onChange={(e) => setNewVal(Number(e.target.value))}
              placeholder="Value"
              className="px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
            <input
              type="number"
              min={0}
              value={newMin}
              onChange={(e) => setNewMin(Number(e.target.value))}
              placeholder="Min order ₹"
              className="px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Coupon
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {coupons.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono-num font-bold">{c.code}</span>
                  <p className="text-slate-500">{c.description}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteCoupon(c.id);
                    } catch (err) {
                      pushToast({ title: 'Could not delete coupon', variant: 'error' });
                      console.error(err);
                    }
                  }}
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Payments Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold">Payments Ledger</h3>
        </div>
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Order ID</th>
              <th className="px-4 py-3">Table</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Transaction ID</th>
              <th className="px-4 py-3">Date / Time</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="px-4 py-3 font-mono-num font-semibold">{o.orderNumber}</td>
                <td className="px-4 py-3 font-mono-num">{o.tableNumber}</td>
                <td className="px-4 py-3 text-right font-mono-num font-semibold">
                  {formatINR(o.total)}
                </td>
                <td className="px-4 py-3 uppercase text-xs">{o.paymentMethod}</td>
                <td className="px-4 py-3 font-mono-num text-xs text-slate-500">
                  {o.transactionId || '—'}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {formatFirestoreDateTime(o.createdAt)}
                </td>
                <td className="px-4 py-3">
                  <select
                    value={o.paymentStatus}
                    onChange={async (e) => {
                      try {
                        await updateOrderPaymentStatus(o.id, e.target.value as PaymentStatus);
                      } catch (err) {
                        pushToast({ title: 'Failed to update payment status', variant: 'error' });
                        console.error(err);
                      }
                    }}
                    className="px-2 py-1 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 dark:bg-slate-950 capitalize"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                    <option value="cash">Cash</option>
                    <option value="failed">Failed</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminReportsSection: React.FC<{
  orders: Order[];
  menuItems: MenuItem[];
}> = ({ orders, menuItems }) => {
  const report = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(todayStart.getTime() - 6 * 86400000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    let todaySales = 0;
    let weeklySales = 0;
    let monthlySales = 0;
    let validOrders = 0;
    let cancelledOrders = 0;

    const dishCounts: Record<string, { name: string; qty: number; revenue: number }> = {};
    const paymentBreakdown: Record<string, number> = { upi: 0, online: 0, cash: 0, counter: 0 };
    const dailySeriesMap: Record<string, { date: string; sales: number; orders: number }> = {};

    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart.getTime() - i * 86400000);
      const key = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      dailySeriesMap[key] = { date: key, sales: 0, orders: 0 };
    }

    orders.forEach((o) => {
      if (o.orderStatus === 'cancelled') {
        cancelledOrders++;
        return;
      }
      validOrders++;
      const d = toDateSafe(o.createdAt);
      if (d >= todayStart) todaySales += o.total;
      if (d >= weekStart) weeklySales += o.total;
      if (d >= monthStart) monthlySales += o.total;

      paymentBreakdown[o.paymentMethod] = (paymentBreakdown[o.paymentMethod] || 0) + o.total;

      const dayKey = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      if (dailySeriesMap[dayKey]) {
        dailySeriesMap[dayKey].sales += Math.round(o.total);
        dailySeriesMap[dayKey].orders += 1;
      }

      o.items.forEach((it) => {
        if (!dishCounts[it.name]) {
          dishCounts[it.name] = { name: it.name, qty: 0, revenue: 0 };
        }
        dishCounts[it.name].qty += it.quantity;
        dishCounts[it.name].revenue += it.price * it.quantity;
      });
    });

    const sortedDishes = Object.values(dishCounts).sort((a, b) => b.qty - a.qty);
    const categoryTotals: Record<string, number> = {};
    menuItems.forEach((m) => {
      const match = dishCounts[m.name];
      if (match) {
        categoryTotals[m.categoryName] = (categoryTotals[m.categoryName] || 0) + match.revenue;
      }
    });

    return {
      todaySales,
      weeklySales,
      monthlySales,
      validOrders,
      cancelledOrders,
      avgOrderValue: validOrders > 0 ? monthlySales / validOrders : 0,
      mostOrdered: sortedDishes[0]?.name || '—',
      leastOrdered: sortedDishes[sortedDishes.length - 1]?.name || '—',
      paymentBreakdown,
      dailySeries: Object.values(dailySeriesMap),
      categorySeries: Object.entries(categoryTotals).map(([name, revenue]) => ({
        name,
        revenue: Math.round(revenue),
      })),
    };
  }, [orders, menuItems]);

  const handleExportCsv = () => {
    exportRowsToCsv(
      'sarvagya-hotel-sales-report.csv',
      ['Order Number', 'Table', 'Customer', 'Subtotal', 'Tax', 'Total', 'Payment Method', 'Payment Status', 'Order Status', 'Date'],
      orders.map((o) => [
        o.orderNumber,
        o.tableNumber,
        o.customerName || 'Guest',
        o.subtotal,
        o.tax,
        o.total,
        o.paymentMethod,
        o.paymentStatus,
        o.orderStatus,
        formatFirestoreDateTime(o.createdAt),
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Sales &amp; Performance Reports</h2>
          <p className="text-xs text-slate-500">Live financial analytics &amp; exports</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          ["Today's Sales", formatINR(report.todaySales)],
          ['Weekly Sales (7d)', formatINR(report.weeklySales)],
          ['Monthly Sales', formatINR(report.monthlySales)],
          ['Average Order Value', formatINR(report.avgOrderValue)],
          ['Fulfilled Orders', report.validOrders],
          ['Cancelled Orders', report.cancelledOrders],
          ['Most Ordered Dish', report.mostOrdered],
          ['Least Ordered Dish', report.leastOrdered],
        ].map(([label, val]) => (
          <div
            key={String(label)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-lg font-bold font-mono-num mt-1 truncate">{val}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-bold mb-4">7-Day Sales &amp; Orders Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="sales" name="Sales (₹)" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-bold mb-4">Category Revenue Breakdown</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.categorySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Revenue (₹)" fill="#ea580c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Payment Method Report */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-3">Payment Method Report</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          {Object.entries(report.paymentBreakdown).map(([method, amt]) => (
            <div key={method} className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg">
              <p className="text-xs uppercase text-slate-500 font-semibold">{method}</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">{formatINR(amt)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AdminNotificationsSection: React.FC<{
  notifications: AppNotification[];
}> = ({ notifications }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
    {notifications.length === 0 ? (
      <div className="p-10 text-center text-sm text-slate-500">No admin notifications yet.</div>
    ) : (
      notifications.map((n) => (
        <div
          key={n.id}
          onClick={() => !n.isRead && void markNotificationRead(n.id)}
          className={`p-4 flex items-center justify-between gap-4 cursor-pointer ${
            n.isRead ? 'opacity-60' : 'bg-emerald-50/40 dark:bg-emerald-950/20'
          }`}
        >
          <div>
            <p className="text-sm font-semibold">{n.title}</p>
            <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
          </div>
          <span className="text-xs text-slate-400 shrink-0">
            {formatFirestoreDateTime(n.createdAt)}
          </span>
        </div>
      ))
    )}
  </div>
);

export const AdminSettingsSection: React.FC<{
  settings: RestaurantSettings;
  staff: StaffRecord[];
  pushToast: (t: { title: string; description?: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}> = ({ settings, staff, pushToast }) => {
  const [form, setForm] = useState(settings);
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<'kitchen' | 'admin'>('kitchen');
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveSettings(form);
      pushToast({ title: 'Restaurant settings saved', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to save settings',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffUid.trim() || !staffEmail.trim()) return;
    try {
      await saveStaffMember({
        uid: staffUid.trim(),
        email: staffEmail.trim(),
        name: staffName.trim() || staffEmail.split('@')[0],
        role: staffRole,
        isActive: true,
      });
      setStaffUid('');
      setStaffEmail('');
      setStaffName('');
      pushToast({ title: `Staff role (${staffRole}) granted`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not grant staff role',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  const handleReseed = async () => {
    setSeeding(true);
    try {
      await seedInitialRestaurantData(true);
      pushToast({ title: 'Restaurant starter catalog seeded to Firestore', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Catalog seed failed',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <h2 className="text-base font-bold">Operational Controls</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Restaurant Name</label>
            <input
              type="text"
              required
              value={form.restaurantName}
              onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Estimated Prep Time</label>
            <input
              type="text"
              value={form.estimatedPrepTime || ''}
              onChange={(e) => setForm({ ...form, estimatedPrepTime: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Minimum Order Amount (₹)</label>
            <input
              type="number"
              min={0}
              value={form.minOrderAmount}
              onChange={(e) => setForm({ ...form, minOrderAmount: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2">
          {(
            [
              ['isOpen', 'Restaurant Open Status (accepting guests)'],
              ['orderingEnabled', 'Online Table Ordering Enabled'],
              ['allowTableChange', 'Allow Customer to Change Table Number'],
              ['soundEnabled', 'Play Audio Bell on New Orders'],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form[field])}
                onChange={(e) => setForm({ ...form, [field]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
          >
            Save Settings
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleReseed()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {seeding ? 'Seeding...' : 'Seed / Reset Default Menu & Tables'}
          </button>
        </div>
      </form>

      {/* Staff & Role Access */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold">Kitchen &amp; Admin Staff Access</h2>
        <p className="text-xs text-slate-500">
          Assign Admin or Kitchen Display access by Firebase User UID.
        </p>
        <form onSubmit={handleAddStaff} className="space-y-2.5">
          <input
            type="text"
            required
            value={staffUid}
            onChange={(e) => setStaffUid(e.target.value)}
            placeholder="User UID"
            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg font-mono-num"
          />
          <input
            type="email"
            required
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            placeholder="Staff Email"
            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff Name"
              className="flex-1 px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as 'kitchen' | 'admin')}
              className="px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-950 rounded-lg"
            >
              <option value="kitchen">Kitchen</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
          >
            Grant Staff Role
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
          {staff.map((s) => (
            <div key={s.uid} className="py-2 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold">{s.name}</p>
                <p className="text-slate-500">{s.email}</p>
              </div>
              <span className="uppercase font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                {s.role}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
