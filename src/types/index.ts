import type { Timestamp } from 'firebase/firestore';

export type OrderStatus =
  | 'new'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type StaffRole = 'مدير' | 'كاشير/طلبات' | 'إدارة منتجات';

export type PermissionKey =
  | 'orders_view'
  | 'orders_manage'
  | 'catalog_manage'
  | 'reports_view'
  | 'settings_manage';

export type PermissionsMap = Record<PermissionKey, boolean>;

export type SwatchToken =
  | 'terracotta'
  | 'olive'
  | 'brown'
  | 'beige'
  | 'navy'
  | 'cream';

export interface ProductColorOption {
  name: string;
  token: SwatchToken;
}

export interface ProductVariant {
  id: string;
  size: string;
  color: string;
  price: number;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  details: string;
  categoryId: string;
  colors: ProductColorOption[];
  sizes: string[];
  variants: ProductVariant[];
  images: string[];
  featured: boolean;
  visible: boolean;
  isNewArrival: boolean;
  soldCount: number;
}

export interface Category {
  id: string;
  name: string;
  active: boolean;
  order: number;
}

export interface CartItem {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  image: string;
  size: string;
  color: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  size: string;
  color: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderStatusHistoryEntry {
  label: string;
  time: string;
}

export interface Order {
  id: number;
  customerName: string;
  customerPhone: string;
  address: string;
  shippingZoneName: string;
  shippingFee: number;
  subtotal: number;
  total: number;
  notes?: string;
  paymentMethod: 'كاش عند الاستلام';
  cashCollected: boolean;
  status: OrderStatus;
  cancelReason?: string;
  createdAtDisplay: string;
  relativeTimeDisplay: string;
  items: OrderItem[];
  history: OrderStatusHistoryEntry[];
  isManual?: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  street: string;
  building: string;
  floor: string;
  apt: string;
  area: string;
  landmark?: string;
}

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin' | 'staff';
  addresses: SavedAddress[];
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  isPrimaryAdmin?: boolean;
}

export interface DirectoryUser {
  id: string;
  name: string;
  email: string;
}

export interface ShippingZone {
  id: string;
  name: string;
  fee: number;
  active: boolean;
}

export interface StoreSettings {
  storeName: string;
  phone: string;
  whatsapp: string;
  minOrder: number;
  lowStockThreshold: number;
  acceptingOrders: boolean;
  closedMessage: string;
  shippingZones: ShippingZone[];
}

export interface WeeklySalesPoint {
  day: string;
  amount: number;
}

// ============ Firestore Schema Types (F1+) ============

export interface FirestoreShippingZone {
  name: string;
  fee: number;
  active: boolean;
  sortOrder: number;
}

export interface FirestoreSettingsDoc {
  storeName: string;
  phone: string;
  whatsapp: string;
  address: string;
  isOrderingOpen: boolean;
  closedMessage: string;
  minOrder: number;
  lowStockThreshold?: number;
  paymentMethods: {
    cod: boolean;
  };
  shippingZones: Record<string, FirestoreShippingZone>;
}

export interface FirestoreCategoryDoc {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface FirestoreProductVariant {
  id: string;
  size?: string;
  color?: string;
  price: number;
  stock: number;
  sku?: string;
}

export interface FirestoreProductDoc {
  id: string;
  name: string;
  categoryId: string;
  description?: string;
  images: string[];
  variants: FirestoreProductVariant[];
  active: boolean;
  featured: boolean;
  ratings?: Record<string, number>;
  ratingAverage?: number;
  ratingCount?: number;
  updatedAt: Timestamp | null;
}

export interface FirestoreUserDoc {
  uid: string;
  name: string;
  phone: string;
  email: string;
  addresses: SavedAddress[];
  createdAt: Timestamp | null;
  lastLoginAt: Timestamp | null;
  lastOrderAt?: Timestamp | null;
}

export interface FirestoreStaffDoc {
  uid: string;
  name: string;
  email: string;
  role: 'admin' | 'staff';
  preset: string;
  permissions: PermissionsMap;
  active: boolean;
  createdAt: Timestamp | null;
  createdBy: string;
  updatedAt: Timestamp | null;
}

export interface FirestoreOrderItem {
  productId: string;
  name: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  qty: number;
  lineTotal: number;
}

export interface FirestoreOrderAddress {
  street: string;
  building: string;
  floor: string;
  apartment: string;
  landmark?: string;
}

export interface FirestoreOrderStatusLog {
  status: OrderStatus;
  at: Timestamp | string;
  by: string;
}

export interface FirestoreOrderDoc {
  id: string;
  orderNumber: number;
  ownerId: string | null;
  source: 'web' | 'manual';
  customer: {
    name: string;
    phone: string;
  };
  items: FirestoreOrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  shipping: {
    zoneId: string;
    zoneName: string;
    address: FirestoreOrderAddress;
  };
  notes: string;
  paymentMethod: 'cod';
  paymentStatus: 'unpaid' | 'paid';
  status: OrderStatus;
  statusLog: FirestoreOrderStatusLog[];
  cancelReason?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FirestoreOrderCounterDoc {
  value: number;
  lastOrderId: string;
}

// ============ Assistant & Maps Types ============

export type AssistantMode = 'general' | 'fast' | 'search' | 'maps';

export interface AssistantWebSource {
  title: string;
  uri: string;
}

export interface AssistantMapReviewSnippet {
  text: string;
  uri?: string;
}

export interface AssistantMapSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: AssistantMapReviewSnippet[];
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  mode: AssistantMode;
  webSources?: AssistantWebSource[];
  mapSources?: AssistantMapSource[];
  createdAtMs: number;
}

