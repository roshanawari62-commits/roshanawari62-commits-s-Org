export type UserRole = 'customer' | 'admin' | 'kitchen';

export type TableStatus =
  | 'available'
  | 'ordering'
  | 'occupied'
  | 'preparing'
  | 'ready'
  | 'completed';

export type PaymentMethod = 'counter' | 'cash' | 'upi' | 'online';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'cash';

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'completed'
  | 'cancelled';

export type KitchenStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed';

export const BLUEPRINT_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  ID_MAX: 128,
  NAME_MAX: 120,
  EMAIL_MAX: 160,
  PHONE_MAX: 20,
  DESCRIPTION_MAX: 500,
  INSTRUCTIONS_MAX: 400,
  FEEDBACK_MAX: 500,
  MAX_ORDER_ITEMS: 30,
  TABLE_NUM_MAX: 20,
  COUPON_CODE_MAX: 32,
  TX_ID_MAX: 100,
  IMAGE_DATA_MAX: 200000,
} as const;

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  totalOrders?: number;
  totalSpent?: number;
  lastOrderAt?: any;
  createdAt: any;
  updatedAt: any;
}

export interface RestaurantTable {
  id: string;
  number: string;
  label: string;
  capacity: number;
  status: TableStatus;
  currentOrderId?: string;
  updatedAt: any;
}

export interface MenuCategory {
  id: string;
  name: string;
  localName?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface MenuItem {
  id: string;
  name: string;
  localName?: string;
  description?: string;
  categoryId: string;
  categoryName: string;
  price: number;
  imageUrl?: string;
  isVeg: boolean;
  isAvailable: boolean;
  isPopular?: boolean;
  isSpecial?: boolean;
  isRecommended?: boolean;
  prepTimeMinutes?: number;
  createdAt: any;
  updatedAt: any;
}

export interface Coupon {
  id: string;
  code: string;
  description?: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minOrderAmount: number;
  isActive: boolean;
  createdAt: any;
}

export interface OrderItem {
  itemId: string;
  name: string;
  localName?: string;
  price: number;
  quantity: number;
  isVeg: boolean;
  customization?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  tableNumber: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  serviceCharge?: number;
  discount?: number;
  couponCode?: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transactionId?: string;
  orderStatus: OrderStatus;
  kitchenStatus: KitchenStatus;
  specialInstructions?: string;
  estimatedTime?: string;
  rating?: number;
  feedback?: string;
  createdAt: any;
  updatedAt: any;
}

export interface AppNotification {
  id: string;
  targetRole: 'admin' | 'kitchen' | 'customer';
  targetUserId?: string;
  title: string;
  message: string;
  orderId?: string;
  orderNumber?: string;
  isRead: boolean;
  createdAt: any;
}

export interface RestaurantSettings {
  id: string;
  restaurantName: string;
  isOpen: boolean;
  orderingEnabled: boolean;
  allowTableChange: boolean;
  upiId?: string;
  upiName?: string;
  paymentInstructions?: string;
  qrImageUrl?: string;
  taxPercent: number;
  serviceChargePercent: number;
  minOrderAmount: number;
  estimatedPrepTime?: string;
  soundEnabled?: boolean;
  updatedAt: any;
}

export interface StaffRecord {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'kitchen';
  isActive: boolean;
  createdAt: any;
}

export interface CartItem {
  cartKey: string;
  menuItem: MenuItem;
  quantity: number;
  customization?: string;
}
