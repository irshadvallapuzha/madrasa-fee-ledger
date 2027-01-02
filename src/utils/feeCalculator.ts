import {
  Student,
  StudentPeriod,
  Resident,
  CollectorUsthad,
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

function isMonthInPeriod(period: StudentPeriod, year: number, monthIdx: number): boolean {
  if (year < period.joinedYear) return false;
  if (year === period.joinedYear && monthIdx < period.joinedMonthIdx) return false;

  if (period.stoppedYear !== null && period.stoppedMonthIdx !== null) {
    if (year > period.stoppedYear) return false;
    if (year === period.stoppedYear && monthIdx >= period.stoppedMonthIdx) return false;
  }

  return true;
}

function cloneStudent(s: Student): Student {
  return {
    ...s,
    periods: s.periods ? s.periods.map((p) => ({ ...p })) : undefined,
  };
}

/**
 * Checks if a specific student is actively studying during a given year and month.
 * Supports multiple stop & restart cycles via `student.periods`.
 */
export function isStudentActiveInMonth(
  student: Student,
  year: number,
  monthIdx: number
): boolean {
  if (student.periods && student.periods.length > 0) {
    return student.periods.some((p) => isMonthInPeriod(p, year, monthIdx));
  }
  return isMonthInPeriod(student, year, monthIdx);
}

/**
 * Returns normalized study periods for a student.
 */
export function getStudentPeriods(student: Student): StudentPeriod[] {
  if (student.periods && student.periods.length > 0) {
    return student.periods.map((p) => ({ ...p }));
  }
  return [
    {
      joinedYear: student.joinedYear,
      joinedMonthIdx: student.joinedMonthIdx ?? 0,
      stoppedYear: student.stoppedYear ?? null,
      stoppedMonthIdx: student.stoppedMonthIdx ?? null,
    },
  ];
}

/**
 * Formats a concise human-readable timeline for a student (including stop & restart cycles).
 */
export function formatStudentTimelineLabel(student: Student): string {
  const periods = getStudentPeriods(student);
  return periods
    .map((p) => {
      const start = `${MONTH_SHORT_NAMES[p.joinedMonthIdx ?? 0]} ${p.joinedYear}`;
      if (p.stoppedYear !== null && p.stoppedMonthIdx !== null) {
        return `${start}–Stopped ${MONTH_SHORT_NAMES[p.stoppedMonthIdx]} ${p.stoppedYear}`;
      }
      return periods.length > 1 ? `Rejoined ${start}` : `From ${start}`;
    })
    .join(' • ');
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
 * Returns the student list saved specifically for `year` if present,
 * otherwise falls back to the resident's shared `students` list.
 */
export function getStudentsForYear(resident: Resident, year: number): Student[] {
  const byNum = resident.yearlyStudents?.[year];
  if (Array.isArray(byNum)) return byNum;
  const byStr = (resident.yearlyStudents as Record<string, Student[]> | undefined)?.[
    String(year)
  ];
  if (Array.isArray(byStr)) return byStr;
  return resident.students || [];
}

/**
 * Returns students who belong to `year` (active now or in later months of `year`).
 */
export function getEnrolledStudentsForYear(resident: Resident, year: number): Student[] {
  return getStudentsForYear(resident, year).filter((s) => {
    if (s.periods && s.periods.length > 0) {
      return (
        (s.stoppedYear === null || s.stoppedYear > year) &&
        s.periods.some((p) => p.joinedYear <= year && (p.stoppedYear === null || p.stoppedYear > year))
      );
    }
    return s.joinedYear <= year && (s.stoppedYear === null || s.stoppedYear > year);
  });
}

/**
 * Snapshots legacy `resident.students` active during `year` cleanly before a year-scoped mutation.
 */
export function getLegacyYearSnapshot(resident: Resident, year: number): Student[] {
  return (resident.students || [])
    .filter((s) => {
      if (s.periods && s.periods.length > 0) {
        return s.periods.some(
          (p) => p.joinedYear <= year && (p.stoppedYear === null || p.stoppedYear >= year)
        );
      }
      return s.joinedYear <= year && (s.stoppedYear === null || s.stoppedYear >= year);
    })
    .map(cloneStudent);
}

/**
 * Updates a resident's student list strictly for `targetYear`, preserving
 * snapshots for all other configured years inside `resident.yearlyStudents`.
 */
export function updateResidentStudentsForYear(
  resident: Resident,
  targetYear: number,
  allYears: number[],
  updater: (currentYearStudents: Student[]) => Student[]
): Resident {
  const cloneList = (list: Student[]): Student[] => list.map(cloneStudent);
  const nextYearlyStudents: Record<number, Student[]> = {};

  if (resident.yearlyStudents) {
    Object.entries(resident.yearlyStudents).forEach(([yrKey, list]) => {
      const yrNum = Number(yrKey);
      if (!Number.isNaN(yrNum) && Array.isArray(list)) {
        nextYearlyStudents[yrNum] = cloneList(list);
      }
    });
  }

  allYears.forEach((yr) => {
    if (yr !== targetYear && nextYearlyStudents[yr] === undefined) {
      const legacySnapshot = getLegacyYearSnapshot(resident, yr);
      if (legacySnapshot.length > 0) {
        nextYearlyStudents[yr] = legacySnapshot;
      }
    }
  });

  const currentForTarget = cloneList(getStudentsForYear(resident, targetYear));
  const updatedForTarget = cloneList(updater(currentForTarget));
  nextYearlyStudents[targetYear] = updatedForTarget;

  const snapshotYears = Object.keys(nextYearlyStudents)
    .map(Number)
    .filter((n) => !Number.isNaN(n));
  const latestYear = Math.max(targetYear, ...allYears, ...snapshotYears);

  return {
    ...resident,
    yearlyStudents: nextYearlyStudents,
    students:
      targetYear >= latestYear
        ? cloneList(updatedForTarget)
        : cloneList(resident.students || []),
  };
}

/**
 * Returns true if the student has any enrollment period overlapping `year`.
 */
export function studentBelongsInYear(student: Student, year: number): boolean {
  const periods = getStudentPeriods(student);
  return periods.some(
    (p) => p.joinedYear <= year && (p.stoppedYear === null || p.stoppedYear >= year)
  );
}

/**
 * Materializes per-year student lists across all configured years before a multi-year sync or deletion.
 */
function buildMaterializedYearMap(
  resident: Resident,
  allYears: number[],
  extraYear?: number
): { map: Record<number, Student[]>; yearsList: number[]; latestYear: number } {
  const map: Record<number, Student[]> = {};
  if (resident.yearlyStudents) {
    Object.entries(resident.yearlyStudents).forEach(([yrKey, list]) => {
      const yrNum = Number(yrKey);
      if (!Number.isNaN(yrNum) && Array.isArray(list)) {
        map[yrNum] = list.map(cloneStudent);
      }
    });
  }

  const yearsSet = new Set<number>(allYears);
  if (extraYear !== undefined) yearsSet.add(extraYear);
  Object.keys(map).forEach((k) => {
    const n = Number(k);
    if (!Number.isNaN(n)) yearsSet.add(n);
  });

  const yearsList = Array.from(yearsSet).sort((a, b) => a - b);
  yearsList.forEach((yr) => {
    if (map[yr] === undefined) {
      const legacy = getLegacyYearSnapshot(resident, yr);
      if (legacy.length > 0) {
        map[yr] = legacy;
      }
    }
  });

  const latestYear = yearsList.length > 0 ? Math.max(...yearsList) : extraYear || 2026;
  return { map, yearsList, latestYear };
}

/**
 * Checks whether a student already appears in any configured year earlier than `selectedYear`.
 */
export function studentExistsInEarlierYear(
  resident: Resident,
  studentId: string,
  selectedYear: number,
  allYears: number[]
): boolean {
  return allYears.some(
    (yr) =>
      yr < selectedYear &&
      getStudentsForYear(resident, yr).some((s) => s.id === studentId && studentBelongsInYear(s, yr))
  );
}

/**
 * Adds a student across every configured year matching their Joined..Stopped range,
 * preserving their exact Joined Month & Year (e.g. April 2024 populates 2024 from Apr, 2025, 2026...).
 */
export function addStudentAcrossYears(
  resident: Resident,
  newStudent: Student,
  targetYear: number,
  allYears: number[]
): Resident {
  const { map, yearsList, latestYear } = buildMaterializedYearMap(resident, allYears, targetYear);

  yearsList.forEach((yr) => {
    if (studentBelongsInYear(newStudent, yr) || yr === targetYear) {
      const list = map[yr] ? [...map[yr]] : [];
      if (!list.some((s) => s.id === newStudent.id)) {
        list.push(cloneStudent(newStudent));
      }
      map[yr] = list;
    }
  });

  return {
    ...resident,
    yearlyStudents: map,
    students: (map[latestYear] || []).map(cloneStudent),
  };
}

/**
 * Updates a student in `targetYear` and syncs their Joined/Stopped timeline across all matching years,
 * keeping exact Joined Month (never resetting to Jan) and respecting per-year class promotions/deletions.
 */
export function updateStudentAcrossYears(
  resident: Resident,
  studentId: string,
  targetYear: number,
  allYears: number[],
  transformFn: (curr: Student) => Student
): Resident {
  const targetListBefore = getStudentsForYear(resident, targetYear);
  const prevStudent = targetListBefore.find((s) => s.id === studentId);
  if (!prevStudent) {
    return resident;
  }

  const updatedStudent = transformFn(cloneStudent(prevStudent));
  const { map, yearsList, latestYear } = buildMaterializedYearMap(resident, allYears, targetYear);

  yearsList.forEach((yr) => {
    const currList = map[yr] ? [...map[yr]] : [];
    const idx = currList.findIndex((s) => s.id === studentId);
    const belongsNow = studentBelongsInYear(updatedStudent, yr);

    if (belongsNow) {
      if (idx >= 0) {
        const existingInYr = currList[idx];
        currList[idx] = cloneStudent({
          ...existingInYr,
          name: updatedStudent.name,
          class: yr === targetYear ? updatedStudent.class : existingInYr.class,
          joinedYear: updatedStudent.joinedYear,
          joinedMonthIdx: updatedStudent.joinedMonthIdx,
          stoppedYear: updatedStudent.stoppedYear ?? null,
          stoppedMonthIdx: updatedStudent.stoppedMonthIdx ?? null,
          photoUrl:
            updatedStudent.photoUrl !== undefined
              ? updatedStudent.photoUrl
              : existingInYr.photoUrl ?? null,
          periods: updatedStudent.periods
            ? updatedStudent.periods.map((p) => ({ ...p }))
            : undefined,
        });
        map[yr] = currList;
      } else {
        const hadExplicitYrSnapshot = Boolean(
          resident.yearlyStudents?.[yr] ??
            (resident.yearlyStudents as Record<string, Student[]> | undefined)?.[String(yr)]
        );
        const wasManuallyDeletedFromLaterYr =
          yr > targetYear && hadExplicitYrSnapshot && studentBelongsInYear(prevStudent, yr);

        if (yr <= targetYear || !wasManuallyDeletedFromLaterYr) {
          currList.push(cloneStudent(updatedStudent));
          map[yr] = currList;
        }
      }
    } else if (idx >= 0) {
      currList.splice(idx, 1);
      map[yr] = currList;
    }
  });

  return {
    ...resident,
    yearlyStudents: map,
    students: (map[latestYear] || []).map(cloneStudent),
  };
}

/**
 * Deletes a student strictly from `targetYear` onward (preserving earlier years),
 * or removes them from every year when `deleteEverywhere` is true.
 */
export function deleteStudentAcrossYears(
  resident: Resident,
  studentId: string,
  targetYear: number,
  allYears: number[],
  deleteEverywhere = false
): Resident {
  const { map, yearsList, latestYear } = buildMaterializedYearMap(resident, allYears, targetYear);

  yearsList.forEach((yr) => {
    if (deleteEverywhere || yr >= targetYear) {
      if (map[yr] !== undefined) {
        map[yr] = map[yr].filter((s) => s.id !== studentId);
      } else if (yr === targetYear) {
        map[yr] = getStudentsForYear(resident, yr)
          .filter((s) => s.id !== studentId)
          .map(cloneStudent);
      }
    }
  });

  return {
    ...resident,
    yearlyStudents: map,
    students: (map[latestYear] || []).map(cloneStudent),
  };
}

/**
 * Computes the exact monthly fee for a resident in a given year and month.
 * If active students > 0: activeStudentCount * studentFee
 * Else if exemptMahalluFee: 0 (No Mahallu Fee)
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
  isExemptNoFee: boolean;
  activeStudents: Student[];
  rule: FeeRuleYear;
} {
  const rule = getFeeRuleForYear(year, rules);
  const yearStudents = getStudentsForYear(resident, year);
  const activeStudents = getActiveStudentsInMonth(yearStudents, year, monthIdx);
  const activeCount = activeStudents.length;

  if (activeCount > 0) {
    return {
      fee: activeCount * rule.studentFee,
      activeCount,
      isMahalluRate: false,
      isExemptNoFee: false,
      activeStudents,
      rule,
    };
  }

  if (resident.exemptMahalluFee) {
    return {
      fee: 0,
      activeCount: 0,
      isMahalluRate: false,
      isExemptNoFee: true,
      activeStudents: [],
      rule,
    };
  }

  return {
    fee: rule.mahalluFee,
    activeCount: 0,
    isMahalluRate: true,
    isExemptNoFee: false,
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
  isExemptNoFee: boolean;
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
  let unpaidMonthsCount = 0;

  for (let m = 0; m < 12; m++) {
    const monthName = MONTH_NAMES[m];
    const monthKey = `${monthName} ${year}`;
    const { fee, activeCount, isMahalluRate, isExemptNoFee } = calculateMonthlyFee(
      resident,
      year,
      m,
      rules
    );
    const payment = resident.months[monthKey];

    const isPaid = !!payment?.paid;
    const paidAmt = isPaid ? payment.amount : 0;
    const dueAmt = isPaid ? Math.max(0, fee - paidAmt) : fee;

    totalExpected += fee;
    totalPaid += paidAmt;
    if (isPaid) {
      paidMonthsCount++;
    } else if (fee > 0) {
      unpaidMonthsCount++;
    }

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
      isExemptNoFee,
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
    unpaidMonthsCount,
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

export interface YearMonthItem {
  year: number;
  monthIdx: number;
}

/**
 * Deduplicates and sorts year+month selections in chronological order.
 */
export function normalizeSortedYearMonths(items: YearMonthItem[]): YearMonthItem[] {
  const seen = new Set<string>();
  const clean: YearMonthItem[] = [];
  items.forEach((item) => {
    const key = `${item.year}-${item.monthIdx}`;
    if (!seen.has(key)) {
      seen.add(key);
      clean.push({ year: item.year, monthIdx: item.monthIdx });
    }
  });
  return clean.sort((a, b) => a.year * 12 + a.monthIdx - (b.year * 12 + b.monthIdx));
}

/**
 * Formats single-year or cross-year selections (e.g. "Nov 2026 to Mar 2027 (5 Mos)").
 */
export function formatCrossYearMonthsSpan(items: YearMonthItem[]): string {
  const sorted = normalizeSortedYearMonths(items);
  if (sorted.length === 0) return '';

  const uniqueYears = Array.from(new Set(sorted.map((i) => i.year)));
  if (uniqueYears.length === 1) {
    return formatMonthsSpan(
      sorted.map((i) => i.monthIdx),
      uniqueYears[0]
    );
  }

  let isConsecutive = true;
  for (let i = 1; i < sorted.length; i++) {
    const prevOrd = sorted[i - 1].year * 12 + sorted[i - 1].monthIdx;
    const curOrd = sorted[i].year * 12 + sorted[i].monthIdx;
    if (curOrd !== prevOrd + 1) {
      isConsecutive = false;
      break;
    }
  }

  const count = sorted.length;
  if (isConsecutive) {
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    return `${MONTH_SHORT_NAMES[first.monthIdx]} ${first.year} to ${MONTH_SHORT_NAMES[last.monthIdx]} ${last.year} (${count} Mos)`;
  }

  const parts = sorted.map(
    (i) => `${MONTH_SHORT_NAMES[i.monthIdx]} '${String(i.year).slice(-2)}`
  );
  return `${parts.join(', ')} (${count} Mos)`;
}

/**
 * Ensures the next upcoming calendar year is selectable for advance receipts
 * even before initializing the full new year register.
 */
export function getSelectablePayYears(years: number[]): number[] {
  const maxConfigured = years.length > 0 ? Math.max(...years) : new Date().getFullYear();
  const nextYear = maxConfigured + 1;
  const set = new Set<number>([...years, nextYear]);
  return Array.from(set).sort((a, b) => a - b);
}

export function normalizeLookupText(val: string | undefined | null): string {
  return (val || '').replace(/[.\s]+/g, ' ').trim().toLowerCase();
}

export interface BulkParsedResidentInput extends Resident {
  hasExplicitPermanentId?: boolean;
  hasExplicitSerial?: boolean;
  hasExplicitStudentsInfo?: boolean;
}

/**
 * Matches a bulk-imported row to an existing resident without colliding
 * when serial numbers change across historical years (2020-2024).
 */
export function findMatchingResidentForImport(
  importedRow: BulkParsedResidentInput,
  existingResidents: Resident[],
  options: {
    importYear: number;
    matchBy: 'name_id' | 'serial';
  }
): Resident | null {
  const { importYear, matchBy } = options;

  if (importedRow.hasExplicitPermanentId && importedRow.permanentId) {
    const targetPerm = normalizeLookupText(importedRow.permanentId);
    const byPerm = existingResidents.find(
      (r) => normalizeLookupText(r.permanentId) === targetPerm
    );
    if (byPerm) return byPerm;
  }

  if (matchBy === 'serial') {
    const targetSl = importedRow.yearlySerials?.[importYear] || importedRow.serialNumber;
    const byYearSerial = existingResidents.find(
      (r) => (r.yearlySerials?.[importYear] || r.serialNumber) === targetSl
    );
    if (byYearSerial) return byYearSerial;
    const byBaseSerial = existingResidents.find((r) => r.serialNumber === targetSl);
    if (byBaseSerial) return byBaseSerial;
    return null;
  }

  // matchBy === 'name_id'
  const targetName = normalizeLookupText(importedRow.name);
  if (!targetName) return null;

  const nameMatches = existingResidents.filter(
    (r) =>
      normalizeLookupText(r.name) === targetName ||
      normalizeLookupText(r.englishName) === targetName ||
      normalizeLookupText(r.yearlyNames?.[importYear]) === targetName
  );
  if (nameMatches.length === 1) {
    return nameMatches[0];
  }
  if (nameMatches.length > 1) {
    const targetHouse = normalizeLookupText(importedRow.houseName);
    if (targetHouse) {
      const exactHouse = nameMatches.find(
        (r) => normalizeLookupText(r.houseName) === targetHouse
      );
      if (exactHouse) return exactHouse;
    }
    const targetSl = importedRow.yearlySerials?.[importYear] || importedRow.serialNumber;
    const exactSl = nameMatches.find(
      (r) => (r.yearlySerials?.[importYear] || r.serialNumber) === targetSl
    );
    if (exactSl) return exactSl;
    return nameMatches[0];
  }

  return null;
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

/**
 * Returns the live receipt book for a signed-in Collector/Usthad by matching
 * the `collectors` list first so Admin Book No edits apply everywhere immediately.
 */
export function getLiveCollectorBook(
  collectors: CollectorUsthad[],
  user: AuthUser
): string {
  const matched = collectors.find(
    (c) =>
      (user.collectorId && c.id === user.collectorId) ||
      (user.uid && c.uid && c.uid === user.uid) ||
      (user.name &&
        c.name.trim().toLowerCase() === user.name.trim().toLowerCase()) ||
      (user.assignedBook &&
        user.assignedBook !== 'Hard Copy' &&
        c.receiptBook.trim().toLowerCase() === user.assignedBook.trim().toLowerCase())
  );
  return matched?.receiptBook || user.assignedBook || 'Book #';
}

/**
 * Returns today's date as YYYY-MM-DD in local timezone.
 */
export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface DatePaymentRow {
  id: string;
  residentId: string;
  slNo: number;
  permanentId: string;
  residentName: string;
  monthsCovered: string;
  receiptBook: string;
  receiptNo: string;
  collectorName: string;
  date: string;
  amount: number;
}

/**
 * Aggregates all receipt / month payment items recorded on a specific YYYY-MM-DD date,
 * scoped to a collector if provided, without double-counting ledger entries and resident months.
 */
export function getPaymentsForDate(params: {
  ledgerEntries: LedgerEntry[];
  residents: Resident[];
  dateStr: string;
  collectorUser?: AuthUser | null;
  getMemberSerialForYear?: (resident: Resident, year: number) => number;
}): {
  rows: DatePaymentRow[];
  totalAmount: number;
  receiptCount: number;
  familyCount: number;
} {
  const targetDate = (params.dateStr || '').trim().slice(0, 10);
  if (!targetDate) {
    return { rows: [], totalAmount: 0, receiptCount: 0, familyCount: 0 };
  }

  const residentMap = new Map<string, Resident>();
  params.residents.forEach((r) => residentMap.set(r.id, r));

  const targetYearNum = parseInt(targetDate.slice(0, 4), 10) || new Date().getFullYear();
  const coveredResidents = new Set<string>();
  const rows: DatePaymentRow[] = [];

  params.ledgerEntries.forEach((entry) => {
    const entryDate = (entry.date || '').trim().slice(0, 10);
    if (entryDate !== targetDate) return;
    if (params.collectorUser && !isEntryForCollector(entry, params.collectorUser)) return;

    const resident = residentMap.get(entry.residentId);
    const slNo = resident && params.getMemberSerialForYear
      ? params.getMemberSerialForYear(resident, entry.year || targetYearNum)
      : entry.slNo || resident?.serialNumber || 0;

    coveredResidents.add(entry.residentId);
    rows.push({
      id: entry.id,
      residentId: entry.residentId,
      slNo,
      permanentId: entry.permanentId || resident?.permanentId || '',
      residentName: entry.residentName || resident?.name || 'Member',
      monthsCovered: entry.monthsCovered || entry.collectionMonth,
      receiptBook: entry.receiptBook || 'Book',
      receiptNo: entry.receiptNo || '',
      collectorName: entry.collectorUsthad || '',
      date: targetDate,
      amount: Number(entry.amount) || 0,
    });
  });

  // Fallback for payments stored directly in resident.months without a LedgerEntry
  params.residents.forEach((res) => {
    if (coveredResidents.has(res.id)) return;
    const grouped = new Map<
      string,
      {
        months: string[];
        amount: number;
        receiptBook: string;
        receiptNo: string;
        collectorName: string;
      }
    >();

    Object.entries(res.months || {}).forEach(([monthKey, payment]) => {
      if (!payment?.paid) return;
      if ((payment.date || '').trim().slice(0, 10) !== targetDate) return;
      if (params.collectorUser && !isMonthPaymentForCollector(payment, params.collectorUser)) {
        return;
      }

      const groupKey = payment.paymentGroupId || `${payment.receiptBook || ''}_${payment.receiptSheet || ''}_${monthKey}`;
      const prev = grouped.get(groupKey);
      if (!prev) {
        grouped.set(groupKey, {
          months: [payment.monthsPaidSpan || monthKey],
          amount: Number(payment.amount) || 0,
          receiptBook: payment.receiptBook || 'Book',
          receiptNo: payment.receiptSheet || '',
          collectorName: payment.staff || '',
        });
      } else {
        if (!prev.months.includes(monthKey)) {
          prev.months.push(monthKey);
        }
        prev.amount += Number(payment.amount) || 0;
      }
    });

    grouped.forEach((g, idxKey) => {
      const slNo = params.getMemberSerialForYear
        ? params.getMemberSerialForYear(res, targetYearNum)
        : res.serialNumber;
      rows.push({
        id: `res_date_${res.id}_${idxKey}`,
        residentId: res.id,
        slNo,
        permanentId: res.permanentId,
        residentName: res.name,
        monthsCovered: g.months.length === 1 ? g.months[0] : g.months.join(', '),
        receiptBook: g.receiptBook,
        receiptNo: g.receiptNo,
        collectorName: g.collectorName,
        date: targetDate,
        amount: g.amount,
      });
    });
  });

  rows.sort((a, b) => (a.slNo || 0) - (b.slNo || 0));

  const totalAmount = rows.reduce((sum, r) => sum + r.amount, 0);
  const familyCount = new Set(rows.map((r) => r.residentId)).size;

  return {
    rows,
    totalAmount,
    receiptCount: rows.length,
    familyCount,
  };
}

export interface StudentSearchMatch {
  resident: Resident;
  student: Student;
  yearSerial: number;
  isStopped: boolean;
}

/**
 * Checks if a student matches a free-text student query across student name and class.
 */
export function doesStudentMatchQuery(student: Student, query: string): boolean {
  const clean = query.toLowerCase().trim();
  if (!clean) return true;
  const haystack = `${student.name || ''} ${student.class || ''}`.toLowerCase();
  const tokens = clean.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * Finds all students in the selected year matching the search query,
 * returning each student together with their class and parent resident.
 */
export function searchStudentsForYear(
  residents: Resident[],
  query: string,
  year: number,
  getMemberSerialForYear: (resident: Resident, yr: number) => number
): StudentSearchMatch[] {
  const clean = query.toLowerCase().trim();
  if (!clean) return [];

  const results: StudentSearchMatch[] = [];
  residents.forEach((resident) => {
    const yearStudents = getStudentsForYear(resident, year).filter(
      (s) =>
        s.joinedYear <= year &&
        (s.stoppedYear === null || s.stoppedYear >= year)
    );
    const yearSerial = getMemberSerialForYear(resident, year);
    yearStudents.forEach((student) => {
      if (doesStudentMatchQuery(student, clean)) {
        const isStopped =
          student.stoppedYear !== null && student.stoppedMonthIdx !== null;
        results.push({
          resident,
          student,
          yearSerial,
          isStopped,
        });
      }
    });
  });

  return results.sort((a, b) => {
    const aName = (a.student.name || '').toLowerCase();
    const bName = (b.student.name || '').toLowerCase();
    const aStarts = aName.startsWith(clean);
    const bStarts = bName.startsWith(clean);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    if (a.isStopped !== b.isStopped) return a.isStopped ? 1 : -1;
    const nameCmp = aName.localeCompare(bName);
    return nameCmp !== 0 ? nameCmp : a.yearSerial - b.yearSerial;
  });
}

/**
 * Safely parses YYYY-MM-DD (or ISO string starting with YYYY-MM-DD) without UTC offset day shifts.
 */
export function parseDateParts(
  dateStr?: string
): { year: number; monthIdx: number; day: number } | null {
  const clean = (dateStr || '').trim();
  if (!clean) return null;
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const year = Number(m[1]);
    const monthIdx = Number(m[2]) - 1;
    const day = Number(m[3]);
    if (year >= 1950 && year <= 2150 && monthIdx >= 0 && monthIdx <= 11 && day >= 1 && day <= 31) {
      return { year, monthIdx, day };
    }
  }
  const d = new Date(clean);
  if (isNaN(d.getTime())) return null;
  return {
    year: d.getFullYear(),
    monthIdx: d.getMonth(),
    day: d.getDate(),
  };
}

/**
 * Parses a Resident's month map key ("November 2026") into year + monthIdx.
 */
export function parseMonthKey(monthKey: string): { year: number; monthIdx: number } | null {
  const parts = (monthKey || '').trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const monthIdx = MONTH_NAMES.findIndex(
    (m) => m.toLowerCase() === parts[0].toLowerCase()
  );
  const year = Number(parts[1]);
  if (monthIdx < 0 || Number.isNaN(year)) return null;
  return { year, monthIdx };
}

/**
 * Normalizes a receipt sheet identifier for matching across residents & ledger entries.
 */
function normalizeSheetKey(sheet?: string): string {
  return (sheet || '').trim().toLowerCase().replace(/^#/, '');
}

function normalizeBookKey(book?: string): string {
  return (book || '').trim().toLowerCase();
}

/**
 * Reconciles cloud `ledgerEntries` with paid receipts found in `residents[i].months`
 * (ignoring historical bulk-imported `'Migrated'` markers):
 * - Recovers any unlogged paid receipts from `residents[i].months`.
 * - Consolidates numbered receipts sharing the same `(residentId + receiptNo)` so split or
 *   cross-year entries (e.g., ₹600 in 2026 + ₹900 in 2027 on Receipt #3211) resolve cleanly
 *   to the true full receipt amount (₹1,500) and full months span (`Nov 2026 to Mar 2027`).
 */
export function getReconciledLedgerEntries(
  ledgerEntries: LedgerEntry[],
  residents: Resident[],
  getMemberSerialForYear?: (resident: Resident, yr: number) => number
): LedgerEntry[] {
  const residentById = new Map<string, Resident>();
  residents.forEach((r) => residentById.set(r.id, r));

  // 1. Aggregate per-(residentId + numbered receiptNo) directly from resident.months
  const resNumberedReceipts = new Map<
    string,
    {
      resident: Resident;
      items: YearMonthItem[];
      amount: number;
      date: string;
      staff: string;
      receiptBook: string;
      receiptSheet: string;
    }
  >();

  // Also collect unlogged 'Checked' / Hard Copy month entries
  const existingHardCopyKeys = new Set<string>();
  ledgerEntries.forEach((entry) => {
    const normBook = normalizeBookKey(entry.receiptBook);
    const normSheet = normalizeSheetKey(entry.receiptNo);
    if (normBook === 'hard copy' || normSheet === 'checked') {
      existingHardCopyKeys.add(
        `${entry.residentId}::${(entry.collectionMonth || '').trim().toLowerCase()}`
      );
    }
  });

  const extraCheckedEntries: LedgerEntry[] = [];

  residents.forEach((res) => {
    Object.entries(res.months || {}).forEach(([monthKey, payment]) => {
      if (!payment?.paid) return;
      const normBook = normalizeBookKey(payment.receiptBook);
      const normSheet = normalizeSheetKey(payment.receiptSheet);
      if (normSheet === 'migrated') return;

      const parsedMk = parseMonthKey(monthKey);
      if (!parsedMk) return;

      const isChecked = normBook === 'hard copy' || normSheet === 'checked' || !normSheet;
      if (isChecked) {
        if (existingHardCopyKeys.has(`${res.id}::${monthKey.trim().toLowerCase()}`)) {
          return;
        }
        const dParts = parseDateParts(payment.date);
        const ledgerYear = dParts ? dParts.year : parsedMk.year;
        const collectionMonth = dParts
          ? `${MONTH_NAMES[dParts.monthIdx]} ${dParts.year}`
          : monthKey;
        const slNo = getMemberSerialForYear
          ? getMemberSerialForYear(res, parsedMk.year)
          : res.serialNumber;
        const activeStudents = getActiveStudentsInMonth(
          getStudentsForYear(res, parsedMk.year),
          parsedMk.year,
          parsedMk.monthIdx
        );
        extraCheckedEntries.push({
          id: `rec_${res.id}_hc_${monthKey}`,
          slNo,
          permanentId: res.permanentId,
          residentId: res.id,
          residentName: res.name,
          monthsCovered: payment.monthsPaidSpan || monthKey,
          studentDetails:
            activeStudents.length > 0
              ? activeStudents.map((s) => `${s.name} (${s.class})`).join(', ')
              : 'Mahallu Tier (No active students)',
          receiptBook: payment.receiptBook || 'Hard Copy',
          receiptNo: payment.receiptSheet || 'Checked',
          date:
            payment.date ||
            `${parsedMk.year}-${String(parsedMk.monthIdx + 1).padStart(2, '0')}-01`,
          amount: Number(payment.amount) || 0,
          collectorUsthad: payment.staff || 'Admin',
          collectionMonth,
          year: ledgerYear,
        });
        return;
      }

      const recKey = `${res.id}::${normSheet}`;
      const prev = resNumberedReceipts.get(recKey);
      if (!prev) {
        resNumberedReceipts.set(recKey, {
          resident: res,
          items: [parsedMk],
          amount: Number(payment.amount) || 0,
          date: payment.date || '',
          staff: payment.staff || 'Admin',
          receiptBook: payment.receiptBook || 'Book',
          receiptSheet: payment.receiptSheet || '',
        });
      } else {
        if (
          !prev.items.some(
            (i) => i.year === parsedMk.year && i.monthIdx === parsedMk.monthIdx
          )
        ) {
          prev.items.push(parsedMk);
        }
        prev.amount += Number(payment.amount) || 0;
        if (payment.date && (!prev.date || payment.date > prev.date)) {
          prev.date = payment.date;
        }
      }
    });
  });

  // 2. Consolidate existing numbered ledgerEntries per (residentId + normSheet)
  const groupedNumbered = new Map<string, LedgerEntry[]>();
  const passthroughEntries: LedgerEntry[] = [];

  ledgerEntries.forEach((entry) => {
    const normBook = normalizeBookKey(entry.receiptBook);
    const normSheet = normalizeSheetKey(entry.receiptNo);
    const isChecked = normBook === 'hard copy' || normSheet === 'checked' || !normSheet;
    if (isChecked || normSheet === 'migrated') {
      passthroughEntries.push(entry);
      return;
    }
    const key = `${entry.residentId}::${normSheet}`;
    const list = groupedNumbered.get(key);
    if (list) {
      list.push(entry);
    } else {
      groupedNumbered.set(key, [entry]);
    }
  });

  const consolidatedNumbered: LedgerEntry[] = [];
  const handledReceiptKeys = new Set<string>();

  groupedNumbered.forEach((group, key) => {
    handledReceiptKeys.add(key);
    // Pick representative entry with highest amount, breaking ties by latest date
    const sortedGroup = group.slice().sort((a, b) => {
      const amtDiff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (amtDiff !== 0) return amtDiff;
      return (b.date || '').localeCompare(a.date || '');
    });
    const best = sortedGroup[0];
    const maxLedgerAmount = Number(best.amount) || 0;
    const resSummary = resNumberedReceipts.get(key);

    if (!resSummary) {
      // Check if group has multiple disjoint collectionMonths that should sum
      const bySpan = new Map<string, number>();
      group.forEach((e) => {
        const spanKey = (e.monthsCovered || e.collectionMonth || '').trim().toLowerCase();
        bySpan.set(spanKey, Math.max(bySpan.get(spanKey) || 0, Number(e.amount) || 0));
      });
      const distinctSpanSum = Array.from(bySpan.values()).reduce((s, v) => s + v, 0);
      const finalAmt = Math.max(maxLedgerAmount, distinctSpanSum);
      const combinedMonths =
        group.length > 1 && distinctSpanSum > maxLedgerAmount
          ? Array.from(new Set(group.map((e) => e.monthsCovered).filter(Boolean))).join(' + ')
          : best.monthsCovered;

      consolidatedNumbered.push(
        finalAmt !== best.amount || combinedMonths !== best.monthsCovered
          ? { ...best, amount: finalAmt, monthsCovered: combinedMonths }
          : best
      );
      return;
    }

    const sortedItems = normalizeSortedYearMonths(resSummary.items);
    const fullMonthsSpan =
      sortedItems.length > 0 ? formatCrossYearMonthsSpan(sortedItems) : best.monthsCovered;
    const resAmt = resSummary.amount;
    const finalAmt = Math.max(resAmt, maxLedgerAmount);
    const latestDate =
      group
        .map((e) => e.date || '')
        .concat(resSummary.date ? [resSummary.date] : [])
        .filter(Boolean)
        .sort()
        .pop() || best.date;
    const dParts = parseDateParts(latestDate);
    const collectionMonth = dParts
      ? `${MONTH_NAMES[dParts.monthIdx]} ${dParts.year}`
      : best.collectionMonth;
    const ledgerYear = dParts ? dParts.year : best.year;

    const finalMonthsCovered =
      resAmt >= maxLedgerAmount && fullMonthsSpan ? fullMonthsSpan : best.monthsCovered;

    consolidatedNumbered.push({
      ...best,
      amount: finalAmt,
      monthsCovered: finalMonthsCovered,
      date: latestDate,
      collectionMonth,
      year: ledgerYear,
    });
  });

  // 3. Add any numbered receipts present only on resident.months (not yet in ledgerEntries)
  resNumberedReceipts.forEach((g, key) => {
    if (handledReceiptKeys.has(key)) return;
    const sortedItems = normalizeSortedYearMonths(g.items);
    if (sortedItems.length === 0) return;
    const first = sortedItems[0];
    const dParts = parseDateParts(g.date);
    const ledgerYear = dParts ? dParts.year : first.year;
    const collectionMonth = dParts
      ? `${MONTH_NAMES[dParts.monthIdx]} ${dParts.year}`
      : `${MONTH_NAMES[first.monthIdx]} ${first.year}`;
    const monthsCovered = formatCrossYearMonthsSpan(sortedItems);
    const activeStudents = getActiveStudentsInMonth(
      getStudentsForYear(g.resident, first.year),
      first.year,
      first.monthIdx
    );
    const studentDetails =
      activeStudents.length > 0
        ? activeStudents.map((s) => `${s.name} (${s.class})`).join(', ')
        : 'Mahallu Tier (No active students)';
    const slNo = getMemberSerialForYear
      ? getMemberSerialForYear(g.resident, first.year)
      : g.resident.serialNumber;

    consolidatedNumbered.push({
      id: `rec_${g.resident.id}_${normalizeSheetKey(g.receiptSheet)}`,
      slNo,
      permanentId: g.resident.permanentId,
      residentId: g.resident.id,
      residentName: g.resident.name,
      monthsCovered,
      studentDetails,
      receiptBook: g.receiptBook,
      receiptNo: g.receiptSheet,
      date: g.date || `${first.year}-${String(first.monthIdx + 1).padStart(2, '0')}-01`,
      amount: g.amount,
      collectorUsthad: g.staff,
      collectionMonth,
      year: ledgerYear,
    });
  });

  return [...consolidatedNumbered, ...passthroughEntries, ...extraCheckedEntries].sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
}

export interface LedgerYearSplitItem {
  year: number;
  amount: number;
  monthsCount: number;
}

/**
 * Computes how a receipt (`LedgerEntry`) splits across fee calendar years
 * (e.g., Nov-Dec 2026: ₹600 + Jan-Mar 2027: ₹900 on a ₹1,500 cross-year receipt).
 */
export function getEntryYearBreakdown(
  entry: LedgerEntry,
  resident?: Resident
): {
  byYear: LedgerYearSplitItem[];
  coveredYears: number[];
  isCrossYear: boolean;
} {
  const map = new Map<number, { amount: number; monthsCount: number }>();

  if (resident?.months) {
    const normEntrySheet = (entry.receiptNo || '').trim().toLowerCase();
    const normEntryBook = (entry.receiptBook || '').trim().toLowerCase();
    const entryDate = (entry.date || '').trim().slice(0, 10);

    const matched: Array<{ year: number; amount: number }> = [];
    Object.entries(resident.months).forEach(([monthKey, payment]) => {
      if (!payment?.paid) return;
      const parsed = parseMonthKey(monthKey);
      if (!parsed) return;

      const normPaySheet = (payment.receiptSheet || '').trim().toLowerCase();
      const normPayBook = (payment.receiptBook || '').trim().toLowerCase();

      let isMatch = false;
      if (normEntrySheet && normEntrySheet !== 'checked') {
        isMatch =
          normPaySheet === normEntrySheet &&
          (!normEntryBook || !normPayBook || normPayBook === normEntryBook);
        if (!isMatch && normPaySheet === normEntrySheet) {
          isMatch = true;
        }
      } else if (
        entry.collectionMonth &&
        monthKey.trim().toLowerCase() === entry.collectionMonth.trim().toLowerCase() &&
        normPayBook === normEntryBook
      ) {
        isMatch = true;
      }

      if (isMatch) {
        matched.push({ year: parsed.year, amount: Number(payment.amount) || 0 });
      }
    });

    if (matched.length > 0) {
      matched.forEach((m) => {
        const prev = map.get(m.year) || { amount: 0, monthsCount: 0 };
        prev.amount += m.amount;
        prev.monthsCount += 1;
        map.set(m.year, prev);
      });
    }
  }

  if (map.size === 0) {
    const yearMatches = (entry.monthsCovered || '').match(/\b(20\d{2})\b/g) || [];
    const parsedYears = Array.from(new Set(yearMatches.map(Number).filter((y) => !isNaN(y))));
    const yearsToUse = parsedYears.length > 0 ? parsedYears : [entry.year];
    if (yearsToUse.length === 1) {
      map.set(yearsToUse[0], { amount: entry.amount, monthsCount: 1 });
    } else {
      yearsToUse.forEach((y) => map.set(y, { amount: 0, monthsCount: 0 }));
    }
  }

  const byYear = Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, stats]) => ({
      year,
      amount: stats.amount,
      monthsCount: stats.monthsCount,
    }));

  const coveredYears = byYear.map((b) => b.year);
  return {
    byYear,
    coveredYears,
    isCrossYear: coveredYears.length > 1,
  };
}

/**
 * Checks whether a LedgerEntry matches a selected Collector filter option (name or Book #).
 */
export function matchesCollectorFilter(
  entry: LedgerEntry,
  selectedCollectorName: string,
  collectors: CollectorUsthad[]
): boolean {
  if (!selectedCollectorName || selectedCollectorName === 'ALL') return true;
  const targetClean = selectedCollectorName.trim().toLowerCase();
  if ((entry.collectorUsthad || '').trim().toLowerCase() === targetClean) {
    return true;
  }
  const matchedCol = collectors.find(
    (c) => c.name.trim().toLowerCase() === targetClean
  );
  if (matchedCol) {
    return isEntryForCollector(entry, {
      id: matchedCol.id,
      name: matchedCol.name,
      role: 'usthad',
      username: matchedCol.username,
      assignedBook: matchedCol.receiptBook,
      collectorId: matchedCol.id,
    });
  }
  return false;
}

export function isUpiEntry(
  entry: Pick<LedgerEntry, 'paymentMode' | 'refNo'> | null | undefined
): boolean {
  if (!entry) return false;
  const mode = (entry.paymentMode || '').trim().toUpperCase();
  if (mode === 'UPI') return true;
  if (!mode && Boolean(entry.refNo && entry.refNo.trim())) return true;
  return false;
}

export function splitEntriesCashAndUpi(
  entries: Pick<LedgerEntry, 'amount' | 'paymentMode' | 'refNo'>[]
): {
  cashTotal: number;
  upiTotal: number;
  cashCount: number;
  upiCount: number;
} {
  let cashTotal = 0;
  let upiTotal = 0;
  let cashCount = 0;
  let upiCount = 0;
  entries.forEach((entry) => {
    const amt = Number(entry.amount) || 0;
    if (isUpiEntry(entry)) {
      upiTotal += amt;
      upiCount += 1;
    } else {
      cashTotal += amt;
      cashCount += 1;
    }
  });
  return { cashTotal, upiTotal, cashCount, upiCount };
}

export function getAvailableReportYears(
  configuredYears: number[],
  entries: Pick<LedgerEntry, 'year'>[]
): number[] {
  const set = new Set<number>(configuredYears);
  entries.forEach((e) => {
    if (e.year && e.year >= 2000 && e.year <= 2100) {
      set.add(e.year);
    }
  });
  return Array.from(set).sort((a, b) => a - b);
}

export function getCurrentCalendarDefaults(
  availableYears: number[],
  fallbackYear: number
): { defaultMonth: string; defaultYear: string } {
  const now = new Date();
  const currentMonth = MONTH_NAMES[now.getMonth()];
  const currentCalYear = now.getFullYear();
  const defaultYear = availableYears.includes(currentCalYear)
    ? String(currentCalYear)
    : String(fallbackYear);
  return { defaultMonth: currentMonth, defaultYear };
}

export function matchesMonthAndYearFilter(
  entry: Pick<LedgerEntry, 'collectionMonth' | 'year'>,
  monthFilter: string,
  yearFilter: string
): boolean {
  if (yearFilter !== 'ALL' && Number(entry.year) !== Number(yearFilter)) {
    return false;
  }
  if (monthFilter !== 'ALL') {
    const colMonthWord =
      (entry.collectionMonth || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
    if (colMonthWord !== monthFilter.trim().toLowerCase()) {
      return false;
    }
  }
  return true;
}

export function isPlaceholderStudentName(name?: string | null): boolean {
  const clean = (name || '').trim();
  if (!clean) return true;
  if (/^[A-Z]$/i.test(clean)) return true;
  if (/^(student|std)\s*\d*$/i.test(clean)) return true;
  return false;
}

export function sortEntriesByDateOrder(entries: LedgerEntry[]): LedgerEntry[] {
  return entries.slice().sort((a, b) => {
    const da = (a.date || '').trim().slice(0, 10);
    const db = (b.date || '').trim().slice(0, 10);
    if (da !== db) return da.localeCompare(db);
    const na = parseInt(String(a.receiptNo || '').replace(/\D/g, ''), 10);
    const nb = parseInt(String(b.receiptNo || '').replace(/\D/g, ''), 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) {
      return na - nb;
    }
    return String(a.receiptNo || '').localeCompare(String(b.receiptNo || ''));
  });
}

export function findDuplicateRefEntry(
  entries: LedgerEntry[],
  refNo: string
): LedgerEntry | undefined {
  const clean = refNo.trim().toLowerCase();
  if (clean.length < 4) return undefined;
  return entries.find((e) => {
    const existing = (e.refNo || '').trim().toLowerCase();
    if (!existing) return false;
    return existing === clean || (existing.length >= clean.length && existing.endsWith(clean));
  });
}

/**
 * Checks whether a LedgerEntry matches a receipt/book/refNo/member search query.
 */
export function doesLedgerEntryMatchQuery(entry: LedgerEntry, query: string): boolean {
  const clean = query.toLowerCase().trim();
  if (!clean) return true;
  const tokens = clean
    .split(/\s+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const bookRaw = (entry.receiptBook || '').toLowerCase();
  const receiptRaw = (entry.receiptNo || '').toLowerCase();
  const refRaw = (entry.refNo || '').toLowerCase();
  const modeRaw = (entry.paymentMode || '').toLowerCase();
  const bookDigits = bookRaw.replace(/[^0-9]/g, '');
  const haystack = [
    receiptRaw,
    refRaw,
    modeRaw,
    bookRaw,
    `${bookRaw}/#${receiptRaw}`,
    `${bookRaw} ${receiptRaw}`,
    bookDigits ? `${bookDigits}/${receiptRaw}` : '',
    String(entry.slNo || ''),
    entry.permanentId || '',
    entry.residentName || '',
    entry.collectorUsthad || '',
    entry.monthsCovered || '',
    entry.collectionMonth || '',
    String(entry.amount || ''),
    entry.date || '',
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * Resolves the full consolidated receipt summary (full amount + full months span) when opening
 * a receipt slip from any single month tile or table row.
 */
export function resolveFullReceiptForMonthPayment(params: {
  resident: Resident;
  paymentDetails: Partial<MonthPayment> | null | undefined;
  reconciledEntries: LedgerEntry[];
  fallbackMonthSpan: string;
  fallbackAmount: number;
}): {
  receiptNo: string;
  receiptBook: string;
  collector: string;
  monthsSpan: string;
  amount: number;
  date: string;
  paymentMode?: 'Cash' | 'UPI';
  refNo?: string;
} {
  const { resident, paymentDetails, reconciledEntries, fallbackMonthSpan, fallbackAmount } = params;
  const sheet = (paymentDetails?.receiptSheet || '').trim();
  const normSheet = normalizeSheetKey(sheet);
  const normBook = normalizeBookKey(paymentDetails?.receiptBook);

  if (normSheet && normSheet !== 'checked' && normSheet !== 'migrated') {
    const match = reconciledEntries.find(
      (e) =>
        e.residentId === resident.id &&
        normalizeSheetKey(e.receiptNo) === normSheet &&
        (!normBook || normalizeBookKey(e.receiptBook) === normBook)
    ) || reconciledEntries.find(
      (e) => e.residentId === resident.id && normalizeSheetKey(e.receiptNo) === normSheet
    );
    if (match) {
      return {
        receiptNo: match.receiptNo || sheet,
        receiptBook: match.receiptBook || paymentDetails?.receiptBook || 'Book',
        collector: match.collectorUsthad || paymentDetails?.staff || 'Collector',
        monthsSpan: match.monthsCovered || paymentDetails?.monthsPaidSpan || fallbackMonthSpan,
        amount: match.amount,
        date: match.date || paymentDetails?.date || '',
        paymentMode: match.paymentMode || paymentDetails?.paymentMode,
        refNo: match.refNo || paymentDetails?.refNo,
      };
    }

    // Fallback sum directly from resident.months for this receiptSheet
    const items: YearMonthItem[] = [];
    let total = 0;
    Object.entries(resident.months || {}).forEach(([mk, p]) => {
      if (!p?.paid) return;
      if (normalizeSheetKey(p.receiptSheet) === normSheet) {
        total += Number(p.amount) || 0;
        const parsed = parseMonthKey(mk);
        if (parsed) items.push(parsed);
      }
    });
    if (total > fallbackAmount) {
      const sorted = normalizeSortedYearMonths(items);
      return {
        receiptNo: sheet || 'N/A',
        receiptBook: paymentDetails?.receiptBook || 'Book',
        collector: paymentDetails?.staff || 'Collector',
        monthsSpan:
          sorted.length > 0
            ? formatCrossYearMonthsSpan(sorted)
            : paymentDetails?.monthsPaidSpan || fallbackMonthSpan,
        amount: total,
        date: paymentDetails?.date || '',
        paymentMode: paymentDetails?.paymentMode,
        refNo: paymentDetails?.refNo,
      };
    }
  }

  return {
    receiptNo: sheet || 'N/A',
    receiptBook: paymentDetails?.receiptBook || 'Book',
    collector: paymentDetails?.staff || 'Collector',
    monthsSpan: paymentDetails?.monthsPaidSpan || fallbackMonthSpan,
    amount: fallbackAmount,
    date: paymentDetails?.date || '',
    paymentMode: paymentDetails?.paymentMode,
    refNo: paymentDetails?.refNo,
  };
}

/**
 * Searches ledger receipts prioritizing exact & prefix receipt number matches, then highest amount & latest date.
 */
export function searchLedgerReceipts(
  entries: LedgerEntry[],
  query: string
): LedgerEntry[] {
  const clean = query.toLowerCase().trim().replace(/^#/, '');
  if (!clean) return entries;

  const matched = entries.filter((e) => doesLedgerEntryMatchQuery(e, query));
  return matched.sort((a, b) => {
    const aRcpt = (a.receiptNo || '').toLowerCase().trim().replace(/^#/, '');
    const bRcpt = (b.receiptNo || '').toLowerCase().trim().replace(/^#/, '');
    const aRef = (a.refNo || '').toLowerCase().trim().replace(/^#/, '');
    const bRef = (b.refNo || '').toLowerCase().trim().replace(/^#/, '');
    const aExact = aRcpt === clean || (Boolean(aRef) && aRef === clean);
    const bExact = bRcpt === clean || (Boolean(bRef) && bRef === clean);
    if (aExact && !bExact) return -1;
    if (!aExact && bExact) return 1;
    const aStarts = aRcpt.startsWith(clean) || (Boolean(aRef) && aRef.includes(clean));
    const bStarts = bRcpt.startsWith(clean) || (Boolean(bRef) && bRef.includes(clean));
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    const amtDiff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
    if (amtDiff !== 0) return amtDiff;
    return (b.date || '').localeCompare(a.date || '');
  });
}

function stripYearlyMapBeforeYear<T>(
  record: Record<number, T> | undefined,
  cutoffYear: number
): { next: Record<number, T> | undefined; removed: boolean } {
  if (!record) return { next: undefined, removed: false };
  let removed = false;
  const next: Record<number, T> = {};
  Object.entries(record).forEach(([yrStr, val]) => {
    const yr = Number(yrStr);
    if (!Number.isNaN(yr) && yr < cutoffYear) {
      removed = true;
    } else {
      next[yr] = val;
    }
  });
  return {
    next: Object.keys(next).length > 0 ? next : undefined,
    removed,
  };
}

/**
 * Removes year-keyed payments and year-specific snapshots strictly before `cutoffYear`,
 * while preserving the member's `openingArrears`, `oldLedger*` physical reference, and current `students`.
 */
export function stripResidentDataBeforeYear(
  resident: Resident,
  cutoffYear = 2025
): { resident: Resident; changed: boolean } {
  let changed = false;
  const nextMonths: Record<string, MonthPayment> = {};

  Object.entries(resident.months || {}).forEach(([monthKey, payment]) => {
    const parsed = parseMonthKey(monthKey);
    if (parsed && parsed.year < cutoffYear) {
      changed = true;
    } else {
      nextMonths[monthKey] = payment;
    }
  });

  const namesRes = stripYearlyMapBeforeYear(resident.yearlyNames, cutoffYear);
  const serialsRes = stripYearlyMapBeforeYear(resident.yearlySerials, cutoffYear);
  const studentsRes = stripYearlyMapBeforeYear(resident.yearlyStudents, cutoffYear);

  if (namesRes.removed || serialsRes.removed || studentsRes.removed) {
    changed = true;
  }

  if (!changed) {
    return { resident, changed: false };
  }

  return {
    resident: {
      ...resident,
      months: nextMonths,
      yearlyNames: namesRes.next,
      yearlySerials: serialsRes.next,
      yearlyStudents: studentsRes.next,
    },
    changed: true,
  };
}

/**
 * Computes fixed display rank for institutional collectors while keeping their names intact.
 * Order: Jafar -> Musthafa Karakkad -> Irshad -> Mustafa Parappuram -> others alphabetically.
 */
export function getCollectorDisplayOrderRank(collector: CollectorUsthad): number {
  const n = normalizeLookupText(collector.name);
  const u = normalizeLookupText(collector.username);

  if (n.includes('jafar') || n.includes('jaffer') || u === 'jafar') return 0;
  if (
    n.includes('karakkad') ||
    n.includes('karakad') ||
    u === 'musthafa_k' ||
    u === 'mustafa_k'
  ) {
    return 1;
  }
  if (n.includes('irshad') || u === 'irshad') return 2;
  if (
    n.includes('parappuram') ||
    n.includes('parapuram') ||
    n.includes('parappooram') ||
    u === 'musthafa_p' ||
    u === 'mustafa_p'
  ) {
    return 3;
  }

  const id = (collector.id || '').toLowerCase();
  if (id === 'col_1') return 0;
  if (id === 'col_2') return 1;
  if (id === 'col_3') return 2;
  if (id === 'col_4') return 3;

  return 100;
}

/**
 * Returns collectors sorted in the institutional order without modifying any collector fields or names.
 */
export function sortCollectorsByDisplayOrder(
  list: CollectorUsthad[]
): CollectorUsthad[] {
  return [...list].sort((a, b) => {
    const rankDiff = getCollectorDisplayOrderRank(a) - getCollectorDisplayOrderRank(b);
    if (rankDiff !== 0) return rankDiff;
    return (a.name || '').localeCompare(b.name || '');
  });
}
