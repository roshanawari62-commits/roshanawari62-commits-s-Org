import {
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import { BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './config';
import {
  BLUEPRINT_LIMITS,
  Coupon,
  KitchenStatus,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RestaurantSettings,
  RestaurantTable,
  StaffRecord,
  TableStatus,
  UserRole,
} from '../types/restaurant';
import {
  DEFAULT_SETTINGS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_MENU_ITEMS,
  SEED_TABLES,
} from '../data/seedData';
import { generateSlugId } from '../utils/formatters';

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function isTransientOfflineError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'unavailable' ||
    msg.includes('the client is offline') ||
    msg.includes('Could not reach Cloud Firestore backend')
  );
}

const inFlightRoleSync = new Map<string, Promise<UserRole>>();
let inFlightSeed: Promise<boolean> | null = null;

export async function ensureUserAndRole(fbUser: FirebaseUser): Promise<UserRole> {
  const existingPromise = inFlightRoleSync.get(fbUser.uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<UserRole> => {
    const path = `users/${fbUser.uid}`;
    const isBootstrapped =
      fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      fbUser.emailVerified;

    try {
      const userRef = doc(db, 'users', fbUser.uid);
      let snap;
      try {
        snap = await getDoc(userRef);
      } catch (readErr) {
        if (isTransientOfflineError(readErr)) {
          try {
            await enableNetwork(db);
            await new Promise((r) => setTimeout(r, 1200));
            snap = await getDoc(userRef);
          } catch (retryErr) {
            if (isTransientOfflineError(retryErr)) {
              console.warn('Firestore offline during role sync; using verified fallback role.');
              return isBootstrapped ? 'admin' : 'customer';
            }
            throw retryErr;
          }
        } else {
          throw readErr;
        }
      }

      let role: UserRole = isBootstrapped ? 'admin' : 'customer';

      if (!isBootstrapped) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
          if (adminSnap.exists()) {
            role = 'admin';
          } else {
            const staffSnap = await getDoc(doc(db, 'staff', fbUser.uid));
            if (staffSnap.exists() && staffSnap.data()?.isActive) {
              role = (staffSnap.data()?.role as UserRole) || 'kitchen';
            }
          }
        } catch {
          // Non-staff user
        }
      }

      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: fbUser.uid,
          name: clampStr(
            fbUser.displayName || fbUser.email?.split('@')[0] || 'Guest',
            BLUEPRINT_LIMITS.NAME_MAX
          ),
          email: clampStr(fbUser.email || '', BLUEPRINT_LIMITS.EMAIL_MAX),
          phone: '',
          role,
          totalOrders: 0,
          totalSpent: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (isBootstrapped && snap.data()?.role !== 'admin') {
        await updateDoc(userRef, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
      }

      if (isBootstrapped) {
        const adminRef = doc(db, 'admins', fbUser.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: fbUser.uid,
            email: clampStr(
              fbUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
              BLUEPRINT_LIMITS.EMAIL_MAX
            ),
            name: clampStr(fbUser.displayName || 'Sarvagya Admin', BLUEPRINT_LIMITS.NAME_MAX),
            createdAt: serverTimestamp(),
          });
        }
      }

      return role;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        console.warn('Firestore offline during role sync; using verified fallback role.');
        return isBootstrapped ? 'admin' : 'customer';
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      inFlightRoleSync.delete(fbUser.uid);
    }
  })();

  inFlightRoleSync.set(fbUser.uid, task);
  return task;
}

