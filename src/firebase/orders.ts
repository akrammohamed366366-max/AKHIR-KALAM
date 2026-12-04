import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './config';
import { getProductsByIds, getStoreSettings } from './db';
import { getTimestampMillis } from '../lib/format';
import { removeUndefined } from '../lib/firestoreUtils';
import { FirestoreOrderDoc, FirestoreOrderItem, OrderStatus } from '../types';

export interface OrderErrorInfo {
  message: string;
  code: string;
}

export class OrderError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'OrderError';
    this.code = code;
  }
}

export interface PlaceOrderInput {
  uid: string;
  customerName: string;
  customerPhone: string;
  shippingZoneId: string;
  address: {
    street: string;
    building: string;
    floor: string;
    apartment: string;
    landmark?: string;
  };
  notes?: string;
  cartLines: Array<{
    productId: string;
    variantId: string;
    qty: number;
  }>;
}

export interface PlaceManualOrderInput {
  customerName: string;
  customerPhone: string;
  shippingZoneId: string;
  address: {
    street: string;
    building: string;
    floor: string;
    apartment: string;
    landmark?: string;
  };
  notes?: string;
  actorLabel: string;
  cartLines: Array<{
    productId: string;
    variantId: string;
    qty: number;
  }>;
}

export interface PlaceOrderResult {
  id: string;
  orderNumber: number;
}

export function mapOrderError(
  err: unknown,
  context?: {
    emailVerified?: boolean;
    rateLimited?: boolean;
    orderingClosed?: boolean;
    belowMinOrder?: boolean;
  }
): OrderErrorInfo {
  if (err instanceof OrderError) {
    return { message: err.message, code: err.code };
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : 'orders/unknown';

  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    if (context?.emailVerified === false) {
      return {
        message: 'يجب تفعيل البريد الإلكتروني أولًا قبل إتمام الطلب.',
        code,
      };
    }
    if (context?.rateLimited) {
      return {
        message: 'انتظر دقيقتين قبل إرسال طلب جديد.',
        code,
      };
    }
    if (context?.orderingClosed) {
      return {
        message: 'استقبال الطلبات متوقف حاليًا.',
        code,
      };
    }
    if (context?.belowMinOrder) {
      return {
        message: 'إجمالي الطلب أقل من الحد الأدنى المسموح.',
        code,
      };
    }
    return {
      message: 'تعذر تنفيذ العملية وفق قواعد الصلاحيات الحالية.',
      code,
    };
  }

  if (code === 'not-found' || code === 'firestore/not-found') {
    return {
      message: 'عداد الطلبات غير مهيأ بعد. يرجى التواصل مع إدارة المتجر.',
      code,
    };
  }

  if (code === 'unauthenticated' || code === 'firestore/unauthenticated') {
    return {
      message: 'انتهت جلسة الدخول. سجّل دخولك مرة أخرى للمتابعة.',
      code,
    };
  }

  if (code === 'resource-exhausted' || code === 'firestore/resource-exhausted') {
    return {
      message: 'المتجر عليه ضغط دلوقتي. جرّب بعد شوية.',
      code,
    };
  }

  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return {
      message: 'تعذر الاتصال بقاعدة البيانات. تأكد من الإنترنت وحاول مرة أخرى.',
      code,
    };
  }

  if (code === 'aborted' || code === 'firestore/aborted' || code === 'failed-precondition') {
    return {
      message: 'تعارض مؤقت أثناء تسجيل الطلب، حاول الإرسال مرة أخرى.',
      code,
    };
  }

  return {
    message: 'حدث خطأ أثناء تنفيذ الطلب، حاول مرة أخرى.',
    code,
  };
}

