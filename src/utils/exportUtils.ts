import { Resident, FeeRuleYear, MONTH_NAMES } from '../types';
import { calculateMonthlyFee, calculateYearlySummary, getStudentsForYear } from './feeCalculator';

/**
 * Exports the complete annual register as an Excel-compatible CSV file.
 * Uses UTF-8 BOM (\uFEFF) so Malayalam characters display properly in Microsoft Excel and Google Sheets.
 */
export const exportYearRegisterToCSV = ({
  residents,
  year,
  feeRules,
  getMemberSerialForYear,
}: {
  residents: Resident[];
  year: number;
  feeRules: FeeRuleYear[];
  getMemberSerialForYear: (resident: Resident, year: number) => number;
}) => {
  // Sort residents by serial number for the given year
  const sorted = residents.slice().sort((a, b) => {
    return getMemberSerialForYear(a, year) - getMemberSerialForYear(b, year);
  });

  // Define CSV Header
  const headers = [
    'Sl No',
    'Permanent Folio',
    'Member Name (Malayalam)',
    'English Name',
    'House Name',
    'Phone',
    'Active Students Count',
    'Enrolled Students Details',
    'Jan Status',
    'Jan Paid',
    'Feb Status',
    'Feb Paid',
    'Mar Status',
    'Mar Paid',
    'Apr Status',
    'Apr Paid',
    'May Status',
    'May Paid',
    'Jun Status',
    'Jun Paid',
    'Jul Status',
    'Jul Paid',
    'Aug Status',
    'Aug Paid',
    'Sep Status',
    'Sep Paid',
    'Oct Status',
    'Oct Paid',
    'Nov Status',
    'Nov Paid',
    'Dec Status',
    'Dec Paid',
    `Total Due ${year} (₹)`,
    `Total Paid ${year} (₹)`,
    `Balance Pending ${year} (₹)`,
    'All-Years Cumulative Due (₹)',
  ];

  const escapeCSV = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows: string[] = [];
  rows.push(headers.map(escapeCSV).join(','));

  sorted.forEach((resident) => {
    const slNo = getMemberSerialForYear(resident, year);
    const summary = calculateYearlySummary(resident, year, feeRules);

    // Active students details
    const activeStudents = getStudentsForYear(resident, year).filter(
      (s) => s.joinedYear <= year && (s.stoppedYear === null || s.stoppedYear > year)
    );
    const studentDetails = activeStudents.length > 0
      ? activeStudents.map((s) => `${s.name} (${s.class})`).join('; ')
      : 'Mahallu Rate';

    // 12 Months Columns
    const monthCols: string[] = [];
    MONTH_NAMES.forEach((mName, mIdx) => {
      const monthKey = `${mName} ${year}`;
      const payment = resident.months[monthKey];
      const isPaid = payment?.paid;
      const calc = calculateMonthlyFee(resident, year, mIdx, feeRules);

      if (isPaid) {
        monthCols.push(escapeCSV(`PAID (#${payment.receiptSheet})`));
        monthCols.push(escapeCSV(payment.amount));
      } else {
        monthCols.push(escapeCSV(`PENDING`));
        monthCols.push(escapeCSV(0));
      }
    });

    const row = [
      escapeCSV(slNo),
      escapeCSV(resident.permanentId),
      escapeCSV(resident.name),
      escapeCSV(resident.englishName || ''),
      escapeCSV(resident.houseName || ''),
      escapeCSV(resident.phone || ''),
      escapeCSV(activeStudents.length),
      escapeCSV(studentDetails),
      ...monthCols,
      escapeCSV(summary.totalExpected),
      escapeCSV(summary.totalPaid),
      escapeCSV(summary.totalDue),
      escapeCSV(summary.totalDue), // Can be updated with all-years pending
    ];

    rows.push(row.join(','));
  });

  // UTF-8 BOM + CSV Data
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute(
    'download',
    `Madrasa_3774_Register_${year}_${new Date().toISOString().split('T')[0]}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
