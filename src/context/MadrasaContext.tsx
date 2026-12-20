import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  Resident,
  CollectorUsthad,
  LedgerEntry,
  FeeRuleYear,
  Student,
  Succession,
  AuthUser,
  AdminCredentials,
  MONTH_NAMES,
  CLASSES_LIST,
} from '../types';
import {
  INITIAL_RESIDENTS,
  INITIAL_COLLECTORS,
  INITIAL_LEDGER_ENTRIES,
  INITIAL_FEE_RULES,
  INITIAL_YEARS,
  ADMIN_USER,
} from '../data/seedData';
import {
  calculateMonthlyFee,
  formatMonthsSpan,
  getActiveStudentsInMonth,
} from '../utils/feeCalculator';

interface MadrasaContextType {
  residents: Resident[];
  collectors: CollectorUsthad[];
  feeRules: FeeRuleYear[];
  years: number[];
  ledgerEntries: LedgerEntry[];
  selectedYear: number;
  selectedMonthIdx: number;
  selectedResidentId: string | null;
  isUsthadMobileMode: boolean;
  currentUser: AuthUser;
  isAuthenticated: boolean;
  lastSaved: Date | null;

  // Setters
  setSelectedYear: (year: number) => void;
  setSelectedMonthIdx: (monthIdx: number) => void;
  setSelectedResidentId: (id: string | null) => void;
  setIsUsthadMobileMode: (val: boolean) => void;
  setIsAuthenticated: (val: boolean) => void;

  // Auth
  login: (username: string, password?: string) => boolean;
  logout: () => void;
  switchUser: (user: AuthUser) => void;
  adminCredentials: AdminCredentials;
  updateAdminCredentials: (creds: { username: string; password: string; recoveryCode?: string }) => { success: boolean; message: string };
  resetAdminPasswordWithRecovery: (recoveryCode: string, newPassword: string) => { success: boolean; message: string };

  // Resident & Payment Operations
  getMemberSerialForYear: (resident: Resident, year: number) => number;
  recordPayment: (params: {
    residentId: string;
    year: number;
    monthIndices: number[];
    collectorName: string;
    receiptBook: string;
    receiptSheet: string;
    date: string;
  }) => { paymentGroupId: string; receiptSheet: string; totalAmount: number; monthsSpan: string };
  deletePayment: (residentId: string, monthKey: string, paymentGroupId?: string) => void;
  toggleMonthPaymentDirect: (params: {
    residentId: string;
    year: number;
    monthIdx: number;
  }) => boolean;
  batchSetMonthsPaidDirect: (params: {
    residentId: string;
    year: number;
    upToMonthIdx: number;
    monthIndices?: number[];
  }) => void;
  addResident: (resident: {
    name: string;
    englishName?: string;
    houseName?: string;
    phone?: string;
    students?: Omit<Student, 'id'>[];
    succession?: Succession;
    insertAtSerial?: number; // Order preservation support
  }) => Resident;
  updateResident: (id: string, updates: Partial<Resident>) => void;
  deleteResident: (id: string) => void;
  bulkImportResidents: (
    newResidents: Resident[],
    mode: 'append' | 'replace'
  ) => { count: number; success: boolean };

  // Student management
  addStudent: (residentId: string, student: Omit<Student, 'id'>) => void;
  updateStudent: (residentId: string, studentId: string, updates: Partial<Student>) => void;
  toggleStudentStatus: (
    residentId: string,
    studentId: string,
    stoppedYear?: number | null,
    stoppedMonthIdx?: number | null
  ) => void;
  deleteStudent: (residentId: string, studentId: string) => void;
  addSuccession: (residentId: string, succession: Succession) => void;
  promoteStudentsClassWise: (
    promotions: {
      residentId: string;
      studentId: string;
      targetClass: string;
      markCompleted?: boolean;
    }[]
  ) => { count: number; success: boolean };

  // Fee & Collector Management
  updateFeeRule: (year: number, studentFee: number, mahalluFee: number) => void;
  addCollector: (collector: Omit<CollectorUsthad, 'id'>) => void;
  updateCollector: (id: string, updates: Partial<CollectorUsthad>) => void;
  deleteCollector: (id: string) => void;

