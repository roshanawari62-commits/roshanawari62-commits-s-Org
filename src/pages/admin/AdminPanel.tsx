import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  ChefHat,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Receipt,
  Settings,
  Sun,
  Table2,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/config';
import { useRestaurant } from '../../context/RestaurantContext';
import { AppNotification, Order, StaffRecord, UserProfile } from '../../types/restaurant';
import { formatFirestoreDateTime, formatINR } from '../../utils/formatters';
import { announceTablePayment, playOrderChime, speakAnnouncement } from '../../utils/sound';
import { AdminLiveOrdersSection, AdminOverviewSection } from './AdminOverviewAndOrders';
import { AdminCategoriesSection, AdminMenuSection, AdminTablesSection } from './AdminTablesAndMenu';
import {
  AdminCustomersSection,
  AdminNotificationsSection,
  AdminPaymentsSection,
  AdminReportsSection,
  AdminSettingsSection,
} from './AdminPaymentsReportsSettings';

export type AdminTab =
  | 'dashboard'
  | 'orders'
  | 'tables'
  | 'menu'
  | 'categories'
  | 'customers'
  | 'payments'
  | 'reports'
  | 'notifications'
  | 'settings';

interface AdminPanelProps {
  onOpenKitchen: () => void;
  onExitCustomer: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onOpenKitchen,
  onExitCustomer,
}) => {
  const {
    user,
    settings,
    categories,
    menuItems,
    tables,
    coupons,
    logout,
    pushToast,
  } = useRestaurant();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [voiceAlertsEnabled, setVoiceAlertsEnabled] = useState(true);

  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const prevPlacedIdsRef = useRef<Set<string>>(new Set());
  const prevPaidIdsRef = useRef<Set<string>>(new Set());
  const ordersLoadedRef = useRef(false);
  const voiceAlertsRef = useRef(voiceAlertsEnabled);
  voiceAlertsRef.current = voiceAlertsEnabled;

  // Real-time Admin Firestore Listeners
  useEffect(() => {
    const unsubOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Order);
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });

        const placedIds = new Set(list.filter((o) => o.orderStatus === 'placed').map((o) => o.id));
        const paidIds = new Set(list.filter((o) => o.paymentStatus === 'paid').map((o) => o.id));

        if (ordersLoadedRef.current) {
          const announcedIds = new Set<string>();

          // 1) Announce newly paid orders first (or newly placed paid orders)
          for (const id of paidIds) {
            if (!prevPaidIdsRef.current.has(id)) {
              const ord = list.find((o) => o.id === id);
              if (ord) {
                announcedIds.add(id);
                if (settings.soundEnabled !== false) {
                  if (voiceAlertsRef.current) {
                    announceTablePayment({
                      tableNumber: ord.tableNumber,
                      amount: ord.total,
                      paymentMethod: ord.paymentMethod,
                      paymentStatus: ord.paymentStatus,
                    });
                  } else {
                    playOrderChime('admin');
                  }
                }
                pushToast({
                  title: `Payment Received · Table ${ord.tableNumber}`,
                  description: `${ord.orderNumber} · ${formatINR(ord.total)} (${ord.paymentMethod.toUpperCase()})`,
                  variant: 'success',
                });
              }
            }
          }

          // 2) Announce newly placed orders that weren't already announced as paid
          for (const id of placedIds) {
            if (!prevPlacedIdsRef.current.has(id) && !announcedIds.has(id)) {
              const ord = list.find((o) => o.id === id);
              if (ord) {
                if (settings.soundEnabled !== false) {
                  if (voiceAlertsRef.current) {
                    announceTablePayment({
                      tableNumber: ord.tableNumber,
                      amount: ord.total,
                      paymentMethod: ord.paymentMethod,
                      paymentStatus: ord.paymentStatus,
                    });
                  } else {
                    playOrderChime('admin');
                  }
                }
                pushToast({
                  title: `New Order ${ord.orderNumber}`,
                  description: `Table ${ord.tableNumber} · ${formatINR(ord.total)}`,
                  variant: 'info',
                });
              }
            }
          }
        }

        prevPlacedIdsRef.current = placedIds;
        prevPaidIdsRef.current = paidIds;
        ordersLoadedRef.current = true;
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubNotifs = onSnapshot(
      collection(db, 'notifications'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AppNotification);
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubStaff = onSnapshot(
      collection(db, 'staff'),
      (snap) => setStaff(snap.docs.map((d) => d.data() as StaffRecord)),
      (err) => console.warn('Staff listener:', err.message)
    );

    return () => {
      unsubOrders();
      unsubUsers();
      unsubNotifs();
      unsubStaff();
    };
  }, [settings.soundEnabled, pushToast]);

  const unreadNotifs = notifications.filter((n) => n.targetRole === 'admin' && !n.isRead).length;
  const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'placed').length;

  const handlePrintOrder = (order: Order) => {
    setPrintOrder(order);
    setTimeout(() => window.print(), 150);
  };

  const navItems: Array<{
    key: AdminTab | 'kitchen_link';
    label: string;
    Icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { key: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { key: 'orders', label: 'Live Orders', Icon: Receipt, badge: pendingOrdersCount || undefined },
    { key: 'kitchen_link', label: 'Kitchen Orders', Icon: ChefHat },
    { key: 'tables', label: 'Tables', Icon: Table2 },
    { key: 'menu', label: 'Menu', Icon: UtensilsCrossed },
    { key: 'categories', label: 'Categories', Icon: FolderTree },
    { key: 'customers', label: 'Customers', Icon: Users },
    { key: 'payments', label: 'Payments', Icon: CreditCard },
    { key: 'reports', label: 'Reports', Icon: BarChart3 },
    { key: 'notifications', label: 'Notifications', Icon: Bell, badge: unreadNotifs || undefined },
    { key: 'settings', label: 'Settings', Icon: Settings },
  ];

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Dark Sidebar (Desktop) */}
        <aside className="hidden lg:flex w-64 bg-slate-900 text-slate-200 flex-col border-r border-slate-800 shrink-0 no-print">
          <div className="p-5 border-b border-slate-800">
            <p className="text-xs font-medium text-emerald-400">
              {settings.restaurantName || 'सर्वज्ञ हॉटेल'}
            </p>
            <h1 className="text-lg font-bold text-white mt-0.5">Admin Console</h1>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map(({ key, label, Icon, badge }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'kitchen_link') {
                      onOpenKitchen();
                    } else {
                      setActiveTab(key);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </span>
                  {badge ? (
                    <span className="px-2 py-0.5 text-[11px] font-mono-num font-bold bg-orange-500 text-white rounded-md">
                      {badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-800 space-y-1">
            <button
              type="button"
              onClick={onExitCustomer}
              className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
            >
              Open Customer Storefront
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-400 hover:bg-slate-800 rounded-lg"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex no-print">
            <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative w-64 max-w-[80%] bg-slate-900 text-slate-100 flex flex-col z-10">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <span className="font-bold">Admin Console</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {navItems.map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (key === 'kitchen_link') onOpenKitchen();
                      else setActiveTab(key);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm ${
                      activeTab === key ? 'bg-emerald-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 no-print">
          <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <MenuIcon className="w-4 h-4" />
              </button>
              <span className="text-sm text-slate-500 dark:text-slate-400 truncate">
                {settings.restaurantName} /{' '}
                <strong className="text-slate-900 dark:text-white capitalize">{activeTab}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceAlertsEnabled;
                  setVoiceAlertsEnabled(next);
                  if (next) {
                    playOrderChime('admin');
                    speakAnnouncement('Voice payment alerts active');
                    pushToast({
                      title: 'Voice Alerts Active',
                      description: 'Table number & payment amount will be announced live.',
                      variant: 'success',
                    });
                  } else {
                    pushToast({ title: 'Voice Alerts Muted', variant: 'info' });
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  voiceAlertsEnabled
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                }`}
                title="Toggle & test table payment voice alerts"
              >
                {voiceAlertsEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {voiceAlertsEnabled ? 'Voice Alert On' : 'Voice Muted'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Toggle Dark Mode"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onOpenKitchen}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
              >
                <ChefHat className="w-3.5 h-3.5" />
                Open Kitchen Screen
              </button>
              <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                {user?.email}
              </span>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
            {activeTab === 'dashboard' && (
              <AdminOverviewSection
                orders={orders}
                tables={tables}
                onGoToTab={(tab) => setActiveTab(tab as AdminTab)}
                onPrintOrder={handlePrintOrder}
                pushToast={pushToast}
              />
            )}
            {activeTab === 'orders' && (
              <AdminLiveOrdersSection
                orders={orders}
                tables={tables}
                onPrintOrder={handlePrintOrder}
                pushToast={pushToast}
              />
            )}
            {activeTab === 'tables' && (
              <AdminTablesSection tables={tables} orders={orders} pushToast={pushToast} />
            )}
            {activeTab === 'menu' && (
              <AdminMenuSection menuItems={menuItems} categories={categories} pushToast={pushToast} />
            )}
            {activeTab === 'categories' && (
              <AdminCategoriesSection categories={categories} pushToast={pushToast} />
            )}
            {activeTab === 'customers' && (
              <AdminCustomersSection users={users} orders={orders} />
            )}
            {activeTab === 'payments' && (
              <AdminPaymentsSection
                orders={orders}
                settings={settings}
                coupons={coupons}
                pushToast={pushToast}
              />
            )}
            {activeTab === 'reports' && (
              <AdminReportsSection orders={orders} menuItems={menuItems} />
            )}
            {activeTab === 'notifications' && (
              <AdminNotificationsSection notifications={notifications} />
            )}
            {activeTab === 'settings' && (
              <AdminSettingsSection settings={settings} staff={staff} pushToast={pushToast} />
            )}
          </main>
        </div>

        {/* Printable Customer Bill Receipt */}
        {printOrder && (
          <div className="hidden print:block p-6 text-black bg-white font-mono text-xs max-w-xs mx-auto">
            <h2 className="text-base font-bold text-center">{settings.restaurantName}</h2>
            <p className="text-center mt-1">
              {printOrder.orderNumber} · Table {printOrder.tableNumber}
            </p>
            <p className="text-center">{formatFirestoreDateTime(printOrder.createdAt)}</p>
            <hr className="my-3 border-black" />
            {printOrder.items.map((it, idx) => (
              <div key={idx} className="flex justify-between mb-1">
                <span>
                  {it.name} x{it.quantity}
                </span>
                <span>{formatINR(it.price * it.quantity)}</span>
              </div>
            ))}
            <hr className="my-3 border-black" />
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatINR(printOrder.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Tax</span>
              <span>{formatINR(printOrder.tax)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm mt-1">
              <span>Total</span>
              <span>{formatINR(printOrder.total)}</span>
            </div>
            <p className="text-center mt-4">Thank you for dining at सर्वज्ञ हॉटेल!</p>
          </div>
        )}
      </div>
    </div>
  );
};
