import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  MailCheck,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { calculatePromoDiscount, formatUserFacingError, isCustomerTicketReady } from '../lib/businessLogic.ts';
import {
  createBookingDoc,
  submitBookingPaymentCustomer,
  updateBookingAdmin,
} from '../lib/firestoreService.ts';
import type { Booking } from '../lib/types.ts';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { AnimatedSelectField, FieldDatePicker } from './AnimatedFormControls.tsx';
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
  badge: string;
}> = [
  { id: 'card', brandId: 'card', label: 'Credit / Debit Card', sub: 'VISA, Mastercard, AMEX, Nexus & Any Card', badge: 'Instant' },
  { id: 'bkash', brandId: 'bkash', label: 'bKash', sub: 'Instant MFS Wallet', badge: 'Popular' },
  { id: 'nagad', brandId: 'nagad', label: 'Nagad', sub: 'Instant MFS Wallet', badge: 'Instant' },
  { id: 'upay', brandId: 'upay', label: 'upay', sub: 'UCB Mobile Banking', badge: 'MFS' },
  { id: 'rocket', brandId: 'rocket', label: 'Rocket', sub: 'DBBL Mobile Banking', badge: 'MFS' },
  { id: 'tap', brandId: 'tap', label: 'Tap', sub: 'Trust Axiata Pay', badge: 'MFS' },
  { id: 'npsb', brandId: 'npsb', label: 'Bank Transfer (NPSB/RTGS)', sub: 'BRAC Bank · Eastern Bank', badge: 'Bank' },
  { id: 'netbanking', brandId: 'netbanking', label: 'Net Banking', sub: 'BRAC Astha, EBL Skybanking', badge: 'Online' },
  { id: 'emi', brandId: 'emi', label: 'EMI on Credit Card', sub: 'SSLCommerz 0% EMI up to 36m', badge: '0% EMI' },
];

export type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'nexus' | 'other';

export const CARD_NETWORK_OPTIONS: ReadonlyArray<{
  id: CardNetwork;
  label: string;
  short: string;
  sub: string;
  gradient: string;
  placeholder: string;
  cvvDigits: number;
  luhnRequired: boolean;
}> = [
  {
    id: 'visa',
    label: 'VISA',
    short: 'VISA',
    sub: 'Global Debit / Credit',
    gradient: 'from-[#00026E] via-[#0B2A8F] to-[#1D4ED8]',
    placeholder: '4111 1111 1111 1111',
    cvvDigits: 3,
    luhnRequired: true,
  },
  {
    id: 'mastercard',
    label: 'Mastercard',
    short: 'MC',
    sub: 'World / Titanium',
    gradient: 'from-[#111827] via-[#7C1D26] to-[#B45309]',
    placeholder: '5412 7512 3412 3456',
    cvvDigits: 3,
    luhnRequired: true,
  },
  {
    id: 'amex',
    label: 'American Express',
    short: 'AMEX',
    sub: '15-Digit · 4-Digit CID',
    gradient: 'from-[#0F3D3E] via-[#0F766E] to-[#115E59]',
    placeholder: '3782 822463 10005',
    cvvDigits: 4,
    luhnRequired: true,
  },
  {
    id: 'nexus',
    label: 'DBBL Nexus',
    short: 'Nexus',
    sub: 'NexusPay / Local ATM',
    gradient: 'from-[#3B0764] via-[#6B21A8] to-[#00026E]',
    placeholder: '7018 0100 2233 4455',
    cvvDigits: 3,
    luhnRequired: false,
  },
  {
    id: 'other',
    label: 'Other Bank Card',
    short: 'ANY',
    sub: 'UnionPay, JCB, Discover, Local Bank',
    gradient: 'from-[#0F172A] via-[#1E293B] to-[#00026E]',
    placeholder: '6221 2600 0000 0000',
    cvvDigits: 3,
    luhnRequired: false,
  },
];

const OTHER_CARD_PRESETS = ['UnionPay', 'JCB', 'Discover', 'Diners Club', 'City Bank', 'Islami Bank', 'EBL Card'];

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

const MFS_THEMES: Record<
  string,
  { accent: string; softBg: string; border: string; merchantCode: string }
> = {
  bkash: {
    accent: '#E2136E',
    softBg: 'bg-pink-50/80',
    border: 'border-pink-200',
    merchantCode: '01711-000842',
  },
  nagad: {
    accent: '#F7941D',
    softBg: 'bg-orange-50/80',
    border: 'border-orange-200',
    merchantCode: '01811-000842',
  },
  rocket: {
    accent: '#8C3494',
    softBg: 'bg-purple-50/80',
    border: 'border-purple-200',
    merchantCode: '01711-000842-7',
  },
  upay: {
    accent: '#0072BC',
    softBg: 'bg-sky-50/80',
    border: 'border-sky-200',
    merchantCode: '01911-000842',
  },
  tap: {
    accent: '#00A651',
    softBg: 'bg-emerald-50/80',
    border: 'border-emerald-200',
    merchantCode: '01411-000842',
  },
};

const EMI_TENURES = [
  { value: '3', label: '3 Months', tag: '0% Interest' },
  { value: '6', label: '6 Months', tag: '0% Popular' },
  { value: '12', label: '12 Months', tag: '0% EMI' },
  { value: '24', label: '24 Months', tag: 'Bank Plan' },
  { value: '36', label: '36 Months', tag: 'Extended' },
] as const;

function detectCardNetwork(digits: string): CardNetwork | null {
  if (!digits) return null;
  if (digits.startsWith('4')) return 'visa';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^(70|60[13])/.test(digits)) return 'nexus';
  if (/^(62|35|30|36|38|65|81)/.test(digits)) return 'other';
  if (digits.startsWith('6')) return 'nexus';
  return null;
}