async function buildOrderItemsAndSubtotal(
  cartLines: Array<{ productId: string; variantId: string; qty: number }>
): Promise<{ items: FirestoreOrderItem[]; subtotal: number }> {
  if (cartLines.length === 0) {
    throw new OrderError('اختر منتجًا واحدًا على الأقل.', 'orders/empty-cart');
  }
  if (cartLines.length > 20) {
    throw new OrderError('الحد الأقصى للطلب الواحد هو 20 منتجًا.', 'orders/too-many-items');
  }

  const productsMap = await getProductsByIds(cartLines.map((l) => l.productId));

  const items: FirestoreOrderItem[] = cartLines.map((line) => {
    const product = productsMap[line.productId];
    if (!product || !product.active) {
      throw new OrderError('أحد المنتجات المختارة لم يعد متاحًا.', 'orders/product-unavailable');
    }
    const variant = product.variants.find((v) => v.id === line.variantId);
    if (!variant || variant.stock <= 0) {
      throw new OrderError(`المنتج "${product.name}" نفدت كميته.`, 'orders/out-of-stock');
    }
    const clampedQty = Math.min(20, Math.max(1, Math.floor(line.qty)));
    if (clampedQty > variant.stock) {
      throw new OrderError(
        `الكمية المطلوبة من "${product.name}" تتجاوز المتاح (${variant.stock}).`,
        'orders/insufficient-stock'
      );
    }
    const unitPrice = Math.round(variant.price);
    const lineTotal = Math.round(unitPrice * clampedQty);
    const variantLabel = [variant.size, variant.color].filter(Boolean).join(' — ') || 'قياسي';

    return {
      productId: product.id,
      name: product.name,
      variantId: variant.id,
      variantLabel,
      unitPrice,
      qty: clampedQty,
      lineTotal,
    };
  });

  const subtotal = Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0));
  if (subtotal <= 0) {
    throw new OrderError('قيمة الطلب غير صالحة.', 'orders/invalid-subtotal');
  }

  return { items, subtotal };
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  if (!db || !auth?.currentUser) {
    throw new OrderError('يرجى تسجيل الدخول أولًا لإتمام الطلب.', 'auth/unauthenticated');
  }

  const currentUser = auth.currentUser;
  const isGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com');
  const isEmailVerified = Boolean(currentUser.emailVerified || isGoogle);

  if (!isEmailVerified) {
    throw new OrderError('يجب تفعيل البريد الإلكتروني أولًا قبل إتمام الطلب.', 'auth/email-unverified');
  }

  const safeName = input.customerName.trim().slice(0, 80);
  const safePhone = input.customerPhone.trim();
  const safeStreet = input.address.street.trim();
  const safeBuilding = input.address.building.trim();
  const safeFloor = input.address.floor.trim();
  const safeApartment = input.address.apartment.trim();
  const safeLandmark = input.address.landmark?.trim() || undefined;
  const safeNotes = (input.notes ?? '').trim().slice(0, 300);

  if (!safeName) {
    throw new OrderError('الاسم مطلوب.', 'orders/invalid-name');
  }
  if (!/^01[0125][0-9]{8}$/.test(safePhone)) {
    throw new OrderError('رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01', 'orders/invalid-phone');
  }
  if (!safeStreet) {
    throw new OrderError('اسم الشارع مطلوب.', 'orders/invalid-address');
  }

  const [{ items, subtotal }, settingsDoc] = await Promise.all([
    buildOrderItemsAndSubtotal(input.cartLines),
    getStoreSettings(),
  ]);

  if (!settingsDoc) {
    throw new OrderError('إعدادات المتجر غير متاحة حاليًا.', 'orders/missing-settings');
  }
  if (settingsDoc.isOrderingOpen === false) {
    throw new OrderError(
      settingsDoc.closedMessage || 'الطلبات متوقفة حاليًا.',
      'orders/store-closed'
    );
  }
  if (settingsDoc.paymentMethods?.cod !== true) {
    throw new OrderError('الدفع عند الاستلام غير متاح حاليًا.', 'orders/payment-unavailable');
  }

  if (subtotal < Math.round(settingsDoc.minOrder ?? 0)) {
    throw new OrderError(
      `الحد الأدنى للطلب هو ${Math.round(settingsDoc.minOrder)} ج.م.`,
      'orders/below-min-order'
    );
  }

  const zone = settingsDoc.shippingZones?.[input.shippingZoneId];
  if (!zone || !zone.active) {
    throw new OrderError('منطقة الشحن المختارة غير متاحة حاليًا.', 'orders/invalid-zone');
  }

  const shippingFee = Math.round(zone.fee);
  const total = Math.round(subtotal + shippingFee);

  const counterRef = doc(db, 'counters', 'orders');
  const userRef = doc(db, 'users', input.uid);
  const orderRef = doc(collection(db, 'orders'));

  let rateLimitedHint = false;

  try {
    const orderNumber = await runTransaction(db, async (tx) => {
      const [counterSnap, userSnap] = await Promise.all([
        tx.get(counterRef),
        tx.get(userRef),
      ]);

      if (!counterSnap.exists()) {
        throw new OrderError(
          'عداد الطلبات غير مهيأ بعد. يرجى التواصل مع إدارة المتجر.',
          'orders/counter-missing'
        );
      }

      if (!userSnap.exists()) {
        throw new OrderError(
          'بيانات حسابك غير مكتملة. أعد تسجيل الدخول وحاول مجددًا.',
          'orders/user-missing'
        );
      }

      const lastOrderMs = getTimestampMillis(userSnap.data()?.lastOrderAt);
      if (lastOrderMs > 0 && Date.now() - lastOrderMs <= 125_000) {
        rateLimitedHint = true;
      }

      const currentCounter = Number(counterSnap.data().value ?? 1000);
      const nextNumber = Math.round(currentCounter + 1);

      tx.update(
        counterRef,
        removeUndefined({
          value: nextNumber,
          lastOrderId: orderRef.id,
        })
      );

      tx.update(
        userRef,
        removeUndefined({
          lastOrderAt: serverTimestamp(),
        })
      );

      const orderDocPayload = removeUndefined({
        orderNumber: nextNumber,
        ownerId: input.uid,
        source: 'web' as const,
        customer: {
          name: safeName,
          phone: safePhone,
        },
        items,
        subtotal,
        shippingFee,
        total,
        shipping: {
          zoneId: input.shippingZoneId,
          zoneName: zone.name,
          address: {
            street: safeStreet,
            building: safeBuilding,
            floor: safeFloor,
            apartment: safeApartment,
            landmark: safeLandmark,
          },
        },
        notes: safeNotes,
        paymentMethod: 'cod' as const,
        paymentStatus: 'unpaid' as const,
        status: 'new' as const,
        statusLog: [
          {
            status: 'new' as const,
            at: new Date().toISOString(),
            by: safeName,
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(orderRef, orderDocPayload);

      return nextNumber;
    });

    return { id: orderRef.id, orderNumber };
  } catch (err) {
    console.error('placeOrder transaction failed:', err);
    const mapped = mapOrderError(err, {
      emailVerified: isEmailVerified,
      rateLimited: rateLimitedHint,
      orderingClosed: false,
      belowMinOrder: subtotal < Math.round(settingsDoc.minOrder ?? 0),
    });
    throw new OrderError(mapped.message, mapped.code);
  }
}

export async function placeManualOrder(
  input: PlaceManualOrderInput
): Promise<PlaceOrderResult> {
  if (!db || !auth?.currentUser) {
    throw new OrderError('يرجى تسجيل الدخول أولًا.', 'auth/unauthenticated');
  }

  const safeName = input.customerName.trim().slice(0, 80);
  const safePhone = input.customerPhone.trim();
  const safeStreet = input.address.street.trim();
  const safeBuilding = input.address.building.trim();
  const safeFloor = input.address.floor.trim();
  const safeApartment = input.address.apartment.trim();
  const safeLandmark = input.address.landmark?.trim() || undefined;
  const safeNotes = (input.notes ?? '').trim().slice(0, 300);

  if (!safeName) {
    throw new OrderError('اسم العميل مطلوب.', 'orders/invalid-name');
  }
  if (!/^01[0125][0-9]{8}$/.test(safePhone)) {
    throw new OrderError('رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01', 'orders/invalid-phone');
  }
  if (!safeStreet) {
    throw new OrderError('العنوان مطلوب.', 'orders/invalid-address');
  }

  const [{ items, subtotal }, settingsDoc] = await Promise.all([
    buildOrderItemsAndSubtotal(input.cartLines),
    getStoreSettings(),
  ]);

  const zone = settingsDoc?.shippingZones?.[input.shippingZoneId];
  if (!zone) {
    throw new OrderError('اختر منطقة شحن صالحة.', 'orders/invalid-zone');
  }

  const shippingFee = Math.round(zone.fee);
  const total = Math.round(subtotal + shippingFee);

  const counterRef = doc(db, 'counters', 'orders');
  const orderRef = doc(collection(db, 'orders'));

  try {
    const orderNumber = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      if (!counterSnap.exists()) {
        throw new OrderError(
          'عداد الطلبات غير مهيأ بعد. افتح لوحة التحكم بحساب المدير الرئيسي أولًا.',
          'orders/counter-missing'
        );
      }

      const currentCounter = Number(counterSnap.data().value ?? 1000);
      const nextNumber = Math.round(currentCounter + 1);

      tx.update(
        counterRef,
        removeUndefined({
          value: nextNumber,
          lastOrderId: orderRef.id,
        })
      );

      const orderDocPayload = removeUndefined({
        orderNumber: nextNumber,
        ownerId: null,
        source: 'manual' as const,
        customer: {
          name: safeName,
          phone: safePhone,
        },
        items,
        subtotal,
        shippingFee,
        total,
        shipping: {
          zoneId: input.shippingZoneId,
          zoneName: zone.name,
          address: {
            street: safeStreet,
            building: safeBuilding,
            floor: safeFloor,
            apartment: safeApartment,
            landmark: safeLandmark,
          },
        },
        notes: safeNotes,
        paymentMethod: 'cod' as const,
        paymentStatus: 'unpaid' as const,
        status: 'new' as const,
        statusLog: [
          {
            status: 'new' as const,
            at: new Date().toISOString(),
            by: input.actorLabel || 'الإدارة',
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(orderRef, orderDocPayload);

      return nextNumber;
    });

    return { id: orderRef.id, orderNumber };
  } catch (err) {
    console.error('placeManualOrder transaction failed:', err);
    const mapped = mapOrderError(err);
    throw new OrderError(mapped.message, mapped.code);
  }
}

export function subscribeOrderById(
  orderId: string,
  onData: (order: FirestoreOrderDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  return onSnapshot(
    doc(db, 'orders', orderId),
    (snap) => {
      onData(
        snap.exists()
          ? { ...(snap.data() as Omit<FirestoreOrderDoc, 'id'>), id: snap.id }
          : null
      );
    },
    (err) => {
      console.error(`Failed to subscribe order ${orderId}:`, err);
      onError?.(err);
    }
  );
}

export function subscribeCustomerOrders(
  uid: string,
  onData: (orders: FirestoreOrderDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 30
): Unsubscribe {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  const q = query(
    collection(db, 'orders'),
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
    (err) => {
      console.error('Failed to subscribe customer orders:', err);
      onError?.(err);
    }
  );
}

export function subscribeAdminOrders(
  onData: (orders: FirestoreOrderDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 200
): Unsubscribe {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  const q = query(collection(db, 'orders'), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Omit<FirestoreOrderDoc, 'id'>), id: d.id }))
        .sort((a, b) => b.orderNumber - a.orderNumber);
      onData(list);
    },
    (err) => {
      console.error('Failed to subscribe admin orders:', err);
      onError?.(err);
    }
  );
}

export function subscribeNewOrders(
  onData: (orders: FirestoreOrderDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 200
): Unsubscribe {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  const q = query(
    collection(db, 'orders'),
    where('status', '==', 'new'),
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
    (err) => {
      console.error('Failed to subscribe new orders:', err);
      onError?.(err);
    }
  );
}

export function subscribeRecentOrders7Days(
  sinceDate: Date,
  onData: (orders: FirestoreOrderDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 500
): Unsubscribe {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  const q = query(
    collection(db, 'orders'),
    where('createdAt', '>=', Timestamp.fromDate(sinceDate)),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Omit<FirestoreOrderDoc, 'id'>), id: d.id }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(list);
    },
    (err) => {
      console.error('Failed to subscribe 7-day orders:', err);
      onError?.(err);
    }
  );
}

export async function getOrdersByCreatedAtRange(
  startDate: Date,
  endDate: Date,
  maxItems = 500
): Promise<FirestoreOrderDoc[]> {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  try {
    const q = query(
      collection(db, 'orders'),
      where('createdAt', '>=', Timestamp.fromDate(startDate)),
      where('createdAt', '<=', Timestamp.fromDate(endDate)),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<FirestoreOrderDoc, 'id'>), id: d.id }))
      .sort((a, b) => b.orderNumber - a.orderNumber);
  } catch (err) {
    console.error('getOrdersByCreatedAtRange failed:', err);
    const mapped = mapOrderError(err);
    throw new OrderError(mapped.message, mapped.code);
  }
}

