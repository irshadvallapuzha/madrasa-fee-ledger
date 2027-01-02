import React, { useEffect, useMemo, useState } from 'react';
import { CollectorUsthad } from '../types';
import {
  UPI_HANDLE_SUGGESTIONS,
  buildUpiIdFromPhone,
  buildUpiPayUri,
  resolveCollectorUpiDetails,
} from '../utils/upiQr';
import { formatCurrency } from '../utils/feeCalculator';
import {
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
  AlertCircle,
  Loader2,
  Settings,
} from 'lucide-react';

interface UpiQrCardProps {
  collector: CollectorUsthad | null | undefined;
  allCollectors?: CollectorUsthad[];
  onChangeCollectorId?: (collectorId: string) => void;
  amount: number;
  note?: string;
  title?: string;
  compact?: boolean;
  onOpenSetupProfile?: () => void;
}

export const UpiQrCard: React.FC<UpiQrCardProps> = ({
  collector,
  allCollectors,
  onChangeCollectorId,
  amount,
  note,
  title = 'GPay / UPI Payment QR',
  compact = false,
  onOpenSetupProfile,
}) => {
  const details = useMemo(() => resolveCollectorUpiDetails(collector), [collector]);
  const [previewHandle, setPreviewHandle] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'upi' | 'phone' | null>(null);

  useEffect(() => {
    setPreviewHandle(null);
  }, [collector?.id, collector?.upiId, collector?.gpayPhone]);

  const effectiveUpiId = useMemo(() => {
    if (details.hasValidVpa && details.upiId) {
      return details.upiId;
    }
    if (details.tenDigitPhone && previewHandle) {
      return buildUpiIdFromPhone(details.tenDigitPhone, previewHandle);
    }
    return null;
  }, [details, previewHandle]);

  const upiUri = useMemo(() => {
    if (!effectiveUpiId || amount <= 0 || !collector) return null;
    return buildUpiPayUri({
      upiId: effectiveUpiId,
      payeeName: collector.name,
      amount,
      note,
    });
  }, [effectiveUpiId, amount, collector, note]);

  useEffect(() => {
    let cancelled = false;
    if (!upiUri) {
      setQrDataUrl(null);
      setQrError(null);
      setQrLoading(false);
      return;
    }

    setQrLoading(true);
    setQrError(null);

    import('qrcode')
      .then((QRCodeMod) => {
        const toDataURL = QRCodeMod.toDataURL || QRCodeMod.default?.toDataURL;
        if (!toDataURL) {
          throw new Error('QR generator unavailable');
        }
        return toDataURL(upiUri, {
          width: compact ? 184 : 212,
          margin: 2,
          color: {
            dark: '#064e3b',
            light: '#ffffff',
          },
        });
      })
      .then((dataUrl: string) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrLoading(false);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setQrError(err?.message || 'Could not generate QR code');
          setQrLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [upiUri, compact]);

  const handleCopy = async (text: string, key: 'upi' | 'phone') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored on restricted clipboards
    }
  };

  if (!collector) {
    return null;
  }

  return (
    <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 space-y-3 text-xs">
      {/* Header + Collector Selector */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{title}</span>
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5 truncate">
            Payee: <span className="font-bold text-slate-800">{collector.name}</span>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-emerald-700 text-white font-extrabold text-xs tabular-nums shrink-0">
          {formatCurrency(amount)}
        </span>
      </div>

      {allCollectors && allCollectors.length > 1 && onChangeCollectorId && (
        <div>
          <label
            htmlFor={`qr-collector-select-${compact ? 'c' : 'f'}`}
            className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1"
          >
            Select Collector for GPay QR:
          </label>
          <select
            id={`qr-collector-select-${compact ? 'c' : 'f'}`}
            aria-label="Select collector for GPay QR code"
            value={collector.id}
            onChange={(e) => onChangeCollectorId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
          >
            {allCollectors.map((c) => {
              const cDetails = resolveCollectorUpiDetails(c);
              const tag = cDetails.hasValidVpa
                ? `QR Ready (${cDetails.upiId})`
                : cDetails.gpayPhone
                ? `GPay ${cDetails.gpayPhone}`
                : 'No GPay Set';
              return (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.receiptBook}) — {tag}
                </option>
              );
            })}
          </select>
        </div>
      )}

      {/* Main Body */}
      {amount <= 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-3 text-center text-slate-600 text-xs">
          Select at least one month to generate the exact-amount QR code.
        </div>
      ) : effectiveUpiId && upiUri ? (
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 flex flex-col items-center text-center space-y-2.5">
          {qrLoading ? (
            <div className="w-44 h-44 flex items-center justify-center text-emerald-700">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : qrError ? (
            <div className="p-3 text-rose-700 bg-rose-50 rounded-lg flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{qrError}</span>
            </div>
          ) : qrDataUrl ? (
            <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-xs">
              <img
                src={qrDataUrl}
                alt={`GPay UPI QR for ${collector.name} ${formatCurrency(amount)}`}
                width={compact ? 184 : 212}
                height={compact ? 184 : 212}
                className="block rounded-lg"
              />
            </div>
          ) : null}

          <div className="w-full space-y-1.5">
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg font-mono text-[11px] font-bold text-slate-800 break-all">
                {effectiveUpiId}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(effectiveUpiId, 'upi')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer"
                aria-label="Copy UPI ID"
              >
                {copiedKey === 'upi' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-700" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy UPI ID</span>
                  </>
                )}
              </button>
            </div>

            {details.gpayPhone && (
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-600">
                <Smartphone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>GPay Phone:</span>
                <span className="font-mono font-bold text-slate-900">{details.gpayPhone}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(details.gpayPhone!, 'phone')}
                  className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  {copiedKey === 'phone' ? 'Copied!' : 'Copy'}
                </button>
              </div>
            )}

            {previewHandle && !details.hasValidVpa && (
              <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                Temporary QR preview using <span className="font-mono font-bold">{previewHandle}</span>. Save UPI ID in Profile for one-tap QR next time.
              </p>
            )}
          </div>

          <a
            href={upiUri}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open GPay / UPI App ({formatCurrency(amount)})</span>
          </a>

          <p className="text-[10px] text-slate-600 leading-snug">
            Scan with Google Pay, PhonePe, Paytm, or BHIM. Exact amount ({formatCurrency(amount)}) is pre-filled.
          </p>
        </div>
      ) : details.gpayPhone ? (
        <div className="bg-white border border-amber-200 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-600">
                  Collector GPay Number
                </div>
                <div className="font-mono font-extrabold text-sm text-slate-900 tabular-nums">
                  {details.gpayPhone}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(details.gpayPhone!, 'phone')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-bold cursor-pointer"
            >
              {copiedKey === 'phone' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-700" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Number</span>
                </>
              )}
            </button>
          </div>

          {details.tenDigitPhone ? (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <p className="text-[11px] text-slate-600 leading-snug">
                Tap this collector&apos;s bank UPI handle to generate an instant QR for{' '}
                <strong>{formatCurrency(amount)}</strong>:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {UPI_HANDLE_SUGGESTIONS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setPreviewHandle(h)}
                    className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition"
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 text-center">
          <p className="text-slate-600 text-xs">
            No GPay number or UPI ID is configured by <strong>{collector.name}</strong> yet.
            {!onOpenSetupProfile && ' The collector can set their GPay number in their Collector Profile.'}
          </p>
          {onOpenSetupProfile && (
            <button
              type="button"
              onClick={onOpenSetupProfile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-[11px] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add GPay Number in Profile</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
