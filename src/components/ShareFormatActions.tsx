import React, { useState, useRef, useEffect } from 'react';
import { Share2, FileText, MessageSquare, Loader2, ChevronDown } from 'lucide-react';

interface ShareFormatActionsProps {
  label?: string;
  onShareText: () => Promise<void> | void;
  onSharePdf: () => Promise<void> | void;
  compact?: boolean;
}

export const ShareFormatActions: React.FC<ShareFormatActionsProps> = ({
  label = 'Share',
  onShareText,
  onSharePdf,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [busyMode, setBusyMode] = useState<'pdf' | 'text' | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleRun = async (mode: 'pdf' | 'text') => {
    setBusyMode(mode);
    try {
      if (mode === 'pdf') {
        await onSharePdf();
      } else {
        await onShareText();
      }
    } finally {
      setBusyMode(null);
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative inline-block print:hidden">
      <button
        type="button"
        disabled={busyMode !== null}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-white font-bold transition cursor-pointer shadow-sm disabled:opacity-60 ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
        title="Share collected amount and details as PDF or Text"
      >
        {busyMode ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Share2 className="w-3.5 h-3.5" />
        )}
        <span>{busyMode === 'pdf' ? 'Creating PDF...' : label}</span>
        <ChevronDown className="w-3 h-3 opacity-80" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-52 bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl p-1.5 z-50 text-left animate-fadeIn">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Choose Share Format
          </div>
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => handleRun('pdf')}
            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-emerald-50 flex items-start gap-2 transition cursor-pointer"
          >
            <FileText className="w-4 h-4 text-emerald-700 mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-bold text-slate-900 text-xs block">Share / Save PDF</span>
              <span className="text-[10px] text-slate-500 block leading-tight">
                Formatted A4 PDF statement
              </span>
            </div>
          </button>
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => handleRun('text')}
            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-blue-50 flex items-start gap-2 transition cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-blue-700 mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-bold text-slate-900 text-xs block">Share as Text</span>
              <span className="text-[10px] text-slate-500 block leading-tight">
                WhatsApp &amp; plain text details
              </span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};
