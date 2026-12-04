import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { removeUndefined } from '../lib/firestoreUtils';
import {
  AssistantMapSource,
  AssistantMessage,
  AssistantMode,
  AssistantWebSource,
  FirestoreCategoryDoc,
  FirestoreOrderDoc,
  FirestoreOrderItem,
  FirestoreProductDoc,
  FirestoreSettingsDoc,
  FirestoreStaffDoc,
  FirestoreUserDoc,
  OrderStatus,
  PermissionsMap,
  SavedAddress,
} from '../types';

function requireDb() {
  if (!db) {
    throw new Error('إعدادات Firebase ناقصة');
  }
  return db;
}

// ============ Settings ============

export async function getStoreSettings(): Promise<FirestoreSettingsDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'settings', 'store'));
  return snap.exists() ? (snap.data() as FirestoreSettingsDoc) : null;
}

export function subscribeStoreSettings(
  onData: (settings: FirestoreSettingsDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'settings', 'store'),
    (snap) => onData(snap.exists() ? (snap.data() as FirestoreSettingsDoc) : null),
    (err) => onError?.(err)
  );
}

export async function saveStoreSettings(settings: FirestoreSettingsDoc): Promise<void> {
  const firestore = requireDb();
  await setDoc(doc(firestore, 'settings', 'store'), removeUndefined(settings));
}

// ============ Categories ============

export function subscribeActiveCategories(
  onData: (items: FirestoreCategoryDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 100
): Unsubscribe {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'categories'),
    where('active', '==', true),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Omit<FirestoreCategoryDoc, 'id'>), id: d.id }))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllCategories(
  onData: (items: FirestoreCategoryDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 100
): Unsubscribe {
  const firestore = requireDb();
  const q = query(collection(firestore, 'categories'), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Omit<FirestoreCategoryDoc, 'id'>), id: d.id }))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function saveCategoryDoc(
  id: string,
  data: Omit<FirestoreCategoryDoc, 'id'>
): Promise<void> {
  const firestore = requireDb();
  await setDoc(doc(firestore, 'categories', id), removeUndefined(data));
}

// ============ Products ============

export function subscribeActiveProducts(
  onData: (items: FirestoreProductDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 300
): Unsubscribe {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'products'),
    where('active', '==', true),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<FirestoreProductDoc, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllProducts(
  onData: (items: FirestoreProductDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 300
): Unsubscribe {
  const firestore = requireDb();
  const q = query(collection(firestore, 'products'), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<FirestoreProductDoc, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function getProductById(id: string): Promise<FirestoreProductDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'products', id));
  return snap.exists()
    ? { ...(snap.data() as Omit<FirestoreProductDoc, 'id'>), id: snap.id }
    : null;
}

export async function getProductsByIds(ids: string[]): Promise<Record<string, FirestoreProductDoc | null>> {
  const unique = Array.from(new Set(ids)).filter(Boolean);
  const entries = await Promise.all(
    unique.map(async (id) => {
      try {
        const prod = await getProductById(id);
        return [id, prod] as const;
      } catch (err) {
        console.error(`Failed to read product ${id}:`, err);
        return [id, null] as const;
      }
    })
  );
  return Object.fromEntries(entries);
}

export function createProductId(): string {
  const firestore = requireDb();
  return doc(collection(firestore, 'products')).id;
}

export async function saveProductDoc(
  id: string,
  data: Omit<FirestoreProductDoc, 'id' | 'updatedAt'>
): Promise<void> {
  const firestore = requireDb();
  await setDoc(
    doc(firestore, 'products', id),
    removeUndefined({
      ...data,
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );
}

export async function deleteProductDoc(id: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'products', id));
}

export async function submitProductRating(params: {
  productId: string;
  uid: string;
  stars: number;
}): Promise<{ ratings: Record<string, number>; ratingAverage: number; ratingCount: number }> {
  const firestore = requireDb();
  const safeStars = Math.min(5, Math.max(1, Math.round(params.stars)));
  const productRef = doc(firestore, 'products', params.productId);

  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(productRef);
    if (!snap.exists()) {
      throw new Error('المنتج غير موجود');
    }

    const data = snap.data() as Partial<FirestoreProductDoc>;
    const currentRatings =
      data.ratings && typeof data.ratings === 'object' ? data.ratings : {};
    const nextRatings: Record<string, number> = {
      ...currentRatings,
      [params.uid]: safeStars,
    };

    const validValues = Object.values(nextRatings).filter(
      (v) => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 5
    );
    const ratingCount = validValues.length;
    const sum = validValues.reduce((acc, v) => acc + v, 0);
    const ratingAverage =
      ratingCount > 0 ? Math.round((sum / ratingCount) * 10) / 10 : safeStars;

    tx.update(productRef, {
      ratings: nextRatings,
      ratingAverage,
      ratingCount,
    });

    return { ratings: nextRatings, ratingAverage, ratingCount };
  });
}

// ============ Users ============

