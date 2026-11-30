import React, { useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Printer,
  Search,
  Utensils,
  X,
} from 'lucide-react';
import { updateOrderWorkflowStatus } from '../../firebase/services';
import { Order, OrderStatus, RestaurantTable } from '../../types/restaurant';
import { formatFirestoreDateTime, formatFirestoreTime, formatINR, toDateSafe } from '../../utils/formatters';

interface AdminOverviewProps {
  orders: Order[];
  tables: RestaurantTable[];
  onGoToTab: (tab: string) => void;
  onPrintOrder: (order: Order) => void;
  pushToast: (t: { title: string; description?: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  placed: 'bg-amber-100 text-amber-900 border-amber-300',
  accepted: 'bg-sky-100 text-sky-900 border-sky-300',
  preparing: 'bg-orange-100 text-orange-900 border-orange-300',
  ready: 'bg-purple-100 text-purple-900 border-purple-300',
  served: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  completed: 'bg-slate-200 text-slate-800 border-slate-300',
  cancelled: 'bg-red-100 text-red-900 border-red-300',
};

export const AdminOverviewSection: React.FC<AdminOverviewProps> = ({
  orders,
  tables,
  onGoToTab,
  onPrintOrder,
  pushToast,
}) => {
  const stats = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let todaySales = 0;
    let todayOrders = 0;
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    let completed = 0;
    let cancelled = 0;

    orders.forEach((o) => {
      const created = toDateSafe(o.createdAt);
      const isToday = created >= todayStart;
      if (isToday) {
        todayOrders++;
        if (o.orderStatus !== 'cancelled') {
          todaySales += o.total;
        }
      }
      if (o.orderStatus === 'placed' || o.orderStatus === 'accepted') pending++;
      if (o.orderStatus === 'preparing') preparing++;
      if (o.orderStatus === 'ready') ready++;
      if (o.orderStatus === 'completed' || o.orderStatus === 'served') completed++;
      if (o.orderStatus === 'cancelled') cancelled++;
    });

    const availableTables = tables.filter((t) => t.status === 'available').length;
    const activeTables = tables.length - availableTables;

    return {
      todaySales,
      totalOrders: orders.length,
      todayOrders,
      pending,
      preparing,
      ready,
      completed,
      cancelled,
      activeTables,
      availableTables,
    };
  }, [orders, tables]);

  const recentLive = orders
    .filter((o) => !['completed', 'cancelled'].includes(o.orderStatus))
    .slice(0, 6);

