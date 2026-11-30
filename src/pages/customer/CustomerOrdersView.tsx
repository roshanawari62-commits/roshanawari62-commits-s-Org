import React, { useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  RotateCcw,
  Star,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useRestaurant } from '../../context/RestaurantContext';
import { cancelCustomerOrder, submitOrderFeedback } from '../../firebase/services';
import { Order, OrderStatus } from '../../types/restaurant';
import { formatFirestoreDateTime, formatINR } from '../../utils/formatters';
import { CustomerTab } from './CustomerLayout';

interface CustomerOrdersViewProps {
  onNavigate: (tab: CustomerTab) => void;
}

const ORDER_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'served', label: 'Served' },
  { key: 'completed', label: 'Completed' },
];

function getStepIndex(status: OrderStatus): number {
  const idx = ORDER_STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export const CustomerOrdersView: React.FC<CustomerOrdersViewProps> = ({ onNavigate }) => {
  const { myOrders, menuItems, tables, addToCart, pushToast } = useRestaurant();
  const [feedbackOrder, setFeedbackOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleReorder = (order: Order) => {
    let added = 0;
    order.items.forEach((oi) => {
      const found = menuItems.find((m) => m.id === oi.itemId);
      if (found && found.isAvailable) {
        addToCart(found, oi.quantity, oi.customization || '');
        added++;
      }
    });
    if (added > 0) {
      onNavigate('cart');
    } else {
      pushToast({
        title: 'Items unavailable',
        description: 'None of the items from that order are currently available.',
        variant: 'warning',
      });
    }
  };

  const handleCancel = async (order: Order) => {
    setBusyId(order.id);
    try {
      const tbl = tables.find((t) => t.number === order.tableNumber);
      await cancelCustomerOrder(order, tbl?.id);
      pushToast({ title: `${order.orderNumber} cancelled`, variant: 'info' });
    } catch (err) {
      pushToast({
        title: 'Cannot cancel order',
        description: err instanceof Error ? err.message : 'Order may already be accepted.',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackOrder) return;
    setBusyId(feedbackOrder.id);
    try {
      await submitOrderFeedback(feedbackOrder.id, rating, feedbackText);
      pushToast({ title: 'Thank you for your feedback!', variant: 'success' });
      setFeedbackOrder(null);
      setFeedbackText('');
    } catch (err) {
      pushToast({
        title: 'Could not submit rating',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-12 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-emerald-950">My Orders</h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Live status updates synchronized straight from the kitchen
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('menu')}
          className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
        >
          New Order
        </button>
      </div>

      {myOrders.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <UtensilsCrossed className="w-8 h-8 text-stone-400 mx-auto" />
          <p className="mt-3 text-base font-semibold text-stone-900">No orders placed yet</p>
          <p className="text-sm text-stone-500 mt-1">
            Browse the menu to place your first table order.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {myOrders.map((order) => {
            const currentIdx = getStepIndex(order.orderStatus);
            const isCancelled = order.orderStatus === 'cancelled';
            const canRate =
              (order.orderStatus === 'served' || order.orderStatus === 'completed') &&
              !order.rating;

            return (
              <article
                key={order.id}
                className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono-num font-bold text-stone-900 text-sm">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num font-semibold text-emerald-800">
                        Table {order.tableNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatFirestoreDateTime(order.createdAt)}</span>
                    </div>
                    <p className="text-xs text-stone-500 mt-1">
                      Payment: <span className="uppercase font-medium">{order.paymentMethod}</span> (
                      <span className="capitalize">{order.paymentStatus}</span>)
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-bold text-stone-900 font-mono-num">
                      {formatINR(order.total)}
                    </p>
                    <p
                      className={`text-xs font-semibold capitalize mt-0.5 ${
                        isCancelled
                          ? 'text-red-600'
                          : order.orderStatus === 'ready'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      Status: {order.orderStatus}
                    </p>
                  </div>
                </div>

                {/* Live 6-step Progress Timeline */}
                {isCancelled ? (
                  <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>This order was cancelled.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {ORDER_STEPS.map((st, idx) => {
                      const done = idx <= currentIdx;
                      const isCurrent = idx === currentIdx;
                      return (
                        <div
                          key={st.key}
                          className={`flex flex-col items-center text-center p-2 rounded-xl border text-xs transition-colors ${
                            isCurrent
                              ? 'bg-emerald-50 border-emerald-700 text-emerald-950 font-semibold'
                              : done
                              ? 'bg-stone-50 border-emerald-200 text-emerald-800'
                              : 'bg-white border-stone-100 text-stone-400'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 mb-1 text-emerald-700" />
                          ) : (
                            <ChefHat className="w-4 h-4 mb-1 text-stone-300" />
                          )}
                          <span className="leading-tight">{st.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Items List */}
                <div className="bg-stone-50 rounded-xl p-3.5 space-y-1.5 text-sm">
                  {order.items.map((it, i) => (
                    <div key={`${it.itemId}-${i}`} className="flex justify-between gap-2">
                      <span className="text-stone-800">
                        {it.name} × <span className="font-mono-num font-semibold">{it.quantity}</span>
                        {it.customization && (
                          <span className="text-xs text-stone-500 ml-1.5">({it.customization})</span>
                        )}
                      </span>
                      <span className="font-mono-num text-stone-700 shrink-0">
                        {formatINR(it.price * it.quantity)}
                      </span>
                    </div>
                  ))}
                  {order.specialInstructions && (
                    <p className="text-xs text-stone-500 pt-1 border-t border-stone-200/70">
                      Note: {order.specialInstructions}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {order.orderStatus === 'placed' && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => void handleCancel(order)}
                        className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                      >
                        Cancel Order
                      </button>
                    )}
                    {canRate && (
                      <button
                        type="button"
                        onClick={() => setFeedbackOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Rate Experience
                      </button>
                    )}
                    {order.rating && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        Rated {order.rating}/5
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleReorder(order)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reorder
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {feedbackOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitFeedback}
            className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold text-stone-900">
              Rate {feedbackOrder.orderNumber}
            </h3>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  className="p-1.5"
                >
                  <Star
                    className={`w-7 h-7 ${
                      num <= rating ? 'fill-amber-400 text-amber-500' : 'text-stone-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              maxLength={400}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Share how the food and service were..."
              className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackOrder(null)}
                className="px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === feedbackOrder.id}
                className="px-5 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
              >
                Submit Rating
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
