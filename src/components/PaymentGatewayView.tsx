import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ShieldCheck,
  Tag,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { calculatePromoDiscount, formatUserFacingError } from '../lib/businessLogic.ts';
import { createBookingDoc, updateBookingAdmin } from '../lib/firestoreService.ts';
import type { Booking } from '../lib/types.ts';
import { InlineSpinner } from './BrandEmblems.tsx';
import { PaymentLogo, type PaymentBrandId } from './PaymentLogos.tsx';

interface PaymentGatewayViewProps {
  /** Either an already-created Booking or a draft Booking ready to persist on payment submit */
  booking?: Booking;
  draftBooking?: Omit<Booking, 'id' | 'createdAt' | 'updatedAt'>;
  onCancel: () => void;
  onRequireAuth: () => void;
  onDone: (finalBooking: Booking) => void;
}

export const PAYMENT_METHODS: ReadonlyArray<{
  id: string;
  brandId: PaymentBrandId;
  label: string;
  sub: string;
}> = [
  { id: 'card', brandId: 'card', label: 'Credit / Debit Card', sub: 'VISA, Mastercard, AMEX' },
  { id: 'bkash', brandId: 'bkash', label: 'bKash', sub: 'Instant MFS Wallet' },
  { id: 'nagad', brandId: 'nagad', label: 'Nagad', sub: 'Instant MFS Wallet' },
  { id: 'upay', brandId: 'upay', label: 'upay', sub: 'UCB Mobile Banking' },
  { id: 'rocket', brandId: 'rocket', label: 'Rocket', sub: 'DBBL Mobile Banking' },
  { id: 'tap', brandId: 'tap', label: 'Tap', sub: 'Trust Axiata Pay' },
  { id: 'npsb', brandId: 'npsb', label: 'Bank Transfer (NPSB/RTGS)', sub: 'BRAC Bank · Eastern Bank' },
  { id: 'netbanking', brandId: 'netbanking', label: 'Net Banking', sub: 'BRAC Astha, EBL Skybanking' },
  { id: 'emi', brandId: 'emi', label: 'EMI on Credit Card', sub: 'SSLCommerz 0% EMI up to 36m' },
];

const CORPORATE_BANKS: ReadonlyArray<{
  brandId: PaymentBrandId;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  routingNumber: string;
  swiftCode: string;
}> = [
  {
    brandId: 'brac',
    bankName: 'BRAC Bank PLC',
    accountName: 'Maliha Travels International',
    accountNumber: '1501203948120001',
    branch: 'Banani Branch, Dhaka',
    routingNumber: '060260434',
    swiftCode: 'BRAKBDDH',
  },
  {
    brandId: 'ebl',
    bankName: 'Eastern Bank PLC',
    accountName: 'Maliha Travels International',
    accountNumber: '1041070441298',
    branch: 'Gulshan Branch, Dhaka',
    routingNumber: '095261724',
    swiftCode: 'EBLDBDDH',
  },
];

function getMethodBrandId(methodId: string): PaymentBrandId {
  return PAYMENT_METHODS.find((m) => m.id === methodId)?.brandId ?? 'card';
}