  const handleTransition = async (
    order: Order,
    orderStatus: OrderStatus,
    kitchenStatus: Order['kitchenStatus'],
    tableStatus: RestaurantTable['status'],
    notifyTitle?: string,
    notifyMessage?: string
  ) => {
    try {
      const tbl = tables.find((t) => t.number === order.tableNumber);
      await updateOrderWorkflowStatus({
        order,
        orderStatus,
        kitchenStatus,
        tableDocId: tbl?.id,
        tableStatus,
        notifyRole: orderStatus === 'accepted' ? 'kitchen' : 'customer',
        notifyTitle,
        notifyMessage,
      });
      pushToast({ title: `${order.orderNumber} → ${orderStatus.toUpperCase()}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: `Failed to update ${order.orderNumber}`,
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* 10 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: "Today's Sales", value: formatINR(stats.todaySales), accent: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Total Orders', value: stats.totalOrders, accent: '' },
          { label: "Today's Orders", value: stats.todayOrders, accent: '' },
          { label: 'Pending / New', value: stats.pending, accent: 'text-amber-600' },
          { label: 'Preparing', value: stats.preparing, accent: 'text-orange-600' },
          { label: 'Ready to Serve', value: stats.ready, accent: 'text-purple-600' },
          { label: 'Served / Completed', value: stats.completed, accent: 'text-emerald-700' },
          { label: 'Cancelled', value: stats.cancelled, accent: 'text-red-600' },
          { label: 'Active Tables', value: stats.activeTables, accent: 'text-sky-600' },
          { label: 'Available Tables', value: stats.availableTables, accent: 'text-emerald-600' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className={`text-2xl font-bold font-mono-num mt-1 ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Quick Shortcuts Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          Quick Actions
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onGoToTab('menu')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
          >
            + Add / Edit Menu Items
          </button>
          <button
            type="button"
            onClick={() => onGoToTab('payments')}
            className="px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-lg"
          >
            Upload PhonePe QR
          </button>
          <button
            type="button"
            onClick={() => onGoToTab('tables')}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
          >
            Table QR Codes
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Incoming Orders Queue */}
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Live Active Orders</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Accept incoming orders to dispatch immediately to Kitchen Display
              </p>
            </div>
            <button
              type="button"
              onClick={() => onGoToTab('orders')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              View All Orders →
            </button>
          </div>

          {recentLive.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No active orders right now. New table orders appear here live.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentLive.map((order) => (
                <div key={order.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-num font-bold text-sm">{order.orderNumber}</span>
                      <span className="text-xs font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                        Table {order.tableNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold capitalize border rounded-md ${STATUS_STYLE[order.orderStatus]}`}
                      >
                        {order.orderStatus}
                      </span>
                      <span className="text-xs text-slate-400 font-mono-num">
                        {formatFirestoreTime(order.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                      {order.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                    </p>
                    <p className="text-xs font-mono-num font-semibold mt-1">
                      {formatINR(order.total)} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {order.orderStatus === 'placed' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void handleTransition(
                              order,
                              'accepted',
                              'accepted',
                              'occupied',
                              'New Kitchen Order',
                              `${order.orderNumber} for ${order.tableNumber} accepted.`
                            )
                          }
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                        >
                          Accept &amp; Send to Kitchen
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleTransition(
                              order,
                              'cancelled',
                              'completed',
                              'available',
                              'Order Cancelled',
                              `${order.orderNumber} could not be fulfilled.`
                            )
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {order.orderStatus === 'ready' && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleTransition(
                            order,
                            'served',
                            'completed',
                            'occupied',
                            'Order Served',
                            `${order.orderNumber} has been served to ${order.tableNumber}.`
                          )
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                      >
                        Mark as Served
                      </button>
                    )}
                    {order.orderStatus === 'served' && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleTransition(
                            order,
                            'completed',
                            'completed',
                            'available',
                            'Order Completed',
                            `Thank you for dining at सर्वज्ञ हॉटेल!`
                          )
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg"
                      >
                        Complete Table
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPrintOrder(order)}
                      aria-label="Print Order"
                      className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Table Grid Summary */}
        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Table Live Status</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Real-time dining floor</p>
            </div>
            <button
              type="button"
              onClick={() => onGoToTab('tables')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Manage Tables &amp; QR →
            </button>
          </div>

          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {tables.map((t) => {
              const badgeColor =
                t.status === 'available'
                  ? 'border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : t.status === 'ready'
                  ? 'border-purple-300 bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-200'
                  : t.status === 'preparing'
                  ? 'border-orange-300 bg-orange-50 dark:bg-orange-950/30 text-orange-900 dark:text-orange-200'
                  : t.status === 'ordering'
                  ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                  : 'border-red-300 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onGoToTab('tables')}
                  className={`p-3 rounded-xl border text-left transition-colors hover:opacity-90 ${badgeColor}`}
                >
                  <p className="font-mono-num font-bold text-sm">{t.number}</p>
                  <p className="text-[11px] capitalize font-semibold mt-0.5">{t.status}</p>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

interface AdminLiveOrdersProps {
  orders: Order[];
  tables: RestaurantTable[];
  onPrintOrder: (order: Order) => void;
  pushToast: (t: { title: string; description?: string; variant?: 'success' | 'info' | 'warning' | 'error' }) => void;
}

export const AdminLiveOrdersSection: React.FC<AdminLiveOrdersProps> = ({
  orders,
  tables,
  onPrintOrder,
  pushToast,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.tableNumber} ${o.customerName || ''} ${o.customerPhone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const handleAction = async (
    order: Order,
    orderStatus: OrderStatus,
    kitchenStatus: Order['kitchenStatus'],
    tableStatus: RestaurantTable['status'],
    notifyRole: 'kitchen' | 'customer',
    notifyTitle: string,
    notifyMessage: string
  ) => {
    try {
      const tbl = tables.find((t) => t.number === order.tableNumber);
      await updateOrderWorkflowStatus({
        order,
        orderStatus,
        kitchenStatus,
        tableDocId: tbl?.id,
        tableStatus,
        notifyRole,
        notifyTitle,
        notifyMessage,
      });
      pushToast({ title: `${order.orderNumber} updated to ${orderStatus}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: `Failed to update ${order.orderNumber}`,
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['all', 'placed', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold capitalize rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === st
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or table..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          No orders match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((order) => (
            <article
              key={order.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-base">{order.orderNumber}</span>
                      <span className="px-2 py-0.5 text-xs font-bold font-mono-num bg-slate-100 dark:bg-slate-800 rounded">
                        Table {order.tableNumber}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {order.customerName || 'Guest'}
                      {order.customerPhone ? ` · ${order.customerPhone}` : ''} ·{' '}
                      {formatFirestoreDateTime(order.createdAt)}
                    </p>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block px-2.5 py-0.5 text-xs font-semibold capitalize border rounded-md ${STATUS_STYLE[order.orderStatus]}`}
                    >
                      {order.orderStatus}
                    </span>
                    <p className="font-mono-num font-bold text-base mt-1">
                      {formatINR(order.total)}
                    </p>
                  </div>
                </div>

                <ul className="mt-3 space-y-1 text-sm">
                  {order.items.map((it, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span>
                        {it.name} × <strong className="font-mono-num">{it.quantity}</strong>
                        {it.customization && (
                          <span className="text-xs text-slate-500 ml-1">({it.customization})</span>
                        )}
                      </span>
                      <span className="font-mono-num text-slate-600 dark:text-slate-300">
                        {formatINR(it.price * it.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.specialInstructions && (
                  <p className="mt-2.5 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                    Instructions: {order.specialInstructions}
                  </p>
                )}

                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  Payment: <strong className="uppercase">{order.paymentMethod}</strong> ·{' '}
                  <span className="capitalize">{order.paymentStatus}</span>
                  {order.transactionId ? ` · Ref: ${order.transactionId}` : ''}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                {order.orderStatus === 'placed' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void handleAction(
                          order,
                          'accepted',
                          'accepted',
                          'occupied',
                          'kitchen',
                          'New Kitchen Order',
                          `${order.orderNumber} (${order.tableNumber}) sent to kitchen.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept &amp; Send to Kitchen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleAction(
                          order,
                          'cancelled',
                          'completed',
                          'available',
                          'customer',
                          'Order Cancelled',
                          `${order.orderNumber} was cancelled by the restaurant.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </>
                )}

                {order.orderStatus === 'accepted' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        order,
                        'preparing',
                        'preparing',
                        'preparing',
                        'customer',
                        'Food Preparing',
                        `${order.orderNumber} is now preparing.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
                  >
                    <ChefHat className="w-3.5 h-3.5" />
                    Start Preparing
                  </button>
                )}

                {order.orderStatus === 'preparing' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        order,
                        'ready',
                        'ready',
                        'ready',
                        'customer',
                        'Order Ready',
                        `${order.orderNumber} is ready!`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg"
                  >
                    Mark Ready
                  </button>
                )}

                {order.orderStatus === 'ready' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        order,
                        'served',
                        'completed',
                        'occupied',
                        'customer',
                        'Order Served',
                        `Your order ${order.orderNumber} has been served.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                  >
                    <Utensils className="w-3.5 h-3.5" />
                    Mark as Served
                  </button>
                )}

                {order.orderStatus === 'served' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        order,
                        'completed',
                        'completed',
                        'available',
                        'customer',
                        'Order Completed',
                        `Order ${order.orderNumber} completed. Thank you!`
                      )
                    }
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg"
                  >
                    Mark Completed (Free Table)
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onPrintOrder(order)}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
