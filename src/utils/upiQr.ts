import { CollectorUsthad } from '../types';

export const UPI_HANDLE_SUGGESTIONS = [
  '@okicici',
  '@oksbi',
  '@okaxis',
  '@okhdfcbank',
  '@ybl',
  '@paytm',
] as const;

export function extractIndianMobileDigits(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return null;
}

export function isValidUpiVpa(upiId?: string | null): boolean {
  if (!upiId) return false;
  const cleaned = upiId.trim();
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleaned);
}

export function buildUpiIdFromPhone(
  phone?: string | null,
  handle: string = '@okicici'
): string | null {
  const tenDigits = extractIndianMobileDigits(phone);
  if (!tenDigits) return null;
  const cleanHandle = handle.startsWith('@') ? handle.trim() : `@${handle.trim()}`;
  return `${tenDigits}${cleanHandle}`;
}

export function resolveCollectorUpiDetails(
  collector: Pick<CollectorUsthad, 'name' | 'gpayPhone' | 'upiId' | 'phone'> | null | undefined
): {
  gpayPhone: string | null;
  upiId: string | null;
  hasValidVpa: boolean;
  tenDigitPhone: string | null;
} {
  if (!collector) {
    return { gpayPhone: null, upiId: null, hasValidVpa: false, tenDigitPhone: null };
  }

  const rawGpay = collector.gpayPhone?.trim() || null;
  const rawUpi = collector.upiId?.trim() || null;

  // Fallback if someone typed a VPA into gpayPhone directly
  const resolvedUpi = isValidUpiVpa(rawUpi)
    ? rawUpi
    : isValidUpiVpa(rawGpay)
    ? rawGpay
    : null;

  const displayPhone =
    rawGpay && !rawGpay.includes('@')
      ? rawGpay
      : extractIndianMobileDigits(rawGpay) || null;

  const tenDigitPhone =
    extractIndianMobileDigits(displayPhone) ||
    extractIndianMobileDigits(resolvedUpi ? resolvedUpi.split('@')[0] : null);

  return {
    gpayPhone: displayPhone,
    upiId: resolvedUpi,
    hasValidVpa: Boolean(resolvedUpi && isValidUpiVpa(resolvedUpi)),
    tenDigitPhone,
  };
}

export function buildUpiPayUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}): string {
  const cleanVpa = params.upiId.trim();
  const cleanName = (params.payeeName || 'Collector').trim().slice(0, 50) || 'Collector';
  const safeAmount = Math.max(0, Number(params.amount) || 0);
  const formattedAmount = safeAmount.toFixed(2);
  const cleanNote = (params.note || '').trim().slice(0, 50);

  // Keep literal '@' in `pa` for maximum compatibility across Indian UPI apps (GPay/PhonePe/Paytm)
  let uri = `upi://pay?pa=${cleanVpa}&pn=${encodeURIComponent(cleanName)}&am=${formattedAmount}&cu=INR`;
  if (cleanNote) {
    uri += `&tn=${encodeURIComponent(cleanNote)}`;
  }
  return uri;
}