export function PaymentGatewayView({
  booking,
  draftBooking,
  onCancel,
  onRequireAuth,
  onDone,
}: PaymentGatewayViewProps) {
  const { firebaseUser, isManager, isStaffOrAdmin, formatPrice, settings, promotions } = useAuth();
  const target = booking ?? draftBooking;

  const availableMethods = useMemo(() => {
    const enabled = settings.enabledPaymentMethods;
    if (!enabled || enabled.length === 0) return PAYMENT_METHODS;
    const filtered = PAYMENT_METHODS.filter((m) => enabled.includes(m.id));
    return filtered.length > 0 ? filtered : PAYMENT_METHODS;
  }, [settings.enabledPaymentMethods]);

  const [selectedMethod, setSelectedMethod] = useState<string>('bkash');
  useEffect(() => {
    if (!availableMethods.some((m) => m.id === selectedMethod)) {
      setSelectedMethod(availableMethods[0]?.id || 'bkash');
    }
  }, [availableMethods, selectedMethod]);
  const [secondsLeft, setSecondsLeft] = useState(19 * 60 + 55);
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardHolder, setCardHolder] = useState(target?.customerName || '');
  const [walletPhone, setWalletPhone] = useState('+880 17');
  const [bankTrxRef, setBankTrxRef] = useState('');
  const [selectedBankCode, setSelectedBankCode] = useState<'brac' | 'ebl'>('brac');
  const [copiedAccount, setCopiedAccount] = useState('');
  const [emiMonths, setEmiMonths] = useState('6');

  // Optional promo code override when paying a draft booking
  const [promoInput, setPromoInput] = useState(target?.promoCode || '');
  const [appliedPromoCode, setAppliedPromoCode] = useState(target?.promoCode || '');
  const [promoStatus, setPromoStatus] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusScreen, setStatusScreen] = useState<'none' | 'submitted' | 'cancelled'>('none');
  const [savedBooking, setSavedBooking] = useState<Booking | null>(booking ?? null);

  useEffect(() => {
    setCardHolder(target?.customerName || '');
    setPromoInput(target?.promoCode || '');
    setAppliedPromoCode(target?.promoCode || '');
    setError('');
  }, [target?.bookingRef, target?.customerName, target?.promoCode]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const preDiscountTotal = useMemo(() => {
    if (!target) return 0;
    return Number((target.baseAmount + target.markupAmount + target.taxAmount).toFixed(2));
  }, [target]);

  const appliedPromo = useMemo(() => {
    if (!appliedPromoCode) return null;
    return (
      promotions.find(
        (p) => p.active && p.code.toUpperCase() === appliedPromoCode.trim().toUpperCase(),
      ) ?? null
    );
  }, [promotions, appliedPromoCode]);

  const computedDiscount = useMemo(() => {
    if (!target) return 0;
    if (booking) return booking.discountAmount ?? 0;
    if (appliedPromo) {
      return calculatePromoDiscount(appliedPromo, preDiscountTotal);
    }
    return target.discountAmount ?? 0;
  }, [target, booking, appliedPromo, preDiscountTotal]);

  const computedPayable = useMemo(() => {
    if (!target) return 0;
    if (booking) return booking.totalAmount;
    if (appliedPromo) {
      return Number(Math.max(0, preDiscountTotal - computedDiscount).toFixed(2));
    }
    return target.totalAmount;
  }, [target, booking, appliedPromo, preDiscountTotal, computedDiscount]);

  if (!target) {
    return null;
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const handleCopyAccount = (value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedAccount(value);
    setTimeout(() => setCopiedAccount(''), 1800);
  };

  const handleApplyPromo = () => {
    if (!draftBooking) return;
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromoCode('');
      setPromoStatus('');
      return;
    }
    const found = promotions.find((p) => p.active && p.code.toUpperCase() === code);
    if (!found) {
      setPromoStatus('Code not recognized or inactive.');
      return;
    }
    const discount = calculatePromoDiscount(found, preDiscountTotal);
    if (discount <= 0) {
      setPromoStatus(`Minimum order of $${found.minSpend ?? 0} required for ${found.code}.`);
      return;
    }
    setAppliedPromoCode(found.code);
    setPromoStatus(`${found.secret ? 'VIP code' : 'Promo'} ${found.code} applied!`);
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Please verify your email address from your Profile before completing payment.');
      return;
    }

    if (selectedMethod === 'card' || selectedMethod === 'emi') {
      if (cardHolder.trim().length < 2) {
        setError('Please enter the cardholder name.');
        return;
      }
      if (cardNumber.replace(/\D/g, '').length < 12) {
        setError('Please enter a valid 12-19 digit card number.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Please enter card expiry in MM/YY format.');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setError('Please enter a valid 3 or 4 digit CVV/CVC.');
        return;
      }
    } else if (selectedMethod === 'npsb' || selectedMethod === 'netbanking') {
      if (bankTrxRef.trim().length < 3) {
        setError('Please enter your bank transfer slip or transaction reference ID.');
        return;
      }
    } else if (walletPhone.replace(/\D/g, '').length < 8) {
      setError('Please enter a valid registered mobile wallet number.');
      return;
    }

    const methodObj = PAYMENT_METHODS.find((m) => m.id === selectedMethod);
    const selectedBank = CORPORATE_BANKS.find((b) => b.brandId === selectedBankCode);
    const methodLabel =
      selectedMethod === 'emi'
        ? `Credit Card EMI (${emiMonths} Months)`
        : selectedMethod === 'npsb' || selectedMethod === 'netbanking'
          ? `${methodObj?.label} (${selectedBank?.bankName || 'Bank'})`
          : methodObj?.label || selectedMethod;
    const paymentNote =
      selectedMethod === 'npsb' || selectedMethod === 'netbanking'
        ? `${selectedBank?.bankName} Ref: ${bankTrxRef || 'PENDING-SLIP'}`
        : selectedMethod === 'card' || selectedMethod === 'emi'
          ? `Card ending ${cardNumber.slice(-4) || 'XXXX'}`
          : `Wallet ${walletPhone}`;

    setSubmitting(true);
    try {
      let persisted: Booking;
      if (booking) {
        if (isStaffOrAdmin) {
          await updateBookingAdmin(booking.id, {
            status: 'confirmed',
            paymentStatus: 'paid',
            notes: `${booking.notes || ''} | ${methodLabel}: ${paymentNote}`.trim(),
          });
        }
        persisted = {
          ...booking,
          paymentMethod: methodLabel,
          status: isStaffOrAdmin ? 'confirmed' : booking.status,
          paymentStatus: isStaffOrAdmin ? 'paid' : booking.paymentStatus,
        };
      } else if (draftBooking) {
        const payload: Omit<Booking, 'id' | 'createdAt' | 'updatedAt'> = {
          ...draftBooking,
          userId: firebaseUser.uid,
          promoCode: appliedPromo?.code || draftBooking.promoCode || '',
          discountAmount: computedDiscount,
          totalAmount: computedPayable,
          paymentMethod: methodLabel,
          notes: `${draftBooking.notes || ''} | ${methodLabel} (${paymentNote})`.trim(),
          status: isManager ? 'confirmed' : 'pending',
          paymentStatus: isManager ? 'paid' : 'unpaid',
        };
        const id = await createBookingDoc(payload);
        persisted = {
          ...payload,
          id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      } else {
        return;
      }

      setSavedBooking(persisted);
      setStatusScreen('submitted');
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to process payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (statusScreen === 'cancelled') {
    return (
      <div className="bg-[#F5F7FA] min-h-screen py-16 px-4 flex items-center justify-center">
        <div className="mti-modal-enter max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-lg">
          <XCircle className="h-12 w-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-extrabold text-[#00026E] mt-3">Payment Cancelled</h2>
          <p className="text-xs text-slate-600 mt-2">
            Your payment session for reference <strong className="font-mono">{target.bookingRef}</strong> was cancelled. No charges were finalized.
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="mt-6 w-full rounded-xl bg-[#00026E] py-3 text-xs font-extrabold text-white cursor-pointer"
          >
            Return to Booking
          </button>
        </div>
      </div>
    );
  }

  if (statusScreen === 'submitted' && savedBooking) {
    const receiptBrandId: PaymentBrandId =
      selectedMethod === 'npsb' || selectedMethod === 'netbanking'
        ? selectedBankCode
        : getMethodBrandId(selectedMethod);

    return (
      <div className="bg-[#F5F7FA] min-h-screen py-16 px-4 flex items-center justify-center">
        <div className="mti-modal-enter max-w-lg w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-lg space-y-4">
          <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
          <h2 className="text-2xl font-extrabold text-[#00026E]">
            {savedBooking.paymentStatus === 'paid' ? 'Booking Confirmed!' : 'Booking & Payment Submitted!'}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Reference <strong className="font-mono text-[#00026E]">{savedBooking.bookingRef}</strong> has been saved to your {settings.brandShortName || 'MTI'} account via{' '}
            <strong>{savedBooking.paymentMethod || 'Online Payment'}</strong>.
            {savedBooking.paymentStatus !== 'paid' && ' Your Reservation PNR, Airline PNR, and downloadable PDF E-Ticket will unlock once our ticketing desk completes issuance.'}
          </p>

          <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 text-left text-xs space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <span className="font-bold text-[#00026E]">Electronic Payment Receipt</span>
              <PaymentLogo id={receiptBrandId} size="sm" />
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Service</span>
              <strong className="text-[#00026E] text-right">{savedBooking.title}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Traveler</span>
              <strong className="text-slate-800">{savedBooking.customerName}</strong>
            </div>
            {savedBooking.checkInDate && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Schedule</span>
                <strong className="text-slate-800">
                  {savedBooking.checkInDate}
                  {savedBooking.checkOutDate ? ` → ${savedBooking.checkOutDate}` : ''}
                </strong>
              </div>
            )}
            {(savedBooking.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between gap-2 text-emerald-700 font-bold">
                <span>Promo Savings ({savedBooking.promoCode})</span>
                <span className="tabular-nums">-{formatPrice(savedBooking.discountAmount ?? 0, savedBooking.currency)}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 text-sm font-extrabold text-[#00026E]">
              <span>Total Amount</span>
              <span className="tabular-nums">{formatPrice(savedBooking.totalAmount, savedBooking.currency)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDone(savedBooking)}
            className="w-full rounded-xl bg-[#FCCD03] hover:bg-[#eec100] py-3 text-sm font-extrabold text-[#00026E] cursor-pointer"
          >
            View My Bookings &amp; E-Ticket
          </button>
        </div>
      </div>
    );
  }

  const activeMethodObj = PAYMENT_METHODS.find((m) => m.id === selectedMethod);
  const isBankTransferMethod = selectedMethod === 'npsb' || selectedMethod === 'netbanking';

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-8">
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl font-extrabold text-[#00026E]">{settings.brandShortName || 'MTI'} Secure Payment Gateway</h1>
            <p className="text-xs text-slate-500 font-mono">Invoice Ref: {target.bookingRef}</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg bg-amber-100 text-amber-900 px-3.5 py-2 text-xs font-extrabold tabular-nums">
            <Clock className="h-4 w-4" /> Time Remaining: {mm}:{ss}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Payment Methods List with Official Brand Logos */}
          <div className="lg:col-span-4 space-y-2">
            {availableMethods.map((m) => {
              const active = selectedMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMethod(m.id)}
                  className={`w-full rounded-xl border p-3 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#00026E] text-white border-[#00026E] shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-[#00026E]/40'
                  }`}
                >
                  <PaymentLogo id={m.brandId} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{m.label}</p>
                    <p className={`text-[11px] truncate ${active ? 'text-blue-200' : 'text-slate-500'}`}>{m.sub}</p>
                  </div>
                </button>
              );
            })}
            {settings.paymentGatewayNote && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-[11px] text-[#00026E] leading-relaxed">
                {settings.paymentGatewayNote}
              </div>
            )}
          </div>

          {/* Selected Method Form */}
          <form onSubmit={handlePaySubmit} className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#00026E]">{activeMethodObj?.label}</h2>
                <p className="text-[11px] text-slate-500">{activeMethodObj?.sub}</p>
              </div>
              <PaymentLogo id={activeMethodObj?.brandId ?? 'card'} size="md" />
            </div>

            {error && <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{error}</div>}

            {(selectedMethod === 'card' || selectedMethod === 'emi') && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Accepted:</span>
                  <PaymentLogo id="visa" size="sm" />
                  <PaymentLogo id="mastercard" size="sm" />
                  <PaymentLogo id="amex" size="sm" />
                  <PaymentLogo id="nexus" size="sm" />
                </div>
                {selectedMethod === 'emi' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">0% EMI Tenure</label>
                    <select
                      value={emiMonths}
                      onChange={(e) => setEmiMonths(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="3">3 Months (0% EMI)</option>
                      <option value="6">6 Months (0% EMI)</option>
                      <option value="12">12 Months (0% EMI)</option>
                      <option value="24">24 Months (Bank EMI)</option>
                      <option value="36">36 Months (Long Tenure)</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Cardholder Name</label>
                  <input
                    type="text"
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Name as on card"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Card Number</label>
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4532 •••• •••• 1290"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry (MM/YY)</label>
                    <input
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="09/29"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">CVV / CVC</label>
                    <input
                      type="password"
                      required
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="•••"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {isBankTransferMethod && (
              <div className="space-y-3 text-xs">
                <p className="text-slate-600">
                  Select a beneficiary corporate bank account below, complete your transfer, and submit your transaction reference.
                </p>

                <div className="space-y-2.5">
                  {CORPORATE_BANKS.map((bank) => {
                    const isSelected = selectedBankCode === bank.brandId;
                    return (
                      <div
                        key={bank.brandId}
                        onClick={() => setSelectedBankCode(bank.brandId as 'brac' | 'ebl')}
                        className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-[#00026E] bg-blue-50/60'
                            : 'border-slate-200 bg-[#F5F7FA] hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2.5">
                            <PaymentLogo id={bank.brandId} size="sm" />
                            <div>
                              <p className="font-extrabold text-[#00026E] text-xs">{bank.bankName}</p>
                              <p className="text-[11px] text-slate-500">{bank.branch}</p>
                            </div>
                          </div>
                          <input
                            type="radio"
                            name="bankChoice"
                            checked={isSelected}
                            onChange={() => setSelectedBankCode(bank.brandId as 'brac' | 'ebl')}
                            className="accent-[#00026E]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] bg-white rounded-lg border border-slate-200 p-2.5">
                          <div>
                            <span className="text-slate-400 block">Account Title</span>
                            <strong className="text-slate-800">{bank.accountName}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">SWIFT / Routing</span>
                            <strong className="font-mono text-slate-800">{bank.swiftCode} · {bank.routingNumber}</strong>
                          </div>
                          <div className="col-span-2 pt-1 mt-1 border-t border-slate-100 flex items-center justify-between">
                            <div>
                              <span className="text-slate-400 mr-1.5">A/C No:</span>
                              <strong className="font-mono text-xs text-[#00026E]">{bank.accountNumber}</strong>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyAccount(bank.accountNumber);
                              }}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 hover:bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-[#00026E] cursor-pointer"
                            >
                              {copiedAccount === bank.accountNumber ? (
                                <><Check className="h-3 w-3 text-emerald-600" /> Copied</>
                              ) : (
                                <><Copy className="h-3 w-3" /> Copy</>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {settings.bankAccountInfo && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600 whitespace-pre-line font-mono">
                    {settings.bankAccountInfo}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {selectedMethod === 'npsb' ? 'NPSB / RTGS Transfer Reference' : 'Net Banking Transaction ID'}
                  </label>
                  <input
                    type="text"
                    required
                    value={bankTrxRef}
                    onChange={(e) => setBankTrxRef(e.target.value)}
                    placeholder="Enter bank slip, UTR, or transaction ID"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            {selectedMethod !== 'card' && selectedMethod !== 'emi' && !isBankTransferMethod && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">MFS Partner:</span>
                  <PaymentLogo id={getMethodBrandId(selectedMethod)} size="sm" />
                  <span className="text-[11px] text-slate-600">Instant Merchant Checkout</span>
                </div>
                <p className="text-xs text-slate-600">
                  Enter your registered {activeMethodObj?.label} mobile number to authorize checkout.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Wallet Account Number</label>
                  <input
                    type="text"
                    required
                    value={walletPhone}
                    onChange={(e) => setWalletPhone(e.target.value)}
                    placeholder="+880 1XXX XXXXXX"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => setStatusScreen('cancelled')}
                className="rounded-xl border border-slate-300 px-4 py-3 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="mti-cta-sheen flex-1 rounded-xl bg-[#FCCD03] hover:bg-[#eec100] py-3 text-sm font-extrabold text-[#00026E] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? <InlineSpinner size="sm" tone="navy" /> : <ShieldCheck className="h-4 w-4" />}
                <span>{submitting ? 'Authorizing Payment...' : `Pay ${formatPrice(computedPayable, target.currency)}`}</span>
              </button>
            </div>
          </form>

          {/* Right Summary Card + Optional Secret/Public Promo Box */}
          <aside className="lg:col-span-3">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[#00026E] border-b border-slate-100 pb-2">
                Order Summary
              </h3>
              <div>
                <p className="text-xs font-bold text-slate-800">{target.title}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{target.subtitle}</p>
                {target.checkInDate && (
                  <p className="text-[11px] text-slate-500 mt-1">Date: {target.checkInDate}</p>
                )}
              </div>

              {draftBooking && (
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-2">
                  <label className="text-[11px] font-bold text-[#00026E] flex items-center gap-1">
                    <Tag className="h-3 w-3" /> Promo / VIP Code
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Enter code"
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="rounded-lg bg-[#00026E] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {promoStatus && (
                    <p className={`text-[11px] font-semibold ${appliedPromo ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {promoStatus}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Base</span>
                  <span className="tabular-nums font-semibold">{formatPrice(target.baseAmount, target.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Fees &amp; Taxes</span>
                  <span className="tabular-nums font-semibold">{formatPrice(target.markupAmount + target.taxAmount, target.currency)}</span>
                </div>
                {computedDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Promo {(appliedPromo?.code || target.promoCode) ? `(${appliedPromo?.code || target.promoCode})` : ''}</span>
                    <span className="tabular-nums">-{formatPrice(computedDiscount, target.currency)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 flex justify-between font-extrabold text-[#00026E] text-sm">
                  <span>Payable</span>
                  <span className="tabular-nums">{formatPrice(computedPayable, target.currency)}</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