export async function getUserProfile(uid: string): Promise<FirestoreUserDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'users', uid));
  return snap.exists()
    ? { ...(snap.data() as Omit<FirestoreUserDoc, 'uid'>), uid: snap.id }
    : null;
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: FirestoreUserDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'users', uid),
    (snap) =>
      onData(
        snap.exists()
          ? { ...(snap.data() as Omit<FirestoreUserDoc, 'uid'>), uid: snap.id }
          : null
      ),
    (err) => onError?.(err)
  );
}

export async function ensureUserOnLogin(params: {
  uid: string;
  email: string;
  name: string;
  phone?: string;
}): Promise<void> {
  const firestore = requireDb();
  const userRef = doc(firestore, 'users', params.uid);
  const existing = await getDoc(userRef);

  if (!existing.exists()) {
    const safeName = (params.name || 'عميل').trim().slice(0, 80);
    const safeEmail = params.email.trim().toLowerCase();
    const safePhone = params.phone?.trim() ?? '';
    await setDoc(
      userRef,
      removeUndefined({
        name: safeName,
        phone: safePhone,
        email: safeEmail,
        addresses: [],
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      })
    );
  } else {
    await updateDoc(
      userRef,
      removeUndefined({
        lastLoginAt: serverTimestamp(),
      })
    );
  }
}

export async function updateUserProfile(
  uid: string,
  payload: { name: string; phone: string }
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(
    doc(firestore, 'users', uid),
    removeUndefined({
      name: payload.name.trim().slice(0, 80),
      phone: payload.phone.trim(),
    })
  );
}

export async function updateUserAddresses(
  uid: string,
  addresses: SavedAddress[]
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'users', uid), removeUndefined({ addresses }));
}

export async function searchUsersByEmailPrefix(
  emailPrefix: string,
  maxItems = 10
): Promise<FirestoreUserDoc[]> {
  const firestore = requireDb();
  const normalized = emailPrefix.trim().toLowerCase();
  if (normalized.length < 3) return [];

  const q = query(
    collection(firestore, 'users'),
    where('email', '>=', normalized),
    where('email', '<=', `${normalized}\uf8ff`),
    limit(maxItems)
  );

  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<FirestoreUserDoc, 'uid'>),
    uid: d.id,
  }));
}

// ============ Staff ============

export async function getStaffMember(uid: string): Promise<FirestoreStaffDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'staff', uid));
  return snap.exists()
    ? { ...(snap.data() as Omit<FirestoreStaffDoc, 'uid'>), uid: snap.id }
    : null;
}

export function subscribeStaffMember(
  uid: string,
  onData: (staff: FirestoreStaffDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'staff', uid),
    (snap) =>
      onData(
        snap.exists()
          ? { ...(snap.data() as Omit<FirestoreStaffDoc, 'uid'>), uid: snap.id }
          : null
      ),
    (err) => onError?.(err)
  );
}

export function subscribeAllStaff(
  onData: (items: FirestoreStaffDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 50
): Unsubscribe {
  const firestore = requireDb();
  const q = query(collection(firestore, 'staff'), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<FirestoreStaffDoc, 'uid'>),
        uid: d.id,
      }));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function saveStaffMember(params: {
  uid: string;
  name: string;
  email: string;
  role: 'admin' | 'staff';
  preset: string;
  permissions: PermissionsMap;
  active: boolean;
  createdBy: string;
}): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'staff', params.uid);
  const existing = await getDoc(ref);

  const cleanPermissions: PermissionsMap = {
    orders_view: Boolean(params.permissions.orders_view),
    orders_manage: Boolean(params.permissions.orders_manage),
    catalog_manage: Boolean(params.permissions.catalog_manage),
    reports_view: Boolean(params.permissions.reports_view),
    settings_manage: Boolean(params.permissions.settings_manage),
  };

  const payload = removeUndefined({
    name: params.name.trim(),
    email: params.email.trim().toLowerCase(),
    role: params.role,
    preset: params.preset,
    permissions: cleanPermissions,
    active: Boolean(params.active),
    createdAt: existing.exists()
      ? ((existing.data().createdAt as Timestamp | undefined) ?? serverTimestamp())
      : serverTimestamp(),
    createdBy: existing.exists()
      ? ((existing.data().createdBy as string | undefined) ?? params.createdBy)
      : params.createdBy,
    updatedAt: serverTimestamp(),
  });

  await setDoc(ref, payload);
}

export async function deleteStaffMember(uid: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'staff', uid));
}

// ============ Orders & Counter ============

export function subscribeUserOrders(
  uid: string,
  onData: (orders: FirestoreOrderDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 30
): Unsubscribe {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'orders'),
    where('ownerId', '==', uid),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Omit<FirestoreOrderDoc, 'id'>), id: d.id }))
        .sort((a, b) => b.orderNumber - a.orderNumber);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllOrders(
  onData: (orders: FirestoreOrderDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 100
): Unsubscribe {
  const firestore = requireDb();
  const q = query(collection(firestore, 'orders'), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Omit<FirestoreOrderDoc, 'id'>), id: d.id }))
        .sort((a, b) => b.orderNumber - a.orderNumber);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function getOrderById(id: string): Promise<FirestoreOrderDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'orders', id));
  return snap.exists()
    ? { ...(snap.data() as Omit<FirestoreOrderDoc, 'id'>), id: snap.id }
    : null;
}