export async function cancelCustomerOrder(params: {
  order: FirestoreOrderDoc;
  reason: string;
  actorLabel: string;
}): Promise<void> {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  if (params.order.status !== 'new') {
    throw new OrderError('لا يمكن إلغاء الطلب بعد بدء تأكيده.', 'orders/cannot-cancel');
  }

  const safeReason = params.reason.trim().slice(0, 300);
  if (!safeReason) {
    throw new OrderError('اكتب سبب الإلغاء.', 'orders/missing-cancel-reason');
  }

  try {
    await updateDoc(
      doc(db, 'orders', params.order.id),
      removeUndefined({
        status: 'cancelled',
        cancelReason: safeReason,
        statusLog: [
          ...(params.order.statusLog ?? []),
          {
            status: 'cancelled',
            at: new Date().toISOString(),
            by: params.actorLabel,
          },
        ],
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.error('cancelCustomerOrder failed:', err);
    const mapped = mapOrderError(err);
    throw new OrderError(mapped.message, mapped.code);
  }
}

export async function advanceAdminOrderStatus(params: {
  order: FirestoreOrderDoc;
  nextStatus: Exclude<OrderStatus, 'cancelled'>;
  actorLabel: string;
}): Promise<void> {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  try {
    await updateDoc(
      doc(db, 'orders', params.order.id),
      removeUndefined({
        status: params.nextStatus,
        statusLog: [
          ...(params.order.statusLog ?? []),
          {
            status: params.nextStatus,
            at: new Date().toISOString(),
            by: params.actorLabel,
          },
        ],
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.error('advanceAdminOrderStatus failed:', err);
    const mapped = mapOrderError(err);
    throw new OrderError(mapped.message, mapped.code);
  }
}

export async function toggleAdminOrderPayment(params: {
  order: FirestoreOrderDoc;
  nextPaymentStatus: 'paid' | 'unpaid';
}): Promise<void> {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  try {
    await updateDoc(
      doc(db, 'orders', params.order.id),
      removeUndefined({
        paymentStatus: params.nextPaymentStatus,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.error('toggleAdminOrderPayment failed:', err);
    const mapped = mapOrderError(err);
    throw new OrderError(mapped.message, mapped.code);
  }
}

export async function cancelAdminOrder(params: {
  order: FirestoreOrderDoc;
  reason: string;
  actorLabel: string;
}): Promise<void> {
  if (!db) {
    throw new OrderError('إعدادات Firebase ناقصة', 'firebase/not-configured');
  }
  const safeReason = params.reason.trim().slice(0, 300);
  if (!safeReason) {
    throw new OrderError('اكتب سبب الإلغاء.', 'orders/missing-cancel-reason');
  }
  try {
    await updateDoc(
      doc(db, 'orders', params.order.id),
      removeUndefined({
        status: 'cancelled',
        cancelReason: safeReason,
        statusLog: [
          ...(params.order.statusLog ?? []),
          {
            status: 'cancelled',
            at: new Date().toISOString(),
            by: params.actorLabel,
          },
        ],
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.error('cancelAdminOrder failed:', err);
    const mapped = mapOrderError(err);
    throw new OrderError(mapped.message, mapped.code);
  }
}
