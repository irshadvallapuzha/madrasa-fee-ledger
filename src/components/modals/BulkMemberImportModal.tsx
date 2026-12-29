import React, { useState, useMemo, useEffect } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { Resident, Student, MONTH_NAMES } from '../../types';
import {
  BulkParsedResidentInput,
  findMatchingResidentForImport,
  getFeeRuleForYear,
} from '../../utils/feeCalculator';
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
  Calendar,
} from 'lucide-react';

interface BulkMemberImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BulkMemberImportModal: React.FC<BulkMemberImportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { residents, years, selectedYear, feeRules, getMemberSerialForYear, bulkImportResidents } = useMadrasa();

  const selectableYears = useMemo(() => {
    const base = [2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027];
    return Array.from(new Set([...base, ...years])).sort((a, b) => a - b);
  }, [years]);

  const [importYear, setImportYear] = useState<number>(selectedYear);
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('paste');
  const [importMode, setImportMode] = useState<'update_year' | 'append' | 'replace'>(
    residents.length > 0 ? 'update_year' : 'append'
  );
  const [matchBy, setMatchBy] = useState<'name_id' | 'serial'>('name_id');
  const [addUnmatched, setAddUnmatched] = useState<boolean>(true);
  const [updateContactDetails, setUpdateContactDetails] = useState<boolean>(true);
  const [updateYearStudents, setUpdateYearStudents] = useState<boolean>(true);

  const [pastedText, setPastedText] = useState<string>('');
  const [rawInputText, setRawInputText] = useState<string>('');
  const [parsedMembers, setParsedMembers] = useState<BulkParsedResidentInput[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showFontGuide, setShowFontGuide] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setImportYear(selectedYear);
    setImportMode(residents.length > 0 ? 'update_year' : 'append');
    setErrorMsg(null);
    setWarningMsg(null);
    setSuccessMsg(null);
  }, [isOpen, selectedYear, residents.length]);

  const yearRule = getFeeRuleForYear(importYear, feeRules);

  // Core parser supporting CSV, Tab-delimited (Excel copy-paste), and Semicolon formats
  const parseRawTextData = (rawText: string, targetYear: number = importYear) => {
    setErrorMsg(null);
    setWarningMsg(null);

    const activeRule = getFeeRuleForYear(targetYear, feeRules);

    if (!rawText || !rawText.trim()) {
      setParsedMembers([]);
      return;
    }

    if (
      rawText.startsWith('PK\x03\x04') ||
      rawText.includes('workbook.xml') ||
      rawText.includes('[Content_Types].xml')
    ) {
      setErrorMsg(
        '⚠️ You uploaded an Excel .xlsx binary file directly. Web browsers cannot parse raw .xlsx files directly. ' +
          'EASY FIX: Open your file in Excel, select your rows, press Ctrl+C, click the "📋 Paste from Excel" tab above, and press Ctrl+V!'
      );
      setParsedMembers([]);
      return;
    }

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      setErrorMsg('No data rows found in the input.');
      setParsedMembers([]);
      return;
    }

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
      /name|family|head|resident|പേര്|നാമം|sl|serial|no|house|fee|phone|rate|arrear|perm/.test(
        s
      )
    );

    let nameCol = -1;
    let slCol = -1;
    let permIdCol = -1;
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
        if (/perm.*id|permanent|pf_?id/.test(h) && permIdCol === -1) {
          permIdCol = idx;
        } else if (
          /name|family|head|resident|പേര്|നാമം|അംഗം/.test(h) &&
          !/student|child/.test(h) &&
          nameCol === -1
        ) {
          nameCol = idx;
        } else if (/^sl|^no|^serial|നമ്പർ|ക്രമ/.test(h) && slCol === -1) {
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

    const parsed: BulkParsedResidentInput[] = [];
    let containsAnsiQuestionMarks = false;

    for (let i = startRow; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (row.length === 0 || row.every((c) => !c)) continue;

      const parsedSl = slCol >= 0 ? parseInt(row[slCol], 10) : NaN;
      const hasExplicitSerial = !isNaN(parsedSl) && parsedSl > 0;
      const slNo = hasExplicitSerial ? parsedSl : parsed.length + 1;

      const rawPerm =
        permIdCol >= 0 && permIdCol < row.length ? row[permIdCol].trim() : '';
      const hasExplicitPermanentId = Boolean(rawPerm);

      let name = nameCol >= 0 && nameCol < row.length ? row[nameCol] : '';
      if (!name) {
        for (let colIdx = 0; colIdx < row.length; colIdx++) {
          if (
            colIdx !== slCol &&
            colIdx !== permIdCol &&
            row[colIdx] &&
            isNaN(Number(row[colIdx]))
          ) {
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
      const rawFeeStr = feeCol >= 0 && feeCol < row.length ? row[feeCol].trim() : '';
      const hasExplicitFee = Boolean(rawFeeStr);
      const lowerFeeStr = rawFeeStr.toLowerCase();
      const parsedFeeVal = parseFloat(rawFeeStr);
      const isExemptNoMahallu =
        hasExplicitFee &&
        (lowerFeeStr.includes('no mahallu') ||
          lowerFeeStr.includes('exempt') ||
          lowerFeeStr.includes('student only') ||
          (!Number.isNaN(parsedFeeVal) && parsedFeeVal === 0));
      const monthlyFeeRate = hasExplicitFee
        ? isExemptNoMahallu
          ? 0
          : parsedFeeVal || activeRule.mahalluFee
        : activeRule.mahalluFee;
      const paidUpTo = paidCol >= 0 && paidCol < row.length ? row[paidCol] : '';
      const previousArrears =
        arrearsCol >= 0 && arrearsCol < row.length ? parseFloat(row[arrearsCol]) || 0 : 0;
      const slNo2025 =
        sl2025Col >= 0 && sl2025Col < row.length
          ? parseInt(row[sl2025Col], 10) || slNo
          : slNo;
      const rawStudentsText =
        studentsCol >= 0 && studentsCol < row.length ? row[studentsCol] : '';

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
            joinedYear: targetYear,
            joinedMonthIdx: 0,
            stoppedYear: null,
            stoppedMonthIdx: null,
          });
        });
      } else if (hasExplicitFee && monthlyFeeRate >= activeRule.studentFee) {
        const studentCount = Math.floor(monthlyFeeRate / activeRule.studentFee);
        for (let c = 1; c <= studentCount; c++) {
          students.push({
            id: `std_imp_${slNo}_${c}`,
            name: `Student ${c}`,
            class: `Class ${Math.min(10, c)}`,
            joinedYear: targetYear,
            joinedMonthIdx: 0,
            stoppedYear: null,
            stoppedMonthIdx: null,
          });
        }
      }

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
            const key = `${MONTH_NAMES[m]} ${targetYear}`;
            monthsObj[key] = {
              paid: true,
              amount: monthlyFeeRate,
              date: `${targetYear}-01-01`,
              staff: 'Physical Register Entry',
              receiptBook: 'Hard Copy',
              receiptSheet: 'Migrated',
            };
          }
        }
      }

      const yearlySerials: Record<number, number> = {
        [targetYear]: slNo,
      };
      if (sl2025Col >= 0 && row[sl2025Col]?.trim()) {
        yearlySerials[2025] = slNo2025;
      }

      const resident: BulkParsedResidentInput = {
        id: String(slNo),
        permanentId: hasExplicitPermanentId
          ? rawPerm
          : `PF-${String(slNo).padStart(3, '0')}`,
        serialNumber: slNo,
        formattedSerial: `${targetYear}/${slNo}`,
        name,
        houseName,
        phone,
        students,
        openingArrears: previousArrears,
        exemptMahalluFee: isExemptNoMahallu ? true : undefined,
        months: monthsObj,
        yearlySerials,
        hasExplicitPermanentId,
        hasExplicitSerial,
        hasExplicitStudentsInfo: explicitStudentNames.length > 0 || hasExplicitFee,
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

  const handleImportYearChange = (nextYr: number) => {
    setImportYear(nextYr);
    if (rawInputText.trim()) {
      parseRawTextData(rawInputText, nextYr);
    }
  };

  const handleDownloadSample = () => {
    const headers = [
      `Sl_No_${importYear}`,
      'Family_Head_Name',
      'House_Name',
      'Phone_WhatsApp',
      'Monthly_Fee_Rate',
      `Paid_Up_To_${importYear}`,
      'Previous_Years_Pending_Dues',
    ];

    const sampleRows = [
      ['1', 'ഷമീർ ടി പി', 'തറമ്മൽ', '9895011223', String(yearRule.studentFee), 'December', '0'],
      ['2', 'Muhammed Sidheeq', 'കളത്തിൽ', '9447123456', String(yearRule.studentFee * 2), 'June', '0'],
      ['3', 'അബ്ദുൽ ഖാദർ വി', 'വള്ളാപ്പുഴ', '9846123456', String(yearRule.mahalluFee), 'None', '0'],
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
    link.download = `Madrasa_3774_${importYear}_Import_Template.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        setRawInputText(text);
        parseRawTextData(text, importYear);
      } catch (err: any) {
        setErrorMsg(`Failed to parse file: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  const handlePasteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPastedText(val);
    setRawInputText(val);
    parseRawTextData(val, importYear);
  };

  const matchPreviewStats = useMemo(() => {
    if (parsedMembers.length === 0) {
      return { matchedList: [] as (Resident | null)[], matchedCount: 0, unmatchedCount: 0 };
    }
    const matchedList = parsedMembers.map((m) =>
      findMatchingResidentForImport(m, residents, { importYear, matchBy })
    );
    const matchedCount = matchedList.filter(Boolean).length;
    return {
      matchedList,
      matchedCount,
      unmatchedCount: parsedMembers.length - matchedCount,
    };
  }, [parsedMembers, residents, importYear, matchBy]);

  const handleConfirmImport = () => {
    if (parsedMembers.length === 0) return;

    const res = bulkImportResidents(parsedMembers, importMode, {
      importYear,
      matchBy,
      addUnmatched,
      updateContactDetails,
      updateYearStudents,
    });

    if (importMode === 'update_year') {
      setSuccessMsg(
        `Saved Year ${importYear}: updated ${res.updatedCount || 0} existing member(s) and added ${res.addedCount || 0} new member(s) without touching 2026 payments!`
      );
    } else {
      setSuccessMsg(`Successfully imported ${res.count} members for Year ${importYear}!`);
    }

    setTimeout(() => {
      onClose();
    }, 1500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full flex flex-col max-h-[94dvh] sm:max-h-[90vh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between flex-shrink-0 border-b border-slate-800 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-950/40 flex-shrink-0">
              <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-lg font-bold tracking-tight text-white">
                  Bulk Excel &amp; CSV Import
                </h2>
                <div className="inline-flex items-center gap-1.5 bg-emerald-500/20 border border-emerald-400/40 rounded-lg px-2 py-0.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-300" />
                  <span className="text-[11px] font-bold text-emerald-200">For Year:</span>
                  <select
                    aria-label="Select import register year"
                    value={importYear}
                    onChange={(e) => handleImportYearChange(Number(e.target.value))}
                    className="bg-slate-900 text-emerald-300 text-xs font-extrabold rounded px-1.5 py-0.5 border border-emerald-500/50 focus:outline-none cursor-pointer"
                  >
                    {selectableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
                Copy-paste Excel rows for any register year (2020–2027) cleanly without losing existing years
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

        {/* Notifications */}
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

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          {/* Font Help Accordion */}
          <div className="bg-slate-900 text-slate-200 border-b border-slate-800 px-4 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-emerald-400">
                <HelpCircle className="w-4 h-4 flex-shrink-0" />
                <span>Copy-Paste Guide (Excel, Fonts &amp; Changed Serial Numbers 2020–2025)</span>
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
              <div className="mt-2 space-y-1 text-slate-300 text-[11px] leading-relaxed border-t border-slate-800 pt-2">
                <p>
                  <strong className="text-emerald-300">Past Years (2020–2025):</strong> Select the year above (for example <strong>2020</strong> or <strong>2025</strong>), paste your Excel rows (`Sl #, Name, House, Phone`), and keep <strong>Update Year Details (Safe Merge)</strong> selected. When <em>Match by Name / Permanent ID</em> is selected, it updates each family&apos;s Serial # for that specific year and fills House/Phone without altering 2026 payments or serial numbers!
                </p>
                <p>
                  <strong className="text-white">Malayalam &amp; Fonts:</strong> Copy rows directly in Excel (<code>Ctrl+C</code>) and paste below (<code>Ctrl+V</code>) so Unicode Malayalam characters preserve cleanly.
                </p>
              </div>
            )}
          </div>

          {/* Input Controls */}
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
                  <span>Paste from Excel</span>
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
                  <span>Upload CSV / TSV</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadSample}
                className="py-1.5 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Download {importYear} Template</span>
              </button>
            </div>

            {activeTab === 'paste' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-1 text-xs">
                  <label className="font-bold text-slate-800">
                    Paste {importYear} Register Rows (Ctrl+V):
                  </label>
                  <span className="text-slate-500 text-[11px]">
                    Columns: {importYear} Sl #, Name, House Name, Phone (Optional: Fee, Paid Up To)
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={pastedText}
                  onChange={handlePasteChange}
                  placeholder={`Select rows for Year ${importYear} in Excel, press Ctrl+C, and paste here...\n\nExample:\n1\tഷമീർ ടി പി\tതറമ്മൽ\t9895011223`}
                  className="w-full p-2.5 font-mono text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none shadow-inner"
                />
              </div>
            ) : (
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-slate-800 block mb-0.5">
                    Select CSV, TSV or Text File for Year {importYear}
                  </span>
                  <p className="text-xs text-slate-500">
                    Save as <strong>CSV UTF-8</strong> if exporting from Excel.
                  </p>
                </div>
                <label className="py-2 px-4 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-sm flex-shrink-0">
                  <Upload className="w-4 h-4" />
                  <span>{fileName ? `Selected: ${fileName}` : 'Choose File'}</span>
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* Import Mode & Matching Controls */}
            {parsedMembers.length > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl space-y-2.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span>How to apply Year {importYear} data:</span>
                  </span>
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-emerald-900">
                      <input
                        type="radio"
                        name="importMode"
                        value="update_year"
                        checked={importMode === 'update_year'}
                        onChange={() => setImportMode('update_year')}
                        className="text-emerald-700"
                      />
                      <span>Update Existing Members ({importYear} Sl # / House / Phone)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-blue-800">
                      <input
                        type="radio"
                        name="importMode"
                        value="append"
                        checked={importMode === 'append'}
                        onChange={() => setImportMode('append')}
                        className="text-blue-700"
                      />
                      <span>Add All as New</span>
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
                      <span>Replace Whole Register</span>
                    </label>
                  </div>
                </div>

                {importMode === 'update_year' && (
                  <div className="pt-2 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-700">Match Members By:</span>
                      <select
                        aria-label="Match members by"
                        value={matchBy}
                        onChange={(e) => setMatchBy(e.target.value as 'name_id' | 'serial')}
                        className="bg-white border border-emerald-300 rounded-md px-2 py-1 font-semibold text-slate-800"
                      >
                        <option value="name_id">
                          Name / Permanent ID (Best when 2020–2024 Sl # changed)
                        </option>
                        <option value="serial">
                          {importYear} / Current Sl # (Best when Sl # matches)
                        </option>
                      </select>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={updateContactDetails}
                          onChange={(e) => setUpdateContactDetails(e.target.checked)}
                          className="rounded text-emerald-700"
                        />
                        <span>Update House &amp; Phone</span>
                      </label>
                      {parsedMembers.some((m) => m.hasExplicitStudentsInfo) && (
                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={updateYearStudents}
                            onChange={(e) => setUpdateYearStudents(e.target.checked)}
                            className="rounded text-emerald-700"
                          />
                          <span>Update {importYear} Students (from Fee/Students)</span>
                        </label>
                      )}
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={addUnmatched}
                          onChange={(e) => setAddUnmatched(e.target.checked)}
                          className="rounded text-emerald-700"
                        />
                        <span>Add Unmatched as New ({matchPreviewStats.unmatchedCount})</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Preview Table */}
          <div className="p-3.5 sm:p-4">
            {parsedMembers.length === 0 ? (
              <div className="p-6 sm:p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-500" />
                <p className="font-semibold text-sm text-slate-600">
                  No Year {importYear} records pasted yet
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Choose the year above, copy rows from Excel, and paste them into the box.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Eye className="w-4 h-4 text-emerald-700" />
                      <span>Preview ({parsedMembers.length} Rows for Year {importYear}):</span>
                    </span>
                    {importMode === 'update_year' ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">
                          ✓ {matchPreviewStats.matchedCount} Matched
                        </span>
                        <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded">
                          {addUnmatched
                            ? `+ ${matchPreviewStats.unmatchedCount} New`
                            : `${matchPreviewStats.unmatchedCount} Skipped`}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-emerald-800 font-semibold bg-emerald-100 px-2 py-0.5 rounded">
                        ✓ Ready to Import
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-blue-700 font-medium flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Existing payments in 2026 &amp; other years remain safe.</span>
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                      <tr>
                        {importMode === 'update_year' && (
                          <th className="py-2 px-3">Match Status</th>
                        )}
                        <th className="py-2 px-3">{importYear} Sl #</th>
                        <th className="py-2 px-3">Family Head Name</th>
                        <th className="py-2 px-3">House</th>
                        <th className="py-2 px-3">Phone</th>
                        <th className="py-2 px-3">{importYear} Paid Status</th>
                        <th className="py-2 px-3 text-center">Monthly Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedMembers.map((m, idx) => {
                        const matched = matchPreviewStats.matchedList[idx];
                        const paidKeys = Object.keys(m.months || {});
                        const monthlyRate =
                          m.students.length > 0
                            ? m.students.length * yearRule.studentFee
                            : m.exemptMahalluFee
                            ? 0
                            : yearRule.mahalluFee;

                        return (
                          <tr key={`${m.id}_${idx}`} className="hover:bg-slate-50">
                            {importMode === 'update_year' && (
                              <td className="py-2 px-3 whitespace-nowrap">
                                {matched ? (
                                  <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-mono text-[10px] font-bold">
                                    ✓ {matched.permanentId} ({selectedYear} #{getMemberSerialForYear(matched, selectedYear)})
                                  </span>
                                ) : addUnmatched ? (
                                  <span className="inline-flex items-center bg-blue-100 text-blue-900 px-2 py-0.5 rounded text-[10px] font-bold">
                                    + New Member
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center bg-slate-100 text-slate-500 px-2 py-0.5 rounded text-[10px] font-medium">
                                    Skip
                                  </span>
                                )}
                              </td>
                            )}
                            <td className="py-2 px-3 font-mono font-bold text-slate-800">
                              {m.hasExplicitSerial !== false ? `#${m.serialNumber}` : '—'}
                            </td>
                            <td className="py-2 px-3 font-bold text-slate-900 font-malayalam text-sm">
                              {m.name}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{m.houseName || '—'}</td>
                            <td className="py-2 px-3 font-mono text-slate-600">{m.phone || '—'}</td>
                            <td className="py-2 px-3">
                              {paidKeys.length > 0 ? (
                                <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded text-[10px] font-bold">
                                  Paid up to {MONTH_NAMES[paidKeys.length - 1]} ({paidKeys.length}{' '}
                                  Mos)
                                </span>
                              ) : (
                                <span className="text-slate-500 bg-slate-100 px-2 py-0.5 rounded text-[10px] font-medium">
                                  Details Only (No Payment Change)
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-slate-700 font-semibold">
                              ₹{monthlyRate}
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

        {/* Footer */}
        <div className="bg-slate-100 px-4 py-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2.5 flex-shrink-0">
          <div className="text-xs text-slate-600 font-medium">
            {parsedMembers.length > 0
              ? importMode === 'update_year'
                ? `Year ${importYear}: ${matchPreviewStats.matchedCount} matched to update${addUnmatched && matchPreviewStats.unmatchedCount > 0 ? ` + ${matchPreviewStats.unmatchedCount} new` : ''}.`
                : `Ready to import ${parsedMembers.length} families for Year ${importYear}.`
              : `Select year (${importYear}) and paste Excel rows above.`}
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
                {importMode === 'update_year'
                  ? `APPLY TO YEAR ${importYear}`
                  : `IMPORT ${parsedMembers.length} MEMBERS (${importYear})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
