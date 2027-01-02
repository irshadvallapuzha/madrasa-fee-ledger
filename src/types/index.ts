export interface StudentPeriod {
  joinedYear: number;
  joinedMonthIdx: number; // 0 = Jan, 11 = Dec
  stoppedYear: number | null;
  stoppedMonthIdx: number | null; // 0 = Jan, 11 = Dec
}

export interface Student {
  id: string; // e.g. "std_227_1"
  name: string;
  class: string; // e.g. "Class 1" .. "Class 10", "Dars"
  joinedYear: number;
  joinedMonthIdx: number; // 0 = Jan, 11 = Dec
  stoppedYear: number | null;
  stoppedMonthIdx: number | null; // 0 = Jan, 11 = Dec
  periods?: StudentPeriod[]; // Tracks stop & rejoin cycles cleanly across months
  photoUrl?: string | null; // Lightweight cropped square student photo data URL
}

export interface MonthPayment {
  paid: boolean;
  amount: number;
  date: string; // YYYY-MM-DD
  staff: string; // Collector name
  receiptBook: string;
  receiptSheet: string;
  paymentMode?: 'Cash' | 'UPI';
  refNo?: string;
  paymentGroupId?: string; // Links multi-month payments in one receipt
  monthsPaidSpan?: string; // e.g. "Apr to Nov 2026 (8 Mos)"
  batchMonths?: string[]; // e.g. ["April 2026", "May 2026", ...]
}

export interface Succession {
  year: number;
  predecessorName: string;
  successorName: string;
  relation: string; // e.g. "s/o Late Mustafa"
}

export interface Resident {
  id: string; // Internal unique ID e.g. "57"
  permanentId: string; // Unique Permanent ID that NEVER changes across years e.g. "PF-057"
  serialNumber: number; // Current/default serial number e.g. 57
  formattedSerial: string; // e.g. "2026/57"
  name: string; // Malayalam resident name (e.g. "ഷമീർ ടി പി")
  englishName?: string;
  houseName?: string;
  phone?: string;
  yearlyNames?: Record<number, string>;
  yearlySerials?: Record<number, number>; // Maps year to the member's serial number in that year e.g. { 2026: 25, 2027: 26 }
  yearlyStudents?: Record<number, Student[]>; // Isolated per-year student list snapshots (e.g. { 2025: [...], 2026: [...] })
  exemptMahalluFee?: boolean; // When true, student-only family pays ₹0 instead of ₹100 Mahallu fee in months with 0 active students
  successions?: Succession[];
  students: Student[];
  openingArrears?: number; // Previous historical arrears from physical ledger (₹)
  oldLedgerName?: string; // Optional member/predecessor name from pre-2025 physical ledger
  oldLedgerPageNo?: string; // Optional pre-2025 physical ledger page number
  oldLedgerOrderNo?: string; // Optional order / Sl # on that physical ledger page
  months: Record<string, MonthPayment>; // Key format: "January 2026"
}

export interface CollectorUsthad {
  id: string;
  name: string;
  username: string; // Login username
  password?: string; // Legacy local-only fallback (never stored in Firestore)
  email?: string; // Firebase Auth email for cloud sign-in
  uid?: string; // Firebase Auth UID linked to this collector
  receiptBook: string; // Assigned receipt book e.g. "Book #1"
  currentReceiptNo: number;
  phone?: string;
  gpayPhone?: string | null; // Collector's GPay / UPI mobile number (10 digits)
  upiId?: string | null; // Collector's GPay / UPI ID (e.g. 9846012345@okicici) for exact-amount QR
  photoUrl?: string | null;
}

export interface LedgerEntry {
  id: string;
  slNo: number;
  permanentId?: string;
  residentId: string;
  residentName: string;
  monthsCovered: string; // e.g., "Apr to Nov 2026 (8 Mos)"
  studentDetails: string;
  receiptBook: string;
  receiptNo: string;
  date: string;
  amount: number;
  collectorUsthad: string;
  collectionMonth: string; // e.g. "November 2026"
  year: number;
  paymentMode?: 'Cash' | 'UPI';
  refNo?: string;
  createdByUid?: string;
}

export interface InstitutionProfile {
  institutionName: string;
  regNo: string;
  place: string;
  address: string;
  subtitle?: string;
  logoUrl?: string | null;
}

export const DEFAULT_INSTITUTION_PROFILE: InstitutionProfile = {
  institutionName: 'IRSHADUSWIBYAN MADRASA THEKKUMURI-3774',
  regNo: '3774',
  place: 'Thekkumuri, Pattambi, Palakkad Dt, Kerala 679336',
  address: 'Thekkumuri, Pattambi, Palakkad Dt, Kerala 679336',
  subtitle: 'Monthly Fee Register & Ledger System',
  logoUrl: null,
};

export interface FeeRuleYear {
  year: number;
  studentFee: number;
  mahalluFee: number;
}

export type UserRole = 'admin' | 'usthad';

export interface AdminCredentials {
  username: string;
  password: string;
  recoveryCode: string; // Master recovery code for forgotten password (default: "3774")
}

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  username: string;
  email?: string;
  uid?: string;
  assignedBook?: string;
  collectorId?: string;
  phone?: string;
  gpayPhone?: string | null;
  upiId?: string | null;
  photoUrl?: string | null;
}

export interface StaffProfileDoc {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  collectorId?: string | null;
  receiptBook?: string | null;
  phone?: string | null;
  gpayPhone?: string | null;
  upiId?: string | null;
  photoUrl?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
] as const;

export const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
] as const;

export const CLASSES_LIST = [
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Dars"
] as const;