function formatCardNumberDisplay(raw: string, selectedNetwork: CardNetwork): string {
  const digits = raw.replace(/\D/g, '').slice(0, 19);
  if (selectedNetwork === 'amex' || /^3[47]/.test(digits)) {
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4, 10);
    const p3 = digits.slice(10, 15);
    return [p1, p2, p3].filter(Boolean).join(' ');
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

function formatCardExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return '';
  if (digits.length <= 2) {
    const first = Number(digits[0]);
    if (digits.length === 1 && first > 1) {
      return `0${digits}/`;
    }
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}`;
}

function isFutureCardExpiry(mmYy: string): boolean {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(mmYy.trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const now = new Date();
  const currYear = now.getFullYear();
  const currMonth = now.getMonth() + 1;
  return year > currYear || (year === currYear && month >= currMonth);
}

function isValidLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function getMethodBrandId(methodId: string): PaymentBrandId {
  return PAYMENT_METHODS.find((m) => m.id === methodId)?.brandId ?? 'card';
}

function todayLocalIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function PaymentGatewayView({
  booking,
  draftBooking,
  onCancel,
  onRequireAuth,
  onDone,
}: PaymentGatewayViewProps) {
  const {
    firebaseUser,
    isManager,
    isStaffOrAdmin,
    formatPrice,
    settings,
    promotions,
    resendVerification,
    refreshProfile,
    signInWithGoogle,
  } = useAuth();
  const target = booking ?? draftBooking;

  const availableMethods = useMemo(() => {
    const enabled = settings.enabledPaymentMethods;
    if (!enabled || enabled.length === 0) return PAYMENT_METHODS;
    const filtered = PAYMENT_METHODS.filter((m) => enabled.includes(m.id));
    return filtered.length > 0 ? filtered : PAYMENT_METHODS;
  }, [settings.enabledPaymentMethods]);

  const availableCardNetworks = useMemo(() => {
    const enabled = settings.enabledCardNetworks;
    if (!enabled || enabled.length === 0) return CARD_NETWORK_OPTIONS;
    const filtered = CARD_NETWORK_OPTIONS.filter((c) => enabled.includes(c.id));
    return filtered.length > 0 ? filtered : CARD_NETWORK_OPTIONS;
  }, [settings.enabledCardNetworks]);

  const [selectedMethod, setSelectedMethod] = useState<string>('card');
  useEffect(() => {
    if (!availableMethods.some((m) => m.id === selectedMethod)) {
      setSelectedMethod(availableMethods[0]?.id || 'card');
    }
  }, [availableMethods, selectedMethod]);

  const [selectedCardNetwork, setSelectedCardNetwork] = useState<CardNetwork>('visa');
  const [customCardBrand, setCustomCardBrand] = useState('UnionPay');
  useEffect(() => {
    if (!availableCardNetworks.some((c) => c.id === selectedCardNetwork)) {
      setSelectedCardNetwork(availableCardNetworks[0]?.id || 'visa');
    }
  }, [availableCardNetworks, selectedCardNetwork]);

  const [secondsLeft, setSecondsLeft] = useState(19 * 60 + 55);
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [showCvv, setShowCvv] = useState(false);
  const [cardHolder, setCardHolder] = useState(target?.customerName || '');

  const [walletPhone, setWalletPhone] = useState(target?.customerPhone || '');
  const [mfsMode, setMfsMode] = useState<'prompt' | 'trxid'>('prompt');
  const [mfsTrxId, setMfsTrxId] = useState('');

  const [bankTrxRef, setBankTrxRef] = useState('');
  const [bankTransferDate, setBankTransferDate] = useState(() => todayLocalIso());
  const [selectedBankCode, setSelectedBankCode] = useState<'brac' | 'ebl'>('brac');
  const [copiedKey, setCopiedKey] = useState('');
  const [emiMonths, setEmiMonths] = useState('6');

  const [promoInput, setPromoInput] = useState(target?.promoCode || '');
  const [appliedPromoCode, setAppliedPromoCode] = useState(target?.promoCode || '');
  const [promoStatus, setPromoStatus] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [authStageIndex, setAuthStageIndex] = useState(0);
  const [verifyingStatus, setVerifyingStatus] = useState('');
  const [refreshingAccount, setRefreshingAccount] = useState(false);
  const [error, setError] = useState('');
  const [statusScreen, setStatusScreen] = useState<'none' | 'submitted' | 'cancelled'>('none');
  const [savedBooking, setSavedBooking] = useState<Booking | null>(booking ?? null);
  const [paidAtLabel, setPaidAtLabel] = useState('');

  useEffect(() => {
    setCardHolder(target?.customerName || '');
    setWalletPhone(target?.customerPhone || '');
    setPromoInput(target?.promoCode || '');
    setAppliedPromoCode(target?.promoCode || '');
    setError('');
  }, [target?.bookingRef, target?.customerName, target?.customerPhone, target?.promoCode]);

  useEffect(() => {
    if (statusScreen !== 'none') return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [statusScreen]);

  useEffect(() => {
    if (!submitting) {
      setAuthStageIndex(0);
      return;
    }
    const id = setInterval(() => {
      setAuthStageIndex((prev) => (prev < 2 ? prev + 1 : 2));
    }, 320);
    return () => clearInterval(id);
  }, [submitting]);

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

  const cardDigits = useMemo(() => cardNumber.replace(/\D/g, ''), [cardNumber]);
  const detectedCardNetwork = useMemo(() => detectCardNetwork(cardDigits), [cardDigits]);
  const activeCardOption = useMemo(
    () => CARD_NETWORK_OPTIONS.find((c) => c.id === selectedCardNetwork) ?? CARD_NETWORK_OPTIONS[0],
    [selectedCardNetwork],
  );
  const cardDigitsValid = useMemo(() => {
    if (cardDigits.length < 12 || cardDigits.length > 19) return false;
    if (!activeCardOption.luhnRequired) return true;
    return isValidLuhn(cardDigits);
  }, [cardDigits, activeCardOption.luhnRequired]);

  if (!target) {
    return (
      <div className="bg-[#F5F7FA] min-h-screen py-16 px-4 flex items-center justify-center">
        <div className="mti-modal-enter max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-lg space-y-4">
          <CreditCard className="h-12 w-12 text-[#00026E]/60 mx-auto" />
          <h2 className="text-lg font-extrabold text-[#00026E]">No Active Payment Session</h2>
          <p className="text-xs text-slate-600">
            Select a flight, hotel, tour, or unpaid booking from your account to open the secure payment terminal.
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-xl bg-[#00026E] py-3 text-xs font-extrabold text-white cursor-pointer"
          >
            Return to Booking
          </button>
        </div>
      </div>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const sessionExpired = secondsLeft === 0;
  const lowTimeWarning = secondsLeft > 0 && secondsLeft < 180;

  const handleCopyValue = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleMethodSelect = (methodId: string) => {
    setSelectedMethod(methodId);
    setError('');
  };

  const handleCardNetworkSelect = (networkId: CardNetwork) => {
    setSelectedCardNetwork(networkId);
    setError('');
    if (cardNumber.trim()) {
      setCardNumber(formatCardNumberDisplay(cardNumber, networkId));
    }
  };

  const handleCardNumberChange = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 19);
    const detected = detectCardNetwork(clean);
    let nextNet = selectedCardNetwork;
    if (
      detected &&
      selectedCardNetwork !== 'other' &&
      availableCardNetworks.some((c) => c.id === detected)
    ) {
      nextNet = detected;
      setSelectedCardNetwork(detected);
    }
    setCardNumber(formatCardNumberDisplay(val, nextNet));
  };

  const handleRefreshAccountStatus = async () => {
    setRefreshingAccount(true);
    setError('');
    setVerifyingStatus('');
    try {
      await refreshProfile();
      setVerifyingStatus('Account session & verification token refreshed.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to refresh account token.'));
    } finally {
      setRefreshingAccount(false);
    }
  };

  const handleInstantGoogleVerify = async () => {
    setRefreshingAccount(true);
    setError('');
    setVerifyingStatus('');
    try {
      await signInWithGoogle();
      await refreshProfile();
      setVerifyingStatus('Google account verified! Your payment session is unlocked.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to complete Google verification.'));
    } finally {
      setRefreshingAccount(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    setError('');
    setVerifyingStatus('');
    try {
      await resendVerification();
      setVerifyingStatus(
        `Verification link sent to ${firebaseUser?.email}. Click the link in your inbox, then press "Refresh Status".`,
      );
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to send verification email right now.'));
    }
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
    if (sessionExpired) {
      setError('Payment window expired. Please click "Renew Session" above to continue safely.');
      return;
    }
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
    } catch {
      // Proceed and let auth check below handle stale/unverified state
    }
    if (!firebaseUser.emailVerified) {
      setError(
        'Your account email is not verified yet. Please click "Verify with Google (Instant)" or confirm your email link and press "Refresh Status".',
      );
      return;
    }

    if (selectedMethod === 'card' || selectedMethod === 'emi') {
      if (cardHolder.trim().length < 2) {
        setError('Please enter the cardholder name as printed on the card.');
        return;
      }
      if (cardDigits.length < 12 || cardDigits.length > 19 || !cardDigitsValid) {
        setError(
          activeCardOption.luhnRequired
            ? 'Please enter a valid 13–19 digit card number (checksum verification failed).'
            : 'Please enter a valid 12–19 digit card number.',
        );
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Please enter card expiry in MM/YY format (e.g. 09/29).');
        return;
      }
      if (!isFutureCardExpiry(cardExpiry.trim())) {
        setError('This card expiry date is in the past. Please use an active card.');
        return;
      }
      const cvvDigits = cardCvv.replace(/\D/g, '');
      const requiredCvv = activeCardOption.cvvDigits;
      if (cvvDigits.length < requiredCvv || cvvDigits.length > 4) {
        setError(
          selectedCardNetwork === 'amex'
            ? 'American Express cards require a 4-digit CID/CVV.'
            : 'Please enter a valid 3 or 4 digit CVV/CVC.',
        );
        return;
      }
    } else if (selectedMethod === 'npsb' || selectedMethod === 'netbanking') {
      if (bankTrxRef.trim().length < 4) {
        setError('Please enter your bank transfer slip, UTR, or transaction reference ID (min 4 characters).');
        return;
      }
    } else {
      const phoneDigits = walletPhone.replace(/\D/g, '');
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        setError('Please enter a valid registered mobile wallet number (e.g. +880 17XXXXXXXX).');
        return;
      }
      if (mfsMode === 'trxid' && mfsTrxId.trim().length < 6) {
        setError('Please enter your MFS Transaction ID (minimum 6 characters).');
        return;
      }
    }

    const methodObj = PAYMENT_METHODS.find((m) => m.id === selectedMethod);
    const selectedBank = CORPORATE_BANKS.find((b) => b.brandId === selectedBankCode);
    const effectiveCardLabel =
      selectedCardNetwork === 'other'
        ? customCardBrand.trim() || 'Bank Card'
        : activeCardOption.label;
    const networkTag = ` (${effectiveCardLabel})`;
    const methodLabel = (
      selectedMethod === 'emi'
        ? `Credit Card EMI (${effectiveCardLabel} · ${emiMonths}m)`
        : selectedMethod === 'card'
          ? `Card${networkTag}`
          : selectedMethod === 'npsb' || selectedMethod === 'netbanking'
            ? `${methodObj?.label} (${selectedBank?.bankName || 'Bank'})`
            : methodObj?.label || selectedMethod
    ).slice(0, 60);

    const last4 = cardDigits.slice(-4) || 'XXXX';
    const paymentNote =
      selectedMethod === 'npsb' || selectedMethod === 'netbanking'
        ? `${selectedBank?.bankName} Ref: ${bankTrxRef.trim()} (${bankTransferDate})`
        : selectedMethod === 'card' || selectedMethod === 'emi'
          ? `${effectiveCardLabel} ending ${last4}${
              selectedMethod === 'emi' ? ` · ${emiMonths}m 0% EMI` : ''
            }`
          : `Wallet ${walletPhone.trim()}${
              mfsMode === 'trxid' && mfsTrxId.trim() ? ` · TrxID ${mfsTrxId.trim().toUpperCase()}` : ' · Merchant Prompt'
            }`;

    setSubmitting(true);
    try {
      await new Promise((r) => setTimeout(r, 700));
      await firebaseUser.getIdToken(true).catch(() => undefined);
      let persisted: Booking;
      if (booking) {
        const mergedNotes = [booking.notes?.trim(), `${methodLabel}: ${paymentNote}`]
          .filter(Boolean)
          .join(' | ');
        let resolvedStatus = booking.status;
        let resolvedPayStatus = booking.paymentStatus;
        if (isStaffOrAdmin) {
          try {
            await updateBookingAdmin(booking.id, {
              paymentMethod: methodLabel,
              status: 'confirmed',
              paymentStatus: 'paid',
              notes: mergedNotes,
            });
            resolvedStatus = 'confirmed';
            resolvedPayStatus = 'paid';
          } catch (staffErr) {
            const msg = staffErr instanceof Error ? staffErr.message.toLowerCase() : '';
            if (msg.includes('permission') || msg.includes('insufficient')) {
              await firebaseUser.getIdToken(true).catch(() => undefined);
              await new Promise((r) => setTimeout(r, 250));
              if (booking.status === 'pending' && booking.paymentStatus === 'unpaid') {
                await submitBookingPaymentCustomer(booking.id, {
                  paymentMethod: methodLabel,
                  notes: mergedNotes,
                });
              }
            } else {
              throw staffErr;
            }
          }
        } else {
          try {
            await submitBookingPaymentCustomer(booking.id, {
              paymentMethod: methodLabel,
              notes: mergedNotes,
            });
          } catch (custErr) {
            const msg = custErr instanceof Error ? custErr.message.toLowerCase() : '';
            if (msg.includes('permission') || msg.includes('insufficient')) {
              await firebaseUser.getIdToken(true).catch(() => undefined);
              await new Promise((r) => setTimeout(r, 250));
              await submitBookingPaymentCustomer(booking.id, {
                paymentMethod: methodLabel,
                notes: mergedNotes,
              });
            } else {
              throw custErr;
            }
          }
        }
        persisted = {
          ...booking,
          paymentMethod: methodLabel,
          notes: mergedNotes,
          status: resolvedStatus,
          paymentStatus: resolvedPayStatus,
          updatedAt: new Date().toISOString(),
        };
      } else if (draftBooking) {
        const mergedNotes = [draftBooking.notes?.trim(), `${methodLabel} (${paymentNote})`]
          .filter(Boolean)
          .join(' | ');
        const basePayload: Omit<Booking, 'id' | 'createdAt' | 'updatedAt'> = {
          ...draftBooking,
          userId: firebaseUser.uid,
          promoCode: appliedPromo?.code || draftBooking.promoCode || '',
          discountAmount: computedDiscount,
          totalAmount: computedPayable,
          paymentMethod: methodLabel,
          notes: mergedNotes,
          ticketDeliveryStatus: 'pending',
          status: isManager ? 'confirmed' : 'pending',
          paymentStatus: isManager ? 'paid' : 'unpaid',
        };
        let finalPayload = basePayload;
        let id: string;
        try {
          id = await createBookingDoc(finalPayload);
        } catch (createErr) {
          const msg = createErr instanceof Error ? createErr.message.toLowerCase() : '';
          if (msg.includes('permission') || msg.includes('insufficient')) {
            await firebaseUser.getIdToken(true).catch(() => undefined);
            await new Promise((r) => setTimeout(r, 250));
            if (isManager) {
              finalPayload = {
                ...basePayload,
                status: 'pending',
                paymentStatus: 'unpaid',
              };
            }
            id = await createBookingDoc(finalPayload);
          } else {
            throw createErr;
          }
        }
        persisted = {
          ...finalPayload,
          id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      } else {
        return;
      }

      setPaidAtLabel(
        new Date().toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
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
        <div className="mti-modal-enter max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-lg space-y-4">
          <div className="h-14 w-14 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
            <XCircle className="h-9 w-9" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-[#00026E]">Payment Paused</h2>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Your payment session for reference <strong className="font-mono text-[#00026E]">{target.bookingRef}</strong> was paused. No charges have been finalized.
            </p>
          </div>
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={() => setStatusScreen('none')}
              className="mti-cta-sheen w-full rounded-xl bg-[#FCCD03] hover:bg-[#eec100] py-3 text-xs font-extrabold text-[#00026E] cursor-pointer"
            >
              Resume Payment Session
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="w-full rounded-xl border border-slate-200 hover:border-[#00026E] py-3 text-xs font-extrabold text-[#00026E] cursor-pointer"
            >
              Return to Checkout
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (statusScreen === 'submitted' && savedBooking) {
    const receiptBrandId: PaymentBrandId =
      selectedMethod === 'npsb' || selectedMethod === 'netbanking'
        ? selectedBankCode
        : selectedMethod === 'card' || selectedMethod === 'emi'
          ? selectedCardNetwork
          : getMethodBrandId(selectedMethod);

    const showCarrierPortal =
      savedBooking.bookingType === 'flight' &&
      (savedBooking.status === 'confirmed' ||
        savedBooking.status === 'checked_in' ||
        savedBooking.status === 'completed' ||
        isCustomerTicketReady(savedBooking));

    return (
      <div className="bg-[#F5F7FA] min-h-screen py-10 sm:py-12 px-4 flex items-center justify-center">
        <div className="mti-modal-enter max-w-xl w-full rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 text-center shadow-xl space-y-5">
          <div className="mti-pay-pulse h-16 w-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-10 w-10" />
          </div>

          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              {savedBooking.paymentStatus === 'paid' ? 'Payment Verified & Confirmed' : 'Payment Submitted for Verification'}
            </span>
            <h2 className="text-2xl font-extrabold text-[#00026E] mt-2.5">
              {savedBooking.paymentStatus === 'paid' ? 'Booking Confirmed!' : 'Booking & Payment Submitted!'}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
              Reference{' '}
              <button
                type="button"
                onClick={() => handleCopyValue('receipt-ref', savedBooking.bookingRef)}
                className="inline-flex items-center gap-1 font-mono font-extrabold text-[#00026E] hover:underline cursor-pointer"
                title="Copy booking reference"
              >
                {savedBooking.bookingRef}
                {copiedKey === 'receipt-ref' ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3 text-slate-400" />
                )}
              </button>{' '}
              has been saved to your {settings.brandShortName || 'MTI'} account via{' '}
              <strong>{savedBooking.paymentMethod || 'Online Payment'}</strong>.
              {savedBooking.paymentStatus !== 'paid' &&
                ' Your Reservation PNR, Airline PNR, Official Carrier Portal Links, and downloadable PDF E-Ticket will unlock once our ticketing desk completes verification.'}
            </p>
          </div>

          <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 text-left text-xs space-y-2.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
              <div>
                <span className="font-extrabold text-[#00026E] block">Electronic Payment Receipt</span>
                {paidAtLabel && <span className="text-[10px] text-slate-500">{paidAtLabel}</span>}
              </div>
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
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Method</span>
              <strong className="text-slate-800">{savedBooking.paymentMethod}</strong>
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
            <div className="flex justify-between gap-2 pt-2.5 border-t border-slate-200 text-sm font-extrabold text-[#00026E]">
              <span>Total {savedBooking.paymentStatus === 'paid' ? 'Paid' : 'Payable'}</span>
              <span className="tabular-nums">{formatPrice(savedBooking.totalAmount, savedBooking.currency)}</span>
            </div>
          </div>

          {showCarrierPortal && <AirlineVerificationPanel booking={savedBooking} compact />}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl border border-slate-200 hover:border-[#00026E] px-4 py-3 text-xs font-extrabold text-[#00026E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print Receipt
            </button>
            <button
              type="button"
              onClick={() => onDone(savedBooking)}
              className="mti-cta-sheen flex-1 rounded-xl bg-[#FCCD03] hover:bg-[#eec100] py-3 text-sm font-extrabold text-[#00026E] cursor-pointer"
            >
              View My Bookings &amp; E-Ticket
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeMethodObj = PAYMENT_METHODS.find((m) => m.id === selectedMethod);
  const isBankTransferMethod = selectedMethod === 'npsb' || selectedMethod === 'netbanking';
  const isCardMethod = selectedMethod === 'card' || selectedMethod === 'emi';
  const mfsTheme = MFS_THEMES[selectedMethod] ?? MFS_THEMES.bkash;
  const authStages = [
    'Encrypting TLS 1.3 payload...',
    'Connecting to payment gateway...',
    'Recording booking reference...',
  ];

  const cardPreviewNumber = cardNumber.trim()
    ? cardNumber
    : selectedCardNetwork === 'amex'
      ? '3782 •••••• •••••'
      : selectedCardNetwork === 'nexus'
        ? '7018 •••• •••• ••••'
        : selectedCardNetwork === 'other'
          ? '6221 •••• •••• ••••'
          : '4532 •••• •••• ••••';

  const isAuthPermissionIssue =
    error.toLowerCase().includes('permission') ||
    error.toLowerCase().includes('verified');

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-7 sm:py-9">
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 space-y-5">
        {/* Top Terminal Header + Live Countdown */}
        <div className="rounded-2xl bg-white border border-slate-200 px-5 py-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 w-9 rounded-xl border border-slate-200 hover:border-[#00026E] flex items-center justify-center text-[#00026E] cursor-pointer shrink-0"
              title="Back to Checkout"
              aria-label="Back to Checkout"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#00026E]">
                  {settings.brandShortName || 'MTI'} Secure Payment Gateway
                </h1>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  <Lock className="h-2.5 w-2.5" /> 256-Bit SSL
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                <span>Invoice Ref:</span>
                <button
                  type="button"
                  onClick={() => handleCopyValue('inv-ref', target.bookingRef)}
                  className="inline-flex items-center gap-1 font-mono font-bold text-[#00026E] hover:underline cursor-pointer"
                >
                  {target.bookingRef}
                  {copiedKey === 'inv-ref' ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>
                <span className="hidden sm:inline text-slate-300">|</span>
                <span className="hidden sm:inline text-[11px]">{target.customerEmail}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="hidden md:flex items-center gap-2 text-[11px] font-bold bg-[#F5F7FA] border border-slate-200 rounded-xl px-3 py-1.5">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <Check className="h-3 w-3" /> Method
              </span>
              <span className="text-slate-300">›</span>
              <span className="inline-flex items-center gap-1 text-[#00026E]">
                <span className="h-2 w-2 rounded-full bg-[#FCCD03] ring-2 ring-[#00026E]/20" /> Verify &amp; Pay
              </span>
              <span className="text-slate-300">›</span>
              <span className="text-slate-400">E-Receipt</span>
            </div>

            {sessionExpired ? (
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft(15 * 60);
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Session Expired · Renew 15m
              </button>
            ) : (
              <div
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold tabular-nums border ${
                  lowTimeWarning
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>Time Remaining: {mm}:{ss}</span>
              </div>
            )}
          </div>
        </div>

        {/* Account Sign-In / Email Verification Self-Heal Banner */}
        {!firebaseUser ? (
          <div className="mti-panel-enter rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">Sign In Required to Finalize Payment</p>
                <p className="text-[11px] text-amber-900 mt-0.5">
                  Please sign in with a verified Google or Email account so your booking &amp; e-ticket can be saved securely.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequireAuth}
              className="mti-cta-sheen rounded-xl bg-[#00026E] hover:bg-[#0B1D8F] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
            >
              Sign In / Register
            </button>
          </div>
        ) : !firebaseUser.emailVerified ? (
          <div className="mti-panel-enter rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <MailCheck className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">Verify Your Email to Authorize Payment ({firebaseUser.email})</p>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    Confirm the verification link sent to your email and click &quot;Refresh Status&quot;, or click &quot;Verify with Google (Instant)&quot; for immediate access.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={refreshingAccount}
                  onClick={() => void handleInstantGoogleVerify()}
                  className="mti-cta-sheen rounded-xl bg-[#FCCD03] hover:bg-[#eab308] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer disabled:opacity-60"
                >
                  Verify with Google (Instant)
                </button>
                <button
                  type="button"
                  onClick={() => void handleResendVerificationEmail()}
                  className="rounded-xl bg-[#00026E] hover:bg-[#0B1D8F] px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Send Verification Link
                </button>
                <button
                  type="button"
                  disabled={refreshingAccount}
                  onClick={() => void handleRefreshAccountStatus()}
                  className="rounded-xl bg-white border border-amber-300 hover:border-[#00026E] px-3.5 py-2 text-xs font-extrabold text-[#00026E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {refreshingAccount ? <InlineSpinner size="xs" tone="navy" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Refresh Status
                </button>
              </div>
            </div>
            {verifyingStatus && (
              <p className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                {verifyingStatus}
              </p>
            )}
          </div>
        ) : (
          <div className="mti-panel-enter rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-800">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              Email verified! Your payment session is now unlocked and ready.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Payment Methods List with Official Brand Logos */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2 shadow-xs">
              <div className="px-2 pt-1 pb-1 flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Choose Payment Channel
                </span>
                <span className="text-[10px] font-bold text-[#00026E]">
                  {availableMethods.length} Active
                </span>
              </div>
              {availableMethods.map((m, idx) => {
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-selected={active ? 'true' : 'false'}
                    onClick={() => handleMethodSelect(m.id)}
                    style={{ animationDelay: `${Math.min(idx, 8) * 20}ms` }}
                    className={`mti-option-card mti-option-enter w-full rounded-xl border p-3 text-left flex items-center justify-between gap-2.5 cursor-pointer ${
                      active
                        ? 'bg-[#00026E] text-white border-[#00026E] shadow-sm'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-[#00026E]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PaymentLogo id={m.brandId} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{m.label}</p>
                        <p className={`text-[11px] truncate ${active ? 'text-blue-200' : 'text-slate-500'}`}>
                          {m.sub}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                          active ? 'bg-[#FCCD03] text-[#00026E]' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {m.badge}
                      </span>
                      {active && (
                        <span className="mti-check-pop h-4 w-4 rounded-full bg-emerald-400/20 text-[#FCCD03] flex items-center justify-center">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {settings.paymentGatewayNote && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3.5 text-[11px] text-[#00026E] leading-relaxed flex items-start gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#00026E] mt-0.5" />
                <span>{settings.paymentGatewayNote}</span>
              </div>
            )}
          </div>

          {/* Selected Method Interactive Form */}
          <form
            onSubmit={handlePaySubmit}
            className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base font-extrabold text-[#00026E]">{activeMethodObj?.label}</h2>
                <p className="text-[11px] text-slate-500">{activeMethodObj?.sub}</p>
              </div>
              <PaymentLogo
                id={
                  isCardMethod
                    ? selectedCardNetwork
                    : activeMethodObj?.brandId ?? 'card'
                }
                size="md"
              />
            </div>

            {error && (
              <div className="mti-panel-enter rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-medium text-rose-900 space-y-2">
                <div className="flex items-start gap-2">
                  <XCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                  <span>{error}</span>
                </div>
                {isAuthPermissionIssue && (
                  <div className="flex flex-wrap gap-2 pl-6">
                    <button
                      type="button"
                      disabled={refreshingAccount}
                      onClick={() => void handleInstantGoogleVerify()}
                      className="rounded-lg bg-[#FCCD03] hover:bg-[#eab308] px-3 py-1.5 text-[11px] font-extrabold text-[#00026E] cursor-pointer disabled:opacity-60"
                    >
                      Verify with Google (Instant)
                    </button>
                    <button
                      type="button"
                      disabled={refreshingAccount}
                      onClick={() => void handleRefreshAccountStatus()}
                      className="rounded-lg bg-white border border-rose-300 px-3 py-1.5 text-[11px] font-extrabold text-[#00026E] hover:bg-rose-100/50 cursor-pointer inline-flex items-center gap-1"
                    >
                      <RefreshCw className="h-3 w-3" /> Refresh Account &amp; Retry
                    </button>
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="rounded-lg bg-[#00026E] px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                    >
                      Switch / Verify Account
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Animated Authorization Progress Strip when submitting */}
            {submitting && (
              <div className="mti-panel-enter rounded-xl bg-[#00026E]/[0.04] border border-[#00026E]/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#00026E]">
                  <span className="inline-flex items-center gap-2">
                    <InlineSpinner size="sm" tone="navy" />
                    {authStages[authStageIndex]}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">TLS 1.3</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className="mti-auth-bar h-full rounded-full bg-gradient-to-r from-[#00026E] via-blue-500 to-[#FCCD03]" />
                </div>
              </div>
            )}

            {/* 1. Credit / Debit Card & 0% EMI */}
            {isCardMethod && (
              <div key={selectedMethod} className="mti-panel-enter space-y-4">
                {/* Interactive Live Virtual Card Preview themed per network */}
                <div
                  className={`mti-card-3d rounded-2xl bg-gradient-to-br ${activeCardOption.gradient} text-white p-5 shadow-md transition-all duration-300`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-10 rounded-md bg-gradient-to-br from-[#FCCD03] to-amber-400/90 border border-amber-200/60 flex items-center justify-center">
                        <div className="h-4 w-6 rounded-xs border border-[#00026E]/30 grid grid-cols-2 gap-0.5 p-0.5">
                          <span className="bg-[#00026E]/20 rounded-xs" />
                          <span className="bg-[#00026E]/20 rounded-xs" />
                        </div>
                      </div>
                      <Wifi className="h-4 w-4 text-white/60 rotate-90" />
                      {selectedMethod === 'emi' && (
                        <span className="rounded-md bg-[#FCCD03] px-2 py-0.5 text-[10px] font-extrabold text-[#00026E]">
                          0% EMI · {emiMonths}M
                        </span>
                      )}
                    </div>
                    <div className="bg-white rounded-md px-1.5 py-0.5 shadow-xs">
                      <PaymentLogo
                        id={selectedCardNetwork}
                        size="sm"
                        className="h-5 w-14 border-0 px-0 py-0"
                      />
                    </div>
                  </div>

                  <p className="mt-5 font-mono text-base sm:text-lg font-bold tracking-[0.14em] tabular-nums truncate">
                    {cardPreviewNumber}
                  </p>

                  <div className="mt-4 flex items-end justify-between gap-3 text-[11px]">
                    <div className="min-w-0">
                      <span className="block text-[9px] uppercase tracking-wider text-blue-200/80">
                        {selectedCardNetwork === 'other'
                          ? `${customCardBrand.trim() || 'Bank'} Cardholder`
                          : `${activeCardOption.label} Holder`}
                      </span>
                      <span className="font-bold uppercase tracking-wide truncate block">
                        {cardHolder.trim() || target.customerName || 'CARDHOLDER NAME'}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-[9px] uppercase tracking-wider text-blue-200/80">
                        Expires
                      </span>
                      <span className="font-mono font-bold tabular-nums">
                        {cardExpiry.trim() || 'MM/YY'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Explicit Selectable Card Network Pills (All Cards Supported!) */}
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-[#00026E]">
                      Select Card Network (Any Bank Card)
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {activeCardOption.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {availableCardNetworks.map((net, idx) => {
                      const active = selectedCardNetwork === net.id;
                      return (
                        <button
                          key={net.id}
                          type="button"
                          data-selected={active ? 'true' : 'false'}
                          onClick={() => handleCardNetworkSelect(net.id)}
                          style={{ animationDelay: `${idx * 25}ms` }}
                          className={`mti-option-card mti-option-enter rounded-xl border p-2 text-left cursor-pointer ${
                            active
                              ? 'bg-[#00026E] text-white border-[#00026E] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-[#00026E]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <PaymentLogo id={net.id} size="sm" className="h-5 w-12" />
                            {active && (
                              <span className="mti-check-pop h-4 w-4 rounded-full bg-[#FCCD03] text-[#00026E] flex items-center justify-center shrink-0">
                                <Check className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-extrabold mt-1.5 truncate">{net.label}</p>
                          <p className={`text-[9px] truncate ${active ? 'text-blue-200' : 'text-slate-400'}`}>
                            {net.sub}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {selectedCardNetwork === 'other' && (
                    <div className="mti-panel-enter pt-1 space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#00026E]">
                        Card Brand / Issuing Bank Name
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {OTHER_CARD_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCustomCardBrand(preset)}
                            className={`rounded-lg px-2 py-1 text-[10px] font-bold border cursor-pointer transition-colors ${
                              customCardBrand === preset
                                ? 'bg-[#00026E] text-white border-[#00026E]'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-[#00026E]/40'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={customCardBrand}
                        onChange={(e) => setCustomCardBrand(e.target.value)}
                        placeholder="e.g. UnionPay, JCB, Discover, Rupay, Local Bank"
                        className="mti-field-box w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#00026E]"
                      />
                    </div>
                  )}
                </div>

                {/* 0% EMI Tenure Interactive Grid + Select */}
                {selectedMethod === 'emi' && (
                  <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[#00026E]">
                        Choose 0% EMI Tenure
                      </label>
                      <span className="text-[11px] font-extrabold text-emerald-700 tabular-nums">
                        {formatPrice(computedPayable / Number(emiMonths || 6), target.currency)} / mo
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                      {EMI_TENURES.map((t) => {
                        const active = emiMonths === t.value;
                        return (
                          <button
                            key={t.value}
                            type="button"
                            data-selected={active ? 'true' : 'false'}
                            onClick={() => setEmiMonths(t.value)}
                            className={`mti-option-card rounded-lg border px-2 py-2 text-center cursor-pointer ${
                              active
                                ? 'bg-[#00026E] text-white border-[#00026E]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            <span className="block text-[11px] font-extrabold">{t.value}M</span>
                            <span className={`block text-[9px] ${active ? 'text-[#FCCD03]' : 'text-slate-400'}`}>
                              {t.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <AnimatedSelectField
                      ariaLabel="0% EMI Tenure"
                      value={emiMonths}
                      onChange={setEmiMonths}
                      size="sm"
                      options={EMI_TENURES.map((t) => ({
                        value: t.value,
                        label: `${t.label} (${t.tag})`,
                        description: `${formatPrice(computedPayable / Number(t.value), target.currency)} / month`,
                        badge: `${t.value}M`,
                      }))}
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Cardholder Name
                  </label>
                  <div className="mti-field-box rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#00026E]/60 shrink-0" />
                    <input
                      type="text"
                      required
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="Name as printed on card"
                      className="w-full text-xs sm:text-sm font-semibold text-[#00026E] bg-transparent outline-none focus:shadow-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700">Card Number</label>
                    {cardDigits.length >= 12 && (
                      <span
                        className={`text-[10px] font-extrabold ${
                          cardDigitsValid ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {cardDigitsValid ? '✓ Valid Card Format' : 'Check card digits'}
                      </span>
                    )}
                  </div>
                  <div className="mti-field-box rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-2">
                    <Lock className="h-4 w-4 text-[#00026E]/60 shrink-0" />
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={cardNumber}
                      onChange={(e) => handleCardNumberChange(e.target.value)}
                      placeholder={activeCardOption.placeholder}
                      className="w-full text-xs sm:text-sm font-mono font-bold text-[#00026E] bg-transparent outline-none focus:shadow-none"
                    />
                    <PaymentLogo
                      id={detectedCardNetwork || selectedCardNetwork}
                      size="sm"
                      className="h-5 w-11 shrink-0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Expiry (MM/YY)
                    </label>
                    <div className="mti-field-box rounded-xl border border-slate-200 bg-white px-3 py-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatCardExpiryInput(e.target.value))}
                        placeholder="09/29"
                        className="w-full text-xs sm:text-sm font-mono font-bold text-[#00026E] bg-transparent outline-none focus:shadow-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {selectedCardNetwork === 'amex' ? 'CID / CVV (4 digits)' : 'CVV / CVC'}
                    </label>
                    <div className="mti-field-box rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-1.5">
                      <input
                        type={showCvv ? 'text' : 'password'}
                        inputMode="numeric"
                        required
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder={selectedCardNetwork === 'amex' ? '••••' : '•••'}
                        className="w-full text-xs sm:text-sm font-mono font-bold text-[#00026E] bg-transparent outline-none focus:shadow-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCvv((prev) => !prev)}
                        className="text-slate-400 hover:text-[#00026E] cursor-pointer"
                        aria-label={showCvv ? 'Hide CVV' : 'Show CVV'}
                      >
                        {showCvv ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. Bank Transfer / Net Banking */}
            {isBankTransferMethod && (
              <div key={selectedMethod} className="mti-panel-enter space-y-3.5 text-xs">
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 flex items-start gap-2.5">
                  <Landmark className="h-4 w-4 text-[#00026E] shrink-0 mt-0.5" />
                  <p className="text-slate-600 leading-relaxed">
                    Select a beneficiary corporate bank account below, complete your {selectedMethod === 'npsb' ? 'NPSB / RTGS / BEFTN' : 'Net Banking'} transfer, and submit your reference ID.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {CORPORATE_BANKS.map((bank) => {
                    const isSelected = selectedBankCode === bank.brandId;
                    return (
                      <div
                        key={bank.brandId}
                        role="button"
                        tabIndex={0}
                        data-selected={isSelected ? 'true' : 'false'}
                        onClick={() => setSelectedBankCode(bank.brandId as 'brac' | 'ebl')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedBankCode(bank.brandId as 'brac' | 'ebl');
                          }
                        }}
                        className={`mti-option-card rounded-xl border p-3.5 cursor-pointer ${
                          isSelected
                            ? 'border-[#00026E] bg-blue-50/50'
                            : 'border-slate-200 bg-[#F5F7FA]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="flex items-center gap-2.5">
                            <PaymentLogo id={bank.brandId} size="sm" />
                            <div>
                              <p className="font-extrabold text-[#00026E] text-xs">{bank.bankName}</p>
                              <p className="text-[11px] text-slate-500">{bank.branch}</p>
                            </div>
                          </div>
                          {isSelected ? (
                            <span className="mti-check-pop inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#00026E] text-[#FCCD03]">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : (
                            <span className="h-5 w-5 rounded-full border border-slate-300 bg-white" />
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-white rounded-lg border border-slate-200 p-2.5">
                          <div>
                            <span className="text-slate-400 block">Account Title</span>
                            <strong className="text-slate-800">{bank.accountName}</strong>
                          </div>
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <span className="text-slate-400 block">SWIFT / Routing</span>
                              <strong className="font-mono text-slate-800">
                                {bank.swiftCode} · {bank.routingNumber}
                              </strong>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyValue(`routing-${bank.brandId}`, bank.routingNumber);
                              }}
                              className="inline-flex items-center gap-0.5 rounded bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-[#00026E] cursor-pointer shrink-0"
                            >
                              {copiedKey === `routing-${bank.brandId}` ? (
                                <Check className="h-2.5 w-2.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-2.5 w-2.5" />
                              )}
                            </button>
                          </div>
                          <div className="sm:col-span-2 pt-1.5 mt-0.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <div>
                              <span className="text-slate-400 mr-1.5">A/C No:</span>
                              <strong className="font-mono text-xs text-[#00026E]">{bank.accountNumber}</strong>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyValue(`ac-${bank.brandId}`, bank.accountNumber);
                              }}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 hover:bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-[#00026E] cursor-pointer"
                            >
                              {copiedKey === `ac-${bank.brandId}` ? (
                                <><Check className="h-3 w-3 text-emerald-600" /> Copied</>
                              ) : (
                                <><Copy className="h-3 w-3" /> Copy A/C</>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {settings.bankAccountInfo && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600 whitespace-pre-line font-mono">
                    {settings.bankAccountInfo}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Transfer Date
                    </label>
                    <FieldDatePicker
                      value={bankTransferDate}
                      onChange={setBankTransferDate}
                      variant="travel"
                      minDate={daysAgoIso(30)}
                      maxDate={todayLocalIso()}
                      ariaLabel="Bank Transfer Date"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {selectedMethod === 'npsb' ? 'NPSB / RTGS Reference *' : 'Net Banking Trx ID *'}
                    </label>
                    <div className="mti-field-box min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-[#00026E]/60 shrink-0" />
                      <input
                        type="text"
                        required
                        value={bankTrxRef}
                        onChange={(e) => setBankTrxRef(e.target.value)}
                        placeholder="Slip / UTR / Trx ID"
                        className="w-full text-xs sm:text-sm font-mono font-bold text-[#00026E] bg-transparent outline-none focus:shadow-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. MFS Mobile Wallets (bKash, Nagad, upay, Rocket, Tap) */}
            {!isCardMethod && !isBankTransferMethod && (
              <div key={selectedMethod} className="mti-panel-enter space-y-3.5">
                <div
                  className={`rounded-xl border ${mfsTheme.border} ${mfsTheme.softBg} p-3.5 flex items-center justify-between gap-3`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PaymentLogo id={getMethodBrandId(selectedMethod)} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#00026E]">
                        {activeMethodObj?.label} Merchant Checkout
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        Merchant Wallet: <strong className="font-mono">{mfsTheme.merchantCode}</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyValue('mfs-merchant', mfsTheme.merchantCode)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-bold text-[#00026E] cursor-pointer shrink-0"
                  >
                    {copiedKey === 'mfs-merchant' ? (
                      <><Check className="h-3 w-3 text-emerald-600" /> Copied</>
                    ) : (
                      <><Copy className="h-3 w-3" /> Copy</>
                    )}
                  </button>
                </div>

                {/* Guided Mode Toggle */}
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'prompt' as const, title: 'Merchant Prompt', sub: 'Authorize via phone alert' },
                    { id: 'trxid' as const, title: 'Enter Paid TrxID', sub: 'Already sent via app' },
                  ].map((modeOpt) => {
                    const active = mfsMode === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        data-selected={active ? 'true' : 'false'}
                        onClick={() => setMfsMode(modeOpt.id)}
                        className={`mti-option-card rounded-xl border px-3 py-2.5 text-left cursor-pointer ${
                          active
                            ? 'bg-[#00026E] text-white border-[#00026E]'
                            : 'bg-[#F5F7FA] text-slate-700 border-slate-200'
                        }`}
                      >
                        <span className="block text-xs font-extrabold">{modeOpt.title}</span>
                        <span className={`block text-[10px] ${active ? 'text-blue-200' : 'text-slate-500'}`}>
                          {modeOpt.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Registered {activeMethodObj?.label} Mobile Number *
                  </label>
                  <div className="mti-field-box rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-2">
                    <Smartphone
                      className="h-4 w-4 shrink-0"
                      style={{ color: mfsTheme.accent }}
                    />
                    <input
                      type="tel"
                      required
                      value={walletPhone}
                      onChange={(e) => setWalletPhone(e.target.value)}
                      placeholder="+880 17XX-XXXXXX"
                      className="w-full text-xs sm:text-sm font-mono font-bold text-[#00026E] bg-transparent outline-none focus:shadow-none"
                    />
                  </div>
                </div>

                {mfsMode === 'trxid' && (
                  <div className="mti-panel-enter">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {activeMethodObj?.label} Transaction ID (TrxID) *
                    </label>
                    <div className="mti-field-box rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <input
                        type="text"
                        required
                        value={mfsTrxId}
                        onChange={(e) => setMfsTrxId(e.target.value.toUpperCase())}
                        placeholder="e.g. BGH7X92KL0"
                        className="w-full text-xs sm:text-sm font-mono font-bold uppercase text-[#00026E] bg-transparent outline-none focus:shadow-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStatusScreen('cancelled')}
                className="rounded-xl border border-slate-200 hover:border-slate-300 px-4 py-3 text-xs font-extrabold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || sessionExpired}
                className="mti-cta-sheen flex-1 rounded-xl bg-[#FCCD03] hover:bg-[#eec100] py-3 text-sm font-extrabold text-[#00026E] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? <InlineSpinner size="sm" tone="navy" /> : <ShieldCheck className="h-4 w-4" />}
                <span>
                  {submitting
                    ? 'Authorizing Payment...'
                    : `Pay ${formatPrice(computedPayable, target.currency)}`}
                </span>
              </button>
            </div>
          </form>

          {/* Right Summary Card + Optional Secret/Public Promo Box */}
          <aside className="lg:col-span-3 space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-extrabold text-[#00026E]">Order Summary</h3>
                <span className="rounded-md bg-[#00026E]/8 px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#00026E]">
                  {target.bookingType}
                </span>
              </div>

              <div>
                <p className="text-xs font-extrabold text-[#00026E]">{target.title}</p>
                {target.subtitle && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{target.subtitle}</p>
                )}
                {target.checkInDate && (
                  <p className="text-[11px] text-slate-600 mt-1.5 font-medium">
                    Schedule: {target.checkInDate}
                    {target.checkOutDate ? ` → ${target.checkOutDate}` : ''}
                  </p>
                )}
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Travelers: <strong className="text-slate-700">{target.travelersCount}</strong>
                </p>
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
                      className="rounded-lg bg-[#00026E] hover:bg-[#000399] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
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
                  <span className="text-slate-500">Base Fare</span>
                  <span className="tabular-nums font-semibold">
                    {formatPrice(target.baseAmount, target.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Fees &amp; Taxes</span>
                  <span className="tabular-nums font-semibold">
                    {formatPrice(target.markupAmount + target.taxAmount, target.currency)}
                  </span>
                </div>
                {computedDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>
                      Promo {(appliedPromo?.code || target.promoCode) ? `(${appliedPromo?.code || target.promoCode})` : ''}
                    </span>
                    <span className="tabular-nums">
                      -{formatPrice(computedDiscount, target.currency)}
                    </span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-200 flex justify-between font-extrabold text-[#00026E] text-sm">
                  <span>Total Payable</span>
                  <span className="tabular-nums">
                    {formatPrice(computedPayable, target.currency)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-3.5 text-[11px] text-slate-600 flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                Protected by PCI-DSS compliant encryption across VISA, Mastercard, AMEX, DBBL Nexus, MFS, and global bank cards.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
