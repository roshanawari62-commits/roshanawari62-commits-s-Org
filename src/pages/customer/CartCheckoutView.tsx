import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useRestaurant } from '../../context/RestaurantContext';
import { createOrderInFirestore } from '../../firebase/services';
import { PaymentMethod } from '../../types/restaurant';
import { buildUpiLink, formatINR } from '../../utils/formatters';
import { CustomerTab } from './CustomerLayout';

interface CartCheckoutViewProps {
  onNavigate: (tab: CustomerTab) => void;
}

export const CartCheckoutView: React.FC<CartCheckoutViewProps> = ({ onNavigate }) => {
  const {
    guestId,
    guestContact,
    setGuestContact,
    registerGuestOrder,
    settings,
    tables,
    tableNumber,
    setTableNumber,
    cart,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartSubtotal,
    coupons,
    appliedCoupon,
    setAppliedCoupon,
    pushToast,
  } = useRestaurant();

  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [couponInput, setCouponInput] = useState('');
  const [customerName, setCustomerName] = useState(guestContact.name || '');
  const [customerPhone, setCustomerPhone] = useState(guestContact.phone || '');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiPaidConfirmed, setUpiPaidConfirmed] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placedResult, setPlacedResult] = useState<{
    orderNumber: string;
    tableNumber: string;
    total: number;
    paymentStatus: string;
  } | null>(null);

  const taxAmount = useMemo(
    () => (cartSubtotal * (settings.taxPercent || 0)) / 100,
    [cartSubtotal, settings.taxPercent]
  );
  const serviceChargeAmount = useMemo(
    () => (cartSubtotal * (settings.serviceChargePercent || 0)) / 100,
    [cartSubtotal, settings.serviceChargePercent]
  );

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (cartSubtotal < appliedCoupon.minOrderAmount) return 0;
    if (appliedCoupon.discountType === 'percent') {
      return Math.min(cartSubtotal, (cartSubtotal * appliedCoupon.discountValue) / 100);
    }
    return Math.min(cartSubtotal, appliedCoupon.discountValue);
  }, [appliedCoupon, cartSubtotal]);

  const grandTotal = Math.max(0, cartSubtotal + taxAmount + serviceChargeAmount - discountAmount);
  const belowMinimum = cartSubtotal < (settings.minOrderAmount || 0);
  const orderingAllowed = settings.isOpen && settings.orderingEnabled;

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const match = coupons.find((c) => c.code.toUpperCase() === code && c.isActive);
    if (!match) {
      pushToast({ title: 'Invalid coupon code', description: `Code "${code}" is not active.`, variant: 'warning' });
      return;
    }
    if (cartSubtotal < match.minOrderAmount) {
      pushToast({
        title: 'Minimum order not met',
        description: `Add ${formatINR(match.minOrderAmount - cartSubtotal)} more to use ${match.code}.`,
        variant: 'warning',
      });
      return;
    }
    setAppliedCoupon(match);
    pushToast({ title: `Coupon ${match.code} applied`, variant: 'success' });
  };

  const handleCopyUpi = async () => {
    if (!settings.upiId) return;
    try {
      await navigator.clipboard.writeText(settings.upiId);
      pushToast({ title: 'UPI ID copied', description: settings.upiId, variant: 'success' });
    } catch {
      // ignore
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || belowMinimum || !orderingAllowed) return;

    const cleanName = customerName.trim();
    if (!cleanName) {
      pushToast({
        title: 'Please enter your name',
        description: 'Enter your name and confirm your table number before ordering.',
        variant: 'warning',
      });
      return;
    }

    setSubmitting(true);

    try {
      setGuestContact({ name: cleanName, phone: customerPhone.trim() });

      const matchedTable = tables.find(
        (t) => t.number.toUpperCase() === tableNumber.toUpperCase()
      );
      const isOnline = paymentMethod === 'upi' || paymentMethod === 'online';
      const paymentStatus =
        isOnline && (upiPaidConfirmed || transactionId.trim().length > 0)
          ? 'paid'
          : paymentMethod === 'cash' || paymentMethod === 'counter'
          ? 'cash'
          : 'pending';

      const result = await createOrderInFirestore({
        tableNumber,
        customerId: guestId,
        customerName: cleanName,
        customerPhone: customerPhone.trim(),
        items: cart.map((c) => ({
          itemId: c.menuItem.id,
          name: c.menuItem.name,
          localName: c.menuItem.localName || '',
          price: c.menuItem.price,
          quantity: c.quantity,
          isVeg: c.menuItem.isVeg,
          customization: c.customization || '',
        })),
        subtotal: cartSubtotal,
        tax: taxAmount,
        serviceCharge: serviceChargeAmount,
        discount: discountAmount,
        couponCode: appliedCoupon?.code || '',
        total: grandTotal,
        paymentMethod,
        paymentStatus,
        transactionId: transactionId.trim(),
        specialInstructions: specialInstructions.trim(),
        estimatedTime: settings.estimatedPrepTime || '15-25 minutes',
        tableDocId: matchedTable?.id,
      });

      registerGuestOrder(result.id);
      setPlacedResult({
        orderNumber: result.orderNumber,
        tableNumber,
        total: grandTotal,
        paymentStatus,
      });
      clearCart();
      setStep('success');
      pushToast({
        title: `Order ${result.orderNumber} Placed`,
        description: `Sent to ${settings.restaurantName} for ${tableNumber}`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not place order',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'success' && placedResult) {
    return (
      <div className="max-w-xl mx-auto px-4 pt-10 pb-12">
        <div className="bg-white border border-stone-200 rounded-3xl p-8 text-center shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-emerald-950">Order Successfully Placed</h1>
          <p className="mt-2 text-sm text-stone-600">
            Your order has been received by {settings.restaurantName} and is awaiting confirmation.
          </p>

          <div className="mt-6 bg-stone-50 border border-stone-200 rounded-2xl p-5 grid grid-cols-2 gap-4 text-left text-sm">
            <div>
              <p className="text-xs text-stone-500">Order ID</p>
              <p className="font-bold text-stone-900 font-mono-num mt-0.5">
                {placedResult.orderNumber}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Table</p>
              <p className="font-bold text-emerald-900 font-mono-num mt-0.5">
                {placedResult.tableNumber}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Amount</p>
              <p className="font-bold text-stone-900 font-mono-num mt-0.5">
                {formatINR(placedResult.total)}{' '}
                <span className="text-xs font-normal capitalize text-emerald-700">
                  ({placedResult.paymentStatus})
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Estimated Prep Time</p>
              <p className="font-semibold text-stone-800 mt-0.5">
                {settings.estimatedPrepTime || '15-25 minutes'}
              </p>
            </div>
          </div>

          <div className="mt-7 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="flex-1 py-3 px-5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors"
            >
              Track Live Order Status
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('cart');
                onNavigate('menu');
              }}
              className="flex-1 py-3 px-5 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors"
            >
              Order More Items
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 pt-12 pb-16">
        <div className="bg-white border border-stone-200 rounded-3xl p-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-stone-100 text-stone-500 flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-emerald-950">Your cart is empty</h1>
          <p className="mt-1.5 text-sm text-stone-500">
            Explore our fresh vegetarian dishes and add items for {tableNumber}.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="mt-6 px-6 py-3 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-xl transition-colors"
          >
            Browse Digital Menu
          </button>
        </div>
      </div>
    );
  }

  const upiLink = buildUpiLink({
    upiId: settings.upiId || 'sarvagya.hotel@okaxis',
    upiName: settings.upiName || 'Sarvagya Hotel',
    amount: grandTotal,
    orderNote: `${settings.restaurantName} Table ${tableNumber}`,
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-12">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-emerald-950">
            {step === 'cart' ? 'Your Table Cart' : 'Confirm Details & Pay'}
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            {settings.restaurantName} · Table {tableNumber}
          </p>
        </div>
        <button
          type="button"
          onClick={() => (step === 'checkout' ? setStep('cart') : onNavigate('menu'))}
          className="text-sm font-semibold text-emerald-800 hover:text-emerald-950"
        >
          {step === 'checkout' ? '← Back to Cart' : 'Continue Ordering'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Items or Checkout Form */}
        <div className="lg:col-span-7 space-y-4">
          {step === 'cart' ? (
            <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
              {cart.map((c) => (
                <div key={c.cartKey} className="p-4 sm:p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center justify-center w-3.5 h-3.5 border rounded-[2px] shrink-0 ${
                          c.menuItem.isVeg ? 'border-emerald-700' : 'border-red-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            c.menuItem.isVeg ? 'bg-emerald-700' : 'bg-red-700'
                          }`}
                        />
                      </span>
                      <h3 className="text-sm sm:text-base font-semibold text-stone-900 truncate">
                        {c.menuItem.name}
                      </h3>
                    </div>
                    {c.customization && (
                      <p className="text-xs text-emerald-800 mt-1">{c.customization}</p>
                    )}
                    <p className="text-xs text-stone-500 mt-1 font-mono-num">
                      {formatINR(c.menuItem.price)} × {c.quantity} ={' '}
                      <span className="font-semibold text-stone-900">
                        {formatINR(c.menuItem.price * c.quantity)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center border border-stone-200 rounded-lg bg-stone-50 h-9">
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.cartKey, c.quantity - 1)}
                        className="w-8 h-full flex items-center justify-center text-stone-700 hover:text-emerald-900"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-semibold font-mono-num">
                        {c.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.cartKey, c.quantity + 1)}
                        className="w-8 h-full flex items-center justify-center text-stone-700 hover:text-emerald-900"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(c.cartKey)}
                      aria-label="Remove item"
                      className="p-2 text-stone-400 hover:text-red-600 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form
              id="checkout-form"
              onSubmit={handleSubmitOrder}
              className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-5"
            >
              {/* Table & Customer Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Your Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setGuestContact({ name: e.target.value, phone: customerPhone });
                    }}
                    placeholder="Enter your full name"
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Select Table Number <span className="text-red-600">*</span>
                  </label>
                  {settings.allowTableChange ? (
                    <select
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold font-mono-num bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    >
                      {tables.map((t) => (
                        <option key={t.id} value={t.number}>
                          {t.number} ({t.label})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold font-mono-num bg-stone-100 border border-stone-200 rounded-xl text-stone-800">
                      <span>{tableNumber}</span>
                      <Lock className="w-3.5 h-3.5 text-stone-500" />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Mobile Number (Optional)
                  </label>
                  <input
                    type="tel"
                    maxLength={15}
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      setGuestContact({ name: customerName, phone: e.target.value });
                    }}
                    placeholder="e.g. 9876543210"
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Restaurant
                  </label>
                  <div className="px-3.5 py-2.5 text-sm font-semibold bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950">
                    {settings.restaurantName}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Special Cooking Instructions / Order Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={350}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="e.g., Less spicy, serve starters first..."
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>

              {/* Payment Method */}
              <div>
                <p className="text-xs font-semibold text-stone-700 mb-2">Select Payment Method</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      ['upi', 'PhonePe / UPI QR', CreditCard],
                      ['online', 'Online Pay', CreditCard],
                      ['cash', 'Cash', Wallet],
                      ['counter', 'Pay at Counter', Wallet],
                    ] as Array<[PaymentMethod, string, typeof Wallet]>
                  ).map(([val, label, Icon]) => {
                    const selected = paymentMethod === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPaymentMethod(val)}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-xl border transition-colors ${
                          selected
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PhonePe / UPI QR Payment Interface */}
              {(paymentMethod === 'upi' || paymentMethod === 'online') && (
                <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
                  <div className="bg-white p-3 rounded-xl border border-stone-200 shrink-0">
                    {settings.qrImageUrl ? (
                      <img
                        src={settings.qrImageUrl}
                        alt="PhonePe / UPI QR Code"
                        referrerPolicy="no-referrer"
                        className="w-40 h-40 object-contain"
                      />
                    ) : (
                      <QRCodeSVG value={upiLink} size={152} level="M" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2.5 text-sm">
                    <p className="font-semibold text-stone-900">
                      Scan &amp; Pay {formatINR(grandTotal)} via PhonePe / UPI
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="px-2.5 py-1 bg-white border border-stone-200 rounded-md text-xs font-mono-num text-stone-800 truncate">
                        {settings.upiId || 'sarvagya.hotel@okaxis'}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-stone-200 rounded-md hover:bg-stone-100"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    </div>
                    {settings.paymentInstructions && (
                      <p className="text-xs text-stone-600">{settings.paymentInstructions}</p>
                    )}

                    <label className="flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer text-xs font-semibold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={upiPaidConfirmed}
                        onChange={(e) => setUpiPaidConfirmed(e.target.checked)}
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <span>I have completed PhonePe / UPI payment</span>
                    </label>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        UPI Transaction / UTR Reference (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder="e.g. 432198765432"
                        className="w-full px-3 py-2 text-xs bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700 font-mono-num"
                      />
                    </div>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Right column: Bill Summary */}
        <aside className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold text-emerald-950">Bill Summary</h2>

          {/* Coupon Box */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Promo code (e.g. SARVAGYA10)"
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono-num uppercase border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                Apply
              </button>
            </div>
            {coupons.length > 0 && !appliedCoupon && (
              <div className="flex flex-wrap gap-1.5 text-[11px] text-stone-500">
                <span>Offers:</span>
                {coupons.map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    onClick={() => setCouponInput(cp.code)}
                    className="underline hover:text-emerald-800 font-mono-num"
                  >
                    {cp.code}
                  </button>
                ))}
              </div>
            )}
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg">
                <span>Applied: {appliedCoupon.code}</span>
                <button
                  type="button"
                  onClick={() => setAppliedCoupon(null)}
                  className="underline font-medium"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2.5 text-sm border-t border-stone-100 pt-4">
            <div className="flex justify-between text-stone-600">
              <span>Item Subtotal</span>
              <span className="font-mono-num font-medium text-stone-900">
                {formatINR(cartSubtotal)}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>GST ({settings.taxPercent || 0}%)</span>
              <span className="font-mono-num">{formatINR(taxAmount)}</span>
            </div>
            {(settings.serviceChargePercent || 0) > 0 && (
              <div className="flex justify-between text-stone-600">
                <span>Service Charge ({settings.serviceChargePercent}%)</span>
                <span className="font-mono-num">{formatINR(serviceChargeAmount)}</span>
              </div>
            )}
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Coupon Discount</span>
                <span className="font-mono-num">−{formatINR(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-stone-900 border-t border-stone-200 pt-3">
              <span>Grand Total</span>
              <span className="font-mono-num text-lg">{formatINR(grandTotal)}</span>
            </div>
          </div>

          {belowMinimum && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              Minimum order amount is {formatINR(settings.minOrderAmount)}. Please add{' '}
              {formatINR(settings.minOrderAmount - cartSubtotal)} more.
            </p>
          )}

          {step === 'cart' ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={belowMinimum || !orderingAllowed}
                onClick={() => setStep('checkout')}
                className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 rounded-xl transition-colors"
              >
                {orderingAllowed ? 'Proceed to Place Order' : 'Ordering Currently Paused'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('menu')}
                className="w-full py-2.5 px-4 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors"
              >
                Continue Ordering
              </button>
            </div>
          ) : (
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || belowMinimum || !orderingAllowed}
              className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:bg-stone-300 rounded-xl transition-colors"
            >
              {submitting
                ? 'Placing Order...'
                : `Confirm & Place Order (${formatINR(grandTotal)})`}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
};
