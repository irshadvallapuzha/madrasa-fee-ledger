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
  paymentMode?: 'Cash' | 'UPI';
  refNo?: string;
  amount: number;
}

function createStyledEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  styleText: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (styleText) el.setAttribute('style', styleText);
  if (text !== undefined) el.textContent = text;
  return el;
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
  cashTotal?: number;
  upiTotal?: number;
  totalFamilies: number;
  rows: ShareCollectionRow[];
}): string {
  const {
    institutionProfile,
    title,
    periodLabel,
    collectorLabel,
    totalAmount,
    cashTotal,
    upiTotal,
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
    cashTotal !== undefined && upiTotal !== undefined
      ? `Cash: *${formatCurrency(cashTotal)}* | UPI: *${formatCurrency(upiTotal)}*`
      : '',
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
      const modeTag =
        row.paymentMode === 'UPI' || row.refNo
          ? ` | ${row.paymentMode || 'UPI'}${row.refNo ? ` Ref:${row.refNo}` : ''}`
          : '';
      lines.push(
        `${idx + 1}. #${row.slNo} ${idTag}${row.residentName} — *${formatCurrency(row.amount)}* (${row.monthsCovered} | ${receiptRef}${modeTag}${staffStr}${dateStr})`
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

  const header = createStyledEl(
    'div',
    'border-bottom:2px solid #064e3b;padding-bottom:10px;margin-bottom:12px;text-align:center;'
  );
  const titleRow = createStyledEl(
    'div',
    'display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:4px;'
  );
  if (institutionProfile.logoUrl) {
    const img = createStyledEl(
      'img',
      'width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid #10b981;'
    );
    img.src = institutionProfile.logoUrl;
    img.alt = institutionProfile.institutionName;
    titleRow.appendChild(img);
  }
  titleRow.appendChild(
    createStyledEl(
      'h2',
      'margin:0;font-size:18px;font-weight:900;color:#022c22;text-transform:uppercase;',
      institutionProfile.institutionName
    )
  );
  header.appendChild(titleRow);
  header.appendChild(
    createStyledEl(
      'div',
      'font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;',
      `Reg No: ${institutionProfile.regNo} • ${institutionProfile.address || institutionProfile.place}`
    )
  );
  header.appendChild(
    createStyledEl(
      'div',
      'margin-top:6px;display:inline-block;padding:4px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;font-size:11px;font-weight:800;color:#065f46;text-transform:uppercase;',
      title
    )
  );
  container.appendChild(header);

  const summaryGrid = createStyledEl(
    'div',
    'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;font-size:11px;'
  );
  const addCard = (
    boxStyle: string,
    labelStyle: string,
    label: string,
    valStyle: string,
    val: string
  ) => {
    const card = createStyledEl('div', boxStyle);
    card.appendChild(createStyledEl('div', labelStyle, label));
    card.appendChild(createStyledEl('div', valStyle, val));
    summaryGrid.appendChild(card);
  };
  addCard(
    'padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;',
    'font-size:9px;color:#64748b;font-weight:700;text-transform:uppercase;',
    collectorLabel ? 'Collector' : 'Statement',
    'font-weight:800;color:#0f172a;margin-top:2px;',
    collectorLabel || title
  );
  addCard(
    'padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;',
    'font-size:9px;color:#64748b;font-weight:700;text-transform:uppercase;',
    'Period',
    'font-weight:800;color:#0f172a;margin-top:2px;',
    periodLabel
  );
  addCard(
    'padding:8px 10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;',
    'font-size:9px;color:#065f46;font-weight:700;text-transform:uppercase;',
    `Total Collected (${totalFamilies} Members)`,
    'font-size:15px;font-weight:900;color:#022c22;margin-top:2px;',
    formatCurrency(totalAmount)
  );
  container.appendChild(summaryGrid);

  const table = createStyledEl('table', 'width:100%;border-collapse:collapse;text-align:left;');
  const thead = document.createElement('thead');
  const headRow = createStyledEl(
    'tr',
    'background:#0f172a;color:#ffffff;font-size:10px;text-transform:uppercase;'
  );
  [
    { text: '#', style: 'padding:7px 6px;' },
    { text: 'Sl', style: 'padding:7px 6px;' },
    { text: 'Member Name', style: 'padding:7px 8px;' },
    { text: 'Receipt', style: 'padding:7px 8px;' },
    { text: 'Months / Details', style: 'padding:7px 8px;' },
    { text: 'Date', style: 'padding:7px 6px;' },
    { text: 'Amount', style: 'padding:7px 8px;text-align:right;' },
  ].forEach((h) => headRow.appendChild(createStyledEl('th', h.style, h.text)));
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach((r, idx) => {
    const tr = createStyledEl('tr', 'border-bottom:1px solid #e2e8f0;font-size:11px;');
    tr.appendChild(createStyledEl('td', 'padding:6px 6px;font-family:monospace;', String(idx + 1)));
    tr.appendChild(createStyledEl('td', 'padding:6px 6px;font-family:monospace;font-weight:700;', `#${r.slNo}`));
    tr.appendChild(createStyledEl('td', 'padding:6px 8px;font-weight:700;', r.residentName));
    tr.appendChild(
      createStyledEl(
        'td',
        'padding:6px 8px;font-family:monospace;',
        `${r.receiptBook}${r.receiptNo ? ` / #${r.receiptNo}` : ''}`
      )
    );
    const detailsTd = createStyledEl('td', 'padding:6px 8px;', r.monthsCovered);
    if (r.collectorName) {
      detailsTd.appendChild(
        createStyledEl('div', 'font-size:10px;color:#475569;', `By: ${r.collectorName}`)
      );
    }
    tr.appendChild(detailsTd);
    tr.appendChild(createStyledEl('td', 'padding:6px 6px;font-family:monospace;', r.date || '-'));
    tr.appendChild(
      createStyledEl(
        'td',
        'padding:6px 8px;text-align:right;font-weight:700;font-family:monospace;',
        formatCurrency(r.amount)
      )
    );
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  const tfoot = document.createElement('tfoot');
  const footRow = createStyledEl(
    'tr',
    'background:#f1f5f9;border-top:2px solid #0f172a;font-size:12px;font-weight:900;'
  );
  const labelCell = createStyledEl('td', 'padding:8px;text-align:right;', 'TOTAL COLLECTED:');
  labelCell.colSpan = 6;
  footRow.appendChild(labelCell);
  footRow.appendChild(
    createStyledEl(
      'td',
      'padding:8px;text-align:right;color:#064e3b;font-family:monospace;',
      formatCurrency(totalAmount)
    )
  );
  tfoot.appendChild(footRow);
  table.appendChild(tfoot);

  container.appendChild(table);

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
