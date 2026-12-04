import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpLeft,
  Clock,
  History,
  Package,
  ReceiptText,
  User,
  Users,
} from 'lucide-react';
import { db } from '../../firebase/config';
import { subscribeAllCategories, subscribeAllProducts, subscribeAllStaff } from '../../firebase/db';
import { subscribeAdminOrders } from '../../firebase/orders';
import { usePermissions } from '../../hooks/usePermissions';
import {
  ActivityBadgeTone,
  ActivityEventType,
  ActivityLogEntry,
  buildActivityLog,
} from '../../lib/activityLog';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import {
  FirestoreCategoryDoc,
  FirestoreOrderDoc,
  FirestoreProductDoc,
  FirestoreStaffDoc,
} from '../../types';
import { SearchBar } from '../../components/SearchBar';
import { Card, EmptyState, Skeleton } from '../../components/ui';

type FilterTab = 'all' | 'orders' | 'products' | 'staff';

const BADGE_CLASSES: Record<ActivityBadgeTone, string> = {
  primary: 'bg-status-new-bg text-status-new-text',
  gold: 'bg-status-confirmed-bg text-status-confirmed-text',
  olive: 'bg-status-delivered-bg text-status-delivered-text',
  danger: 'bg-status-cancelled-bg text-status-cancelled-text',
  neutral: 'bg-page text-text-muted border border-border',
};

function renderEventIcon(type: ActivityEventType) {
  switch (type) {
    case 'order_created':
    case 'order_status':
      return <ReceiptText className="w-4 h-4 text-primary" />;
    case 'product_update':
      return <Package className="w-4 h-4 text-gold" />;
    case 'staff_activity':
      return <Users className="w-4 h-4 text-olive" />;
  }
}

