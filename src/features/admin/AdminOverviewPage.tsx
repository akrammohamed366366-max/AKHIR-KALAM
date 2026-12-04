import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAdminAlerts } from '../../app/AdminLayout';
import { db } from '../../firebase/config';
import { subscribeRecentOrders7Days } from '../../firebase/orders';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import {
  formatFirestoreDate,
  formatPrice,
  getTimestampMillis,
  toWesternDigits,
} from '../../lib/format';
import { getLowStockVariants } from '../../lib/lowStock';
import { FirestoreOrderDoc, OrderStatus } from '../../types';
import { Card, EmptyState, Skeleton, StatusBadge, getStatusLabel } from '../../components/ui';

const ORDER_STATUS_CHART_META: Array<{ status: OrderStatus; colorVar: string }> = [
  { status: 'new', colorVar: 'var(--color-status-new-text)' },
  { status: 'confirmed', colorVar: 'var(--color-status-confirmed-text)' },
  { status: 'packed', colorVar: 'var(--color-status-packed-bg)' },
  { status: 'shipped', colorVar: 'var(--color-status-shipped-text)' },
  { status: 'delivered', colorVar: 'var(--color-status-delivered-text)' },
  { status: 'cancelled', colorVar: 'var(--color-status-cancelled-text)' },
];

function getStartOfDaysAgo(daysAgo: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatArabicWeekday(date: Date): string {
  const formatted = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    weekday: 'short',
  }).format(date);
  return toWesternDigits(formatted);
}

