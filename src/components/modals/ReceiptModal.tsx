import React, { useState, useRef } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { formatCurrency } from '../../utils/feeCalculator';
import {
  shareAsText,
  shareOrDownloadPdfFromElement,
} from '../../utils/shareReportUtils';
import { ShareFormatActions } from '../ShareFormatActions';
import {
  X,
  Printer,
  Share2,
  CheckCircle2,
  Building2,
  Phone,
  Send,
  Save,
  MessageCircle,
} from 'lucide-react';

export interface ReceiptData {
  receiptNo: string;
  receiptBook: string;
  collector: string;
  residentName: string;
  folio: string;
  monthsSpan: string;
  amount: number;
  date: string;
  paymentMode?: 'Cash' | 'UPI';
  refNo?: string;
  justRecorded?: boolean;
  residentId?: string;
  residentPhone?: string;
  permanentId?: string;
}

interface ReceiptModalProps {
  isOpen: boolean;
  data: ReceiptData | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  isOpen,
  data,
  onClose,
}) => {
  const { updateResident, institutionProfile } = useMadrasa();
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [phoneSaved, setPhoneSaved] = useState(false);
  const slipRef = useRef<HTMLDivElement | null>(null);

  // Sync phone number when receipt data changes
  React.useEffect(() => {
    if (data?.residentPhone) {
      setPhoneNumber(data.residentPhone);
    } else {
      setPhoneNumber('');
    }
    setPhoneSaved(false);
  }, [data]);

  if (!isOpen || !data) return null;

  const handlePrint = () => {
    window.print();
  };

  const getReceiptMessage = () => {
    return (
      `*${institutionProfile.institutionName} (Reg No: ${institutionProfile.regNo})*\n` +
      `*മാസാന്ത ഫീസ് രസീത് സ്ഥിരീകരണം*\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 അംഗം: ${data.residentName}\n` +
      `🔖 ഫോളിയോ / ക്രമ നമ്പർ: ${data.folio}\n` +
      `📖 രസീത് ബുക്ക്: ${data.receiptBook}\n` +
      `🧾 രസീത് ഷീറ്റ് നമ്പർ: #${data.receiptNo}\n` +
      `📅 തീയതി: ${data.date}\n` +
      `🗓️ അടച്ച മാസങ്ങൾ: ${data.monthsSpan}\n` +
      `💰 അടച്ച തുക: ₹${data.amount}\n` +
      (data.paymentMode ? `💳 രീതി: ${data.paymentMode}\n` : '') +
      (data.refNo ? `🔖 Ref No: ${data.refNo}\n` : '') +
      `✍️ സ്വീകരിച്ചത്: ${data.collector}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `അല്ലാഹു സ്വീകരിക്കട്ടെ. ജസാക്കല്ലാഹു ഖൈറൻ.`
    );
  };

  // Direct send to member's WhatsApp number
  const handleSendToWhatsAppNumber = () => {
    const raw = phoneNumber.trim().replace(/[^0-9]/g, '');
    if (!raw) {
      alert('Please enter the member’s 10-digit WhatsApp number.');
      return;
    }

    // Auto prepend 91 for Indian mobile numbers if 10 digits
    const cleanPhone = raw.length === 10 ? `91${raw}` : raw;
    const text = encodeURIComponent(getReceiptMessage());
    const url = `https://wa.me/${cleanPhone}?text=${text}`;
    window.open(url, '_blank');
  };

  // General share in text / WhatsApp or PDF
  const handleGeneralWhatsAppShare = async () => {
    await shareAsText({
      title: `Receipt #${data.receiptNo} - ${data.residentName}`,
      text: getReceiptMessage(),
    });
  };

  const handleSharePdf = async () => {
    if (!slipRef.current) return;
    await shareOrDownloadPdfFromElement({
      element: slipRef.current,
      fileName: `Receipt_${data.receiptNo || 'Slip'}.pdf`,
      title: `Fee Receipt #${data.receiptNo} - ${data.residentName}`,
      mode: 'share',
    });
  };

  // Save phone number to resident profile
  const handleSavePhone = () => {
    if (!data.residentId || !phoneNumber.trim()) return;
    updateResident(data.residentId, { phone: phoneNumber.trim() });
    setPhoneSaved(true);
    setTimeout(() => setPhoneSaved(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 print:p-0 print:bg-white print:fixed print:inset-0">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-fadeIn print:shadow-none print:border-none print:rounded-none">
        {/* Modal Top Control Bar (Hidden in print) */}
        <div className="bg-slate-950 text-white p-3.5 flex items-center justify-between print:hidden border-b border-slate-800">
          <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-teal-400" />
            <span>Official Receipt Generated</span>
          </span>
          <div className="flex items-center gap-2">
            <ShareFormatActions
              compact
              label="Share"
              onShareText={handleGeneralWhatsAppShare}
              onSharePdf={handleSharePdf}
            />
            <button
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="Print Receipt Slip"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Slip</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Success Notification Banner when payment just completed */}
        {data.justRecorded && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 flex items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-2 text-emerald-900 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Payment Success! Recorded {formatCurrency(data.amount)}
                {data.paymentMode ? ` via ${data.paymentMode}` : ''}
                {data.refNo ? ` · Ref: ${data.refNo}` : ''}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-extrabold uppercase shrink-0">
              Saved
            </span>
          </div>
        )}

        {/* WhatsApp Messaging Control Desk (Hidden in print) */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-slate-100 p-4 border-b border-slate-800 print:hidden space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-emerald-300 flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-teal-400" />
              <span>Send WhatsApp Receipt to Member</span>
            </span>
            <button
              type="button"
              onClick={handleGeneralWhatsAppShare}
              className="text-[11px] text-teal-300 hover:text-white flex items-center gap-1 cursor-pointer underline"
              title="Choose contact from WhatsApp"
            >
              <Share2 className="w-3 h-3" />
              <span>Share to Any Contact</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                <Phone className="w-3.5 h-3.5" />
              </div>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Member WhatsApp No (e.g. 9846012345)..."
                className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
            </div>

            {data.residentId && (
              <button
                type="button"
                onClick={handleSavePhone}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                title="Save this phone number to member profile"
              >
                <Save className="w-3 h-3" />
                <span className="text-[11px]">{phoneSaved ? 'Saved!' : 'Save'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSendToWhatsAppNumber}
              className="px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-teal-950/40 active:scale-95 transition"
            >
              <Send className="w-3.5 h-3.5 text-slate-950" />
              <span>Send WhatsApp</span>
            </button>
          </div>
        </div>

        {/* OFFICIAL PRINTABLE RECEIPT SLIP */}
        <div
          ref={slipRef}
          className="p-6 bg-[#fffdf7] border-2 border-emerald-900/30 m-3 rounded-xl text-slate-800 text-xs font-sans print:m-0 print:border-2 print:border-black"
        >
          {/* Slip Header */}
          <div className="text-center pb-3 border-b border-emerald-900/40 mb-3">
            <div className="flex items-center justify-center gap-2 mb-0.5">
              {institutionProfile.logoUrl ? (
                <img
                  src={institutionProfile.logoUrl}
                  alt={institutionProfile.institutionName}
                  className="w-6 h-6 rounded object-cover border border-emerald-300"
                />
              ) : (
                <Building2 className="w-5 h-5 text-emerald-800" />
              )}
              <h3 className="font-serif font-black text-emerald-950 text-sm tracking-wide uppercase">
                {institutionProfile.institutionName}
              </h3>
            </div>
            <div className="text-[11px] font-bold text-emerald-800">
              {institutionProfile.address || institutionProfile.place} (Reg No: {institutionProfile.regNo})
            </div>
            <div className="text-[10px] text-slate-500 tracking-wider uppercase font-semibold mt-0.5">
              Official Monthly Fee Collection Receipt Slip
            </div>
          </div>

          {/* Receipt Meta */}
          <div className="flex items-center justify-between text-[11px] pb-2 mb-2 border-b border-dashed border-slate-300">
            <div>
              <span className="text-slate-500">Receipt No: </span>
              <span className="font-mono font-bold text-slate-900">
                {data.receiptBook} / #{data.receiptNo}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Date: </span>
              <span className="font-bold text-slate-900">{data.date}</span>
            </div>
          </div>

          {/* Details */}
          <div className="space-y-2 text-xs mb-4">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Folio Number:</span>
              <span className="font-mono font-bold text-emerald-950 bg-emerald-100 px-2 py-0.5 rounded">
                {data.folio}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block mb-0.5">Received with thanks from:</span>
              <span className="font-bold text-slate-900 font-malayalam text-sm">
                {data.residentName}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Months Covered:</span>
              <span className="font-bold text-slate-900">{data.monthsSpan}</span>
            </div>
            {(data.paymentMode || data.refNo) && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-slate-200">
                <div>
                  <span className="text-slate-500">Mode: </span>
                  <span className="font-bold text-slate-900">
                    {data.paymentMode || 'Cash'}
                  </span>
                </div>
                {data.refNo && (
                  <div className="text-right">
                    <span className="text-slate-500">Ref / Reg No: </span>
                    <span className="font-mono font-bold text-slate-900 break-all">
                      {data.refNo}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Amount Box */}
          <div className="p-3 bg-emerald-950 text-white rounded-lg flex items-center justify-between mb-4 print:bg-slate-100 print:text-black print:border print:border-black">
            <span className="text-[11px] uppercase font-bold text-emerald-300 print:text-black">
              Total Amount Received:
            </span>
            <span className="text-lg font-black text-emerald-300 print:text-black">
              {formatCurrency(data.amount)}
            </span>
          </div>

          {/* Signature / Usthad Footer */}
          <div className="pt-3 border-t border-dashed border-slate-300 flex items-center justify-between text-[11px]">
            <div>
              <span className="text-slate-400 block text-[9px] uppercase">
                Payment Collector:
              </span>
              <span className="font-bold text-slate-800">{data.collector}</span>
            </div>
            <div className="text-right">
              <span className="text-slate-400 block text-[9px] uppercase">
                Official Signature:
              </span>
              <span className="font-serif italic text-emerald-900 font-semibold">
                Verified & Entered
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
