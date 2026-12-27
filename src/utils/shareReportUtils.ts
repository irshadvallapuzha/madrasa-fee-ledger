import { InstitutionProfile } from '../types';
import { formatCurrency } from './feeCalculator';

export interface ShareCollectionRow {
  slNo: string | number;
  permanentId?: string;
  residentName: string;
  receiptBook: string;
  receiptNo: string;
  date: string;
  monthsCovered: string;
  collectorName?: string;
  amount: number;
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Builds detailed shareable plain-text report including total collected
 * amount and member-by-member collection rows.
 */
export function buildCollectionReportText(params: {
  institutionProfile: InstitutionProfile;
  title: string;
  periodLabel: string;
  collectorLabel?: string;
  totalAmount: number;
  totalFamilies: number;
  rows: ShareCollectionRow[];
}): string {
  const {
    institutionProfile,
    title,
    periodLabel,
    collectorLabel,
    totalAmount,
    totalFamilies,
    rows,
  } = params;

  const lines: string[] = [
    `*${institutionProfile.institutionName} (Reg No: ${institutionProfile.regNo})*`,
    institutionProfile.address || institutionProfile.place || '',
    `*${title}*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    collectorLabel ? `Collector: *${collectorLabel}*` : '',
    `Period: *${periodLabel}*`,
    `Total Collected: *${formatCurrency(totalAmount)}*`,
    `Total Receipts / Entries: *${rows.length}*`,
    `Members / Families: *${totalFamilies}*`,
    `━━━━━━━━━━━━━━━━━━━━`,
  ].filter(Boolean);

  if (rows.length > 0) {
    lines.push('*Collected Member Details:*');
    rows.forEach((row, idx) => {
      const idTag = row.permanentId ? `${row.permanentId} ` : '';
      const receiptRef = row.receiptNo ? `${row.receiptBook}/#${row.receiptNo}` : row.receiptBook;
      const dateStr = row.date ? ` | ${row.date}` : '';
      const staffStr = row.collectorName ? ` | ${row.collectorName}` : '';
      lines.push(
        `${idx + 1}. #${row.slNo} ${idTag}${row.residentName} — *${formatCurrency(row.amount)}* (${row.monthsCovered} | ${receiptRef}${staffStr}${dateStr})`
      );
    });
    lines.push(`━━━━━━━━━━━━━━━━━━━━`);
  }

  lines.push(`_Generated from Madrasa Fee Register System_`);
  return lines.join('\n');
}

/**
 * Shares plain text via mobile Web Share API or WhatsApp/Clipboard fallback.
 */