export async function initializeOrdersCounter(): Promise<void> {
  const firestore = requireDb();
  const counterRef = doc(firestore, 'counters', 'orders');
  const existing = await getDoc(counterRef);
  if (!existing.exists()) {
    await setDoc(
      counterRef,
      removeUndefined({
        value: 1000,
        lastOrderId: '',
      })
    );
  }
}

export async function createOrderTransaction(params: {
  ownerId: string | null;
  source: 'web' | 'manual';
  customer: { name: string; phone: string };
  items: FirestoreOrderItem[];
  subtotal: number;
  shippingFee: number;
  shipping: FirestoreOrderDoc['shipping'];
  notes: string;
  actorLabel: string;
}): Promise<{ id: string; orderNumber: number }> {
  const firestore = requireDb();
  const counterRef = doc(firestore, 'counters', 'orders');
  const orderRef = doc(collection(firestore, 'orders'));

  const orderNumber = await runTransaction(firestore, async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const currentValue = counterSnap.exists()
      ? Number(counterSnap.data().value ?? 1000)
      : 1000;
    const nextNumber = currentValue + 1;

    tx.update(
      counterRef,
      removeUndefined({
        value: nextNumber,
        lastOrderId: orderRef.id,
      })
    );

    if (params.ownerId && params.source === 'web') {
      tx.update(
        doc(firestore, 'users', params.ownerId),
        removeUndefined({
          lastOrderAt: serverTimestamp(),
        })
      );
    }

    tx.set(
      orderRef,
      removeUndefined({
        orderNumber: nextNumber,
        ownerId: params.ownerId,
        source: params.source,
        customer: params.customer,
        items: params.items,
        subtotal: Math.round(params.subtotal),
        shippingFee: Math.round(params.shippingFee),
        total: Math.round(params.subtotal + params.shippingFee),
        shipping: params.shipping,
        notes: params.notes.slice(0, 300),
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        status: 'new',
        statusLog: [
          {
            status: 'new',
            at: new Date().toISOString(),
            by: params.actorLabel,
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    return nextNumber;
  });

  return { id: orderRef.id, orderNumber };
}

export async function updateOrderStatusDoc(params: {
  orderId: string;
  status: OrderStatus;
  paymentStatus?: 'unpaid' | 'paid';
  cancelReason?: string;
  statusLog: FirestoreOrderDoc['statusLog'];
}): Promise<void> {
  const firestore = requireDb();
  await updateDoc(
    doc(firestore, 'orders', params.orderId),
    removeUndefined({
      status: params.status,
      paymentStatus: params.paymentStatus,
      cancelReason: params.cancelReason,
      statusLog: params.statusLog,
      updatedAt: serverTimestamp(),
    })
  );
}

// ============ Assistant Chat Messages ============

export function subscribeAssistantMessages(
  uid: string,
  onData: (messages: AssistantMessage[]) => void,
  onError?: (err: Error) => void,
  maxItems = 50
): Unsubscribe {
  const firestore = requireDb();
  const path = `users/${uid}/assistantMessages`;
  const q = query(collection(firestore, path), orderBy('createdAt', 'asc'), limit(maxItems));

  return onSnapshot(
    q,
    (snap) => {
      const list: AssistantMessage[] = snap.docs.map((d) => {
        const data = d.data() as {
          role?: 'user' | 'model';
          text?: string;
          mode?: AssistantMode;
          webSources?: AssistantWebSource[];
          mapSources?: AssistantMapSource[];
          createdAt?: Timestamp | null;
        };
        return {
          id: d.id,
          role: data.role === 'model' ? 'model' : 'user',
          text: typeof data.text === 'string' ? data.text : '',
          mode: data.mode ?? 'general',
          webSources: Array.isArray(data.webSources) ? data.webSources : undefined,
          mapSources: Array.isArray(data.mapSources) ? data.mapSources : undefined,
          createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
        };
      });
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  );
}

export async function appendAssistantMessage(
  uid: string,
  payload: {
    role: 'user' | 'model';
    text: string;
    mode: AssistantMode;
    webSources?: AssistantWebSource[];
    mapSources?: AssistantMapSource[];
  }
): Promise<string> {
  const firestore = requireDb();
  const path = `users/${uid}/assistantMessages`;
  const ref = doc(collection(firestore, path));

  try {
    await setDoc(
      ref,
      removeUndefined({
        role: payload.role,
        text: payload.text.slice(0, 8000),
        mode: payload.mode,
        webSources: payload.webSources && payload.webSources.length > 0 ? payload.webSources : undefined,
        mapSources: payload.mapSources && payload.mapSources.length > 0 ? payload.mapSources : undefined,
        createdAt: serverTimestamp(),
      })
    );
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function clearAssistantMessages(uid: string): Promise<void> {
  const firestore = requireDb();
  const path = `users/${uid}/assistantMessages`;

  try {
    const snap = await getDocs(query(collection(firestore, path), limit(100)));
    if (snap.empty) return;
    const batch = writeBatch(firestore);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

