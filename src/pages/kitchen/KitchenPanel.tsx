import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Printer,
  Settings,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/config';
import { updateOrderWorkflowStatus } from '../../firebase/services';
import { useRestaurant } from '../../context/RestaurantContext';
import { Order } from '../../types/restaurant';
import { formatFirestoreTime, toDateSafe } from '../../utils/formatters';
import { playOrderChime } from '../../utils/sound';

type KitchenTab = 'new' | 'preparing' | 'ready' | 'history' | 'settings';

interface KitchenPanelProps {
  onOpenAdmin?: () => void;
  onExitCustomer: () => void;
}

export const KitchenPanel: React.FC<KitchenPanelProps> = ({
  onOpenAdmin,
  onExitCustomer,
}) => {
  const { role, settings, tables, logout, pushToast } = useRestaurant();
  const [activeTab, setActiveTab] = useState<KitchenTab>('new');
  const [orders, setOrders] = useState<Order[]>([]);
  const [soundOn, setSoundOn] = useState(true);
  const [darkMode, setDarkMode] = useState(true);
  const [printTicketOrder, setPrintTicketOrder] = useState<Order | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const prevKitchenIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  // Sync kitchen orders live via Firestore onSnapshot
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Order);
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tA - tB; // oldest first for FIFO kitchen queue
        });

        // Detect new accepted orders arriving in kitchen
        const incomingKitchenIds = new Set(
          list.filter((o) => o.orderStatus === 'accepted').map((o) => o.id)
        );
        if (initialLoadedRef.current) {
          for (const id of incomingKitchenIds) {
            if (!prevKitchenIdsRef.current.has(id)) {
              const ord = list.find((o) => o.id === id);
              if (soundOn) playOrderChime('kitchen');
              if (ord) {
                pushToast({
                  title: `New Kitchen Order ${ord.orderNumber}`,
                  description: `Table ${ord.tableNumber} · ${ord.items.length} items`,
                  variant: 'info',
                });
              }
            }
          }
        }
        prevKitchenIdsRef.current = incomingKitchenIds;
        initialLoadedRef.current = true;
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    return () => unsub();
  }, [soundOn, pushToast]);

  // Elapsed timer tick
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const newOrders = useMemo(
    () => orders.filter((o) => o.orderStatus === 'accepted'),
    [orders]
  );
  const preparingOrders = useMemo(
    () => orders.filter((o) => o.orderStatus === 'preparing'),
    [orders]
  );
  const readyOrders = useMemo(
    () => orders.filter((o) => o.orderStatus === 'ready'),
    [orders]
  );
  const historyOrders = useMemo(
    () =>
      [...orders]
        .filter((o) => ['served', 'completed'].includes(o.orderStatus))
        .reverse()
        .slice(0, 40),
    [orders]
  );

  const visibleOrders =
    activeTab === 'new'
      ? newOrders
      : activeTab === 'preparing'
      ? preparingOrders
      : activeTab === 'ready'
      ? readyOrders
      : historyOrders;

  const handleStartPreparing = async (order: Order) => {
    try {
      const tbl = tables.find((t) => t.number === order.tableNumber);
      await updateOrderWorkflowStatus({
        order,
        orderStatus: 'preparing',
        kitchenStatus: 'preparing',
        tableDocId: tbl?.id,
        tableStatus: 'preparing',
        notifyRole: 'customer',
        notifyTitle: 'Food Preparing',
        notifyMessage: `${order.orderNumber} is now being cooked in the kitchen.`,
      });
      pushToast({ title: `${order.orderNumber} marked Preparing`, variant: 'info' });
    } catch (err) {
      pushToast({
        title: `Could not update ${order.orderNumber}`,
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleMarkReady = async (order: Order) => {
    try {
      const tbl = tables.find((t) => t.number === order.tableNumber);
      await updateOrderWorkflowStatus({
        order,
        orderStatus: 'ready',
        kitchenStatus: 'ready',
        tableDocId: tbl?.id,
        tableStatus: 'ready',
        notifyRole: 'customer',
        notifyTitle: 'Order Ready',
        notifyMessage: `Your order ${order.orderNumber} for ${order.tableNumber} is ready to be served.`,
      });
      pushToast({ title: `${order.orderNumber} marked Ready`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: `Could not update ${order.orderNumber}`,
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handlePrintTicket = (order: Order) => {
    setPrintTicketOrder(order);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen flex flex-col lg:flex-row bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Kitchen Sidebar */}
        <aside className="lg:w-64 bg-slate-900 text-slate-100 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col shrink-0 no-print">
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-emerald-400">
                {settings.restaurantName || 'सर्वज्ञ हॉटेल'}
              </p>
              <h1 className="text-lg font-bold text-white">Kitchen Display</h1>
            </div>
            <ChefHat className="w-6 h-6 text-emerald-400" />
          </div>

          <nav className="p-3 flex lg:flex-col gap-1.5 overflow-x-auto flex-1">
            {(
              [
                ['new', 'New Orders', ChefHat, newOrders.length],
                ['preparing', 'Preparing', Flame, preparingOrders.length],
                ['ready', 'Ready', CheckCircle2, readyOrders.length],
                ['history', 'Order History', History, historyOrders.length],
                ['settings', 'Kitchen Settings', Settings, null],
              ] as const
            ).map(([key, label, Icon, count]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </span>
                  {count !== null && (
                    <span
                      className={`px-2 py-0.5 text-xs rounded-md font-mono-num ${
                        active ? 'bg-emerald-800 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-800 space-y-1.5 hidden lg:block">
            {role === 'admin' && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 rounded-lg"
              >
                <LayoutDashboard className="w-4 h-4" />
                Admin Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={onExitCustomer}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 rounded-lg"
            >
              Customer Storefront
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-red-400 hover:bg-slate-800 rounded-lg"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </aside>

        {/* Main Kitchen Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 no-print">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold capitalize">
                {activeTab === 'new'
                  ? 'New Kitchen Orders'
                  : activeTab === 'preparing'
                  ? 'Currently Preparing'
                  : activeTab === 'ready'
                  ? 'Ready for Service'
                  : activeTab === 'history'
                  ? 'Completed Kitchen History'
                  : 'Kitchen Settings'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Live queue synced in real time · Click action buttons to notify Admin &amp; Guests
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSoundOn((s) => !s)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {soundOn ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                {soundOn ? 'Sound On' : 'Muted'}
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
                {darkMode ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>

          {activeTab === 'settings' ? (
            <div className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <h3 className="text-lg font-bold">Display &amp; Alert Preferences</h3>
              <label className="flex items-center justify-between py-2 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold">New Order Audio Chime</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Play kitchen bell when Admin sends an accepted order
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={soundOn}
                  onChange={(e) => setSoundOn(e.target.checked)}
                  className="w-5 h-5 rounded text-emerald-600"
                />
              </label>
              <label className="flex items-center justify-between py-2 cursor-pointer border-t border-slate-100 dark:border-slate-800 pt-4">
                <div>
                  <p className="text-sm font-semibold">High-Contrast Dark Theme</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Recommended for wall-mounted kitchen TV screens
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={darkMode}
                  onChange={(e) => setDarkMode(e.target.checked)}
                  className="w-5 h-5 rounded text-emerald-600"
                />
              </label>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex gap-3">
                <button
                  type="button"
                  onClick={() => playOrderChime('kitchen')}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-500"
                >
                  Test Kitchen Bell
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-500"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : visibleOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
              <ChefHat className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="mt-3 text-lg font-semibold">No orders in this queue</p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Accepted orders from Admin appear here automatically in real time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {visibleOrders.map((order) => {
                const elapsedMin = Math.max(
                  0,
                  Math.floor((nowTick - toDateSafe(order.createdAt).getTime()) / 60000)
                );
                const statusStyles =
                  order.orderStatus === 'ready'
                    ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : order.orderStatus === 'preparing'
                    ? 'border-amber-500 bg-amber-50/30 dark:bg-amber-950/20'
                    : 'border-sky-500 bg-white dark:bg-slate-900';

                return (
                  <article
                    key={order.id}
                    className={`border-2 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm ${statusStyles}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                        <div>
                          <p className="text-xl font-bold font-mono-num tracking-tight">
                            {order.orderNumber}
                          </p>
                          <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 font-mono-num mt-0.5">
                            TABLE {order.tableNumber}
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-block px-2.5 py-1 text-xs font-bold uppercase rounded-md ${
                              order.orderStatus === 'ready'
                                ? 'bg-emerald-600 text-white'
                                : order.orderStatus === 'preparing'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-sky-600 text-white'
                            }`}
                          >
                            {order.orderStatus}
                          </span>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center justify-end gap-1 font-mono-num">
                            <Clock className="w-3.5 h-3.5" />
                            {formatFirestoreTime(order.createdAt)} · {elapsedMin}m
                          </p>
                        </div>
                      </div>

                      {/* Large Legible Kitchen Item Lines */}
                      <ul className="mt-4 space-y-2.5">
                        {order.items.map((it, idx) => (
                          <li
                            key={`${it.itemId}-${idx}`}
                            className="flex items-start justify-between gap-3 text-base sm:text-lg font-semibold"
                          >
                            <div>
                              <span>{it.name}</span>
                              {it.customization && (
                                <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                                  ★ {it.customization}
                                </p>
                              )}
                            </div>
                            <span className="font-mono-num text-xl font-bold px-2.5 py-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-lg shrink-0">
                              × {it.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {order.specialInstructions && (
                        <div className="mt-4 p-3 rounded-xl bg-amber-100/80 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-sm text-amber-950 dark:text-amber-100">
                          <p className="text-xs font-bold uppercase tracking-wide">
                            Special Instructions
                          </p>
                          <p className="mt-0.5 font-medium">{order.specialInstructions}</p>
                        </div>
                      )}
                    </div>

                    {/* Large Action Buttons */}
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                      {order.orderStatus === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => void handleStartPreparing(order)}
                          className="flex-1 py-3.5 px-4 text-base font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
                        >
                          Start Preparing
                        </button>
                      )}
                      {order.orderStatus === 'preparing' && (
                        <button
                          type="button"
                          onClick={() => void handleMarkReady(order)}
                          className="flex-1 py-3.5 px-4 text-base font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors"
                        >
                          Mark Ready
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handlePrintTicket(order)}
                        aria-label="Print Kitchen Ticket"
                        className="p-3.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-xl"
                      >
                        <Printer className="w-5 h-5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>

        {/* Printable Kitchen Ticket */}
        {printTicketOrder && (
          <div className="hidden print:block p-6 text-black bg-white font-mono text-sm max-w-xs mx-auto">
            <h2 className="text-lg font-bold text-center">KITCHEN TICKET</h2>
            <p className="text-center font-bold mt-1">
              {printTicketOrder.orderNumber} — TABLE {printTicketOrder.tableNumber}
            </p>
            <p className="text-center text-xs mt-1">
              {formatFirestoreTime(printTicketOrder.createdAt)}
            </p>
            <hr className="my-3 border-black" />
            {printTicketOrder.items.map((it, i) => (
              <div key={i} className="mb-2">
                <div className="flex justify-between font-bold">
                  <span>{it.name}</span>
                  <span>x{it.quantity}</span>
                </div>
                {it.customization && <p className="text-xs">  * {it.customization}</p>}
              </div>
            ))}
            {printTicketOrder.specialInstructions && (
              <>
                <hr className="my-3 border-black" />
                <p className="font-bold">NOTE: {printTicketOrder.specialInstructions}</p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