export async function shareAsText(params: {
  title: string;
  text: string;
  phone?: string;
}): Promise<{ method: 'native' | 'whatsapp' | 'clipboard'; message: string }> {
  const { title, text, phone } = params;

  if (phone) {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const waNum = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    window.open(
      `https://api.whatsapp.com/send?phone=${waNum}&text=${encodeURIComponent(text)}`,
      '_blank'
    );
    return { method: 'whatsapp', message: 'Opened WhatsApp chat with text summary.' };
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return { method: 'native', message: 'Shared text details cleanly.' };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { method: 'native', message: 'Share cancelled.' };
      }
    }
  }

  const encoded = encodeURIComponent(text);
  if (encoded.length <= 3500) {
    window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank');
    return { method: 'whatsapp', message: 'Opened WhatsApp share with full text details.' };
  }

  try {
    await navigator.clipboard?.writeText(text);
    const shortPreview = encodeURIComponent(
      text.split('\n').slice(0, 12).join('\n') + '\n...(Full list copied to clipboard — paste below)'
    );
    window.open(`https://api.whatsapp.com/send?text=${shortPreview}`, '_blank');
    return {
      method: 'clipboard',
      message: 'Full details copied to clipboard (large list); opened WhatsApp.',
    };
  } catch {
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(text.slice(0, 1600))}`,
      '_blank'
    );
    return { method: 'whatsapp', message: 'Opened WhatsApp share.' };
  }
}

/**
 * Captures a DOM element at clean printable width and exports/shares as multi-page A4 PDF.
 */
export async function shareOrDownloadPdfFromElement(params: {
  element: HTMLElement;
  fileName: string;
  title: string;
  mode?: 'share' | 'download';
}): Promise<{ method: 'shared' | 'downloaded' | 'cancelled'; fileName: string }> {
  const { element, fileName, title, mode = 'share' } = params;

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-12000px';
  wrapper.style.top = '0';
  wrapper.style.width = '794px';
  wrapper.style.background = '#ffffff';
  wrapper.style.padding = '20px';
  wrapper.style.zIndex = '-1';

  const clone = element.cloneNode(true) as HTMLElement;
  clone.style.maxHeight = 'none';
  clone.style.height = 'auto';
  clone.style.overflow = 'visible';
  clone.style.margin = '0';
  clone.style.boxShadow = 'none';

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ]);
    const canvas = await html2canvas(wrapper, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      windowWidth: 794,
    });

    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const printableWidth = pageWidth - margin * 2;
    const printableHeight = pageHeight - margin * 2;

    const imgWidth = printableWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgHeight;
    let position = margin;

    pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
    heightLeft -= printableHeight;

    while (heightLeft > 0) {
      position = heightLeft - imgHeight + margin;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
      heightLeft -= printableHeight;
    }

    if (
      mode === 'share' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function'
    ) {
      const pdfBlob = pdf.output('blob');
      const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });
      if (navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            files: [pdfFile],
            title,
          });
          return { method: 'shared', fileName };
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            return { method: 'cancelled', fileName };
          }
        }
      }
    }

    pdf.save(fileName);
    return { method: 'downloaded', fileName };
  } finally {
    document.body.removeChild(wrapper);
  }
}

/**
 * Generates an offscreen styled PDF report directly from collection table rows
 * and shares/downloads it cleanly.
 */
export async function shareCollectionRowsAsPdf(params: {
  institutionProfile: InstitutionProfile;
  title: string;
  periodLabel: string;
  collectorLabel?: string;
  totalAmount: number;
  totalFamilies: number;
  rows: ShareCollectionRow[];
  fileName: string;
  mode?: 'share' | 'download';
}): Promise<{ method: 'shared' | 'downloaded' | 'cancelled'; fileName: string }> {
  const {
    institutionProfile,
    title,
    periodLabel,
    collectorLabel,
    totalAmount,
    totalFamilies,
    rows,
    fileName,
    mode = 'share',
  } = params;

  const container = document.createElement('div');
  container.style.fontFamily = 'sans-serif';
  container.style.color = '#0f172a';
  container.style.background = '#ffffff';

  const logoHtml = institutionProfile.logoUrl
    ? `<img src="${institutionProfile.logoUrl}" style="width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid #10b981;" />`
    : '';

  const rowsHtml = rows
    .map(
      (r, idx) => `
      <tr style="border-bottom:1px solid #e2e8f0;font-size:11px;">
        <td style="padding:6px 6px;font-family:monospace;">${idx + 1}</td>
        <td style="padding:6px 6px;font-family:monospace;font-weight:700;">#${escapeHtml(String(r.slNo))}</td>
        <td style="padding:6px 8px;font-weight:700;">${escapeHtml(r.residentName)}</td>
        <td style="padding:6px 8px;font-family:monospace;">${escapeHtml(r.receiptBook)}${r.receiptNo ? ` / #${escapeHtml(r.receiptNo)}` : ''}</td>
        <td style="padding:6px 8px;">${escapeHtml(r.monthsCovered)}${r.collectorName ? `<div style="font-size:10px;color:#475569;">By: ${escapeHtml(r.collectorName)}</div>` : ''}</td>
        <td style="padding:6px 6px;font-family:monospace;">${escapeHtml(r.date || '-')}</td>
        <td style="padding:6px 8px;text-align:right;font-weight:700;font-family:monospace;">${escapeHtml(formatCurrency(r.amount))}</td>
      </tr>`
    )
    .join('');

  container.innerHTML = `
    <div style="border-bottom:2px solid #064e3b;padding-bottom:10px;margin-bottom:12px;text-align:center;">
      <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:4px;">
        ${logoHtml}
        <h2 style="margin:0;font-size:18px;font-weight:900;color:#022c22;text-transform:uppercase;">${escapeHtml(institutionProfile.institutionName)}</h2>
      </div>
      <div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">
        Reg No: ${escapeHtml(institutionProfile.regNo)} • ${escapeHtml(institutionProfile.address || institutionProfile.place)}
      </div>
      <div style="margin-top:6px;display:inline-block;padding:4px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;font-size:11px;font-weight:800;color:#065f46;text-transform:uppercase;">
        ${escapeHtml(title)}
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;font-size:11px;">
      <div style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <div style="font-size:9px;color:#64748b;font-weight:700;text-transform:uppercase;">${collectorLabel ? 'Collector' : 'Statement'}</div>
        <div style="font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(collectorLabel || title)}</div>
      </div>
      <div style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <div style="font-size:9px;color:#64748b;font-weight:700;text-transform:uppercase;">Period</div>
        <div style="font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(periodLabel)}</div>
      </div>
      <div style="padding:8px 10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;">
        <div style="font-size:9px;color:#065f46;font-weight:700;text-transform:uppercase;">Total Collected (${totalFamilies} Members)</div>
        <div style="font-size:15px;font-weight:900;color:#022c22;margin-top:2px;">${escapeHtml(formatCurrency(totalAmount))}</div>
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;text-align:left;">
      <thead>
        <tr style="background:#0f172a;color:#ffffff;font-size:10px;text-transform:uppercase;">
          <th style="padding:7px 6px;">#</th>
          <th style="padding:7px 6px;">Sl</th>
          <th style="padding:7px 8px;">Member Name</th>
          <th style="padding:7px 8px;">Receipt</th>
          <th style="padding:7px 8px;">Months / Details</th>
          <th style="padding:7px 6px;">Date</th>
          <th style="padding:7px 8px;text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr style="background:#f1f5f9;border-top:2px solid #0f172a;font-size:12px;font-weight:900;">
          <td colspan="6" style="padding:8px;text-align:right;">TOTAL COLLECTED:</td>
          <td style="padding:8px;text-align:right;color:#064e3b;font-family:monospace;">${escapeHtml(formatCurrency(totalAmount))}</td>
        </tr>
      </tfoot>
    </table>
  `;

  document.body.appendChild(container);
  try {
    return await shareOrDownloadPdfFromElement({
      element: container,
      fileName,
      title,
      mode,
    });
  } finally {
    document.body.removeChild(container);
  }
}
