import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase/config';
import { ensureUserAndRole, seedInitialRestaurantData } from '../firebase/services';
import { fetchPublicCatalogViaRest } from '../firebase/restFallback';
import {
  AppNotification,
  CartItem,
  Coupon,
  MenuCategory,
  MenuItem,
  Order,
  RestaurantSettings,
  RestaurantTable,
  UserProfile,
  UserRole,
} from '../types/restaurant';
import {
  DEFAULT_SETTINGS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_MENU_ITEMS,
  SEED_TABLES,
} from '../data/seedData';
import { normalizeTableNumber, generateGuestId } from '../utils/formatters';
import { ToastContainer, ToastMessage } from '../components/ToastContainer';
import { playOrderChime } from '../utils/sound';

interface GuestContact {
  name: string;
  phone: string;
}

interface RestaurantContextValue {
  authReady: boolean;
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  role: UserRole;
  isFirestoreSeeded: boolean;
  settings: RestaurantSettings;
  categories: MenuCategory[];
  menuItems: MenuItem[];
  tables: RestaurantTable[];
  coupons: Coupon[];
  myOrders: Order[];
  myNotifications: AppNotification[];
  guestId: string;
  guestOrderIds: string[];
  guestContact: GuestContact;
  setGuestContact: (contact: GuestContact) => void;
  registerGuestOrder: (orderId: string) => void;
  tableNumber: string;
  setTableNumber: (t: string) => void;
  cart: CartItem[];
  addToCart: (item: MenuItem, qty?: number, customization?: string) => void;
  updateCartQty: (cartKey: string, qty: number) => void;
  removeFromCart: (cartKey: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  appliedCoupon: Coupon | null;
  setAppliedCoupon: (c: Coupon | null) => void;
  signingIn: boolean;
  signInGoogle: () => Promise<UserRole | null>;
  signInStaffEmail: (email: string, pass: string) => Promise<UserRole>;
  logout: () => Promise<void>;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

const CART_STORAGE_KEY = 'sarvagya_hotel_cart_v1';
const TABLE_STORAGE_KEY = 'sarvagya_hotel_table_v1';
const GUEST_ID_STORAGE_KEY = 'sarvagya_hotel_guest_id_v1';
const GUEST_ORDERS_STORAGE_KEY = 'sarvagya_hotel_guest_order_ids_v1';
const GUEST_CONTACT_STORAGE_KEY = 'sarvagya_hotel_guest_contact_v1';

export const RestaurantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>('customer');

  const [guestId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem(GUEST_ID_STORAGE_KEY);
      if (existing && existing.startsWith('guest_') && existing.length >= 18) {
        return existing;
      }
      const fresh = generateGuestId();
      localStorage.setItem(GUEST_ID_STORAGE_KEY, fresh);
      return fresh;
    } catch {
      return generateGuestId();
    }
  });

  const [guestOrderIds, setGuestOrderIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_ORDERS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const [guestContact, setGuestContactState] = useState<GuestContact>(() => {
    try {
      const raw = localStorage.getItem(GUEST_CONTACT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        name: typeof parsed?.name === 'string' ? parsed.name : '',
        phone: typeof parsed?.phone === 'string' ? parsed.phone : '',
      };
    } catch {
      return { name: '', phone: '' };
    }
  });

  const [isFirestoreSeeded, setIsFirestoreSeeded] = useState(true);
  const [settings, setSettings] = useState<RestaurantSettings>({
    ...DEFAULT_SETTINGS,
    updatedAt: null,
  });
  const [categories, setCategories] = useState<MenuCategory[]>(
    SEED_CATEGORIES.map((c) => ({ ...c, createdAt: null, updatedAt: null }))
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(
    SEED_MENU_ITEMS.map((m) => ({ ...m, createdAt: null, updatedAt: null }))
  );
  const [tables, setTables] = useState<RestaurantTable[]>(
    SEED_TABLES.map((t) => ({ ...t, updatedAt: null }))
  );
  const [coupons, setCoupons] = useState<Coupon[]>(
    SEED_COUPONS.map((c) => ({ ...c, createdAt: null }))
  );
  const [guestOrdersMap, setGuestOrdersMap] = useState<Record<string, Order>>({});
  const [userOrders, setUserOrders] = useState<Order[]>([]);
  const [myNotifications, setMyNotifications] = useState<AppNotification[]>([]);

  const [tableNumber, setTableNumberState] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('table');
    if (fromUrl) {
      const normalized = normalizeTableNumber(fromUrl);
      sessionStorage.setItem(TABLE_STORAGE_KEY, normalized);
      return normalized;
    }
    return sessionStorage.getItem(TABLE_STORAGE_KEY) || 'T-01';
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const prevOrderStatusesRef = useRef<Record<string, string>>({});
  const signingInRef = useRef(false);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setTableNumber = useCallback((t: string) => {
    const normalized = normalizeTableNumber(t);
    setTableNumberState(normalized);
    sessionStorage.setItem(TABLE_STORAGE_KEY, normalized);
  }, []);

  const setGuestContact = useCallback((contact: GuestContact) => {
    const clean = { name: contact.name || '', phone: contact.phone || '' };
    setGuestContactState(clean);
    try {
      localStorage.setItem(GUEST_CONTACT_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const registerGuestOrder = useCallback((orderId: string) => {
    if (!orderId) return;
    setGuestOrderIds((prev) => {
      if (prev.includes(orderId)) return prev;
      const next = [orderId, ...prev].slice(0, 30);
      try {
        localStorage.setItem(GUEST_ORDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        const isBootstrapped =
          fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
          fbUser.emailVerified;
        if (isBootstrapped) {
          setRole('admin');
        }
        try {
          const detectedRole = await ensureUserAndRole(fbUser);
          setRole(detectedRole);
          if (detectedRole === 'admin') {
            await seedInitialRestaurantData(false);
          }
        } catch (err) {
          console.warn('Role resolution warning:', err);
        }
      } else {
        setRole('customer');
        setUserProfile(null);
        setUserOrders([]);
        setMyNotifications([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public catalog real-time listeners (categories, menuItems, tables, settings, coupons)
  useEffect(() => {
    let hydratedFromSnapshot = false;
    let active = true;

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'restaurant'),
      (snap) => {
        if (snap.exists()) {
          hydratedFromSnapshot = true;
          setSettings(snap.data() as RestaurantSettings);
        }
      },
      (err) => {
        console.warn('Settings listener warning:', err.message);
      }
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), where('sortOrder', '>=', 0), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          hydratedFromSnapshot = true;
          setIsFirestoreSeeded(true);
          setCategories(snap.docs.map((d) => d.data() as MenuCategory));
        } else {
          setIsFirestoreSeeded(false);
        }
      },
      (err) => {
        console.warn('Categories listener warning:', err.message);
      }
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'menuItems'), where('price', '>=', 0)),
      (snap) => {
        if (!snap.empty) {
          hydratedFromSnapshot = true;
          setMenuItems(snap.docs.map((d) => d.data() as MenuItem));
        }
      },
      (err) => {
        console.warn('MenuItems listener warning:', err.message);
      }
    );

    const unsubTables = onSnapshot(
      query(collection(db, 'tables'), where('capacity', '>=', 1)),
      (snap) => {
        if (!snap.empty) {
          hydratedFromSnapshot = true;
          const list = snap.docs.map((d) => d.data() as RestaurantTable);
          list.sort((a, b) => a.number.localeCompare(b.number));
          setTables(list);
        }
      },
      (err) => {
        console.warn('Tables listener warning:', err.message);
      }
    );

    const unsubCoupons = onSnapshot(
      query(collection(db, 'coupons'), where('isActive', '==', true)),
      (snap) => {
        if (!snap.empty) {
          hydratedFromSnapshot = true;
          setCoupons(snap.docs.map((d) => d.data() as Coupon));
        }
      },
      (err) => {
        console.warn('Coupons listener warning:', err.message);
      }
    );

    // If WebChannel stream takes >2.2s (e.g., throttled mobile network), hydrate live catalog via REST
    const restFallbackTimer = window.setTimeout(() => {
      if (hydratedFromSnapshot || !active) return;
      void fetchPublicCatalogViaRest().then((data) => {
        if (!active || hydratedFromSnapshot) return;
        if (data.settings) setSettings(data.settings);
        if (data.categories?.length) {
          setIsFirestoreSeeded(true);
          setCategories(data.categories);
        }
        if (data.menuItems?.length) setMenuItems(data.menuItems);
        if (data.tables?.length) setTables(data.tables);
        if (data.coupons?.length) setCoupons(data.coupons);
      });
    }, 2200);

    return () => {
      active = false;
      window.clearTimeout(restFallbackTimer);
      unsubSettings();
      unsubCats();
      unsubItems();
      unsubTables();
      unsubCoupons();
    };
  }, []);

  const notifyOrderStatusChange = useCallback(
    (ord: Order) => {
      const prev = prevOrderStatusesRef.current[ord.id];
      if (prev && prev !== ord.orderStatus) {
        const labels: Record<string, string> = {
          accepted: 'Order Accepted — sent to kitchen!',
          preparing: 'Your food is being prepared fresh!',
          ready: 'Your order is Ready!',
          served: 'Your order has been Served. Enjoy!',
          completed: 'Order Completed. Thank you for dining!',
          cancelled: 'Order was Cancelled.',
        };
        if (labels[ord.orderStatus]) {
          pushToast({
            title: `${ord.orderNumber} (${ord.tableNumber})`,
            description: labels[ord.orderStatus],
            variant: ord.orderStatus === 'cancelled' ? 'warning' : 'info',
          });
          if (ord.orderStatus === 'ready') {
            playOrderChime('ready');
          }
        }
      }
      prevOrderStatusesRef.current[ord.id] = ord.orderStatus;
    },
    [pushToast]
  );

  // Guest real-time single-document order listeners (zero login required)
  useEffect(() => {
    if (guestOrderIds.length === 0) {
      setGuestOrdersMap({});
      return;
    }

    const unsubs = guestOrderIds.map((orderId) =>
      onSnapshot(
        doc(db, 'orders', orderId),
        (snap) => {
          if (snap.exists()) {
            const ord = snap.data() as Order;
            notifyOrderStatusChange(ord);
            setGuestOrdersMap((prev) => ({ ...prev, [orderId]: ord }));
          }
        },
        (err) => {
          console.warn(`Guest order listener (${orderId}):`, err.message);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [guestOrderIds, notifyOrderStatusChange]);

  // User profile, authenticated orders & notifications real-time listeners
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubUser = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setUserProfile(data);
          if (data.role) {
            setRole((prev) => (prev === 'admin' ? 'admin' : data.role));
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
    );

    const unsubMyOrders = onSnapshot(
      query(collection(db, 'orders'), where('customerId', '==', user.uid)),
      (snap) => {
        const ordersList = snap.docs.map((d) => d.data() as Order);
        ordersList.forEach(notifyOrderStatusChange);
        setUserOrders(ordersList);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('targetRole', '==', 'customer'),
        where('targetUserId', '==', user.uid)
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AppNotification);
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        setMyNotifications(list);
      },
      (err) => console.warn('Customer notification listener:', err.message)
    );

    return () => {
      unsubUser();
      unsubMyOrders();
      unsubNotifs();
    };
  }, [authReady, user, notifyOrderStatusChange]);

  const myOrders = useMemo(() => {
    const merged = new Map<string, Order>();
    Object.values(guestOrdersMap).forEach((ord) => merged.set(ord.id, ord));
    userOrders.forEach((ord) => merged.set(ord.id, ord));
    return Array.from(merged.values()).sort((a, b) => {
      const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return tB - tA;
    });
  }, [guestOrdersMap, userOrders]);

  const addToCart = useCallback(
    (menuItem: MenuItem, qty = 1, customization = '') => {
      const cleanCustom = customization.trim();
      const cartKey = `${menuItem.id}__${cleanCustom}`;
      setCart((prev) => {
        const existing = prev.find((c) => c.cartKey === cartKey);
        if (existing) {
          return prev.map((c) =>
            c.cartKey === cartKey ? { ...c, quantity: Math.min(99, c.quantity + qty) } : c
          );
        }
        return [...prev, { cartKey, menuItem, quantity: qty, customization: cleanCustom }];
      });
      pushToast({
        title: `Added ${menuItem.name}`,
        description: `${qty} × ₹${menuItem.price}${cleanCustom ? ` · ${cleanCustom}` : ''}`,
        variant: 'success',
      });
    },
    [pushToast]
  );

  const updateCartQty = useCallback((cartKey: string, qty: number) => {
    setCart((prev) =>
      qty <= 0 ? prev.filter((c) => c.cartKey !== cartKey) : prev.map((c) => (c.cartKey === cartKey ? { ...c, quantity: Math.min(99, qty) } : c))
    );
  }, []);

  const removeFromCart = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.menuItem.price * item.quantity, 0),
    [cart]
  );

  const signInGoogle = useCallback(async (): Promise<UserRole | null> => {
    if (signingInRef.current) return null;
    signingInRef.current = true;
    setSigningIn(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const detected = await ensureUserAndRole(res.user);
      setRole(detected);
      if (detected === 'admin') {
        try {
          await seedInitialRestaurantData(false);
        } catch (seedErr) {
          console.warn('Initial catalog seed warning:', seedErr);
        }
      }
      return detected;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
        return null;
      }
      if (code === 'auth/popup-blocked') {
        pushToast({
          title: 'Sign-in popup blocked',
          description: 'Please allow popups for this site in your browser and try again.',
          variant: 'warning',
        });
        return null;
      }
      pushToast({
        title: 'Sign-in failed',
        description: err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
        variant: 'error',
      });
      return null;
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  }, [pushToast]);

  const signInStaffEmail = useCallback(
    async (email: string, pass: string): Promise<UserRole> => {
      if (signingInRef.current) return role;
      signingInRef.current = true;
      setSigningIn(true);
      try {
        const res = await signInWithEmailAndPassword(auth, email.trim(), pass);
        const detected = await ensureUserAndRole(res.user);
        setRole(detected);
        if (detected === 'admin') {
          try {
            await seedInitialRestaurantData(false);
          } catch (seedErr) {
            console.warn('Initial catalog seed warning:', seedErr);
          }
        }
        return detected;
      } finally {
        signingInRef.current = false;
        setSigningIn(false);
      }
    },
    [role]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setRole('customer');
    setUserProfile(null);
  }, []);

  const value: RestaurantContextValue = {
    authReady,
    user,
    userProfile,
    role,
    isFirestoreSeeded,
    settings,
    categories,
    menuItems,
    tables,
    coupons,
    myOrders,
    myNotifications,
    guestId,
    guestOrderIds,
    guestContact,
    setGuestContact,
    registerGuestOrder,
    tableNumber,
    setTableNumber,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartCount,
    cartSubtotal,
    appliedCoupon,
    setAppliedCoupon,
    signingIn,
    signInGoogle,
    signInStaffEmail,
    logout,
    pushToast,
  };

  return (
    <RestaurantContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </RestaurantContext.Provider>
  );
};

export function useRestaurant() {
  const ctx = useContext(RestaurantContext);
  if (!ctx) throw new Error('useRestaurant must be used inside RestaurantProvider');
  return ctx;
}