export const AdminActivityPage: React.FC = () => {
  const { can, isAdmin, isStaff } = usePermissions();

  const canViewOrders = can('orders_view');
  const canReadCatalog = can('catalog_manage') || isAdmin || isStaff;
  const canReadStaff = isAdmin;

  const [orders, setOrders] = useState<FirestoreOrderDoc[]>([]);
  const [products, setProducts] = useState<FirestoreProductDoc[]>([]);
  const [categories, setCategories] = useState<FirestoreCategoryDoc[]>([]);
  const [staffList, setStaffList] = useState<FirestoreStaffDoc[]>([]);

  const [loadingOrders, setLoadingOrders] = useState(canViewOrders);
  const [loadingCatalog, setLoadingCatalog] = useState(canReadCatalog);
  const [loadingStaff, setLoadingStaff] = useState(canReadStaff);
  const [error, setError] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (!db) {
      setLoadingOrders(false);
      setLoadingCatalog(false);
      setLoadingStaff(false);
      setError('إعدادات Firebase ناقصة');
      return;
    }

    const unsubs: Array<() => void> = [];

    if (canViewOrders) {
      setLoadingOrders(true);
      unsubs.push(
        subscribeAdminOrders(
          (list) => {
            setOrders(list);
            setLoadingOrders(false);
          },
          (err) => {
            const mapped = mapFirestoreError(err, 'تعذر قراءة سجل الطلبات.');
            setError((prev) => prev ?? mapped.message);
            setLoadingOrders(false);
          },
          200
        )
      );
    } else {
      setOrders([]);
      setLoadingOrders(false);
    }

    if (canReadCatalog) {
      setLoadingCatalog(true);
      let prodReady = false;
      let catReady = false;
      const done = () => {
        if (prodReady && catReady) setLoadingCatalog(false);
      };
      unsubs.push(
        subscribeAllProducts(
          (list) => {
            setProducts(list);
            prodReady = true;
            done();
          },
          (err) => {
            const mapped = mapFirestoreError(err, 'تعذر قراءة سجل المنتجات.');
            setError((prev) => prev ?? mapped.message);
            prodReady = true;
            done();
          },
          300
        )
      );
      unsubs.push(
        subscribeAllCategories(
          (list) => {
            setCategories(list);
            catReady = true;
            done();
          },
          () => {
            catReady = true;
            done();
          },
          100
        )
      );
    } else {
      setProducts([]);
      setCategories([]);
      setLoadingCatalog(false);
    }

    if (canReadStaff) {
      setLoadingStaff(true);
      unsubs.push(
        subscribeAllStaff(
          (list) => {
            setStaffList(list);
            setLoadingStaff(false);
          },
          (err) => {
            const mapped = mapFirestoreError(err, 'تعذر قراءة سجل الموظفين.');
            setError((prev) => prev ?? mapped.message);
            setLoadingStaff(false);
          },
          50
        )
      );
    } else {
      setStaffList([]);
      setLoadingStaff(false);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [canViewOrders, canReadCatalog, canReadStaff]);

  const loading = loadingOrders || loadingCatalog || loadingStaff;

  const allEntries = useMemo(
    () =>
      buildActivityLog({
        orders,
        products,
        categories,
        staffList,
        limitCount: 150,
      }),
    [orders, products, categories, staffList]
  );

  const counts = useMemo(() => {
    let ordersCount = 0;
    let productsCount = 0;
    let staffCount = 0;

    for (const item of allEntries) {
      if (item.type === 'order_created' || item.type === 'order_status') {
        ordersCount += 1;
      } else if (item.type === 'product_update') {
        productsCount += 1;
      } else if (item.type === 'staff_activity') {
        staffCount += 1;
      }
    }

    return {
      all: allEntries.length,
      orders: ordersCount,
      products: productsCount,
      staff: staffCount,
    };
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allEntries.filter((entry: ActivityLogEntry) => {
      if (
        filterTab === 'orders' &&
        entry.type !== 'order_created' &&
        entry.type !== 'order_status'
      ) {
        return false;
      }
      if (filterTab === 'products' && entry.type !== 'product_update') {
        return false;
      }
      if (filterTab === 'staff' && entry.type !== 'staff_activity') {
        return false;
      }
      if (q) {
        const haystack = `${entry.title} ${entry.details} ${entry.actor} ${entry.badgeLabel}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allEntries, filterTab, searchText]);

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error && allEntries.length === 0) {
    return <EmptyState title="تعذر تحميل سجل العمليات" description={error} />;
  }

  const tabs: Array<{ key: FilterTab; label: string; count: number; visible: boolean }> = [
    { key: 'all', label: 'الكل', count: counts.all, visible: true },
    { key: 'orders', label: 'الطلبات', count: counts.orders, visible: canViewOrders },
    { key: 'products', label: 'المنتجات', count: counts.products, visible: canReadCatalog },
    { key: 'staff', label: 'الموظفين', count: counts.staff, visible: canReadStaff },
  ];

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Info notice */}
      <div className="rounded-md border border-border bg-surface px-4 py-3 flex items-center gap-2.5 text-body-sm text-text-muted">
        <History className="w-4 h-4 text-primary shrink-0" />
        <span>
          سجل مبسط لآخر العمليات التي تمت في المتجر بناءً على الحقول المسجلة حالياً في مستندات الطلبات والمنتجات والموظفين.
        </span>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs
            .filter((t) => t.visible)
            .map((t) => {
              const active = filterTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilterTab(t.key)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-md border text-body-sm font-bold transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-text border-border hover:bg-page'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-sm text-[11px] leading-none ${
                      active ? 'bg-on-primary/20 text-on-primary' : 'bg-page text-text-muted'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
        </div>

        <div className="w-full md:w-72">
          <SearchBar
            value={searchText}
            onChange={setSearchText}
            placeholder="بحث بالعملية أو المستخدم..."
            ariaLabel="بحث في سجل العمليات"
            size="md"
          />
        </div>
      </div>

      {/* Log List */}
      {filteredEntries.length === 0 ? (
        <EmptyState
          title="لا توجد عمليات مطابقة"
          description={
            searchText.trim()
              ? 'جرب كلمة بحث أخرى أو مسح الفلتر.'
              : 'ستظهر هنا العمليات فور إنشاء الطلبات أو تعديل المنتجات.'
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <ul className="divide-y divide-border">
            {filteredEntries.map((entry) => (
              <li
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-page/60 transition-colors duration-150"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-page border border-border flex items-center justify-center shrink-0 mt-0.5">
                    {renderEventIcon(entry.type)}
                  </div>

                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-sm text-label-sm ${BADGE_CLASSES[entry.badgeTone]}`}
                      >
                        {entry.badgeLabel}
                      </span>
                      <span className="text-body-md font-bold text-text">{entry.title}</span>
                    </div>

                    {entry.details && (
                      <div className="text-body-sm text-text-muted truncate">{entry.details}</div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-text-muted pt-0.5">
                      <span className="inline-flex items-center gap-1 font-bold text-text">
                        <User className="w-3.5 h-3.5 text-primary" />
                        <span>بواسطة: {entry.actor}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{entry.relativeLabel}</span>
                        <span className="text-border">•</span>
                        <span>{entry.dateLabel}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  to={entry.linkTo}
                  className="inline-flex items-center gap-1 self-end sm:self-center shrink-0 text-body-sm font-bold text-primary hover:underline"
                >
                  <span>عرض القسم</span>
                  <ArrowUpLeft className="w-4 h-4" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};