export async function updateCustomerProfile(uid: string, name: string, phone: string) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: clampStr(name || 'Customer', BLUEPRINT_LIMITS.NAME_MAX),
      phone: clampStr(phone, BLUEPRINT_LIMITS.PHONE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedInitialRestaurantData(force = false): Promise<boolean> {
  if (inFlightSeed) return inFlightSeed;

  inFlightSeed = (async (): Promise<boolean> => {
    try {
      const [existingCats, existingItems, existingTables, existingCoupons, existingSettings] =
        await Promise.all([
          getDocs(query(collection(db, 'categories'), where('sortOrder', '>=', 0))),
          getDocs(query(collection(db, 'menuItems'), where('price', '>=', 0))),
          getDocs(query(collection(db, 'tables'), where('capacity', '>=', 1))),
          getDocs(collection(db, 'coupons')),
          getDoc(doc(db, 'settings', 'restaurant')),
        ]);

      if (
        !force &&
        !existingCats.empty &&
        !existingItems.empty &&
        !existingTables.empty &&
        existingSettings.exists()
      ) {
        return false;
      }

      const catIds = new Set(existingCats.docs.map((d) => d.id));
      const itemIds = new Set(existingItems.docs.map((d) => d.id));
      const tableIds = new Set(existingTables.docs.map((d) => d.id));
      const couponIds = new Set(existingCoupons.docs.map((d) => d.id));

      const batch = writeBatch(db);
      let writeCount = 0;

      for (const cat of SEED_CATEGORIES) {
        if (!catIds.has(cat.id)) {
          batch.set(doc(db, 'categories', cat.id), {
            ...cat,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        } else if (force) {
          batch.update(doc(db, 'categories', cat.id), {
            ...cat,
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        }
      }

      for (const item of SEED_MENU_ITEMS) {
        if (!itemIds.has(item.id)) {
          batch.set(doc(db, 'menuItems', item.id), {
            ...item,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        } else if (force) {
          batch.update(doc(db, 'menuItems', item.id), {
            ...item,
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        }
      }

      for (const table of SEED_TABLES) {
        if (!tableIds.has(table.id)) {
          batch.set(doc(db, 'tables', table.id), {
            ...table,
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        } else if (force) {
          batch.update(doc(db, 'tables', table.id), {
            ...table,
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        }
      }

      for (const coupon of SEED_COUPONS) {
        if (!couponIds.has(coupon.id)) {
          batch.set(doc(db, 'coupons', coupon.id), {
            ...coupon,
            createdAt: serverTimestamp(),
          });
          writeCount++;
        } else if (force) {
          batch.update(doc(db, 'coupons', coupon.id), {
            code: coupon.code,
            description: coupon.description,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            minOrderAmount: coupon.minOrderAmount,
            isActive: coupon.isActive,
          });
          writeCount++;
        }
      }

      if (!existingSettings.exists() || force) {
        batch.set(doc(db, 'settings', 'restaurant'), {
          ...DEFAULT_SETTINGS,
          updatedAt: serverTimestamp(),
        });
        writeCount++;
      }

      if (writeCount > 0) {
        await batch.commit();
        return true;
      }
      return false;
    } catch (error) {
      if (isTransientOfflineError(error) && !force) {
        console.warn('Firestore offline during initial catalog check; skipping auto-seed.');
        return false;
      }
      handleFirestoreError(error, OperationType.WRITE, 'seedInitialRestaurantData');
    } finally {
      inFlightSeed = null;
    }
  })();

  return inFlightSeed;
}

export async function createOrderInFirestore(input: {
  tableNumber: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  serviceCharge: number;
  discount: number;
  couponCode?: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transactionId?: string;
  specialInstructions?: string;
  estimatedTime: string;
  tableDocId?: string;
}): Promise<{ id: string; orderNumber: string }> {
  const orderId = generateSlugId('ord');
  const orderNumber = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
  const path = `orders/${orderId}`;

  const safeItems = input.items.slice(0, BLUEPRINT_LIMITS.MAX_ORDER_ITEMS).map((it) => ({
    itemId: clampStr(it.itemId, 64),
    name: clampStr(it.name, 120),
    localName: clampStr(it.localName, 120),
    price: Math.max(0, Number(it.price) || 0),
    quantity: Math.max(1, Math.min(99, Math.round(Number(it.quantity) || 1))),
    isVeg: Boolean(it.isVeg),
    customization: clampStr(it.customization, 200),
  }));

  try {
    const orderPayload: Record<string, unknown> = {
      id: orderId,
      orderNumber,
      tableNumber: clampStr(input.tableNumber, BLUEPRINT_LIMITS.TABLE_NUM_MAX),
      customerId: input.customerId,
      customerName: clampStr(input.customerName || 'Guest', BLUEPRINT_LIMITS.NAME_MAX),
      customerPhone: clampStr(input.customerPhone, BLUEPRINT_LIMITS.PHONE_MAX),
      items: safeItems,
      subtotal: Math.max(0, Number(input.subtotal.toFixed(2))),
      tax: Math.max(0, Number(input.tax.toFixed(2))),
      serviceCharge: Math.max(0, Number(input.serviceCharge.toFixed(2))),
      discount: Math.max(0, Number(input.discount.toFixed(2))),
      couponCode: clampStr(input.couponCode, BLUEPRINT_LIMITS.COUPON_CODE_MAX),
      total: Math.max(0, Number(input.total.toFixed(2))),
      paymentMethod: input.paymentMethod,
      paymentStatus: input.paymentStatus,
      transactionId: clampStr(input.transactionId, BLUEPRINT_LIMITS.TX_ID_MAX),
      orderStatus: 'placed',
      kitchenStatus: 'new',
      specialInstructions: clampStr(input.specialInstructions, BLUEPRINT_LIMITS.INSTRUCTIONS_MAX),
      estimatedTime: clampStr(input.estimatedTime || '15-25 minutes', 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'orders', orderId), orderPayload);

    // Notify Admin
    const notifId = generateSlugId('notif');
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      targetRole: 'admin',
      targetUserId: '',
      title: 'New Order Received',
      message: `${orderNumber} · Table ${input.tableNumber} · ₹${Math.round(input.total)}`,
      orderId,
      orderNumber,
      isRead: false,
      createdAt: serverTimestamp(),
    });

    // Update table status if tableDocId is known
    if (input.tableDocId) {
      try {
        await updateDoc(doc(db, 'tables', input.tableDocId), {
          status: 'ordering',
          currentOrderId: orderId,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking if table doc ID does not exist
      }
    }

    // Update user totals for signed-in users
    if (!input.customerId.startsWith('guest_')) {
      try {
        await updateDoc(doc(db, 'users', input.customerId), {
          totalOrders: increment(1),
          totalSpent: increment(Math.max(0, Number(input.total.toFixed(2)))),
          lastOrderAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
    }

    return { id: orderId, orderNumber };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderWorkflowStatus(params: {
  order: Order;
  orderStatus: OrderStatus;
  kitchenStatus: KitchenStatus;
  tableDocId?: string;
  tableStatus?: TableStatus;
  notifyRole?: 'admin' | 'kitchen' | 'customer';
  notifyTitle?: string;
  notifyMessage?: string;
}) {
  const path = `orders/${params.order.id}`;
  try {
    await updateDoc(doc(db, 'orders', params.order.id), {
      orderStatus: params.orderStatus,
      kitchenStatus: params.kitchenStatus,
      updatedAt: serverTimestamp(),
    });

    if (params.tableDocId && params.tableStatus) {
      try {
        const tableRef = doc(db, 'tables', params.tableDocId);
        const tableSnap = await getDoc(tableRef);
        if (tableSnap.exists()) {
          await updateDoc(tableRef, {
            status: params.tableStatus,
            currentOrderId:
              params.tableStatus === 'available' || params.tableStatus === 'completed'
                ? ''
                : params.order.id,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (tableErr) {
        console.warn('Non-blocking table status sync warning:', tableErr);
      }
    }

    if (params.notifyRole && params.notifyTitle && params.notifyMessage) {
      try {
        const notifId = generateSlugId('notif');
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          targetRole: params.notifyRole,
          targetUserId: params.notifyRole === 'customer' ? params.order.customerId : '',
          title: clampStr(params.notifyTitle, 120),
          message: clampStr(params.notifyMessage, 300),
          orderId: params.order.id,
          orderNumber: params.order.orderNumber,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      } catch (notifErr) {
        console.warn('Non-blocking notification warning:', notifErr);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelCustomerOrder(order: Order, tableDocId?: string) {
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      orderStatus: 'cancelled',
      kitchenStatus: 'completed',
      updatedAt: serverTimestamp(),
    });
    if (tableDocId) {
      try {
        await updateDoc(doc(db, 'tables', tableDocId), {
          status: 'available',
          currentOrderId: '',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // customer may not have permission to set table to available
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitOrderFeedback(orderId: string, rating: number, feedback: string) {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      feedback: clampStr(feedback, BLUEPRINT_LIMITS.FEEDBACK_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderPaymentStatus(
  orderId: string,
  paymentStatus: PaymentStatus,
  transactionId?: string
) {
  const path = `orders/${orderId}`;
  try {
    const payload: Record<string, unknown> = {
      paymentStatus,
      updatedAt: serverTimestamp(),
    };
    if (transactionId !== undefined) {
      payload.transactionId = clampStr(transactionId, BLUEPRINT_LIMITS.TX_ID_MAX);
    }
    await updateDoc(doc(db, 'orders', orderId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Menu Item CRUD
export async function saveMenuItem(item: Partial<MenuItem> & { id?: string; name: string; categoryId: string; categoryName: string; price: number }, isNew: boolean) {
  const id = isNew ? generateSlugId('item') : item.id!;
  const path = `menuItems/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'menuItems', id), {
        id,
        name: clampStr(item.name, BLUEPRINT_LIMITS.NAME_MAX),
        localName: clampStr(item.localName, BLUEPRINT_LIMITS.NAME_MAX),
        description: clampStr(item.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        categoryId: clampStr(item.categoryId, 64),
        categoryName: clampStr(item.categoryName, 80),
        price: Math.max(0, Number(item.price) || 0),
        imageUrl: clampStr(item.imageUrl, BLUEPRINT_LIMITS.IMAGE_DATA_MAX),
        isVeg: item.isVeg ?? true,
        isAvailable: item.isAvailable ?? true,
        isPopular: item.isPopular ?? false,
        isSpecial: item.isSpecial ?? false,
        isRecommended: item.isRecommended ?? false,
        prepTimeMinutes: Math.max(1, Math.min(180, Number(item.prepTimeMinutes) || 15)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'menuItems', id), {
        name: clampStr(item.name, BLUEPRINT_LIMITS.NAME_MAX),
        localName: clampStr(item.localName, BLUEPRINT_LIMITS.NAME_MAX),
        description: clampStr(item.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        categoryId: clampStr(item.categoryId, 64),
        categoryName: clampStr(item.categoryName, 80),
        price: Math.max(0, Number(item.price) || 0),
        imageUrl: clampStr(item.imageUrl, BLUEPRINT_LIMITS.IMAGE_DATA_MAX),
        isVeg: item.isVeg ?? true,
        isAvailable: item.isAvailable ?? true,
        isPopular: item.isPopular ?? false,
        isSpecial: item.isSpecial ?? false,
        isRecommended: item.isRecommended ?? false,
        prepTimeMinutes: Math.max(1, Math.min(180, Number(item.prepTimeMinutes) || 15)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleMenuItemAvailability(itemId: string, isAvailable: boolean) {
  const path = `menuItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'menuItems', itemId), {
      isAvailable,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMenuItem(itemId: string) {
  const path = `menuItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'menuItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Category CRUD
export async function saveCategory(cat: Partial<MenuCategory> & { id?: string; name: string; sortOrder: number; isActive: boolean }, isNew: boolean) {
  const id = isNew ? generateSlugId('cat') : cat.id!;
  const path = `categories/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'categories', id), {
        id,
        name: clampStr(cat.name, 80),
        localName: clampStr(cat.localName, 80),
        sortOrder: Math.max(0, Number(cat.sortOrder) || 0),
        isActive: cat.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', id), {
        name: clampStr(cat.name, 80),
        localName: clampStr(cat.localName, 80),
        sortOrder: Math.max(0, Number(cat.sortOrder) || 0),
        isActive: cat.isActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategory(catId: string) {
  const path = `categories/${catId}`;
  try {
    await deleteDoc(doc(db, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Table CRUD
export async function saveTable(table: Partial<RestaurantTable> & { id?: string; number: string; label: string; capacity: number; status: TableStatus }, isNew: boolean) {
  const id = isNew ? generateSlugId('tbl') : table.id!;
  const path = `tables/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'tables', id), {
        id,
        number: clampStr(table.number, 20),
        label: clampStr(table.label, 60),
        capacity: Math.max(1, Math.min(30, Number(table.capacity) || 4)),
        status: table.status,
        currentOrderId: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'tables', id), {
        number: clampStr(table.number, 20),
        label: clampStr(table.label, 60),
        capacity: Math.max(1, Math.min(30, Number(table.capacity) || 4)),
        status: table.status,
        currentOrderId: clampStr(table.currentOrderId, 128),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTable(tableId: string) {
  const path = `tables/${tableId}`;
  try {
    await deleteDoc(doc(db, 'tables', tableId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Coupon CRUD
export async function saveCoupon(coupon: Omit<Coupon, 'id' | 'createdAt'> & { id?: string }, isNew: boolean) {
  const id = isNew ? generateSlugId('cpn') : coupon.id!;
  const path = `coupons/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'coupons', id), {
        id,
        code: clampStr(coupon.code.toUpperCase(), 32),
        description: clampStr(coupon.description, 200),
        discountType: coupon.discountType,
        discountValue: Math.max(0, Number(coupon.discountValue) || 0),
        minOrderAmount: Math.max(0, Number(coupon.minOrderAmount) || 0),
        isActive: coupon.isActive,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'coupons', id), {
        code: clampStr(coupon.code.toUpperCase(), 32),
        description: clampStr(coupon.description, 200),
        discountType: coupon.discountType,
        discountValue: Math.max(0, Number(coupon.discountValue) || 0),
        minOrderAmount: Math.max(0, Number(coupon.minOrderAmount) || 0),
        isActive: coupon.isActive,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCoupon(couponId: string) {
  const path = `coupons/${couponId}`;
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Settings Update
export async function saveSettings(settings: Omit<RestaurantSettings, 'updatedAt'>) {
  const path = 'settings/restaurant';
  try {
    await setDoc(doc(db, 'settings', 'restaurant'), {
      ...settings,
      id: 'restaurant',
      restaurantName: clampStr(settings.restaurantName || 'सर्वज्ञ हॉटेल', 100),
      upiId: clampStr(settings.upiId, 120),
      upiName: clampStr(settings.upiName, 120),
      paymentInstructions: clampStr(settings.paymentInstructions, 400),
      qrImageUrl: clampStr(settings.qrImageUrl, BLUEPRINT_LIMITS.IMAGE_DATA_MAX),
      taxPercent: Math.max(0, Math.min(40, Number(settings.taxPercent) || 0)),
      serviceChargePercent: Math.max(0, Math.min(40, Number(settings.serviceChargePercent) || 0)),
      minOrderAmount: Math.max(0, Number(settings.minOrderAmount) || 0),
      estimatedPrepTime: clampStr(settings.estimatedPrepTime || '15-25 minutes', 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Staff Role Assignment
export async function saveStaffMember(staff: Omit<StaffRecord, 'createdAt'>) {
  const path = `staff/${staff.uid}`;
  try {
    await setDoc(doc(db, 'staff', staff.uid), {
      uid: clampStr(staff.uid, 128),
      email: clampStr(staff.email, 160),
      name: clampStr(staff.name, 120),
      role: staff.role,
      isActive: staff.isActive,
      createdAt: serverTimestamp(),
    });
    if (staff.role === 'admin' && staff.isActive) {
      await setDoc(doc(db, 'admins', staff.uid), {
        uid: clampStr(staff.uid, 128),
        email: clampStr(staff.email, 160),
        name: clampStr(staff.name, 120),
        createdAt: serverTimestamp(),
      });
    } else {
      try {
        await deleteDoc(doc(db, 'admins', staff.uid));
      } catch {
        // ignore if didn't exist
      }
    }
    try {
      await updateDoc(doc(db, 'users', staff.uid), {
        role: staff.isActive ? staff.role : 'customer',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // user doc might not exist yet
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markNotificationRead(notifId: string) {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
