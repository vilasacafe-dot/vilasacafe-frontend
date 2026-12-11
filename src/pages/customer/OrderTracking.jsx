import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, Wallet, MapPin, Phone, StickyNote, AlertTriangle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useOrderRealtime } from '../../hooks/useOrderRealtime.js';
import OrderTimeline from '../../components/OrderTimeline.jsx';
import OrderStatusBadge from '../../components/OrderStatusBadge.jsx';
import CafeEmpty from '../../components/CafeEmpty.jsx';
import Button from '../../components/ui/Button.jsx';
import Spinner from '../../components/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatINR, formatDateTime } from '../../lib/format.js';

export default function OrderTracking() {
  const { id } = useParams();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .getOrder(id)
      .then((res) => mounted && setOrder(res.order))
      .catch((e) => mounted && setError(e))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, [id]);

  // Realtime: merge status/payment changes without a full refetch.
  const onUpdate = useCallback((row) => {
    setOrder((prev) => (prev ? { ...prev, ...row } : prev));
  }, []);
  useOrderRealtime(id, onUpdate);

  async function handleCancel() {
    if (cancelling) return;
    setCancelling(true);
    try {
      await api.cancelOrder(order.id);
      setOrder((prev) => (prev ? { ...prev, order_status: 'CANCELLED' } : prev));
      setShowCancelConfirm(false);
      toast.success('Your order has been cancelled.');
    } catch (err) {
      toast.error(err.message);
      setShowCancelConfirm(false);
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-7 w-7 text-terracotta-500" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <CafeEmpty
        title="Order not found"
        message="We couldn't find this order. It may belong to another account."
        action={
          <Button to="/orders" size="lg">
            Back to your orders
          </Button>
        }
      />
    );
  }

  const canCancel = order.order_status === 'PLACED';

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/orders"
        className="inline-flex items-center gap-1 text-sm font-semibold text-stone transition-colors hover:text-espresso-700"
      >
        <ChevronLeft size={16} />
        All orders
      </Link>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <p className="c-eyebrow">Order</p>
          <h1 className="mt-0.5 font-serif text-3xl text-espresso-700">{order.order_number}</h1>
          <p className="mt-1 text-sm text-stone">Placed {formatDateTime(order.created_at)}</p>
        </div>
        <OrderStatusBadge status={order.order_status} large />
      </div>

      <section className="c-surface mt-6 p-5">
        <h2 className="c-eyebrow mb-5">Tracking</h2>
        <OrderTimeline status={order.order_status} />
      </section>

      {/* ── Cancel Order ───────────────────────────────────────────────── */}
      {canCancel && (
        <section className="c-surface mt-4 p-5">
          {showCancelConfirm ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                  <AlertTriangle size={16} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-espresso-700">Cancel this order?</p>
                  <p className="mt-1 text-sm text-stone">
                    This cannot be undone. You can only cancel before the restaurant
                    accepts your order.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={handleCancel}
                      disabled={cancelling}
                      className="c-btn inline-flex h-9 items-center rounded-full border border-red-300 bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {cancelling ? (
                        <>
                          <Spinner className="mr-2 h-4 w-4 text-white" />
                          Cancelling…
                        </>
                      ) : (
                        'Yes, cancel order'
                      )}
                    </button>
                    <button
                      onClick={() => setShowCancelConfirm(false)}
                      disabled={cancelling}
                      className="c-btn-ghost h-9 rounded-full px-4 text-sm font-semibold disabled:opacity-50"
                    >
                      Keep order
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className="text-sm text-stone">
                Order not right?{' '}
                <span className="font-medium text-espresso-700">
                  You can cancel before the restaurant accepts it.
                </span>
              </p>
              <button
                onClick={() => setShowCancelConfirm(true)}
                className="ml-4 shrink-0 text-sm font-semibold text-stone underline-offset-2 hover:text-red-600 hover:underline transition-colors"
              >
                Cancel order
              </button>
            </div>
          )}
        </section>
      )}

      <section className="c-surface mt-4 p-5">
        <h2 className="c-eyebrow mb-3">Items</h2>
        <ul className="divide-y divide-sand">
          {(order.order_items || []).map((it) => (
            <li key={it.id} className="flex justify-between gap-2 py-2.5 text-sm">
              <span className="text-espresso-600">
                {it.product_name} <span className="text-stone">× {it.quantity}</span>
              </span>
              <span className="font-semibold tabular-nums text-espresso-700">
                {formatINR(it.subtotal)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-2 border-t border-sand pt-3 text-sm">
          <div className="flex justify-between text-stone">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatINR(order.subtotal, true)}</span>
          </div>
          {Number(order.discount) > 0 && (
            <div className="flex justify-between text-sage-700">
              <span>Discount {order.coupon_code ? `(${order.coupon_code})` : ''}</span>
              <span className="tabular-nums">− {formatINR(order.discount, true)}</span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-sand pt-2.5 text-base">
            <span className="font-bold text-espresso-700">Total</span>
            <span className="font-bold tabular-nums text-terracotta-600">
              {formatINR(order.total, true)}
            </span>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-sage-50 px-3 py-2.5 text-sm text-sage-800">
          <Wallet size={16} />
          <span className="font-semibold">Cash on Delivery</span>
        </div>
      </section>

      <section className="c-surface mt-4 p-5 text-sm">
        <h2 className="c-eyebrow mb-3">
          {order.college === 'RESTAURANT PICKUP' || order.college === 'TAKEAWAY'
            ? 'Pickup details'
            : 'Delivery to'}
        </h2>
        <div className="space-y-2">
          <p className="font-semibold text-espresso-700">{order.customer_name}</p>
          <p className="flex items-center gap-2 text-stone">
            <Phone size={14} className="text-terracotta-500" />
            +91 {order.phone}
          </p>
          <p className="flex items-center gap-2 text-stone">
            <MapPin size={14} className="text-terracotta-500" />
            {order.college === 'RESTAURANT PICKUP' || order.college === 'TAKEAWAY'
              ? 'Pickup at restaurant'
              : order.college}
          </p>
          {order.notes && (
            <p className="flex items-start gap-2 text-stone">
              <StickyNote size={14} className="mt-0.5 text-terracotta-500" />
              {order.notes}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