export const AdminOverviewPage: React.FC = () => {
  const { products, settings } = useStore();
  const { can } = usePermissions();
  const { newOrdersCount } = useAdminAlerts();

  const [orders7Days, setOrders7Days] = useState<FirestoreOrderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!db) {
      setLoading(false);
      setError('إعدادات Firebase ناقصة');
      setErrorCode('firebase/not-configured');
      return;
    }

    const sinceDate = getStartOfDaysAgo(6);
    const unsub = subscribeRecentOrders7Days(
      sinceDate,
      (list) => {
        setOrders7Days(list);
        setError(null);
        setErrorCode(null);
        setLoading(false);
      },
      (err) => {
        console.error('Failed to load 7-day overview orders:', err);
        const mapped = mapFirestoreError(err, 'تعذر تحميل بيانات التقارير والمبيعات.');
        setError(mapped.message);
        setErrorCode(mapped.code);
        setLoading(false);
      },
      500
    );

    return () => unsub();
  }, []);

  const lowStockCount = useMemo(
    () => getLowStockVariants(products, settings.lowStockThreshold ?? 3).length,
    [products, settings.lowStockThreshold]
  );

  const metrics = useMemo(() => {
    const validOrders = orders7Days.filter((o) => o.status !== 'cancelled');
    const todayKey = getLocalDateKey(Date.now());

    let todaySales = 0;
    let totalSales7Days = 0;

    const dailyBuckets: Array<{ key: string; day: string; amount: number; count: number }> = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = getStartOfDaysAgo(offset);
      dailyBuckets.push({
        key: getLocalDateKey(d.getTime()),
        day: formatArabicWeekday(d),
        amount: 0,
        count: 0,
      });
    }
    const bucketIndexByKey = Object.fromEntries(dailyBuckets.map((b, i) => [b.key, i]));

    const statusCounts: Record<OrderStatus, number> = {
      new: 0,
      confirmed: 0,
      packed: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
    };

    for (const order of orders7Days) {
      if (order.status in statusCounts) {
        statusCounts[order.status] += 1;
      }
    }

    const soldStats: Record<string, { productId: string; name: string; sold: number; revenue: number }> =
      {};

    for (const order of validOrders) {
      const orderTotal = Number(order.total ?? 0);
      totalSales7Days += orderTotal;

      const createdMs = getTimestampMillis(order.createdAt);
      if (createdMs > 0) {
        const key = getLocalDateKey(createdMs);
        if (key === todayKey) {
          todaySales += orderTotal;
        }
        const bucketIdx = bucketIndexByKey[key];
        if (bucketIdx !== undefined) {
          dailyBuckets[bucketIdx].amount += orderTotal;
          dailyBuckets[bucketIdx].count += 1;
        }
      }

      for (const item of order.items ?? []) {
        const existing = soldStats[item.productId];
        if (existing) {
          existing.sold += Number(item.qty ?? 0);
          existing.revenue += Number(item.lineTotal ?? 0);
        } else {
          soldStats[item.productId] = {
            productId: item.productId,
            name: item.name,
            sold: Number(item.qty ?? 0),
            revenue: Number(item.lineTotal ?? 0),
          };
        }
      }
    }

    const orderCount = validOrders.length;
    const avgOrderValue = orderCount > 0 ? Math.round(totalSales7Days / orderCount) : 0;

    const topProducts = Object.values(soldStats)
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5)
      .map((entry) => {
        const product = products.find((p) => p.id === entry.productId);
        const stock = product
          ? product.variants.reduce((sum, v) => sum + Number(v.stock ?? 0), 0)
          : null;
        return { ...entry, stock };
      });

    const statusChartData = ORDER_STATUS_CHART_META.map((item) => ({
      status: item.status,
      label: getStatusLabel(item.status),
      count: statusCounts[item.status],
      colorVar: item.colorVar,
    }));

    return {
      todaySales,
      totalSales7Days,
      orderCount,
      avgOrderValue,
      chartData: dailyBuckets.map(({ day, amount }) => ({ day, amount })),
      statusChartData,
      topProducts,
    };
  }, [orders7Days, products]);

  const recentOrders = useMemo(() => orders7Days.slice(0, 8), [orders7Days]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i}>
              <Skeleton className="h-4 w-24 mb-2" />
              <Skeleton className="h-8 w-28" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <Card>
            <Skeleton className="h-[220px] w-full" />
          </Card>
          <Card>
            <Skeleton className="h-[220px] w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <EmptyState title="خطأ في تحميل التقارير" description={error} />
        {errorCode && (
          <p className="text-center text-body-sm text-text-muted" dir="ltr">
            {errorCode}
          </p>
        )}
      </div>
    );
  }

  const effectiveNewOrdersCount = can('orders_view')
    ? newOrdersCount
    : orders7Days.filter((o) => o.status === 'new').length;

  return (
    <div className="flex flex-col gap-6">
      {/* New Orders Top Banner */}
      {effectiveNewOrdersCount > 0 && (
        <div className="w-full rounded-md border border-status-cancelled-text/35 bg-status-cancelled-bg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-status-cancelled-text">
            <Bell className="w-5 h-5 shrink-0" />
            <span className="text-label-md font-bold">
              عندك {effectiveNewOrdersCount} طلب جديد بيستنى
            </span>
          </div>
          <Link
            to="/admin/orders"
            className="inline-flex items-center justify-center min-h-10 px-4 rounded-md bg-primary text-on-primary text-label-sm font-bold hover:bg-primary-hover transition-colors duration-150"
          >
            عرض الطلبات
          </Link>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <div className="text-body-sm text-text-muted">مبيعات اليوم</div>
          <div className="text-headline-lg text-primary mt-1">
            {formatPrice(metrics.todaySales)}
          </div>
        </Card>
        <Card>
          <div className="text-body-sm text-text-muted">مبيعات آخر 7 أيام</div>
          <div className="text-headline-lg text-text mt-1">
            {formatPrice(metrics.totalSales7Days)}
          </div>
        </Card>
        <Card>
          <div className="text-body-sm text-text-muted">عدد الطلبات</div>
          <div className="text-headline-lg text-text mt-1">{metrics.orderCount}</div>
        </Card>
        <Card>
          <div className="text-body-sm text-text-muted">متوسط قيمة الطلب</div>
          <div className="text-headline-lg text-olive mt-1">
            {formatPrice(metrics.avgOrderValue)}
          </div>
        </Card>
        <Link
          to="/admin/catalog"
          className={`col-span-2 lg:col-span-1 block bg-surface border border-border rounded-md p-4 transition-colors duration-150 hover:bg-page ${
            lowStockCount > 0 ? 'border-l-4 border-l-gold' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-body-sm text-text-muted">
            <span>مخزون منخفض</span>
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                lowStockCount > 0 ? 'text-status-confirmed-text' : 'text-text-muted'
              }`}
            />
          </div>
          <div
            className={`text-headline-lg mt-1 ${
              lowStockCount > 0 ? 'text-status-confirmed-text' : 'text-text'
            }`}
          >
            {lowStockCount}
          </div>
          <div className="text-body-sm text-text-muted mt-0.5">متغير يحتاج تجديد</div>
        </Link>
      </div>

      {/* Charts Dashboard Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Weekly Sales Chart */}
        <Card className="flex flex-col gap-4">
          <h2 className="text-title-md text-text">مبيعات آخر 7 أيام (ج.م)</h2>
          <div className="w-full h-[220px]" dir="ltr">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={metrics.chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-border)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-page)' }}
                  formatter={(value) => [`${formatPrice(Number(value ?? 0))}`, 'المبيعات']}
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="amount" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Order Status Breakdown Chart */}
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-title-md text-text">حالة الطلبات الأخيرة (7 أيام)</h2>
            <span className="text-body-sm text-text-muted">إجمالي: {orders7Days.length}</span>
          </div>
          <div className="w-full h-[220px]" dir="ltr">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={metrics.statusChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--color-border)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-page)' }}
                  formatter={(value) => [String(value ?? 0), 'عدد الطلبات']}
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {metrics.statusChartData.map((entry) => (
                    <Cell key={entry.status} fill={entry.colorVar} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-title-md text-text">أكثر المنتجات مبيعًا</h2>
            <Link to="/admin/catalog" className="text-body-sm font-bold text-primary hover:underline">
              المنتجات
            </Link>
          </div>
          {metrics.topProducts.length === 0 ? (
            <p className="text-body-sm text-text-muted py-4">
              لا توجد مبيعات مسجلة خلال آخر 7 أيام.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse min-w-[420px]">
                <thead>
                  <tr className="border-b border-border text-label-sm text-text-muted">
                    <th className="py-2 px-2">المنتج</th>
                    <th className="py-2 px-2">الكمية المباعة</th>
                    <th className="py-2 px-2">المبيعات</th>
                    <th className="py-2 px-2">المخزون</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.topProducts.map((item) => (
                    <tr
                      key={item.productId}
                      className="border-b border-border last:border-none text-body-md"
                    >
                      <td className="py-2.5 px-2 font-bold text-text">{item.name}</td>
                      <td className="py-2.5 px-2 text-text-muted">{item.sold}</td>
                      <td className="py-2.5 px-2 text-primary font-bold">
                        {formatPrice(item.revenue)}
                      </td>
                      <td className="py-2.5 px-2 text-text-muted">
                        {item.stock !== null ? item.stock : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-title-md text-text">الطلبات الأخيرة</h2>
            <Link to="/admin/orders" className="text-body-sm font-bold text-primary hover:underline">
              كل الطلبات
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-body-sm text-text-muted py-4">
              لا توجد طلبات خلال آخر 7 أيام.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse min-w-[480px]">
                <thead>
                  <tr className="border-b border-border text-label-sm text-text-muted">
                    <th className="py-2 px-2">رقم الطلب</th>
                    <th className="py-2 px-2">العميل</th>
                    <th className="py-2 px-2">التاريخ</th>
                    <th className="py-2 px-2">الإجمالي</th>
                    <th className="py-2 px-2">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="border-b border-border last:border-none text-body-md">
                      <td className="py-2.5 px-2 font-bold">#{order.orderNumber}</td>
                      <td className="py-2.5 px-2">{order.customer?.name}</td>
                      <td className="py-2.5 px-2 text-text-muted text-body-sm">
                        {formatFirestoreDate(order.createdAt)}
                      </td>
                      <td className="py-2.5 px-2 text-primary font-bold">
                        {formatPrice(order.total)}
                      </td>
                      <td className="py-2.5 px-2">
                        <StatusBadge status={order.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
