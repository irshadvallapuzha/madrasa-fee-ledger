import {
  Student,
  Resident,
  FeeRuleYear,
  LedgerEntry,
  MonthPayment,
  AuthUser,
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
} from '../types';

export const DEFAULT_FEE_RULES: FeeRuleYear[] = [
  { year: 2020, studentFee: 100, mahalluFee: 50 },
  { year: 2021, studentFee: 100, mahalluFee: 50 },
  { year: 2022, studentFee: 120, mahalluFee: 100 },
  { year: 2023, studentFee: 120, mahalluFee: 100 },
  { year: 2024, studentFee: 150, mahalluFee: 100 },
  { year: 2025, studentFee: 150, mahalluFee: 100 },
  { year: 2026, studentFee: 150, mahalluFee: 100 },
];

export function getFeeRuleForYear(year: number, rules: FeeRuleYear[] = DEFAULT_FEE_RULES): FeeRuleYear {
  const match = rules.find((r) => r.year === year);
  if (match) return match;

  // Fallback if year > max configured or < min configured
  if (year >= 2024) {
    return { year, studentFee: 150, mahalluFee: 100 };
  } else if (year >= 2022) {
    return { year, studentFee: 120, mahalluFee: 100 };
  } else {
    return { year, studentFee: 100, mahalluFee: 50 };
  }
}

/**
 * Checks if a specific student is actively studying during a given year and month.
 */
export function isStudentActiveInMonth(
  student: Student,
  year: number,
  monthIdx: number
): boolean {
  // Check joined date
  if (year < student.joinedYear) return false;
  if (year === student.joinedYear && monthIdx < student.joinedMonthIdx) return false;

  // Check stopped date
  if (student.stoppedYear !== null && student.stoppedMonthIdx !== null) {
    if (year > student.stoppedYear) return false;
    if (year === student.stoppedYear && monthIdx >= student.stoppedMonthIdx) return false;
  }

  return true;
}

/**
 * Returns list of students actively studying in the specified year and month.
 */
export function getActiveStudentsInMonth(
  students: Student[],
  year: number,
  monthIdx: number
): Student[] {
  return students.filter((student) => isStudentActiveInMonth(student, year, monthIdx));
}

/**
 * Computes the exact monthly fee for a resident in a given year and month.
 * If active students > 0: activeStudentCount * studentFee
 * Else: mahalluFee
 */
export function calculateMonthlyFee(
  resident: Resident,
  year: number,
  monthIdx: number,
  rules: FeeRuleYear[] = DEFAULT_FEE_RULES
): {
  fee: number;
  activeCount: number;
  isMahalluRate: boolean;
  activeStudents: Student[];
  rule: FeeRuleYear;
} {
  const rule = getFeeRuleForYear(year, rules);
  const activeStudents = getActiveStudentsInMonth(resident.students, year, monthIdx);
  const activeCount = activeStudents.length;

  if (activeCount > 0) {
    return {
      fee: activeCount * rule.studentFee,
      activeCount,
      isMahalluRate: false,
      activeStudents,
      rule,
    };
  }

  return {
    fee: rule.mahalluFee,
    activeCount: 0,
    isMahalluRate: true,
    activeStudents: [],
    rule,
  };
}

export interface MonthStatus {
  monthIdx: number;
  monthName: string;
  monthKey: string; // e.g. "January 2026"
  expectedFee: number;
  paid: boolean;
  paidAmount: number;
  dueAmount: number;
  activeStudentCount: number;
  isMahalluRate: boolean;
  paymentDetails?: Resident['months'][string];
}

export interface YearSummary {
  year: number;
  totalExpected: number;
  totalPaid: number;
  totalDue: number;
  paidMonthsCount: number;
  unpaidMonthsCount: number;
  months: MonthStatus[];
}

/**
 * Computes full year summary (all 12 months) for a resident.
 */
