import React, { useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { Resident, Student, MONTH_NAMES } from '../../types';
import { getFeeRuleForYear } from '../../utils/feeCalculator';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  X,
  Users,
  Eye,
  Info,
  ClipboardPaste,
  HelpCircle,
  AlertTriangle,
} from 'lucide-react';

interface BulkMemberImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BulkMemberImportModal: React.FC<BulkMemberImportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { selectedYear, feeRules, bulkImportResidents } = useMadrasa();

  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('paste');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [pastedText, setPastedText] = useState<string>('');
  const [parsedMembers, setParsedMembers] = useState<Resident[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showFontGuide, setShowFontGuide] = useState<boolean>(false);

  const yearRule = getFeeRuleForYear(selectedYear, feeRules);

  if (!isOpen) return null;

  // 1. Download Sample CSV Template matching physical book structure
  const handleDownloadSample = () => {
    const headers = [
      'Sl_No_2026',
      'Family_Head_Name',
      'House_Name',
      'Phone_WhatsApp',
      'Monthly_Fee_Rate',
      'Paid_Up_To_2026',
      'Previous_Years_Pending_Dues',
      'Sl_No_2025',
    ];

    const sampleRows = [
      ['1', 'ഷമീർ ടി പി', 'തറമ്മൽ', '9895011223', '150', 'September', '0', '1'],
      ['2', 'Muhammed Sidheeq', 'കളത്തിൽ', '9447123456', '300', 'June', '450', '3'],
      ['3', 'അബ്ദുൽ ഖാദർ വി', 'വള്ളാപ്പുഴ', '9846123456', '100', 'None', '0', '2'],
      ['4', 'ഹംസ വലിയപീടികേക്കൽ', 'കുറ്റിക്കോട്', '9744112233', '150', 'October', '150', '4'],
    ];

    const csvContent =
      '\uFEFF' +
      [
        headers.join(','),
        ...sampleRows.map((row) =>
          row.map((val) => `"${val.replace(/"/g, '""')}"`).join(',')
        ),
      ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Madrasa_3774_Register_Import_Template.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Core parser supporting CSV, Tab-delimited (Excel copy-paste), and Semicolon formats
  const parseRawTextData = (rawText: string) => {
    setErrorMsg(null);
    setWarningMsg(null);

    if (!rawText || !rawText.trim()) {
      setParsedMembers([]);
      return;
    }

    // Check if uploaded file is binary Excel (.xlsx / .xls)
    if (rawText.startsWith('PK\x03\x04') || rawText.includes('workbook.xml') || rawText.includes('[Content_Types].xml')) {
      setErrorMsg(
        '⚠️ You uploaded an Excel .xlsx binary file directly. Web browsers cannot parse raw .xlsx files directly. ' +
        'EASY FIX: Open your file in Excel, select your rows, press Ctrl+C, click the "📋 Paste from Excel" tab above, and press Ctrl+V!'
      );
      setParsedMembers([]);
      return;
    }

    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    if (lines.length === 0) {
      setErrorMsg('No data rows found in the input.');
      setParsedMembers([]);
      return;
    }

    // Detect delimiter: tab (Excel copy), comma (CSV), or semicolon
    const firstLine = lines[0];
    let delimiter = ',';
    if (firstLine.includes('\t')) {
      delimiter = '\t';
    } else if (firstLine.includes(';') && !firstLine.includes(',')) {
      delimiter = ';';
    }

    const splitLine = (line: string, delim: string): string[] => {
      if (delim === '\t') {
        return line.split('\t').map((s) => s.trim().replace(/^["']|["']$/g, ''));
      }
      if (delim === ';') {
        return line.split(';').map((s) => s.trim().replace(/^["']|["']$/g, ''));
      }
      // Standard CSV parsing with quote awareness
      const regex = /(?:,|\n|^)("(?:(?:"")*[^"]*)*"|[^",\n]*|(?:\n|$))/g;
      const matches: string[] = [];
      let match;
      while ((match = regex.exec(line))) {
        let val = match[1] || '';
        if (val.startsWith('"') && val.endsWith('"')) {
          val = val.substring(1, val.length - 1).replace(/""/g, '"');
        }
        matches.push(val.trim());
        if (regex.lastIndex >= line.length) break;
      }
      return matches;
    };

    const rawRows = lines.map((l) => splitLine(l, delimiter));
    if (rawRows.length === 0) {
      setErrorMsg('Could not parse any columns from the input.');
      setParsedMembers([]);
      return;
    }

    // Header Detection
    const headerRow = rawRows[0].map((s) => s.toLowerCase().trim());
    const hasHeader = headerRow.some((s) =>
      /name|family|head|resident|പേര്|നാമം|sl|serial|no|house|fee|phone|rate|arrear/.test(s)
    );

    let nameCol = -1;
    let slCol = -1;
    let houseCol = -1;
    let phoneCol = -1;
    let feeCol = -1;
    let paidCol = -1;
    let arrearsCol = -1;
    let sl2025Col = -1;
    let studentsCol = -1;

    let startRow = 0;

    if (hasHeader) {
      startRow = 1;
      headerRow.forEach((h, idx) => {
        if (/name|family|head|resident|പേര്|നാമം|അംഗം/.test(h) && !/student|child/.test(h) && nameCol === -1) {
          nameCol = idx;
        } else if (/^sl|^no|^serial|നമ്പർ|ക്രമ|folio/.test(h) && slCol === -1) {
          slCol = idx;
        } else if (/house|veedu|വീട്|തറവാട്|address|സ്ഥലം/.test(h) && houseCol === -1) {
          houseCol = idx;
        } else if (/phone|mobile|whatsapp|contact|ഫോൺ/.test(h) && phoneCol === -1) {
          phoneCol = idx;
        } else if (/fee|rate|amount|monthly|ഫീസ്|തുക/.test(h) && feeCol === -1) {
          feeCol = idx;
        } else if (/paid|status|up_to|മാസം/.test(h) && paidCol === -1) {
          paidCol = idx;
        } else if (/arrear|due|old|prev|കുടിശ്ശിക/.test(h) && arrearsCol === -1) {
          arrearsCol = idx;
        } else if (/2025|old_sl|prev_sl/.test(h) && sl2025Col === -1) {
          sl2025Col = idx;
        } else if (/student|child|കുട്ടി|വിദ്യാർത്ഥി/.test(h) && studentsCol === -1) {
          studentsCol = idx;
        }
      });
    }

    // Fallback Column Indices if headers are absent or unmatched
    if (nameCol === -1) {
      const sample = rawRows[startRow] || [];
      if (sample.length > 0 && isNaN(parseInt(sample[0], 10)) && sample[0]) {
        nameCol = 0;
        slCol = -1;
        houseCol = 1;
        phoneCol = 2;
        feeCol = 3;
        paidCol = 4;
        arrearsCol = 5;
      } else {
        slCol = 0;
        nameCol = 1;
        houseCol = 2;
        phoneCol = 3;
        feeCol = 4;
        paidCol = 5;
        arrearsCol = 6;
        sl2025Col = 7;
      }
    }

    const parsed: Resident[] = [];
    let containsAnsiQuestionMarks = false;

    for (let i = startRow; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (row.length === 0 || row.every((c) => !c)) continue;

      let slNo = slCol >= 0 ? parseInt(row[slCol], 10) : NaN;
      if (isNaN(slNo) || slNo <= 0) {
        slNo = parsed.length + 1;
      }

      let name = nameCol >= 0 && nameCol < row.length ? row[nameCol] : '';

      // If name is still empty, look for the first non-numeric text column
      if (!name) {
        for (let colIdx = 0; colIdx < row.length; colIdx++) {
          if (colIdx !== slCol && row[colIdx] && isNaN(Number(row[colIdx]))) {
            name = row[colIdx];
            break;
          }
        }
      }

      if (!name) continue;

      if (name.includes('???') || name === '?') {
        containsAnsiQuestionMarks = true;
      }

      const houseName = houseCol >= 0 && houseCol < row.length ? row[houseCol] : '';
      const phone = phoneCol >= 0 && phoneCol < row.length ? row[phoneCol] : '';
      const monthlyFeeRate =
        feeCol >= 0 && feeCol < row.length
          ? parseFloat(row[feeCol]) || yearRule.mahalluFee
          : yearRule.mahalluFee;
      const paidUpTo = paidCol >= 0 && paidCol < row.length ? row[paidCol] : '';
      const previousArrears = arrearsCol >= 0 && arrearsCol < row.length ? parseFloat(row[arrearsCol]) || 0 : 0;
      const slNo2025 = sl2025Col >= 0 && sl2025Col < row.length ? parseInt(row[sl2025Col], 10) || slNo : slNo;
      const rawStudentsText = studentsCol >= 0 && studentsCol < row.length ? row[studentsCol] : '';

      // Build student records from Student_Names column or deduce from monthly fee rate
      const students: Student[] = [];
      const explicitStudentNames = rawStudentsText
        .split(/[,/|]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (explicitStudentNames.length > 0) {
        explicitStudentNames.forEach((stdName, idx) => {
          students.push({
            id: `std_imp_${slNo}_${idx + 1}`,
            name: stdName,
            class: `Class ${(idx % 10) + 1}`,
            joinedYear: selectedYear,
            joinedMonthIdx: 0,
            stoppedYear: null,
            stoppedMonthIdx: null,
          });
        });
      } else if (monthlyFeeRate >= yearRule.studentFee) {
        const studentCount = Math.floor(monthlyFeeRate / yearRule.studentFee);
        for (let c = 1; c <= studentCount; c++) {
          students.push({
            id: `std_imp_${slNo}_${c}`,
            name: `Student ${c}`,
            class: `Class ${Math.min(10, c)}`,
            joinedYear: selectedYear,
            joinedMonthIdx: 0,
            stoppedYear: null,
            stoppedMonthIdx: null,
          });
        }
      }

      // Build Paid Months from "Paid_Up_To_2026"
      const monthsObj: Resident['months'] = {};
      if (paidUpTo.trim() && paidUpTo.toLowerCase() !== 'none' && paidUpTo !== '0') {
        let maxMonthIdx = -1;
        const cleaned = paidUpTo.toLowerCase();

        MONTH_NAMES.forEach((mName, mIdx) => {
          if (
            cleaned.includes(mName.toLowerCase()) ||
            cleaned.startsWith(mName.substring(0, 3).toLowerCase())
          ) {
            maxMonthIdx = Math.max(maxMonthIdx, mIdx);
          }
        });

        if (maxMonthIdx === -1 && !isNaN(parseInt(paidUpTo, 10))) {
          maxMonthIdx = Math.min(11, Math.max(0, parseInt(paidUpTo, 10) - 1));
        }

        if (maxMonthIdx >= 0) {
          for (let m = 0; m <= maxMonthIdx; m++) {
            const key = `${MONTH_NAMES[m]} ${selectedYear}`;
            monthsObj[key] = {
              paid: true,
              amount: monthlyFeeRate,
              date: `${selectedYear}-01-01`,
              staff: 'Physical Register Entry',
              receiptBook: 'Hard Copy',
              receiptSheet: 'Migrated',
            };
          }
        }
      }

      const resident: Resident = {
        id: String(slNo),
        permanentId: `PF-${String(slNo).padStart(3, '0')}`,
        serialNumber: slNo,
        formattedSerial: `${selectedYear}/${slNo}`,
        name,
        houseName,
        phone,
        students,
        openingArrears: previousArrears,
        months: monthsObj,
        yearlySerials: {
          [selectedYear]: slNo,
          2025: slNo2025,
        },
      };

      parsed.push(resident);
    }

    if (parsed.length === 0) {
      setErrorMsg('No valid member rows could be recognized. Please check that names are present.');
      setParsedMembers([]);
    } else {
      setParsedMembers(parsed);
      if (containsAnsiQuestionMarks) {
        setWarningMsg(
          '⚠️ Excel ANSI Encoding Detected: Member names contain question marks "???". ' +
          'This happens when Microsoft Excel saves in standard ANSI CSV instead of Unicode UTF-8. ' +
          'SOLUTION: Copy your rows directly in Excel (Ctrl+C) and paste into the "📋 Paste from Excel" tab!'
        );
      }
    }
  };

  // 2. Parse Uploaded File
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);

    // Read as binary check or UTF-8 text
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        parseRawTextData(text);
      } catch (err: any) {
        setErrorMsg(`Failed to parse file: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  // 3. Handle Paste Change
  const handlePasteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPastedText(val);
    parseRawTextData(val);
  };

  // 4. Confirm and Save
  const handleConfirmImport = () => {
    if (parsedMembers.length === 0) return;

    const res = bulkImportResidents(parsedMembers, importMode);
    setSuccessMsg(`Successfully imported ${res.count} members into the ledger!`);
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full flex flex-col max-h-[94dvh] sm:max-h-[90vh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header (Pinned Top) */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-950/40 flex-shrink-0">
              <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold tracking-tight text-white flex items-center gap-2 flex-wrap">
                <span>Bulk Member Excel & CSV Import</span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-semibold">
                  Register Year {selectedYear}
                </span>
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Copy-paste from Excel or upload your CSV/TSV register records
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notifications & Warning Banners (Pinned under header) */}
        {errorMsg && (
          <div className="bg-red-600 text-white px-4 py-2 text-xs font-semibold flex items-center gap-2 flex-shrink-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {warningMsg && (
          <div className="bg-blue-700 text-white px-4 py-2 text-xs font-semibold flex items-center gap-2 flex-shrink-0">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 text-sky-200" />
            <span>{warningMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-semibold flex items-center gap-2 flex-shrink-0">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Scrollable Middle Container (So Footer Upload/Import Button is ALWAYS visible at 100% zoom!) */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          {/* Adobe Caslon Pro & Font Compatibility Explainer Accordion (Collapsed by default to save vertical space) */}
          <div className="bg-slate-900 text-slate-200 border-b border-slate-800 px-4 py-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-emerald-400">
                <HelpCircle className="w-4 h-4 flex-shrink-0" />
                <span>Why Names Might Not Show & Font Compatibility (Adobe Caslon Pro)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFontGuide(!showFontGuide)}
                className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer flex-shrink-0"
              >
                {showFontGuide ? 'Hide Guide ▲' : 'Show Guide ▼'}
              </button>
            </div>

            {showFontGuide && (
              <div className="mt-2 space-y-1.5 text-slate-300 text-[11px] leading-relaxed border-t border-slate-800 pt-2">
                <p>
                  <strong className="text-white">1. Adobe Caslon Pro Font:</strong> Adobe Caslon Pro is a prestigious Latin/English serif typeface. Because it does not contain native Malayalam glyphs, Malayalam names must be linked with a Malayalam companion font (like <em>Noto Sans Malayalam</em>). We have configured the app so <strong>English names render in Adobe Caslon Pro</strong> while <strong>Malayalam names render seamlessly in Noto Sans</strong> without disappearing!
                </p>
                <p>
                  <strong className="text-white">2. Excel Saving Issue (ANSI vs UTF-8):</strong> If you exported a CSV from Microsoft Excel on Windows, Excel saves in standard <em>ANSI / Windows-1252</em> by default, which converts Malayalam characters to question marks (<code>???</code>). To fix this in Excel, choose <strong>Save As ➔ CSV UTF-8 (Comma delimited) (*.csv)</strong>.
                </p>
                <p>
                  <strong className="text-emerald-300">3. Recommended Method (Direct Copy-Paste):</strong> Simply select your table in Excel, press <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-white font-mono">Ctrl+C</kbd>, stay on <strong>&quot;📋 Paste from Excel&quot;</strong> below, and press <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-white font-mono">Ctrl+V</kbd>!
                </p>
              </div>
            )}
          </div>

          {/* Input Methods Switcher (Paste vs File Upload) */}
          <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="inline-flex bg-slate-200 p-0.5 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab('paste')}
                  className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'paste'
                      ? 'bg-slate-900 text-emerald-400 font-bold shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>📋 Paste from Excel / Sheets (Easiest)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'upload'
                      ? 'bg-slate-900 text-emerald-400 font-bold shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>📁 Upload CSV / TSV File</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadSample}
                className="py-1.5 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Download Sample CSV Template</span>
              </button>
            </div>

            {activeTab === 'paste' ? (
              /* TAB 1: PASTE FROM EXCEL */
              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-1 text-xs">
                  <label className="font-bold text-slate-800 flex items-center gap-1">
                    <span>Paste copied rows from Excel (Ctrl+V):</span>
                  </label>
                  <span className="text-slate-500 text-[11px]">
                    Columns: Sl #, Name, House, Phone, Monthly Fee, Paid Up To (Optional: Student Names)
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={pastedText}
                  onChange={handlePasteChange}
                  placeholder={"Select rows in Excel, press Ctrl+C, and paste here (Ctrl+V)...\n\nExample:\n1\tഷമീർ ടി പി\tതറമ്മൽ\t9895011223\t150\tSeptember\n2\tMuhammed Sidheeq\tകളത്തിൽ\t9447123456\t300\tJune"}
                  className="w-full p-2.5 font-mono text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none shadow-inner"
                />
              </div>
            ) : (
              /* TAB 2: UPLOAD CSV FILE */
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-slate-800 block mb-0.5">
                    Select CSV, TSV or Text File
                  </span>
                  <p className="text-xs text-slate-500">
                    Make sure your file was saved as <strong>CSV UTF-8 (Comma delimited)</strong> if exported from Excel.
                  </p>
                </div>
                <label className="py-2 px-4 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-sm flex-shrink-0">
                  <Upload className="w-4 h-4" />
                  <span>{fileName ? `Selected: ${fileName}` : 'Choose File to Upload'}</span>
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* Import Mode Radio */}
            {parsedMembers.length > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-700" />
                  <span>Import Mode:</span>
                </span>
                <div className="flex items-center gap-4 flex-wrap">
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="radio"
                      name="importMode"
                      value="append"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="text-emerald-700"
                    />
                    <span>Append to existing members</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-rose-800">
                    <input
                      type="radio"
                      name="importMode"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="text-rose-700"
                    />
                    <span>Replace entire registry</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Preview Table */}
          <div className="p-3.5 sm:p-4">
            {parsedMembers.length === 0 ? (
              <div className="p-6 sm:p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-500" />
                <p className="font-semibold text-sm text-slate-600">No member records loaded yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Copy your columns in Excel and paste them into the box above, or upload a CSV file.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Eye className="w-4 h-4 text-emerald-700" />
                      <span>Preview Data ({parsedMembers.length} Members Recognized):</span>
                    </span>
                    <span className="text-[11px] text-emerald-800 font-semibold bg-emerald-100 px-2 py-0.5 rounded">
                      ✓ Ready to Import
                    </span>
                  </div>
                  <span className="text-[11px] text-blue-700 font-medium flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Auto-added students (Student 1, 2...) can be renamed anytime by Admin.</span>
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">2026 Sl #</th>
                        <th className="py-2 px-3">Permanent Folio</th>
                        <th className="py-2 px-3">Family Head Name</th>
                        <th className="py-2 px-3">House</th>
                        <th className="py-2 px-3">Phone</th>
                        <th className="py-2 px-3 text-center">Monthly Rate / Students</th>
                        <th className="py-2 px-3">2026 Paid Status</th>
                        <th className="py-2 px-3 text-right">Old Arrears (₹)</th>
                        <th className="py-2 px-3 text-center">2025 Sl #</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedMembers.map((m) => {
                        const paidKeys = Object.keys(m.months || {});
                        const monthlyRate =
                          m.students.length > 0
                            ? m.students.length * yearRule.studentFee
                            : yearRule.mahalluFee;

                        return (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono font-bold text-slate-800">#{m.serialNumber}</td>
                            <td className="py-2 px-3 font-mono text-emerald-800 font-semibold">{m.permanentId}</td>
                            <td className="py-2 px-3 font-bold text-slate-900 font-malayalam text-sm">
                              {m.name}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{m.houseName || '—'}</td>
                            <td className="py-2 px-3 font-mono text-slate-600">{m.phone || '—'}</td>
                            <td className="py-2 px-3 text-center">
                              <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-bold">
                                ₹{monthlyRate}/mo
                              </span>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {m.students.length > 0
                                  ? `${m.students.length} Std (${m.students.map((s) => s.name).join(', ')})`
                                  : 'Mahallu'}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              {paidKeys.length > 0 ? (
                                <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded text-[10px] font-bold">
                                  Paid up to {MONTH_NAMES[paidKeys.length - 1]} ({paidKeys.length} Mos)
                                </span>
                              ) : (
                                <span className="text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded text-[10px] font-medium">
                                  Unpaid (All 12 Mos Due)
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                              {m.openingArrears && m.openingArrears > 0 ? (
                                <span className="text-rose-700">₹{m.openingArrears}</span>
                              ) : (
                                <span className="text-slate-400">₹0</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-slate-600">
                              #{m.yearlySerials?.[2025] || m.serialNumber}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer (Always Pinned Bottom — 100% Visible at 100% Zoom) */}
        <div className="bg-slate-100 px-4 py-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2.5 flex-shrink-0">
          <div className="text-xs text-slate-600 font-medium">
            {parsedMembers.length > 0
              ? `Ready to upload & import ${parsedMembers.length} families into the registry.`
              : 'Paste columns from Excel or upload a file to enable import.'}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex-1 sm:flex-none cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={parsedMembers.length === 0}
              onClick={handleConfirmImport}
              className={`px-5 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all flex-1 sm:flex-none ${
                parsedMembers.length > 0
                  ? 'bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 text-white shadow-emerald-900/20 active:scale-[0.98] cursor-pointer'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>
                UPLOAD & IMPORT {parsedMembers.length} MEMBERS
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