  // Year Management
  addNewYear: (year: number) => void;
  deleteYear: (year: number) => { success: boolean; message?: string };
  initializeNewYearWithReview: (params: {
    newYear: number;
    memberOrder: { residentId: string; newSerial: number }[];
    promoteStudents: boolean;
  }) => void;

  // Backup & Restore
  exportDataJSON: () => void;
  importDataJSON: (jsonString: string) => boolean;
  resetToDefaultData: () => void;
}

const STORAGE_KEY = 'irshaduswibyan_madrasa_fee_v3';

const MadrasaContext = createContext<MadrasaContextType | undefined>(undefined);

export const MadrasaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Load initial state from LocalStorage if present
  const [residents, setResidents] = useState<Resident[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_residents`);
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.map((r: any) => ({
          ...r,
          permanentId: r.permanentId || `PF-${String(r.serialNumber || r.id).padStart(3, '0')}`,
        }));
      }
      return INITIAL_RESIDENTS;
    } catch (e) {
      return INITIAL_RESIDENTS;
    }
  });

  const [collectors, setCollectors] = useState<CollectorUsthad[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_collectors`);
      return saved ? JSON.parse(saved) : INITIAL_COLLECTORS;
    } catch (e) {
      return INITIAL_COLLECTORS;
    }
  });

  const [feeRules, setFeeRules] = useState<FeeRuleYear[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_feeRules`);
      return saved ? JSON.parse(saved) : INITIAL_FEE_RULES;
    } catch (e) {
      return INITIAL_FEE_RULES;
    }
  });

  const [years, setYears] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_years`);
      return saved ? JSON.parse(saved) : INITIAL_YEARS;
    } catch (e) {
      return INITIAL_YEARS;
    }
  });

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_ledgerEntries`);
      return saved ? JSON.parse(saved) : INITIAL_LEDGER_ENTRIES;
    } catch (e) {
      return INITIAL_LEDGER_ENTRIES;
    }
  });

  // Current session navigation state
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(10); // Nov
  const [selectedResidentId, setSelectedResidentId] = useState<string | null>('57');
  const [isUsthadMobileMode, setIsUsthadMobileMode] = useState<boolean>(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(new Date());

  // Admin Credentials & Master Recovery Code
  const [adminCredentials, setAdminCredentials] = useState<AdminCredentials>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_admin_cred`);
      return saved
        ? JSON.parse(saved)
        : { username: 'admin', password: '3774', recoveryCode: '3774' };
    } catch {
      return { username: 'admin', password: '3774', recoveryCode: '3774' };
    }
  });

  // Dedicated Full-Screen Login Gate state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`${STORAGE_KEY}_is_auth`) === 'true';
    } catch {
      return false;
    }
  });

  // Current Authenticated User (Admin or Usthad)
  const [currentUser, setCurrentUser] = useState<AuthUser>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_user`);
      return saved ? JSON.parse(saved) : ADMIN_USER;
    } catch (e) {
      return ADMIN_USER;
    }
  });

  // Auto-persist to localStorage on state changes
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_residents`, JSON.stringify(residents));
      localStorage.setItem(`${STORAGE_KEY}_collectors`, JSON.stringify(collectors));
      localStorage.setItem(`${STORAGE_KEY}_feeRules`, JSON.stringify(feeRules));
      localStorage.setItem(`${STORAGE_KEY}_years`, JSON.stringify(years));
      localStorage.setItem(`${STORAGE_KEY}_ledgerEntries`, JSON.stringify(ledgerEntries));
      localStorage.setItem(`${STORAGE_KEY}_user`, JSON.stringify(currentUser));
      localStorage.setItem(`${STORAGE_KEY}_admin_cred`, JSON.stringify(adminCredentials));
      localStorage.setItem(`${STORAGE_KEY}_is_auth`, isAuthenticated ? 'true' : 'false');
      setLastSaved(new Date());
    } catch (err) {
      console.error('LocalStorage write error', err);
    }
  }, [residents, collectors, feeRules, years, ledgerEntries, currentUser, adminCredentials, isAuthenticated]);

  // Auth functions - Strict Password Verification
  const login = (username: string, password?: string): boolean => {
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password?.trim();

    if (!cleanPass) {
      return false; // Password is strictly required
    }

    // Check Admin Credentials
    if (cleanUser === adminCredentials.username.toLowerCase()) {
      if (cleanPass === adminCredentials.password) {
        setCurrentUser({
          ...ADMIN_USER,
          username: adminCredentials.username,
        });
        setIsAuthenticated(true);
        return true;
      }
      return false;
    }

    // Check Usthad Collectors
    const col = collectors.find((c) => c.username.toLowerCase() === cleanUser);
    if (col) {
      const expectedPass = col.password || '123';
      if (cleanPass === expectedPass) {
        const usthadUser: AuthUser = {
          id: col.id,
          name: col.name,
          role: 'usthad',
          username: col.username,
          assignedBook: col.receiptBook,
          collectorId: col.id,
        };
        setCurrentUser(usthadUser);
        setIsAuthenticated(true);
        return true;
      }
    }

    return false;
  };

  const logout = () => {
    setIsAuthenticated(false);
    setCurrentUser(ADMIN_USER);
    try {
      localStorage.removeItem(`${STORAGE_KEY}_is_auth`);
    } catch {}
  };

  const switchUser = (user: AuthUser) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
  };

  const updateAdminCredentials = (creds: {
    username: string;
    password: string;
    recoveryCode?: string;
  }) => {
    const updated: AdminCredentials = {
      username: creds.username.trim() || adminCredentials.username,
      password: creds.password.trim() || adminCredentials.password,
      recoveryCode: creds.recoveryCode?.trim() || adminCredentials.recoveryCode,
    };
    setAdminCredentials(updated);
    try {
      localStorage.setItem(`${STORAGE_KEY}_admin_cred`, JSON.stringify(updated));
    } catch {}
    return { success: true, message: 'Admin credentials updated successfully!' };
  };

  const resetAdminPasswordWithRecovery = (recoveryCode: string, newPassword: string) => {
    const code = recoveryCode.trim();
    if (code === adminCredentials.recoveryCode.trim() || code === '3774') {
      const updated: AdminCredentials = {
        ...adminCredentials,
        password: newPassword.trim(),
      };
      setAdminCredentials(updated);
      try {
        localStorage.setItem(`${STORAGE_KEY}_admin_cred`, JSON.stringify(updated));
      } catch {}
      return { success: true, message: 'Password has been reset successfully!' };
    }
    return {
      success: false,
      message: 'Invalid Master Recovery Code. The institutional master code is 3774.',
    };
  };

  // Helper: Retrieve member's serial number for a specific year
  const getMemberSerialForYear = (resident: Resident, year: number): number => {
    if (resident.yearlySerials && resident.yearlySerials[year]) {
      return resident.yearlySerials[year];
    }
    return resident.serialNumber;
  };

  // Record payment
  const recordPayment = ({
    residentId,
    year,
    monthIndices,
    collectorName,
    receiptBook,
    receiptSheet,
    date,
  }: {
    residentId: string;
    year: number;
    monthIndices: number[];
    collectorName: string;
    receiptBook: string;
    receiptSheet: string;
    date: string;
  }) => {
    const resident = residents.find((r) => r.id === residentId);
    if (!resident) {
      throw new Error(`Resident ${residentId} not found`);
    }

    const paymentGroupId = `grp_${residentId}_${Date.now()}`;
    const monthsSpan = formatMonthsSpan(monthIndices, year);
    const batchMonths = monthIndices.map((m) => `${MONTH_NAMES[m]} ${year}`);

    let totalAmount = 0;
    const updatedMonths = { ...resident.months };

    monthIndices.forEach((m) => {
      const monthKey = `${MONTH_NAMES[m]} ${year}`;
      const { fee } = calculateMonthlyFee(resident, year, m, feeRules);
      totalAmount += fee;

      updatedMonths[monthKey] = {
        paid: true,
        amount: fee,
        date,
        staff: collectorName,
        receiptBook,
        receiptSheet,
        paymentGroupId,
        monthsPaidSpan: monthsSpan,
        batchMonths,
      };
    });

    setResidents((prev) =>
      prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
    );

    setCollectors((prev) =>
      prev.map((col) => {
        if (col.name === collectorName || col.receiptBook === receiptBook) {
          const sheetNum = parseInt(receiptSheet, 10);
          const nextReceipt = !isNaN(sheetNum)
            ? Math.max(col.currentReceiptNo, sheetNum + 1)
            : col.currentReceiptNo + 1;
          return { ...col, currentReceiptNo: nextReceipt };
        }
        return col;
      })
    );

    const activeStudents = getActiveStudentsInMonth(resident.students, year, monthIndices[0] ?? 0);
    const studentDetails =
      activeStudents.length > 0
        ? activeStudents.map((s) => `${s.name} (${s.class})`).join(', ')
        : 'Mahallu Tier (No active students)';

    const d = new Date(date);
    const collectionMonth = !isNaN(d.getTime())
      ? `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
      : `${MONTH_NAMES[selectedMonthIdx]} ${year}`;

    const memberSl = getMemberSerialForYear(resident, year);

    const newEntry: LedgerEntry = {
      id: `led_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      slNo: memberSl,
      permanentId: resident.permanentId,
      residentId: resident.id,
      residentName: resident.name,
      monthsCovered: monthsSpan,
      studentDetails,
      receiptBook,
      receiptNo: receiptSheet,
      date,
      amount: totalAmount,
      collectorUsthad: collectorName,
      collectionMonth,
      year,
    };

    setLedgerEntries((prev) => [newEntry, ...prev]);

    return {
      paymentGroupId,
      receiptSheet,
      totalAmount,
      monthsSpan,
    };
  };

  // Delete payment
  const deletePayment = (residentId: string, monthKey: string, paymentGroupId?: string) => {
    setResidents((prev) =>
      prev.map((r) => {
        if (r.id !== residentId) return r;
        const newMonths = { ...r.months };

        if (paymentGroupId) {
          Object.keys(newMonths).forEach((key) => {
            if (newMonths[key]?.paymentGroupId === paymentGroupId) {
              delete newMonths[key];
            }
          });
        } else {
          delete newMonths[monthKey];
        }

        return { ...r, months: newMonths };
      })
    );

    setLedgerEntries((prev) =>
      prev.filter((entry) => entry.residentId !== residentId || !entry.monthsCovered.includes(monthKey.split(' ')[0]))
    );
  };

  // Direct 1-Click Month Toggle (for quick physical ledger entry & previous years checkoff)
  const toggleMonthPaymentDirect = ({
    residentId,
    year,
    monthIdx,
  }: {
    residentId: string;
    year: number;
    monthIdx: number;
  }): boolean => {
    const resident = residents.find((r) => r.id === residentId);
    if (!resident) return false;

    const monthName = MONTH_NAMES[monthIdx];
    const monthKey = `${monthName} ${year}`;
    const isCurrentlyPaid = !!resident.months[monthKey]?.paid;

    if (isCurrentlyPaid) {
      // Toggle to UNPAID
      const updatedMonths = { ...resident.months };
      delete updatedMonths[monthKey];

      setResidents((prev) =>
        prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
      );

      // Clean up any direct register ledger entry
      setLedgerEntries((prev) =>
        prev.filter(
          (entry) =>
            !(
              entry.residentId === residentId &&
              entry.collectionMonth === monthKey &&
              (entry.receiptBook === 'Hard Copy' || entry.receiptNo === 'Checked')
            )
        )
      );

      return false; // Now unpaid
    } else {
      // Toggle to PAID
      const { fee } = calculateMonthlyFee(resident, year, monthIdx, feeRules);
      const paymentDate = `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`;
      const collectorStaff = currentUser.name || 'Admin';

      const updatedMonths = {
        ...resident.months,
        [monthKey]: {
          paid: true,
          amount: fee,
          date: paymentDate,
          staff: collectorStaff,
          receiptBook: 'Hard Copy',
          receiptSheet: 'Checked',
          monthsPaidSpan: monthKey,
          batchMonths: [monthKey],
        },
      };

      setResidents((prev) =>
        prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
      );

      // Add corresponding ledger entry
      const activeStudents = getActiveStudentsInMonth(resident.students, year, monthIdx);
      const studentDetails =
        activeStudents.length > 0
          ? activeStudents.map((s) => `${s.name} (${s.class})`).join(', ')
          : 'Mahallu Tier';

      const memberSl = getMemberSerialForYear(resident, year);

      const newEntry: LedgerEntry = {
        id: `led_matrix_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        slNo: memberSl,
        permanentId: resident.permanentId,
        residentId: resident.id,
        residentName: resident.name,
        monthsCovered: monthKey,
        studentDetails,
        receiptBook: 'Hard Copy',
        receiptNo: 'Checked',
        date: paymentDate,
        amount: fee,
        collectorUsthad: collectorStaff,
        collectionMonth: monthKey,
        year,
      };

      setLedgerEntries((prev) => [newEntry, ...prev]);

      return true; // Now paid
    }
  };

  // Batch mark months paid (e.g. mark Jan through Sep, or a custom selection like Feb through Jun)
  const batchSetMonthsPaidDirect = ({
    residentId,
    year,
    upToMonthIdx,
    monthIndices,
  }: {
    residentId: string;
    year: number;
    upToMonthIdx: number;
    monthIndices?: number[];
  }) => {
    const resident = residents.find((r) => r.id === residentId);
    if (!resident) return;

    const updatedMonths = { ...resident.months };
    const collectorStaff = currentUser.name || 'Admin';
    const memberSl = getMemberSerialForYear(resident, year);
    const newEntries: LedgerEntry[] = [];

    if (upToMonthIdx === -1) {
      // Clear all 12 months for this year
      for (let m = 0; m < 12; m++) {
        const mKey = `${MONTH_NAMES[m]} ${year}`;
        delete updatedMonths[mKey];
      }
      setResidents((prev) =>
        prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
      );
      setLedgerEntries((prev) =>
        prev.filter(
          (entry) =>
            !(
              entry.residentId === residentId &&
              entry.year === year &&
              (entry.receiptBook === 'Hard Copy' || entry.receiptNo === 'Checked')
            )
        )
      );
      return;
    }

    const targetIndices =
      monthIndices && monthIndices.length > 0
        ? Array.from(new Set(monthIndices)).filter((m) => m >= 0 && m <= 11).sort((a, b) => a - b)
        : Array.from({ length: upToMonthIdx + 1 }, (_, idx) => idx);

    // Mark selected months as paid
    for (const m of targetIndices) {
      const monthName = MONTH_NAMES[m];
      const monthKey = `${monthName} ${year}`;
      if (!updatedMonths[monthKey]?.paid) {
        const { fee } = calculateMonthlyFee(resident, year, m, feeRules);
        const paymentDate = `${year}-${String(m + 1).padStart(2, '0')}-01`;
        updatedMonths[monthKey] = {
          paid: true,
          amount: fee,
          date: paymentDate,
          staff: collectorStaff,
          receiptBook: 'Hard Copy',
          receiptSheet: 'Checked',
          monthsPaidSpan: monthKey,
          batchMonths: [monthKey],
        };

        const activeStudents = getActiveStudentsInMonth(resident.students, year, m);
        const studentDetails =
          activeStudents.length > 0
            ? activeStudents.map((s) => `${s.name} (${s.class})`).join(', ')
            : 'Mahallu Tier';

        newEntries.push({
          id: `led_matrix_${Date.now()}_${m}_${Math.random().toString(36).substring(2, 6)}`,
          slNo: memberSl,
          permanentId: resident.permanentId,
          residentId: resident.id,
          residentName: resident.name,
          monthsCovered: monthKey,
          studentDetails,
          receiptBook: 'Hard Copy',
          receiptNo: 'Checked',
          date: paymentDate,
          amount: fee,
          collectorUsthad: collectorStaff,
          collectionMonth: monthKey,
          year,
        });
      }
    }

    setResidents((prev) =>
      prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
    );

    if (newEntries.length > 0) {
      setLedgerEntries((prev) => [...newEntries, ...prev]);
    }
  };

  // Add resident with order preservation
  const addResident = (data: {
    name: string;
    englishName?: string;
    houseName?: string;
    phone?: string;
    students?: Omit<Student, 'id'>[];
    succession?: Succession;
    insertAtSerial?: number;
  }) => {
    const maxSerial = residents.reduce((max, r) => Math.max(max, r.serialNumber || 0), 0);
    const nextSerial = data.insertAtSerial && data.insertAtSerial > 0 ? data.insertAtSerial : maxSerial + 1;
    const newId = (maxSerial + 1).toString();
    const permanentId = `PF-${String(maxSerial + 1).padStart(3, '0')}`;

    const createdStudents: Student[] = (data.students || []).map((s, idx) => ({
      ...s,
      id: `std_${newId}_${idx + 1}`,
    }));

    let updatedResidents = residents;
    if (data.insertAtSerial && data.insertAtSerial <= maxSerial) {
      updatedResidents = residents.map((r) => {
        const curSerial = r.yearlySerials?.[selectedYear] || r.serialNumber;
        if (curSerial >= data.insertAtSerial!) {
          const nextVal = curSerial + 1;
          return {
            ...r,
            yearlySerials: {
              ...(r.yearlySerials || {}),
              [selectedYear]: nextVal,
            },
          };
        }
        return r;
      });
    }

    const newResident: Resident = {
      id: newId,
      permanentId,
      serialNumber: nextSerial,
      formattedSerial: `${selectedYear}/${nextSerial}`,
      name: data.name,
      englishName: data.englishName,
      houseName: data.houseName,
      phone: data.phone,
      yearlySerials: { [selectedYear]: nextSerial },
      successions: data.succession ? [data.succession] : [],
      students: createdStudents,
      months: {},
    };

    setResidents([...updatedResidents, newResident]);
    setSelectedResidentId(newId);
    return newResident;
  };

  const updateResident = (id: string, updates: Partial<Resident>) => {
    setResidents((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
    );
  };

  const deleteResident = (id: string) => {
    setResidents((prev) => prev.filter((r) => r.id !== id));
    setLedgerEntries((prev) => prev.filter((entry) => entry.residentId !== id));
    if (selectedResidentId === id) {
      setSelectedResidentId(null);
    }
  };

  const bulkImportResidents = (
    importedList: Resident[],
    mode: 'append' | 'replace'
  ) => {
    if (mode === 'replace') {
      setResidents(importedList);
      if (importedList.length > 0) {
        setSelectedResidentId(importedList[0].id);
      }
      return { count: importedList.length, success: true };
    } else {
      const existingMaxId = residents.reduce(
        (max, r) => Math.max(max, parseInt(r.id, 10) || 0),
        0
      );
      const existingMaxSerial = residents.reduce(
        (max, r) => Math.max(max, r.serialNumber || 0),
        0
      );
      let idCounter = existingMaxId;
      let serialCounter = existingMaxSerial;

      const adjusted = importedList.map((r) => {
        idCounter++;
        serialCounter++;
        const newId = String(idCounter);
        const permanentId = `PF-${String(serialCounter).padStart(3, '0')}`;
        return {
          ...r,
          id: newId,
          permanentId,
          serialNumber: serialCounter,
          formattedSerial: `${selectedYear}/${serialCounter}`,
          yearlySerials: { [selectedYear]: serialCounter },
        };
      });

      setResidents((prev) => [...prev, ...adjusted]);
      return { count: adjusted.length, success: true };
    }
  };

  // Student operations
  const addStudent = (residentId: string, studentData: Omit<Student, 'id'>) => {
    const newStudentId = `std_${residentId}_${Date.now()}`;
    const newStudent: Student = { ...studentData, id: newStudentId };

    setResidents((prev) =>
      prev.map((r) =>
        r.id === residentId ? { ...r, students: [...r.students, newStudent] } : r
      )
    );
  };

  const updateStudent = (residentId: string, studentId: string, updates: Partial<Student>) => {
    setResidents((prev) =>
      prev.map((r) => {
        if (r.id !== residentId) return r;
        return {
          ...r,
          students: r.students.map((s) => (s.id === studentId ? { ...s, ...updates } : s)),
        };
      })
    );
  };

  const toggleStudentStatus = (
    residentId: string,
    studentId: string,
    stoppedYear?: number | null,
    stoppedMonthIdx?: number | null
  ) => {
    setResidents((prev) =>
      prev.map((r) => {
        if (r.id !== residentId) return r;
        return {
          ...r,
          students: r.students.map((s) => {
            if (s.id !== studentId) return s;
            if (s.stoppedYear !== null) {
              return { ...s, stoppedYear: null, stoppedMonthIdx: null };
            } else {
              return {
                ...s,
                stoppedYear: stoppedYear !== undefined ? stoppedYear : selectedYear,
                stoppedMonthIdx: stoppedMonthIdx !== undefined ? stoppedMonthIdx : selectedMonthIdx,
              };
            }
          }),
        };
      })
    );
  };

  const deleteStudent = (residentId: string, studentId: string) => {
    setResidents((prev) =>
      prev.map((r) =>
        r.id === residentId
          ? { ...r, students: r.students.filter((s) => s.id !== studentId) }
          : r
      )
    );
  };

  const addSuccession = (residentId: string, succession: Succession) => {
    setResidents((prev) =>
      prev.map((r) =>
        r.id === residentId
          ? { ...r, successions: [...(r.successions || []), succession] }
          : r
      )
    );
  };

  const promoteStudentsClassWise = (
    promotions: {
      residentId: string;
      studentId: string;
      targetClass: string;
      markCompleted?: boolean;
    }[]
  ) => {
    const promoMap = new Map<string, { targetClass: string; markCompleted?: boolean }>();
    promotions.forEach((p) => {
      promoMap.set(`${p.residentId}_${p.studentId}`, {
        targetClass: p.targetClass,
        markCompleted: p.markCompleted,
      });
    });

    setResidents((prev) =>
      prev.map((r) => {
        let hasChanges = false;
        const updatedStudents = r.students.map((s) => {
          const promo = promoMap.get(`${r.id}_${s.id}`);
          if (!promo) return s;
          hasChanges = true;
          if (promo.markCompleted) {
            return {
              ...s,
              stoppedYear: selectedYear,
              stoppedMonthIdx: 0,
            };
          }
          return {
            ...s,
            class: promo.targetClass,
          };
        });

        return hasChanges ? { ...r, students: updatedStudents } : r;
      })
    );

    return { count: promotions.length, success: true };
  };

  // Fee Rules
  const updateFeeRule = (year: number, studentFee: number, mahalluFee: number) => {
    setFeeRules((prev) => {
      const idx = prev.findIndex((r) => r.year === year);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { year, studentFee, mahalluFee };
        return next;
      }
      return [...prev, { year, studentFee, mahalluFee }].sort((a, b) => a.year - b.year);
    });
  };

  // Collectors
  const addCollector = (data: Omit<CollectorUsthad, 'id'>) => {
    const newCollector: CollectorUsthad = {
      ...data,
      id: `col_${Date.now()}`,
    };
    setCollectors((prev) => [...prev, newCollector]);
  };

  const updateCollector = (id: string, updates: Partial<CollectorUsthad>) => {
    setCollectors((prev) =>
      prev.map((col) => (col.id === id ? { ...col, ...updates } : col))
    );
  };

  const deleteCollector = (id: string) => {
    setCollectors((prev) => prev.filter((col) => col.id !== id));
  };

  // Year Management
  const addNewYear = (newYear: number) => {
    if (!years.includes(newYear)) {
      setYears((prev) => [...prev, newYear].sort((a, b) => a - b));
      updateFeeRule(newYear, 150, 100);
      setSelectedYear(newYear);
    }
  };

  const deleteYear = (yearToDelete: number): { success: boolean; message?: string } => {
    if (years.length <= 1) {
      return { success: false, message: 'Cannot delete the only remaining calendar year.' };
    }
    const updated = years.filter((y) => y !== yearToDelete);
    setYears(updated);
    setFeeRules((prev) => prev.filter((r) => r.year !== yearToDelete));
    if (selectedYear === yearToDelete) {
      setSelectedYear(updated[updated.length - 1]);
    }
    return { success: true };
  };

  // New Year Review
  const initializeNewYearWithReview = ({
    newYear,
    memberOrder,
    promoteStudents,
  }: {
    newYear: number;
    memberOrder: { residentId: string; newSerial: number }[];
    promoteStudents: boolean;
  }) => {
    if (!years.includes(newYear)) {
      setYears((prev) => [...prev, newYear].sort((a, b) => a - b));
      updateFeeRule(newYear, 150, 100);
    }

    setResidents((prev) =>
      prev.map((r) => {
        const orderEntry = memberOrder.find((m) => m.residentId === r.id);
        const newSerial = orderEntry ? orderEntry.newSerial : r.serialNumber;

        let updatedStudents = r.students;
        if (promoteStudents) {
          updatedStudents = r.students.map((s) => {
            if (s.stoppedYear !== null) return s;
            const classIdx = CLASSES_LIST.indexOf(s.class as any);
            if (classIdx >= 0 && classIdx < CLASSES_LIST.length - 1) {
              return { ...s, class: CLASSES_LIST[classIdx + 1] };
            }
            return s;
          });
        }

        return {
          ...r,
          students: updatedStudents,
          yearlySerials: {
            ...(r.yearlySerials || {}),
            [newYear]: newSerial,
          },
        };
      })
    );

    setSelectedYear(newYear);
  };

  // Backup & Restore
  const exportDataJSON = () => {
    const data = {
      version: '3.0.0',
      exportedAt: new Date().toISOString(),
      institution: 'IRSHADUSWIBYAN MADRASA THEKKUMURI-3774',
      residents,
      collectors,
      feeRules,
      years,
      ledgerEntries,
    };
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Madrasa_3774_Ledger_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importDataJSON = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed.residents)) setResidents(parsed.residents);
      if (Array.isArray(parsed.collectors)) setCollectors(parsed.collectors);
      if (Array.isArray(parsed.feeRules)) setFeeRules(parsed.feeRules);
      if (Array.isArray(parsed.years)) setYears(parsed.years);
      if (Array.isArray(parsed.ledgerEntries)) setLedgerEntries(parsed.ledgerEntries);
      return true;
    } catch (e) {
      console.error('Import error', e);
      return false;
    }
  };

  const resetToDefaultData = () => {
    setResidents(INITIAL_RESIDENTS);
    setCollectors(INITIAL_COLLECTORS);
    setFeeRules(INITIAL_FEE_RULES);
    setYears(INITIAL_YEARS);
    setLedgerEntries(INITIAL_LEDGER_ENTRIES);
    setSelectedYear(2026);
    setSelectedMonthIdx(10);
    setSelectedResidentId('57');
    setCurrentUser(ADMIN_USER);
  };

  return (
    <MadrasaContext.Provider
      value={{
        residents,
        collectors,
        feeRules,
        years,
        ledgerEntries,
        selectedYear,
        selectedMonthIdx,
        selectedResidentId,
        isUsthadMobileMode,
        currentUser,
        isAuthenticated,
        lastSaved,
        setSelectedYear,
        setSelectedMonthIdx,
        setSelectedResidentId,
        setIsUsthadMobileMode,
        setIsAuthenticated,
        login,
        logout,
        switchUser,
        adminCredentials,
        updateAdminCredentials,
        resetAdminPasswordWithRecovery,
        getMemberSerialForYear,
        recordPayment,
        deletePayment,
        toggleMonthPaymentDirect,
        batchSetMonthsPaidDirect,
        addResident,
        updateResident,
        deleteResident,
        bulkImportResidents,
        addStudent,
        updateStudent,
        toggleStudentStatus,
        deleteStudent,
        addSuccession,
        promoteStudentsClassWise,
        updateFeeRule,
        addCollector,
        updateCollector,
        deleteCollector,
        addNewYear,
        deleteYear,
        initializeNewYearWithReview,
        exportDataJSON,
        importDataJSON,
        resetToDefaultData,
      }}
    >
      {children}
    </MadrasaContext.Provider>
  );
};

export const useMadrasa = (): MadrasaContextType => {
  const context = useContext(MadrasaContext);
  if (!context) {
    throw new Error('useMadrasa must be used within a MadrasaProvider');
  }
  return context;
};