export function calculateYearlySummary(
  resident: Resident,
  year: number,
  rules: FeeRuleYear[] = DEFAULT_FEE_RULES
): YearSummary {
  const months: MonthStatus[] = [];
  let totalExpected = 0;
  let totalPaid = 0;
  let paidMonthsCount = 0;

  for (let m = 0; m < 12; m++) {
    const monthName = MONTH_NAMES[m];
    const monthKey = `${monthName} ${year}`;
    const { fee, activeCount, isMahalluRate } = calculateMonthlyFee(resident, year, m, rules);
    const payment = resident.months[monthKey];

    const isPaid = !!payment?.paid;
    const paidAmt = isPaid ? payment.amount : 0;
    const dueAmt = isPaid ? Math.max(0, fee - paidAmt) : fee;

    totalExpected += fee;
    totalPaid += paidAmt;
    if (isPaid) paidMonthsCount++;

    months.push({
      monthIdx: m,
      monthName,
      monthKey,
      expectedFee: fee,
      paid: isPaid,
      paidAmount: paidAmt,
      dueAmount: dueAmt,
      activeStudentCount: activeCount,
      isMahalluRate,
      paymentDetails: payment,
    });
  }

  const totalDue = Math.max(0, totalExpected - totalPaid);

  return {
    year,
    totalExpected,
    totalPaid,
    totalDue,
    paidMonthsCount,
    unpaidMonthsCount: 12 - paidMonthsCount,
    months,
  };
}

/**
 * Computes all-years pending balance and history.
 */
export function calculateAllYearsBalance(
  resident: Resident,
  availableYears: number[],
  rules: FeeRuleYear[] = DEFAULT_FEE_RULES
): {
  totalAllYearsPending: number;
  totalAllYearsPaid: number;
  yearSummaries: Record<number, YearSummary>;
} {
  let totalAllYearsPending = 0;
  let totalAllYearsPaid = 0;
  const yearSummaries: Record<number, YearSummary> = {};

  for (const yr of availableYears) {
    const summary = calculateYearlySummary(resident, yr, rules);
    yearSummaries[yr] = summary;
    totalAllYearsPending += summary.totalDue;
    totalAllYearsPaid += summary.totalPaid;
  }

  // Add opening historical arrears from physical ledger if any
  if (resident.openingArrears && resident.openingArrears > 0) {
    totalAllYearsPending += resident.openingArrears;
  }

  return {
    totalAllYearsPending,
    totalAllYearsPaid,
    yearSummaries,
  };
}

/**
 * Formats multi-month span string (e.g. "Apr to Nov 2026 (8 Mos)" or "Jan 2026 (1 Mo)")
 */
export function formatMonthsSpan(monthIndices: number[], year: number): string {
  if (monthIndices.length === 0) return '';
  const sorted = [...monthIndices].sort((a, b) => a - b);
  const count = sorted.length;

  if (count === 1) {
    return `${MONTH_SHORT_NAMES[sorted[0]]} ${year} (1 Mo)`;
  }

  // Check if consecutive
  let isConsecutive = true;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) {
      isConsecutive = false;
      break;
    }
  }

  if (isConsecutive) {
    return `${MONTH_SHORT_NAMES[sorted[0]]} to ${MONTH_SHORT_NAMES[sorted[sorted.length - 1]]} ${year} (${count} Mos)`;
  } else {
    // Non-consecutive list
    const names = sorted.map((idx) => MONTH_SHORT_NAMES[idx]).join(', ');
    return `${names} ${year} (${count} Mos)`;
  }
}

/**
 * Format currency in Indian Rupees format (₹)
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Shared collector ownership check against staff name and dedicated receipt book.
 * Never matches on `createdByUid`, because initial cloud uploads or Admin-assisted
 * entries carry an Admin UID on collections belonging to other Usthads.
 */
function matchesCollectorStaffAndBook(
  staffName: string | undefined,
  receiptBook: string | undefined,
  user: AuthUser
): boolean {
  const entryStaff = (staffName || '').trim().toLowerCase();
  const userName = (user.name || '').trim().toLowerCase();
  const entryBook = (receiptBook || '').trim().toLowerCase();
  const userBook = (user.assignedBook || '').trim().toLowerCase();

  if (userName && entryStaff && entryStaff === userName) {
    return true;
  }

  const isSharedBook =
    !userBook || userBook === 'hard copy' || userBook === 'direct pay';
  if (!isSharedBook && entryBook && entryBook === userBook) {
    return true;
  }

  return false;
}

/**
 * Checks whether a ledger entry belongs to a given signed-in Collector/Usthad.
 */
export function isEntryForCollector(entry: LedgerEntry, user: AuthUser): boolean {
  return matchesCollectorStaffAndBook(entry.collectorUsthad, entry.receiptBook, user);
}

/**
 * Checks whether a Resident's MonthPayment belongs to a given Collector/Usthad.
 */
export function isMonthPaymentForCollector(payment: MonthPayment, user: AuthUser): boolean {
  return Boolean(
    payment?.paid &&
      matchesCollectorStaffAndBook(payment.staff, payment.receiptBook, user)
  );
}
