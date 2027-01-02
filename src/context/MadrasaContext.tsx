import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { User } from 'firebase/auth';
import {
  Resident,
  CollectorUsthad,
  LedgerEntry,
  FeeRuleYear,
  Student,
  Succession,
  AuthUser,
  StaffProfileDoc,
  InstitutionProfile,
  DEFAULT_INSTITUTION_PROFILE,
  MONTH_NAMES,
  CLASSES_LIST,
  StudentPeriod,
} from '../types';

const DEFAULT_INITIAL_YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];

const DEFAULT_ADMIN_USER: AuthUser = {
  id: 'admin_1',
  name: 'Sadar Mudarris / General Secretary',
  role: 'admin',
  username: 'admin',
};

const DEFAULT_INITIAL_FEE_RULES: FeeRuleYear[] = [
  { year: 2020, studentFee: 100, mahalluFee: 50 },
  { year: 2021, studentFee: 100, mahalluFee: 50 },
  { year: 2022, studentFee: 120, mahalluFee: 100 },
  { year: 2023, studentFee: 120, mahalluFee: 100 },
  { year: 2024, studentFee: 150, mahalluFee: 100 },
  { year: 2025, studentFee: 150, mahalluFee: 100 },
  { year: 2026, studentFee: 150, mahalluFee: 100 },
];

type AuthBundle = {
  cfg: typeof import('../firebase/config');
  authMod: typeof import('firebase/auth');
};
let authBundlePromise: Promise<AuthBundle> | null = null;
function loadAuthBundle(): Promise<AuthBundle> {
  if (!authBundlePromise) {
    authBundlePromise = Promise.all([
      import('../firebase/config'),
      import('firebase/auth'),
    ]).then(([cfg, authMod]) => ({ cfg, authMod }));
  }
  return authBundlePromise;
}

type FirestoreBundle = {
  dbMod: typeof import('../firebase/firestoreDb');
  syncMod: typeof import('../firebase/firestoreSync');
  fsMod: typeof import('firebase/firestore');
};
let firestoreBundlePromise: Promise<FirestoreBundle> | null = null;
function loadFirestoreBundle(): Promise<FirestoreBundle> {
  if (!firestoreBundlePromise) {
    firestoreBundlePromise = Promise.all([
      import('../firebase/firestoreDb'),
      import('../firebase/firestoreSync'),
      import('firebase/firestore'),
    ]).then(([dbMod, syncMod, fsMod]) => ({ dbMod, syncMod, fsMod }));
  }
  return firestoreBundlePromise;
}

function loadSeedData() {
  return import('../data/seedData');
}

type SyncMod = typeof import('../firebase/firestoreSync');
const lazySync =
  <K extends keyof SyncMod>(fnName: K) =>
  async (...args: Parameters<SyncMod[K]>): Promise<Awaited<ReturnType<SyncMod[K]>>> => {
    const { syncMod } = await loadFirestoreBundle();
    return await (syncMod[fnName] as (...a: any[]) => any)(...args);
  };

const bootstrapCloudDatabase = lazySync('bootstrapCloudDatabase');
const deleteCollectorCloud = lazySync('deleteCollectorCloud');
const deleteLedgerEntriesCloud = lazySync('deleteLedgerEntriesCloud');
const deleteResidentWithOptionalReorderCloud = lazySync('deleteResidentWithOptionalReorderCloud');
const deleteStaffProfileCloud = lazySync('deleteStaffProfileCloud');
const deleteYearsBeforeCloud = lazySync('deleteYearsBeforeCloud');
const fetchAdminProfilesCloud = lazySync('fetchAdminProfilesCloud');
const fetchBootstrapAndUserProfile = lazySync('fetchBootstrapAndUserProfile');
const fetchStaffProfileCloud = lazySync('fetchStaffProfileCloud');
const incrementCollectorReceiptCloud = lazySync('incrementCollectorReceiptCloud');
const reorderResidentsBatchCloud = lazySync('reorderResidentsBatchCloud');
const saveCollectorCloud = lazySync('saveCollectorCloud');
const saveLedgerEntryCloud = lazySync('saveLedgerEntryCloud');
const savePublicBrandingCloud = lazySync('savePublicBrandingCloud');
const saveResidentArrearsBatchCloud = lazySync('saveResidentArrearsBatchCloud');
const saveResidentFull = lazySync('saveResidentFull');
const saveResidentMonthsOnly = lazySync('saveResidentMonthsOnly');
const saveMyProfileCloud = lazySync('saveMyProfileCloud');
const saveSettingsCloud = lazySync('saveSettingsCloud');
const saveStaffProfileCloud = lazySync('saveStaffProfileCloud');
const syncCollectorBookEverywhereCloud = lazySync('syncCollectorBookEverywhereCloud');
const syncSnapshotToCloud = lazySync('syncSnapshotToCloud');

const provisionStaffAuthAccount = async (
  ...args: Parameters<typeof import('../firebase/config')['provisionStaffAuthAccount']>
) => {
  const { cfg } = await loadAuthBundle();
  return cfg.provisionStaffAuthAccount(...args);
};

async function fetchPublicBrandingViaRest(): Promise<InstitutionProfile | null> {
  try {
    const res = await fetch(
      'https://firestore.googleapis.com/v1/projects/madrasa-3774-ledger/databases/(default)/documents/public/branding'
    );
    if (!res.ok) return null;
    const docJson = await res.json();
    const fields = docJson?.fields;
    if (!fields || typeof fields !== 'object') return null;
    const str = (key: string): string | undefined =>
      typeof fields[key]?.stringValue === 'string' ? fields[key].stringValue.trim() : undefined;
    return {
      institutionName: str('institutionName') || 'IRSHADUSWIBYAN MADRASA',
      regNo: str('regNo') || '3774',
      place: str('place') ?? '',
      address: str('address') ?? str('place') ?? '',
      subtitle: str('subtitle') || undefined,
      logoUrl:
        typeof fields.logoUrl?.stringValue === 'string' && fields.logoUrl.stringValue.trim()
          ? fields.logoUrl.stringValue
          : null,
    };
  } catch {
    return null;
  }
}
import {
  BulkParsedResidentInput,
  YearMonthItem,
  addStudentAcrossYears,
  calculateMonthlyFee,
  deleteStudentAcrossYears,
  findMatchingResidentForImport,
  formatCrossYearMonthsSpan,
  getActiveStudentsInMonth,
  getEnrolledStudentsForYear,
  getFeeRuleForYear,
  getStudentPeriods,
  getStudentsForYear,
  isPlaceholderStudentName,
  normalizeLookupText,
  normalizeSortedYearMonths,
  parseDateParts,
  sortCollectorsByDisplayOrder,
  stripResidentDataBeforeYear,
  updateResidentStudentsForYear,
  updateStudentAcrossYears,
} from '../utils/feeCalculator';

export type CloudSyncStatus = 'connecting' | 'synced' | 'syncing' | 'error';

export interface LocalDeviceBackup {
  residents: Resident[];
  collectors: CollectorUsthad[];
  feeRules: FeeRuleYear[];
  years: number[];
  ledgerEntries: LedgerEntry[];
}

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
  staffProfile: StaffProfileDoc | null;
  institutionProfile: InstitutionProfile;
  isCloudAdmin: boolean;
  isAuthenticated: boolean;
  authLoading: boolean;
  hasSessionHint: boolean;
  needsBootstrapSetup: boolean;
  unregisteredEmailNotice: string | null;
  firebaseUserEmail: string | null;
  cloudStatus: CloudSyncStatus;
  cloudError: string | null;
  lastSaved: Date | null;
  localBackupCount: number;

  // Setters
  setSelectedYear: (year: number) => void;
  setSelectedMonthIdx: (monthIdx: number) => void;
  setSelectedResidentId: (id: string | null) => void;
  setIsUsthadMobileMode: (val: boolean) => void;

  // Cloud Auth & Setup
  warmupAuth: () => void;
  loginWithEmail: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; message?: string }>;
  setupCloudAdmin: (params: {
    email: string;
    password: string;
    adminName: string;
    importLocalBackup: boolean;
  }) => Promise<{ success: boolean; message?: string }>;
  completeBootstrapForSignedInUser: (params: {
    adminName: string;
    importLocalBackup: boolean;
  }) => Promise<{ success: boolean; message?: string }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; message: string }>;
  changeMyCloudPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; message: string }>;
  updateMyProfile: (params: {
    name: string;
    phone?: string;
    gpayPhone?: string | null;
    upiId?: string | null;
    photoUrl?: string | null;
  }) => Promise<{ success: boolean; message: string }>;
  updateInstitutionProfile: (
    updates: Partial<InstitutionProfile>
  ) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  switchUser: (user: AuthUser) => void;
  restoreAdminDeskView: () => void;
  uploadLocalBackupToCloud: () => Promise<{ success: boolean; count: number; message: string }>;
  dismissCloudError: () => void;

  // Resident & Payment Operations
  getMemberSerialForYear: (resident: Resident, year: number) => number;
  recordPayment: (params: {
    residentId: string;
    year: number;
    monthIndices: number[];
    yearMonths?: YearMonthItem[];
    collectorName: string;
    receiptBook: string;
    receiptSheet: string;
    date: string;
    paymentMode?: 'Cash' | 'UPI';
    refNo?: string;
  }) => {
    paymentGroupId: string;
    receiptSheet: string;
    totalAmount: number;
    monthsSpan: string;
    paymentMode: 'Cash' | 'UPI';
    refNo?: string;
  };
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
    exemptMahalluFee?: boolean;
    openingArrears?: number;
    oldLedgerName?: string;
    oldLedgerPageNo?: string;
    oldLedgerOrderNo?: string;
    students?: Omit<Student, 'id'>[];
    succession?: Succession;
    insertAtSerial?: number;
  }) => Resident;
  updateResident: (id: string, updates: Partial<Resident>) => void;
  saveOpeningArrearsBatch: (
    updates: Array<{
      residentId: string;
      openingArrears?: number;
      oldLedgerName?: string;
      oldLedgerPageNo?: string;
      oldLedgerOrderNo?: string;
    }>
  ) => { updatedCount: number };
  deleteResident: (id: string, reorderSerials?: boolean) => void;
  reorderYearSerialNumbers: (year?: number) => { updatedCount: number };
  bulkImportResidents: (
    newResidents: BulkParsedResidentInput[],
    mode: 'update_year' | 'append' | 'replace',
    options?: {
      importYear?: number;
      matchBy?: 'name_id' | 'serial';
      addUnmatched?: boolean;
      updateContactDetails?: boolean;
      updateYearStudents?: boolean;
    }
  ) => { count: number; updatedCount?: number; addedCount?: number; success: boolean };

  // Student management (saved per year cleanly)
  addStudent: (residentId: string, student: Omit<Student, 'id'>, targetYear?: number) => void;
  updateStudent: (
    residentId: string,
    studentId: string,
    updates: Partial<Student>,
    targetYear?: number
  ) => void;
  toggleStudentStatus: (
    residentId: string,
    studentId: string,
    stoppedYear?: number | null,
    stoppedMonthIdx?: number | null,
    targetYear?: number
  ) => void;
  restartStudent: (
    residentId: string,
    studentId: string,
    restartYear: number,
    restartMonthIdx: number,
    targetYear?: number
  ) => void;
  deleteStudent: (
    residentId: string,
    studentId: string,
    targetYear?: number,
    deleteEverywhere?: boolean
  ) => void;
  updateYearStudentCount: (residentId: string, year: number, targetCount: number) => void;
  copyYearStudents: (
    sourceYear: number,
    targetYear: number,
    options?: { onlyFillEmpty?: boolean }
  ) => { updatedCount: number };
  standardizeStudentsForYear: (year: number) => { updatedCount: number };
  addSuccession: (residentId: string, succession: Succession) => void;
  promoteStudentsClassWise: (
    promotions: {
      residentId: string;
      studentId: string;
      targetClass: string;
      markCompleted?: boolean;
    }[],
    targetYear?: number
  ) => { count: number; success: boolean };

  // Fee & Collector Management
  updateFeeRule: (year: number, studentFee: number, mahalluFee: number) => void;
  createAdminWithLogin: (params: {
    name: string;
    email: string;
    password: string;
    switchImmediately?: boolean;
  }) => Promise<{ success: boolean; message: string; switched?: boolean }>;
  listAdminProfiles: () => Promise<StaffProfileDoc[]>;
  removeAdminProfile: (uid: string) => Promise<{ success: boolean; message: string }>;
  createCollectorWithLogin: (
    collector: Omit<CollectorUsthad, 'id'> & { email: string; password: string }
  ) => Promise<{ success: boolean; message: string }>;
  linkCollectorLogin: (
    collectorId: string,
    email: string,
    password: string,
    currentPassword?: string
  ) => Promise<{ success: boolean; message: string }>;
  addCollector: (collector: Omit<CollectorUsthad, 'id'>) => void;
  updateCollector: (id: string, updates: Partial<CollectorUsthad>) => void;
  deleteCollector: (id: string) => void;

  // Year Management
  addNewYear: (year: number) => void;
  deleteYear: (year: number) => { success: boolean; message?: string };
  deleteYearsBefore: (cutoffYear?: number) => {
    success: boolean;
    removedYears: number[];
    updatedResidentsCount: number;
    removedEntriesCount: number;
    message?: string;
  };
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

const LEGACY_STORAGE_KEY = 'irshaduswibyan_madrasa_fee_v3';

export function readLegacyLocalBackup(): LocalDeviceBackup | null {
  try {
    const rawRes = localStorage.getItem(`${LEGACY_STORAGE_KEY}_residents`);
    if (!rawRes) return null;
    const parsedRes = JSON.parse(rawRes);
    if (!Array.isArray(parsedRes) || parsedRes.length === 0) return null;

    const residents: Resident[] = parsedRes.map((r: any) => ({
      ...r,
      permanentId: r.permanentId || `PF-${String(r.serialNumber || r.id).padStart(3, '0')}`,
    }));

    const parseOr = <T,>(suffix: string, fallback: T): T => {
      try {
        const val = localStorage.getItem(`${LEGACY_STORAGE_KEY}_${suffix}`);
        return val ? JSON.parse(val) : fallback;
      } catch {
        return fallback;
      }
    };

    return {
      residents,
      collectors: parseOr<CollectorUsthad[]>('collectors', []),
      feeRules: parseOr<FeeRuleYear[]>('feeRules', DEFAULT_INITIAL_FEE_RULES),
      years: parseOr<number[]>('years', DEFAULT_INITIAL_YEARS),
      ledgerEntries: parseOr<LedgerEntry[]>('ledgerEntries', []),
    };
  } catch {
    return null;
  }
}

function formatFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/existing-email-wrong-password') {
    return err.message || 'This email already has a Firebase login. Enter its existing password to link it, or use another email.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many login attempts. Please wait a moment and try again.';
  }
  return err?.message || 'Authentication error occurred.';
}

const PUBLIC_BRANDING_CACHE_KEY = 'madrasa_public_branding_v1';

function readCachedInstitutionProfile(): InstitutionProfile {
  try {
    const raw = localStorage.getItem(PUBLIC_BRANDING_CACHE_KEY);
    if (!raw) return DEFAULT_INSTITUTION_PROFILE;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        ...DEFAULT_INSTITUTION_PROFILE,
        ...parsed,
      };
    }
  } catch {
    // Ignore invalid cached branding JSON
  }
  return DEFAULT_INSTITUTION_PROFILE;
}

function cacheInstitutionProfile(profile: InstitutionProfile) {
  try {
    localStorage.setItem(PUBLIC_BRANDING_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

const MadrasaContext = createContext<MadrasaContextType | undefined>(undefined);

export const MadrasaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [legacyBackup, setLegacyBackup] = useState<LocalDeviceBackup | null>(() =>
    readLegacyLocalBackup()
  );

  const [residents, setResidents] = useState<Resident[]>(
    () => legacyBackup?.residents || []
  );
  const residentsRef = useRef<Resident[]>(residents);
  residentsRef.current = residents;
  const [collectors, setCollectors] = useState<CollectorUsthad[]>(
    () => sortCollectorsByDisplayOrder(legacyBackup?.collectors || [])
  );
  const [feeRules, setFeeRules] = useState<FeeRuleYear[]>(
    () => legacyBackup?.feeRules || DEFAULT_INITIAL_FEE_RULES
  );
  const feeRulesRef = useRef<FeeRuleYear[]>(feeRules);
  feeRulesRef.current = feeRules;
  const [years, setYears] = useState<number[]>(() => legacyBackup?.years || DEFAULT_INITIAL_YEARS);
  const yearsRef = useRef<number[]>(years);
  yearsRef.current = years;
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(
    () => legacyBackup?.ledgerEntries || []
  );
  const ledgerEntriesRef = useRef<LedgerEntry[]>(ledgerEntries);
  ledgerEntriesRef.current = ledgerEntries;

  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const currentYr = new Date().getFullYear();
    const initYrs = legacyBackup?.years || DEFAULT_INITIAL_YEARS;
    return initYrs.includes(currentYr)
      ? currentYr
      : initYrs[initYrs.length - 1] || 2026;
  });
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(() =>
    new Date().getMonth()
  );
  const [selectedResidentId, setSelectedResidentId] = useState<string | null>(null);
  const hasSyncedInitialYearRef = useRef<boolean>(false);
  const [isUsthadMobileMode, setIsUsthadMobileMode] = useState<boolean>(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  // Firebase Auth & Cloud Sync State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfileDoc | null>(null);
  const [institutionProfile, setInstitutionProfile] = useState<InstitutionProfile>(
    () => readCachedInstitutionProfile()
  );
  const [currentUser, setCurrentUser] = useState<AuthUser>(DEFAULT_ADMIN_USER);
  const [hasSessionHint] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem('madrasa_session_hint') === '1';
    } catch {
      return false;
    }
  });
  const [authLoading, setAuthLoading] = useState<boolean>(hasSessionHint);
  const [needsBootstrapSetup, setNeedsBootstrapSetup] = useState<boolean>(false);
  const [unregisteredEmailNotice, setUnregisteredEmailNotice] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('connecting');
  const [cloudError, setCloudError] = useState<string | null>(null);

  const activeUidRef = useRef<string | null>(null);
  activeUidRef.current = firebaseUser?.uid || null;
  const lastPublicBrandingSignatureRef = useRef<string | null>(null);

  // Load lightweight public institution branding via REST without pulling Firestore SDK before sign-in
  useEffect(() => {
    let cancelled = false;
    fetchPublicBrandingViaRest()
      .then((publicInst) => {
        if (cancelled || !publicInst) return;
        lastPublicBrandingSignatureRef.current = JSON.stringify(publicInst);
        setInstitutionProfile((prev) => {
          const next: InstitutionProfile = {
            ...prev,
            ...publicInst,
            logoUrl: publicInst.logoUrl !== undefined ? publicInst.logoUrl : prev.logoUrl,
          };
          cacheInstitutionProfile(next);
          return next;
        });
      })
      .catch(() => {
        // Ignore if public/branding has not been seeded yet
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep browser tab & web app open title short and concise
  useEffect(() => {
    if (typeof document !== 'undefined') {
      const reg = (institutionProfile.regNo || '3774').trim();
      document.title = reg ? `IRSHADUSWIBYAN-${reg}` : 'IRSHADUSWIBYAN-3774';
    }
  }, [institutionProfile.regNo]);

  const isAuthenticated = Boolean(firebaseUser && staffProfile && !needsBootstrapSetup);
  const isCloudAdmin = staffProfile?.role === 'admin';

  const runCloudWrite = useCallback((fn: () => Promise<void>) => {
    setCloudStatus('syncing');
    setCloudError(null);
    fn()
      .then(() => {
        setCloudStatus('synced');
        setLastSaved(new Date());
      })
      .catch((err) => {
        console.error('Firestore sync error:', err);
        setCloudStatus('error');
        setCloudError(err?.message || 'Cloud sync failed. Check connection or permissions.');
      });
  }, []);

  const loadUserCloudState = useCallback(async (user: User) => {
    setAuthLoading(true);
    setUnregisteredEmailNotice(null);
    setNeedsBootstrapSetup(false);

    try {
      const { isInitialized, profile } = await fetchBootstrapAndUserProfile(user.uid);

      if (!isInitialized) {
        setStaffProfile(null);
        setNeedsBootstrapSetup(true);
        return;
      }

      if (!profile) {
        setStaffProfile(null);
        setUnregisteredEmailNotice(
          `Signed in as ${user.email || 'user'}, but this email is not registered as an Admin or Usthad yet. Ask Admin to add your email under Administration → Collectors.`
        );
        return;
      }

      setStaffProfile(profile);
      setCurrentUser({
        id: profile.collectorId || profile.uid,
        name: profile.name,
        role: profile.role,
        username: profile.email,
        email: profile.email,
        uid: profile.uid,
        assignedBook: profile.receiptBook || undefined,
        collectorId: profile.collectorId || undefined,
        phone: profile.phone || undefined,
        gpayPhone: profile.gpayPhone ?? null,
        upiId: profile.upiId ?? null,
        photoUrl: profile.photoUrl ?? null,
      });
    } catch (err: any) {
      console.error('Failed loading user profile:', err);
      setCloudError(err?.message || 'Could not verify cloud profile.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const authListenerStartedRef = useRef<boolean>(false);
  const authUnsubRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      authUnsubRef.current?.();
      authUnsubRef.current = null;
    };
  }, []);

  const ensureAuthListener = useCallback(() => {
    if (authListenerStartedRef.current) return loadAuthBundle();
    authListenerStartedRef.current = true;
    return loadAuthBundle().then(({ cfg, authMod }) => {
      if (!mountedRef.current) return { cfg, authMod };
      authUnsubRef.current = authMod.onAuthStateChanged(cfg.auth, async (user) => {
        setFirebaseUser(user);
        if (!user) {
          try {
            localStorage.removeItem('madrasa_session_hint');
          } catch {
            // Ignore storage access errors
          }
          setStaffProfile(null);
          setNeedsBootstrapSetup(false);
          setUnregisteredEmailNotice(null);
          setCloudStatus('connecting');
          setAuthLoading(false);
          return;
        }
        try {
          localStorage.setItem('madrasa_session_hint', '1');
        } catch {
          // Ignore storage access errors
        }
        await loadUserCloudState(user);
      });
      return { cfg, authMod };
    });
  }, [loadUserCloudState]);

  const warmupAuth = useCallback(() => {
    void ensureAuthListener();
  }, [ensureAuthListener]);

  // Only load Firebase Auth immediately at startup if a prior session hint exists
  useEffect(() => {
    if (hasSessionHint) {
      void ensureAuthListener();
    }
  }, [hasSessionHint, ensureAuthListener]);

  // Real-time Cloud Firestore listeners once authenticated staff profile is ready
  useEffect(() => {
    if (!firebaseUser || !staffProfile || needsBootstrapSetup) return;

    let cancelled = false;
    let unsubs: Array<() => void> = [];
    setCloudStatus('connecting');

    loadFirestoreBundle()
      .then(({ dbMod: { db }, fsMod: { collection, doc, onSnapshot, query } }) => {
        if (cancelled) return;

        const unsubResidents = onSnapshot(
      query(collection(db, 'residents')),
      (snapshot) => {
        const list: Resident[] = snapshot.docs.map((d) => {
          const data = d.data() as Resident;
          return {
            ...data,
            id: data.id || d.id,
            permanentId:
              data.permanentId || `PF-${String(data.serialNumber || d.id).padStart(3, '0')}`,
            students: data.students || [],
            months: data.months || {},
          };
        });
        list.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));
        setResidents(list);
        setSelectedResidentId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : null
        );
        setCloudStatus('synced');
        setLastSaved(new Date());
      },
      (err) => {
        console.error('Residents listener error:', err);
        setCloudStatus('error');
        setCloudError(err.message);
      }
    );

    const unsubCollectors = onSnapshot(
      query(collection(db, 'collectors')),
      (snapshot) => {
        const list: CollectorUsthad[] = snapshot.docs.map((d) => {
          const data = d.data() as CollectorUsthad;
          return { ...data, id: data.id || d.id };
        });
        setCollectors(sortCollectorsByDisplayOrder(list));

        if (staffProfile) {
          const matchedCol = list.find(
            (c) =>
              (staffProfile.collectorId && c.id === staffProfile.collectorId) ||
              (c.uid && c.uid === staffProfile.uid) ||
              (staffProfile.role === 'usthad' &&
                c.name.trim().toLowerCase() === staffProfile.name.trim().toLowerCase())
          );
          if (matchedCol) {
            const nextBook = matchedCol.receiptBook || staffProfile.receiptBook;
            const nextGpay =
              matchedCol.gpayPhone !== undefined
                ? matchedCol.gpayPhone
                : staffProfile.gpayPhone;
            const nextUpi =
              matchedCol.upiId !== undefined ? matchedCol.upiId : staffProfile.upiId;
            if (
              matchedCol.receiptBook !== staffProfile.receiptBook ||
              nextGpay !== staffProfile.gpayPhone ||
              nextUpi !== staffProfile.upiId
            ) {
              setStaffProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      receiptBook: nextBook || prev.receiptBook,
                      gpayPhone: nextGpay ?? null,
                      upiId: nextUpi ?? null,
                    }
                  : prev
              );
              setCurrentUser((prev) =>
                prev.role === 'usthad'
                  ? {
                      ...prev,
                      assignedBook: nextBook || prev.assignedBook,
                      gpayPhone: nextGpay ?? null,
                      upiId: nextUpi ?? null,
                    }
                  : prev
              );
            }
          }
        }
      },
      (err) => console.error('Collectors listener error:', err)
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'madrasa_config'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.years) && data.years.length > 0) {
            yearsRef.current = data.years;
            setYears(data.years);
            if (!hasSyncedInitialYearRef.current) {
              hasSyncedInitialYearRef.current = true;
              const currentYr = new Date().getFullYear();
              if (data.years.includes(currentYr)) {
                setSelectedYear(currentYr);
              }
            }
          }
          if (Array.isArray(data.feeRules) && data.feeRules.length > 0) {
            feeRulesRef.current = data.feeRules;
            setFeeRules(data.feeRules);
          }
          const nextInst: InstitutionProfile = {
            institutionName:
              typeof data.institutionName === 'string' && data.institutionName.trim()
                ? data.institutionName.trim()
                : typeof data.institution === 'string' && data.institution.trim()
                ? data.institution.trim()
                : DEFAULT_INSTITUTION_PROFILE.institutionName,
            regNo:
              typeof data.regNo === 'string' && data.regNo.trim()
                ? data.regNo.trim()
                : DEFAULT_INSTITUTION_PROFILE.regNo,
            place:
              typeof data.place === 'string'
                ? data.place
                : DEFAULT_INSTITUTION_PROFILE.place,
            address:
              typeof data.address === 'string'
                ? data.address
                : typeof data.place === 'string'
                ? data.place
                : DEFAULT_INSTITUTION_PROFILE.address,
            subtitle:
              typeof data.subtitle === 'string' && data.subtitle.trim()
                ? data.subtitle
                : DEFAULT_INSTITUTION_PROFILE.subtitle,
            logoUrl: data.logoUrl !== undefined ? data.logoUrl : null,
          };
          setInstitutionProfile(nextInst);
          cacheInstitutionProfile(nextInst);

          const sig = JSON.stringify(nextInst);
          if (
            staffProfile?.role === 'admin' &&
            lastPublicBrandingSignatureRef.current !== sig
          ) {
            lastPublicBrandingSignatureRef.current = sig;
            savePublicBrandingCloud(nextInst).catch(() => {
              // Non-fatal if rules/network disallow
            });
          }
        }
      },
      (err) => console.error('Settings listener error:', err)
    );

    const unsubLedger = onSnapshot(
      query(collection(db, 'ledgerEntries')),
      (snapshot) => {
        const list: LedgerEntry[] = snapshot.docs.map((d) => {
          const data = d.data() as LedgerEntry;
          return { ...data, id: data.id || d.id };
        });
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setLedgerEntries(list);
      },
      (err) => console.error('Ledger listener error:', err)
    );

        unsubs = [unsubResidents, unsubCollectors, unsubSettings, unsubLedger];
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed initializing Firestore listeners:', err);
        setCloudStatus('error');
        setCloudError(err?.message || 'Could not initialize cloud listeners.');
      });

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseUser, staffProfile, needsBootstrapSetup]);

  // Auth Actions
  const loginWithEmail = async (email: string, password: string) => {
    try {
      await ensureAuthListener();
      const {
        cfg: { auth },
        authMod: { signInWithEmailAndPassword },
      } = await loadAuthBundle();
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return { success: true };
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const completeBootstrapForSignedInUser = async ({
    adminName,
    importLocalBackup,
  }: {
    adminName: string;
    importLocalBackup: boolean;
  }) => {
    const {
      cfg: { auth },
    } = await loadAuthBundle();
    const user = auth.currentUser;
    if (!user) return { success: false, message: 'No active signed-in session.' };

    try {
      const backup = importLocalBackup ? readLegacyLocalBackup() : null;
      const seed = backup ? null : await loadSeedData();
      const profile = await bootstrapCloudDatabase({
        uid: user.uid,
        email: user.email || '',
        adminName,
        years: backup?.years || seed?.INITIAL_YEARS || DEFAULT_INITIAL_YEARS,
        feeRules: backup?.feeRules || seed?.INITIAL_FEE_RULES || DEFAULT_INITIAL_FEE_RULES,
        residents: backup?.residents || seed?.INITIAL_RESIDENTS || [],
        collectors: backup?.collectors || seed?.INITIAL_COLLECTORS || [],
        ledgerEntries: backup?.ledgerEntries || seed?.INITIAL_LEDGER_ENTRIES || [],
      });

      setStaffProfile(profile);
      setNeedsBootstrapSetup(false);
      setCurrentUser({
        id: profile.uid,
        name: profile.name,
        role: 'admin',
        username: profile.email,
        email: profile.email,
        uid: profile.uid,
      });
      if (backup) {
        setLegacyBackup(backup);
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to initialize cloud database.' };
    }
  };

  const setupCloudAdmin = async ({
    email,
    password,
    adminName,
    importLocalBackup,
  }: {
    email: string;
    password: string;
    adminName: string;
    importLocalBackup: boolean;
  }) => {
    const cleanEmail = email.trim();
    try {
      await ensureAuthListener();
      const {
        cfg: { auth },
        authMod: { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut },
      } = await loadAuthBundle();
      try {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      } catch (createErr: any) {
        if (createErr?.code === 'auth/email-already-in-use') {
          await signInWithEmailAndPassword(auth, cleanEmail, password);
        } else {
          throw createErr;
        }
      }

      const signedUser = auth.currentUser;
      if (!signedUser) {
        return { success: false, message: 'Failed to authenticate admin account.' };
      }

      const { isInitialized, profile } = await fetchBootstrapAndUserProfile(signedUser.uid);
      if (isInitialized) {
        if (profile) {
          setStaffProfile(profile);
          setNeedsBootstrapSetup(false);
          return { success: true };
        }
        await signOut(auth);
        return {
          success: false,
          message:
            'Cloud database is already initialized by an Admin. Please use "Sign In" with an authorized account.',
        };
      }

      return await completeBootstrapForSignedInUser({ adminName, importLocalBackup });
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      const {
        cfg: { auth },
        authMod: { sendPasswordResetEmail },
      } = await loadAuthBundle();
      await sendPasswordResetEmail(auth, email.trim());
      return {
        success: true,
        message: `Password reset email sent to ${email.trim()} (from noreply@madrasa-3774-ledger.firebaseapp.com). Check Spam / Updates / All Mail if not in Primary Inbox.`,
      };
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const changeMyCloudPassword = async (currentPassword: string, newPassword: string) => {
    const {
      cfg: { auth },
      authMod: { EmailAuthProvider, reauthenticateWithCredential, updatePassword },
    } = await loadAuthBundle();
    const user = auth.currentUser;
    if (!user || !user.email) {
      return { success: false, message: 'No signed-in email account found.' };
    }
    try {
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPassword);
      return { success: true, message: 'Your cloud password has been updated!' };
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const updateMyProfile = async ({
    name,
    phone,
    gpayPhone,
    upiId,
    photoUrl,
  }: {
    name: string;
    phone?: string;
    gpayPhone?: string | null;
    upiId?: string | null;
    photoUrl?: string | null;
  }): Promise<{ success: boolean; message: string }> => {
    if (!firebaseUser || !staffProfile) {
      return { success: false, message: 'No signed-in user session found.' };
    }
    const cleanName = name.trim();
    if (!cleanName) {
      return { success: false, message: 'Name is required.' };
    }
    const cleanGpay =
      gpayPhone === undefined
        ? staffProfile.gpayPhone ?? null
        : gpayPhone?.trim() || null;
    const cleanUpi =
      upiId === undefined
        ? staffProfile.upiId ?? null
        : upiId?.trim() || null;
    try {
      setCloudStatus('syncing');
      await saveMyProfileCloud({
        uid: firebaseUser.uid,
        collectorId: staffProfile.collectorId || null,
        name: cleanName,
        phone,
        gpayPhone: cleanGpay,
        upiId: cleanUpi,
        photoUrl,
      });

      const updatedStaff: StaffProfileDoc = {
        ...staffProfile,
        name: cleanName,
        phone: phone?.trim() || null,
        gpayPhone: cleanGpay,
        upiId: cleanUpi,
        photoUrl: photoUrl === undefined ? staffProfile.photoUrl : photoUrl,
        updatedAt: new Date().toISOString(),
      };
      setStaffProfile(updatedStaff);
      setCurrentUser((prev) => ({
        ...prev,
        name: prev.uid === firebaseUser.uid ? cleanName : prev.name,
        phone: prev.uid === firebaseUser.uid ? phone?.trim() || undefined : prev.phone,
        gpayPhone: prev.uid === firebaseUser.uid ? cleanGpay : prev.gpayPhone,
        upiId: prev.uid === firebaseUser.uid ? cleanUpi : prev.upiId,
        photoUrl:
          prev.uid === firebaseUser.uid
            ? photoUrl === undefined
              ? prev.photoUrl
              : photoUrl
            : prev.photoUrl,
      }));
      if (staffProfile.collectorId) {
        setCollectors((prev) =>
          sortCollectorsByDisplayOrder(
            prev.map((c) =>
              c.id === staffProfile.collectorId
                ? {
                    ...c,
                    name: cleanName,
                    phone: phone?.trim() || undefined,
                    gpayPhone: cleanGpay,
                    upiId: cleanUpi,
                    photoUrl: photoUrl === undefined ? c.photoUrl : photoUrl,
                  }
                : c
            )
          )
        );
      }

      setCloudStatus('synced');
      setLastSaved(new Date());
      return { success: true, message: 'Profile updated and synced to cloud!' };
    } catch (err: any) {
      setCloudStatus('error');
      return { success: false, message: err?.message || 'Failed to update profile.' };
    }
  };

  const updateInstitutionProfile = async (
    updates: Partial<InstitutionProfile>
  ): Promise<{ success: boolean; message: string }> => {
    if (!isCloudAdmin || !firebaseUser) {
      return { success: false, message: 'Only Admin can update institution profile.' };
    }
    const nextInst: InstitutionProfile = {
      ...institutionProfile,
      ...updates,
      institutionName: (updates.institutionName ?? institutionProfile.institutionName).trim(),
      regNo: (updates.regNo ?? institutionProfile.regNo).trim() || '3774',
    };
    if (!nextInst.institutionName) {
      return { success: false, message: 'Institution name cannot be empty.' };
    }
    try {
      setCloudStatus('syncing');
      setInstitutionProfile(nextInst);
      cacheInstitutionProfile(nextInst);
      lastPublicBrandingSignatureRef.current = JSON.stringify(nextInst);
      await saveSettingsCloud({
        uid: firebaseUser.uid,
        institutionProfile: nextInst,
      });
      setCloudStatus('synced');
      setLastSaved(new Date());
      return {
        success: true,
        message: 'Institution details & photo updated across all devices!',
      };
    } catch (err: any) {
      setCloudStatus('error');
      return {
        success: false,
        message: err?.message || 'Failed to save institution details.',
      };
    }
  };

  const logout = async () => {
    const {
      cfg: { auth },
      authMod: { signOut },
    } = await loadAuthBundle();
    await signOut(auth);
    setStaffProfile(null);
    setCurrentUser(DEFAULT_ADMIN_USER);
  };

  const switchUser = (user: AuthUser) => {
    setCurrentUser(user);
  };

  const restoreAdminDeskView = () => {
    if (!staffProfile) return;
    setCurrentUser({
      id: staffProfile.collectorId || staffProfile.uid,
      name: staffProfile.name,
      role: staffProfile.role,
      username: staffProfile.email,
      email: staffProfile.email,
      uid: staffProfile.uid,
      assignedBook: staffProfile.receiptBook || undefined,
      collectorId: staffProfile.collectorId || undefined,
      phone: staffProfile.phone || undefined,
      gpayPhone: staffProfile.gpayPhone ?? null,
      upiId: staffProfile.upiId ?? null,
      photoUrl: staffProfile.photoUrl ?? null,
    });
  };

  const uploadLocalBackupToCloud = async () => {
    if (!isCloudAdmin || !firebaseUser) {
      return { success: false, count: 0, message: 'Only Admin can upload local device data to cloud.' };
    }
    const backup = readLegacyLocalBackup();
    if (!backup || backup.residents.length === 0) {
      return { success: false, count: 0, message: 'No saved local member data found on this browser.' };
    }
    try {
      setCloudStatus('syncing');
      await syncSnapshotToCloud({
        uid: firebaseUser.uid,
        residents: backup.residents,
        collectors: backup.collectors,
        feeRules: backup.feeRules,
        years: backup.years,
        ledgerEntries: backup.ledgerEntries,
        replaceAllResidents: true,
      });
      setCloudStatus('synced');
      setLastSaved(new Date());
      return {
        success: true,
        count: backup.residents.length,
        message: `Uploaded ${backup.residents.length} members from this device to Cloud Firestore!`,
      };
    } catch (err: any) {
      setCloudStatus('error');
      return { success: false, count: 0, message: err?.message || 'Upload failed.' };
    }
  };

  // Helper: Retrieve member's serial number for a specific year
  const getMemberSerialForYear = (resident: Resident, year: number): number => {
    if (resident.yearlySerials && resident.yearlySerials[year]) {
      return resident.yearlySerials[year];
    }
    return resident.serialNumber;
  };

  // Record payment (supports single-year or cross-year multi-month receipts)
  const recordPayment = ({
    residentId,
    year,
    monthIndices,
    yearMonths,
    collectorName,
    receiptBook,
    receiptSheet,
    date,
    paymentMode = 'Cash',
    refNo,
  }: {
    residentId: string;
    year: number;
    monthIndices: number[];
    yearMonths?: YearMonthItem[];
    collectorName: string;
    receiptBook: string;
    receiptSheet: string;
    date: string;
    paymentMode?: 'Cash' | 'UPI';
    refNo?: string;
  }) => {
    const cleanRefNo = refNo?.trim() ? refNo.trim().slice(0, 120) : undefined;
    const resident = residents.find((r) => r.id === residentId);
    if (!resident) {
      throw new Error(`Resident ${residentId} not found`);
    }

    const items: YearMonthItem[] =
      yearMonths && yearMonths.length > 0
        ? normalizeSortedYearMonths(yearMonths)
        : normalizeSortedYearMonths(monthIndices.map((m) => ({ year, monthIdx: m })));

    if (items.length === 0) {
      throw new Error('Select at least one month to record payment.');
    }

    const paymentGroupId = `grp_${residentId}_${Date.now()}`;
    const monthsSpan = formatCrossYearMonthsSpan(items);
    const batchMonths = items.map((item) => `${MONTH_NAMES[item.monthIdx]} ${item.year}`);

    let totalAmount = 0;
    const updatedMonths = { ...resident.months };

    items.forEach(({ year: itemYear, monthIdx: m }) => {
      const monthKey = `${MONTH_NAMES[m]} ${itemYear}`;
      const { fee } = calculateMonthlyFee(resident, itemYear, m, feeRules);
      totalAmount += fee;

      updatedMonths[monthKey] = {
        paid: true,
        amount: fee,
        date,
        staff: collectorName,
        receiptBook,
        receiptSheet,
        paymentMode,
        ...(cleanRefNo ? { refNo: cleanRefNo } : {}),
        paymentGroupId,
        monthsPaidSpan: monthsSpan,
        batchMonths,
      };
    });

    setResidents((prev) =>
      prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
    );

    let updatedCollectorToSync: { id: string; nextReceipt: number } | null = null;
    setCollectors((prev) =>
      prev.map((col) => {
        if (col.name === collectorName || col.receiptBook === receiptBook) {
          const sheetNum = parseInt(receiptSheet, 10);
          const nextReceipt = !isNaN(sheetNum)
            ? Math.max(col.currentReceiptNo, sheetNum + 1)
            : col.currentReceiptNo + 1;
          updatedCollectorToSync = { id: col.id, nextReceipt };
          return { ...col, currentReceiptNo: nextReceipt };
        }
        return col;
      })
    );

    const firstItem = items[0];
    const activeStudents = getActiveStudentsInMonth(
      getStudentsForYear(resident, firstItem.year),
      firstItem.year,
      firstItem.monthIdx
    );
    const studentDetails =
      activeStudents.length > 0
        ? activeStudents.map((s) => `${s.name} (${s.class})`).join(', ')
        : 'Mahallu Tier (No active students)';

    const parsedDate = parseDateParts(date);
    const collectionMonth = parsedDate
      ? `${MONTH_NAMES[parsedDate.monthIdx]} ${parsedDate.year}`
      : `${MONTH_NAMES[selectedMonthIdx]} ${firstItem.year}`;
    const ledgerYear = parsedDate ? parsedDate.year : firstItem.year;

    const memberSl = getMemberSerialForYear(resident, firstItem.year);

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
      year: ledgerYear,
      paymentMode,
      ...(cleanRefNo ? { refNo: cleanRefNo } : {}),
    };

    setLedgerEntries((prev) => [newEntry, ...prev]);

    runCloudWrite(async () => {
      await saveResidentMonthsOnly(residentId, updatedMonths);
      await saveLedgerEntryCloud(newEntry, activeUidRef.current || undefined);
      if (updatedCollectorToSync) {
        await incrementCollectorReceiptCloud(
          updatedCollectorToSync.id,
          updatedCollectorToSync.nextReceipt
        ).catch(() => undefined);
      }
    });

    return {
      paymentGroupId,
      receiptSheet,
      totalAmount,
      monthsSpan,
      paymentMode,
      refNo: cleanRefNo,
    };
  };

  // Delete payment
  const deletePayment = (residentId: string, monthKey: string, paymentGroupId?: string) => {
    const targetRes = residentsRef.current.find((r) => r.id === residentId);
    const targetPayment = targetRes?.months?.[monthKey];
    const targetReceiptSheet = (targetPayment?.receiptSheet || '').trim();
    const targetReceiptBook = (targetPayment?.receiptBook || '').trim();
    const targetMonthsSpan = (targetPayment?.monthsPaidSpan || '').trim();

    let nextMonthsForCloud: Resident['months'] | null = null;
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

        nextMonthsForCloud = newMonths;
        return { ...r, months: newMonths };
      })
    );

    const [fullMonthWord, yearWord] = monthKey.trim().split(/\s+/);
    const shortMonthWord = fullMonthWord ? fullMonthWord.slice(0, 3) : '';
    const isTargetChecked =
      !targetReceiptSheet ||
      targetReceiptSheet.toLowerCase() === 'checked' ||
      targetReceiptBook.toLowerCase() === 'hard copy';

    const matchesReversedEntry = (entry: LedgerEntry) => {
      if (entry.residentId !== residentId) return false;
      if (!isTargetChecked) {
        if (
          entry.receiptNo === targetReceiptSheet &&
          entry.receiptBook === targetReceiptBook &&
          (!targetMonthsSpan || entry.monthsCovered === targetMonthsSpan)
        ) {
          return true;
        }
      }
      if (entry.collectionMonth === monthKey && isTargetChecked) {
        return true;
      }
      if (targetMonthsSpan && entry.monthsCovered === targetMonthsSpan) {
        return true;
      }
      if (fullMonthWord && yearWord) {
        const covered = entry.monthsCovered || '';
        const hasExactMonthYear =
          covered.includes(`${fullMonthWord} ${yearWord}`) ||
          (shortMonthWord && covered.includes(`${shortMonthWord} ${yearWord}`));
        if (hasExactMonthYear) return true;
      }
      return false;
    };

    const removedIds = ledgerEntries.filter(matchesReversedEntry).map((e) => e.id);

    setLedgerEntries((prev) => prev.filter((entry) => !matchesReversedEntry(entry)));

    runCloudWrite(async () => {
      if (nextMonthsForCloud) {
        await saveResidentMonthsOnly(residentId, nextMonthsForCloud);
      }
      if (removedIds.length > 0) {
        await deleteLedgerEntriesCloud(removedIds);
      }
    });
  };

  // Direct 1-Click Month Toggle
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
      const updatedMonths = { ...resident.months };
      delete updatedMonths[monthKey];

      setResidents((prev) =>
        prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
      );

      const toDeleteIds = ledgerEntries
        .filter(
          (entry) =>
            entry.residentId === residentId &&
            entry.collectionMonth === monthKey &&
            (entry.receiptBook === 'Hard Copy' || entry.receiptNo === 'Checked')
        )
        .map((e) => e.id);

      setLedgerEntries((prev) =>
        prev.filter((entry) => !toDeleteIds.includes(entry.id))
      );

      runCloudWrite(async () => {
        await saveResidentMonthsOnly(residentId, updatedMonths);
        if (toDeleteIds.length > 0) {
          await deleteLedgerEntriesCloud(toDeleteIds);
        }
      });

      return false;
    } else {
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

      const activeStudents = getActiveStudentsInMonth(
        getStudentsForYear(resident, year),
        year,
        monthIdx
      );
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

      runCloudWrite(async () => {
        await saveResidentMonthsOnly(residentId, updatedMonths);
        await saveLedgerEntryCloud(newEntry, activeUidRef.current || undefined);
      });

      return true;
    }
  };

  // Batch mark months paid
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
      for (let m = 0; m < 12; m++) {
        const mKey = `${MONTH_NAMES[m]} ${year}`;
        delete updatedMonths[mKey];
      }
      setResidents((prev) =>
        prev.map((r) => (r.id === residentId ? { ...r, months: updatedMonths } : r))
      );

      const toDeleteIds = ledgerEntries
        .filter(
          (entry) =>
            entry.residentId === residentId &&
            entry.year === year &&
            (entry.receiptBook === 'Hard Copy' || entry.receiptNo === 'Checked')
        )
        .map((e) => e.id);

      setLedgerEntries((prev) => prev.filter((e) => !toDeleteIds.includes(e.id)));

      runCloudWrite(async () => {
        await saveResidentMonthsOnly(residentId, updatedMonths);
        if (toDeleteIds.length > 0) {
          await deleteLedgerEntriesCloud(toDeleteIds);
        }
      });
      return;
    }

    const targetIndices =
      monthIndices && monthIndices.length > 0
        ? Array.from(new Set(monthIndices))
            .filter((m) => m >= 0 && m <= 11)
            .sort((a, b) => a - b)
        : Array.from({ length: upToMonthIdx + 1 }, (_, idx) => idx);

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

        const activeStudents = getActiveStudentsInMonth(
          getStudentsForYear(resident, year),
          year,
          m
        );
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

    runCloudWrite(async () => {
      await saveResidentMonthsOnly(residentId, updatedMonths);
      for (const entry of newEntries) {
        await saveLedgerEntryCloud(entry, activeUidRef.current || undefined);
      }
    });
  };

  // Add resident
  const addResident = (data: {
    name: string;
    englishName?: string;
    houseName?: string;
    phone?: string;
    exemptMahalluFee?: boolean;
    openingArrears?: number;
    oldLedgerName?: string;
    oldLedgerPageNo?: string;
    oldLedgerOrderNo?: string;
    students?: Omit<Student, 'id'>[];
    succession?: Succession;
    insertAtSerial?: number;
  }) => {
    const maxSerial = residents.reduce((max, r) => Math.max(max, r.serialNumber || 0), 0);
    const maxNumericId = residents.reduce((max, r) => Math.max(max, parseInt(r.id, 10) || 0), 0);
    const nextSerial =
      data.insertAtSerial && data.insertAtSerial > 0 ? data.insertAtSerial : maxSerial + 1;
    const newId = String(Math.max(maxSerial, maxNumericId) + 1);
    const permanentId = `PF-${String(Math.max(maxSerial, maxNumericId) + 1).padStart(3, '0')}`;

    const createdStudents: Student[] = (data.students || []).map((s, idx) => ({
      ...s,
      id: `std_${newId}_${idx + 1}`,
    }));

    const shiftedResidents: Resident[] = [];
    let updatedResidents = residents;
    if (data.insertAtSerial && data.insertAtSerial <= maxSerial) {
      updatedResidents = residents.map((r) => {
        const curSerial = r.yearlySerials?.[selectedYear] || r.serialNumber;
        if (curSerial >= data.insertAtSerial!) {
          const nextVal = curSerial + 1;
          const shifted = {
            ...r,
            yearlySerials: {
              ...(r.yearlySerials || {}),
              [selectedYear]: nextVal,
            },
          };
          shiftedResidents.push(shifted);
          return shifted;
        }
        return r;
      });
    }

    let newResident: Resident = {
      id: newId,
      permanentId,
      serialNumber: nextSerial,
      formattedSerial: `${selectedYear}/${nextSerial}`,
      name: data.name,
      englishName: data.englishName,
      houseName: data.houseName,
      phone: data.phone,
      yearlySerials: { [selectedYear]: nextSerial },
      exemptMahalluFee: Boolean(data.exemptMahalluFee),
      openingArrears:
        data.openingArrears !== undefined &&
        data.openingArrears !== null &&
        !Number.isNaN(Number(data.openingArrears))
          ? Math.max(0, Number(data.openingArrears))
          : undefined,
      oldLedgerName: data.oldLedgerName?.trim() || undefined,
      oldLedgerPageNo: data.oldLedgerPageNo?.trim() || undefined,
      oldLedgerOrderNo: data.oldLedgerOrderNo?.trim() || undefined,
      successions: data.succession ? [data.succession] : [],
      students: createdStudents,
      months: {},
    };
    if (createdStudents.length > 0) {
      let seeded = { ...newResident, students: [] as Student[] };
      createdStudents.forEach((std) => {
        seeded = addStudentAcrossYears(seeded, std, selectedYear, years);
      });
      newResident = seeded;
    }

    const nextList = [...updatedResidents, newResident];
    residentsRef.current = nextList;
    setResidents(nextList);
    setSelectedResidentId(newId);

    runCloudWrite(async () => {
      await saveResidentFull(newResident, true);
      for (const shifted of shiftedResidents) {
        await saveResidentFull(shifted, false);
      }
    });

    return newResident;
  };

  const updateResident = (id: string, updates: Partial<Resident>) => {
    const existing = residentsRef.current.find((r) => r.id === id);
    if (!existing) return;
    const updated = { ...existing, ...updates };
    const nextList = residentsRef.current.map((r) => (r.id === id ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const saveOpeningArrearsBatch = (
    updates: Array<{
      residentId: string;
      openingArrears?: number;
      oldLedgerName?: string;
      oldLedgerPageNo?: string;
      oldLedgerOrderNo?: string;
    }>
  ): { updatedCount: number } => {
    if (updates.length === 0) return { updatedCount: 0 };
    const byId = new Map(updates.map((u) => [u.residentId, u]));
    const changedResidents: Resident[] = [];

    const nextList = residentsRef.current.map((r) => {
      const patch = byId.get(r.id);
      if (!patch) return r;

      const nextArrears =
        patch.openingArrears !== undefined &&
        patch.openingArrears !== null &&
        !Number.isNaN(Number(patch.openingArrears))
          ? Math.max(0, Number(patch.openingArrears))
          : undefined;
      const nextName = patch.oldLedgerName?.trim() || undefined;
      const nextPage = patch.oldLedgerPageNo?.trim() || undefined;
      const nextOrder = patch.oldLedgerOrderNo?.trim() || undefined;

      const sameArrears = (r.openingArrears ?? undefined) === nextArrears;
      const sameName = (r.oldLedgerName || undefined) === nextName;
      const samePage = (r.oldLedgerPageNo || undefined) === nextPage;
      const sameOrder = (r.oldLedgerOrderNo || undefined) === nextOrder;

      if (sameArrears && sameName && samePage && sameOrder) return r;

      const updated: Resident = {
        ...r,
        openingArrears: nextArrears,
        oldLedgerName: nextName,
        oldLedgerPageNo: nextPage,
        oldLedgerOrderNo: nextOrder,
      };
      changedResidents.push(updated);
      return updated;
    });

    if (changedResidents.length === 0) {
      return { updatedCount: 0 };
    }

    residentsRef.current = nextList;
    setResidents(nextList);

    if (activeUidRef.current) {
      runCloudWrite(async () => {
        await saveResidentArrearsBatchCloud(changedResidents);
      });
    }

    return { updatedCount: changedResidents.length };
  };

  const buildSequentialResidentOrder = (list: Resident[], targetYear: number) => {
    const latestYear = years.length > 0 ? Math.max(...years, targetYear) : targetYear;
    const updateBaseSerial = targetYear >= latestYear;

    const sorted = [...list].sort((a, b) => {
      const diff = getMemberSerialForYear(a, targetYear) - getMemberSerialForYear(b, targetYear);
      if (diff !== 0) return diff;
      const baseDiff = (a.serialNumber || 0) - (b.serialNumber || 0);
      if (baseDiff !== 0) return baseDiff;
      return a.id.localeCompare(b.id);
    });

    const changedResidents: Resident[] = [];
    const nextResidents = sorted.map((r, idx) => {
      const nextSl = idx + 1;
      const currentYearSl = r.yearlySerials?.[targetYear];
      const nextBaseSl = updateBaseSerial ? nextSl : r.serialNumber;
      const nextFormatted = updateBaseSerial
        ? `${targetYear}/${nextSl}`
        : r.formattedSerial;

      const needsChange =
        currentYearSl !== nextSl ||
        r.serialNumber !== nextBaseSl ||
        r.formattedSerial !== nextFormatted;

      if (!needsChange) return r;

      const updated: Resident = {
        ...r,
        serialNumber: nextBaseSl,
        formattedSerial: nextFormatted,
        yearlySerials: {
          ...(r.yearlySerials || {}),
          [targetYear]: nextSl,
        },
      };
      changedResidents.push(updated);
      return updated;
    });

    return { nextResidents, changedResidents };
  };

  const deleteResident = (id: string, reorderSerials = false) => {
    const removedEntryIds = ledgerEntries.filter((e) => e.residentId === id).map((e) => e.id);
    const remaining = residents.filter((r) => r.id !== id);
    const { nextResidents, changedResidents } = reorderSerials
      ? buildSequentialResidentOrder(remaining, selectedYear)
      : { nextResidents: remaining, changedResidents: [] as Resident[] };

    setResidents(nextResidents);
    setLedgerEntries((prev) => prev.filter((entry) => entry.residentId !== id));
    if (selectedResidentId === id) {
      setSelectedResidentId(null);
    }

    runCloudWrite(async () => {
      await deleteResidentWithOptionalReorderCloud({
        residentId: id,
        removedLedgerEntryIds: removedEntryIds,
        reorderedResidents: changedResidents,
      });
    });
  };

  const reorderYearSerialNumbers = (year = selectedYear): { updatedCount: number } => {
    const { nextResidents, changedResidents } = buildSequentialResidentOrder(residents, year);
    if (changedResidents.length === 0) {
      return { updatedCount: 0 };
    }
    setResidents(nextResidents);
    runCloudWrite(async () => {
      await reorderResidentsBatchCloud(changedResidents);
    });
    return { updatedCount: changedResidents.length };
  };

  const bulkImportResidents = (
    importedList: BulkParsedResidentInput[],
    mode: 'update_year' | 'append' | 'replace',
    options?: {
      importYear?: number;
      matchBy?: 'name_id' | 'serial';
      addUnmatched?: boolean;
      updateContactDetails?: boolean;
      updateYearStudents?: boolean;
    }
  ) => {
    const targetYear = options?.importYear || selectedYear;
    const ensureYearInSettings = !years.includes(targetYear);
    const nextYears = ensureYearInSettings
      ? [...years, targetYear].sort((a, b) => a - b)
      : years;
    if (ensureYearInSettings) {
      setYears(nextYears);
    }

    const sanitizeResident = (raw: BulkParsedResidentInput): Resident => {
      const {
        hasExplicitPermanentId: _ignoredPerm,
        hasExplicitSerial: _ignoredSl,
        hasExplicitStudentsInfo: _ignoredStd,
        ...rest
      } = raw;
      return rest;
    };

    if (mode === 'replace') {
      const cleanList = importedList.map(sanitizeResident);
      setResidents(cleanList);
      setSelectedResidentId(null);
      runCloudWrite(async () => {
        if (activeUidRef.current) {
          await syncSnapshotToCloud({
            uid: activeUidRef.current,
            residents: cleanList,
            years: ensureYearInSettings ? nextYears : undefined,
            replaceAllResidents: true,
          });
        }
      });
      return { count: cleanList.length, success: true };
    }

    if (mode === 'update_year') {
      const matchBy = options?.matchBy || 'name_id';
      const addUnmatched = options?.addUnmatched ?? true;
      const updateContactDetails = options?.updateContactDetails ?? true;
      const latestYear = nextYears.length > 0 ? Math.max(...nextYears, targetYear) : targetYear;

      let idCounter = residents.reduce(
        (max, r) => Math.max(max, parseInt(r.id, 10) || 0),
        0
      );
      let permCounter = residents.reduce(
        (max, r) => Math.max(max, r.serialNumber || 0),
        0
      );

      const nextResidentsMap = new Map<string, Resident>();
      residents.forEach((r) => nextResidentsMap.set(r.id, r));

      const changedOrAdded: Resident[] = [];
      let updatedCount = 0;
      let addedCount = 0;

      importedList.forEach((row) => {
        const currentListSnapshot = Array.from(nextResidentsMap.values());
        const matched = findMatchingResidentForImport(row, currentListSnapshot, {
          importYear: targetYear,
          matchBy,
        });

        const hasExplicitSerial = row.hasExplicitSerial !== false;
        const pastedYearSerial = row.yearlySerials?.[targetYear] || row.serialNumber;

        if (matched) {
          const latestMatched = nextResidentsMap.get(matched.id) || matched;
          const mergedMonths = { ...latestMatched.months };
          Object.entries(row.months || {}).forEach(([mKey, mPay]) => {
            // Preserve existing real receipts if already recorded for that month
            if (!mergedMonths[mKey]?.paid) {
              mergedMonths[mKey] = mPay;
            }
          });

          const trimmedName = (row.name || '').trim();
          const trimmedHouse = (row.houseName || '').trim();
          const trimmedPhone = (row.phone || '').trim();

          const nextYearlyNames = { ...(latestMatched.yearlyNames || {}) };
          if (
            trimmedName &&
            normalizeLookupText(trimmedName) !== normalizeLookupText(latestMatched.name)
          ) {
            nextYearlyNames[targetYear] = trimmedName;
          }

          const nextYearlySerials = { ...(latestMatched.yearlySerials || {}) };
          if (hasExplicitSerial) {
            Object.assign(nextYearlySerials, row.yearlySerials || {}, {
              [targetYear]: pastedYearSerial,
            });
          }

          let updated: Resident = {
            ...latestMatched,
            name:
              updateContactDetails && matchBy === 'serial' && trimmedName && targetYear >= latestYear
                ? trimmedName
                : latestMatched.name,
            houseName:
              updateContactDetails && trimmedHouse
                ? trimmedHouse
                : latestMatched.houseName || trimmedHouse || undefined,
            phone:
              updateContactDetails && trimmedPhone
                ? trimmedPhone
                : latestMatched.phone || trimmedPhone || undefined,
            yearlyNames:
              Object.keys(nextYearlyNames).length > 0
                ? nextYearlyNames
                : latestMatched.yearlyNames,
            yearlySerials: nextYearlySerials,
            serialNumber:
              hasExplicitSerial && targetYear >= latestYear
                ? pastedYearSerial
                : latestMatched.serialNumber,
            formattedSerial:
              hasExplicitSerial && targetYear >= latestYear
                ? `${targetYear}/${pastedYearSerial}`
                : latestMatched.formattedSerial,
            months: mergedMonths,
          };

          if (options?.updateYearStudents && row.hasExplicitStudentsInfo) {
            if (row.exemptMahalluFee !== undefined) {
              updated.exemptMahalluFee = row.exemptMahalluFee;
            }
            const importedForYear = (row.students || []).map((s) => ({
              ...s,
              joinedYear: targetYear,
              joinedMonthIdx: s.joinedMonthIdx ?? 0,
              stoppedYear: null,
              stoppedMonthIdx: null,
            }));
            updated = updateResidentStudentsForYear(
              updated,
              targetYear,
              nextYears,
              () => importedForYear
            );
          }

          nextResidentsMap.set(matched.id, updated);
          if (!changedOrAdded.some((c) => c.id === updated.id)) {
            changedOrAdded.push(updated);
          } else {
            const idx = changedOrAdded.findIndex((c) => c.id === updated.id);
            changedOrAdded[idx] = updated;
          }
          updatedCount++;
        } else if (addUnmatched) {
          idCounter++;
          permCounter++;
          const clean = sanitizeResident(row);
          const newId = String(idCounter);
          const newPermId =
            row.hasExplicitPermanentId && row.permanentId
              ? row.permanentId
              : `PF-${String(permCounter).padStart(3, '0')}`;
          const newMember: Resident = {
            ...clean,
            id: newId,
            permanentId: newPermId,
            serialNumber: pastedYearSerial,
            formattedSerial: `${targetYear}/${pastedYearSerial}`,
            yearlySerials: {
              ...(clean.yearlySerials || {}),
              [targetYear]: pastedYearSerial,
            },
            yearlyStudents:
              clean.students && clean.students.length > 0
                ? { ...(clean.yearlyStudents || {}), [targetYear]: clean.students }
                : clean.yearlyStudents,
          };
          nextResidentsMap.set(newId, newMember);
          changedOrAdded.push(newMember);
          addedCount++;
        }
      });

      const finalList = Array.from(nextResidentsMap.values());
      setResidents(finalList);
      runCloudWrite(async () => {
        if (activeUidRef.current) {
          await syncSnapshotToCloud({
            uid: activeUidRef.current,
            residents: changedOrAdded,
            years: ensureYearInSettings ? nextYears : undefined,
            replaceAllResidents: false,
          });
        }
      });

      return {
        count: updatedCount + addedCount,
        updatedCount,
        addedCount,
        success: true,
      };
    }

    // mode === 'append'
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

    const adjusted = importedList.map((raw) => {
      const r = sanitizeResident(raw);
      idCounter++;
      serialCounter++;
      const newId = String(idCounter);
      const permanentId = `PF-${String(serialCounter).padStart(3, '0')}`;
      const pastedSl = r.yearlySerials?.[targetYear] || r.serialNumber || serialCounter;
      return {
        ...r,
        id: newId,
        permanentId,
        serialNumber: serialCounter,
        formattedSerial: `${targetYear}/${pastedSl}`,
        yearlySerials: {
          ...(r.yearlySerials || {}),
          [targetYear]: pastedSl,
        },
        yearlyStudents:
          r.students && r.students.length > 0
            ? { ...(r.yearlyStudents || {}), [targetYear]: r.students }
            : r.yearlyStudents,
      };
    });

    setResidents((prev) => [...prev, ...adjusted]);
    runCloudWrite(async () => {
      if (activeUidRef.current) {
        await syncSnapshotToCloud({
          uid: activeUidRef.current,
          residents: adjusted,
          years: ensureYearInSettings ? nextYears : undefined,
          replaceAllResidents: false,
        });
      }
    });
    return { count: adjusted.length, addedCount: adjusted.length, updatedCount: 0, success: true };
  };

  // Student operations (date-driven sync across matching years + isolated removal from selected year onward)
  const addStudent = (
    residentId: string,
    studentData: Omit<Student, 'id'>,
    targetYear = selectedYear
  ) => {
    const newStudentId = `std_${residentId}_${Date.now()}`;
    const newStudent: Student = { ...studentData, id: newStudentId };
    const existing = residentsRef.current.find((r) => r.id === residentId);
    if (!existing) return;

    const updated = addStudentAcrossYears(existing, newStudent, targetYear, years);
    const nextList = residentsRef.current.map((r) => (r.id === residentId ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const updateStudent = (
    residentId: string,
    studentId: string,
    updates: Partial<Student>,
    targetYear = selectedYear
  ) => {
    const existing = residentsRef.current.find((r) => r.id === residentId);
    if (!existing) return;

    const updated = updateStudentAcrossYears(existing, studentId, targetYear, years, (s) => {
      const merged = { ...s, ...updates };
      if (!updates.periods && s.periods && s.periods.length > 0) {
        const syncedPeriods = s.periods.map((p) => ({ ...p }));
        if (syncedPeriods.length === 1) {
          syncedPeriods[0] = {
            joinedYear: merged.joinedYear,
            joinedMonthIdx: merged.joinedMonthIdx,
            stoppedYear: merged.stoppedYear ?? null,
            stoppedMonthIdx: merged.stoppedMonthIdx ?? null,
          };
        } else {
          syncedPeriods[0] = {
            ...syncedPeriods[0],
            joinedYear: merged.joinedYear,
            joinedMonthIdx: merged.joinedMonthIdx,
          };
          const lastIdx = syncedPeriods.length - 1;
          syncedPeriods[lastIdx] = {
            ...syncedPeriods[lastIdx],
            stoppedYear: merged.stoppedYear ?? null,
            stoppedMonthIdx: merged.stoppedMonthIdx ?? null,
          };
        }
        merged.periods = syncedPeriods;
      }
      return merged;
    });

    const nextList = residentsRef.current.map((r) => (r.id === residentId ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const toggleStudentStatus = (
    residentId: string,
    studentId: string,
    stoppedYear?: number | null,
    stoppedMonthIdx?: number | null,
    targetYear = selectedYear
  ) => {
    const existing = residentsRef.current.find((r) => r.id === residentId);
    if (!existing) return;

    const updated = updateStudentAcrossYears(existing, studentId, targetYear, years, (s) => {
      const periods = getStudentPeriods(s);
      const lastIdx = periods.length - 1;
      if (s.stoppedYear !== null) {
        periods[lastIdx] = {
          ...periods[lastIdx],
          stoppedYear: null,
          stoppedMonthIdx: null,
        };
        return {
          ...s,
          stoppedYear: null,
          stoppedMonthIdx: null,
          periods: periods.length > 1 ? periods : undefined,
        };
      }
      const nextStopYr = stoppedYear !== undefined ? stoppedYear : targetYear;
      const nextStopMo = stoppedMonthIdx !== undefined ? stoppedMonthIdx : selectedMonthIdx;
      periods[lastIdx] = {
        ...periods[lastIdx],
        stoppedYear: nextStopYr,
        stoppedMonthIdx: nextStopMo,
      };
      return {
        ...s,
        stoppedYear: nextStopYr,
        stoppedMonthIdx: nextStopMo,
        periods: periods.length > 1 ? periods : undefined,
      };
    });

    const nextList = residentsRef.current.map((r) => (r.id === residentId ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const restartStudent = (
    residentId: string,
    studentId: string,
    restartYear: number,
    restartMonthIdx: number,
    targetYear = selectedYear
  ) => {
    const existing = residentsRef.current.find((r) => r.id === residentId);
    if (!existing) return;

    const updated = updateStudentAcrossYears(existing, studentId, targetYear, years, (s) => {
      const existingPeriods = getStudentPeriods(s);
      const nextPeriods: StudentPeriod[] = [
        ...existingPeriods,
        {
          joinedYear: restartYear,
          joinedMonthIdx: restartMonthIdx,
          stoppedYear: null,
          stoppedMonthIdx: null,
        },
      ];
      return {
        ...s,
        stoppedYear: null,
        stoppedMonthIdx: null,
        periods: nextPeriods,
      };
    });

    const nextList = residentsRef.current.map((r) => (r.id === residentId ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const deleteStudent = (
    residentId: string,
    studentId: string,
    targetYear = selectedYear,
    deleteEverywhere = false
  ) => {
    const existing = residentsRef.current.find((r) => r.id === residentId);
    if (!existing) return;

    const updated = deleteStudentAcrossYears(
      existing,
      studentId,
      targetYear,
      years,
      deleteEverywhere
    );
    const nextList = residentsRef.current.map((r) => (r.id === residentId ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const updateYearStudentCount = (residentId: string, year: number, targetCount: number) => {
    const existing = residentsRef.current.find((r) => r.id === residentId);
    if (!existing) return;

    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const classOptions = CLASSES_LIST.filter((c) => c !== 'Dars');
    const getRandomClass = () =>
      classOptions[Math.floor(Math.random() * classOptions.length)] || 'Class 1';

    const updated = updateResidentStudentsForYear(existing, year, years, (curr) => {
      const activePool = curr.filter(
        (s) => s.joinedYear <= year && (s.stoppedYear === null || s.stoppedYear > year)
      );
      const preservedInactive = curr.filter(
        (s) => !(s.joinedYear <= year && (s.stoppedYear === null || s.stoppedYear > year))
      );

      const nextActive: Student[] = [];
      for (let i = 0; i < targetCount; i++) {
        const letter = letters[i] || `Std ${i + 1}`;
        const prevStd = activePool[i];
        nextActive.push({
          id: prevStd?.id || `std_${residentId}_${year}_${i + 1}_${Date.now()}`,
          name: prevStd?.name || letter,
          class: prevStd?.class && prevStd.class !== 'Class' ? prevStd.class : getRandomClass(),
          joinedYear: prevStd?.joinedYear && prevStd.joinedYear <= year ? prevStd.joinedYear : year,
          joinedMonthIdx: prevStd?.joinedYear && prevStd.joinedYear <= year ? (prevStd.joinedMonthIdx ?? 0) : 0,
          stoppedYear: null,
          stoppedMonthIdx: null,
          periods: prevStd?.periods ? prevStd.periods.map((p) => ({ ...p })) : undefined,
        });
      }
      return [...nextActive, ...preservedInactive];
    });

    const nextList = residentsRef.current.map((r) => (r.id === residentId ? updated : r));
    residentsRef.current = nextList;
    setResidents(nextList);

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const copyYearStudents = (
    sourceYear: number,
    targetYear: number,
    options?: { onlyFillEmpty?: boolean }
  ): { updatedCount: number } => {
    if (sourceYear === targetYear) return { updatedCount: 0 };

    const onlyFillEmpty = options?.onlyFillEmpty ?? false;
    const ensureTargetYear = !years.includes(targetYear);
    const nextYears = ensureTargetYear
      ? [...years, targetYear].sort((a, b) => a - b)
      : years;
    if (ensureTargetYear) {
      setYears(nextYears);
    }

    const changedResidents: Resident[] = [];
    const nextList = residents.map((r) => {
      const explicitTarget =
        r.yearlyStudents?.[targetYear] ??
        (r.yearlyStudents as Record<string, Student[]> | undefined)?.[String(targetYear)];
      const hasExplicitTargetList = Array.isArray(explicitTarget);
      const targetExisting = hasExplicitTargetList
        ? explicitTarget.filter((s) =>
            s.periods && s.periods.length > 0
              ? (s.stoppedYear === null || s.stoppedYear > targetYear) &&
                s.periods.some(
                  (p) =>
                    p.joinedYear <= targetYear &&
                    (p.stoppedYear === null || p.stoppedYear > targetYear)
                )
              : s.joinedYear <= targetYear &&
                (s.stoppedYear === null || s.stoppedYear > targetYear)
          )
        : [];

      const sourceActive = getEnrolledStudentsForYear(r, sourceYear);
      if (sourceActive.length === 0 && targetExisting.length === 0) {
        return r;
      }

      if (onlyFillEmpty && hasExplicitTargetList && targetExisting.length > 0) {
        const targetHasNamedStudents = targetExisting.some(
          (s) => !isPlaceholderStudentName(s.name)
        );
        const sourceHasNamedStudents = sourceActive.some(
          (s) => !isPlaceholderStudentName(s.name)
        );
        if (targetHasNamedStudents || !sourceHasNamedStudents) {
          return r;
        }
      }

      const clonedForTarget: Student[] = sourceActive.map((s, idx) => {
        const nextPeriods = s.periods
          ? s.periods.map((p, pIdx) =>
              pIdx === s.periods!.length - 1
                ? {
                    ...p,
                    joinedYear: Math.min(p.joinedYear || targetYear, targetYear),
                    stoppedYear: null,
                    stoppedMonthIdx: null,
                  }
                : { ...p }
            )
          : undefined;
        return {
          ...s,
          id: s.id || `std_${r.id}_${targetYear}_${idx + 1}`,
          name: (s.name || '').trim() || `Student ${idx + 1}`,
          joinedYear: Math.min(s.joinedYear || targetYear, targetYear),
          joinedMonthIdx: s.joinedMonthIdx ?? 0,
          stoppedYear: null,
          stoppedMonthIdx: null,
          periods: nextPeriods,
        };
      });

      const updated = updateResidentStudentsForYear(
        r,
        targetYear,
        nextYears,
        () => clonedForTarget
      );
      changedResidents.push(updated);
      return updated;
    });

    if (changedResidents.length > 0 || ensureTargetYear) {
      setResidents(nextList);
      if (activeUidRef.current) {
        const uid = activeUidRef.current;
        runCloudWrite(async () => {
          await syncSnapshotToCloud({
            uid,
            residents: changedResidents,
            years: ensureTargetYear ? nextYears : undefined,
            replaceAllResidents: false,
          });
        });
      }
    }

    return { updatedCount: changedResidents.length };
  };

  const standardizeStudentsForYear = (year: number): { updatedCount: number } => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const classOptions = CLASSES_LIST.filter((c) => c !== 'Dars');
    const getRandomClass = () =>
      classOptions[Math.floor(Math.random() * classOptions.length)] || 'Class 1';

    const changedResidents: Resident[] = [];
    const nextList = residents.map((r) => {
      const currYearList = getStudentsForYear(r, year);
      if (currYearList.length === 0) return r;

      const updated = updateResidentStudentsForYear(r, year, years, (curr) =>
        curr.map((std, idx) => ({
          ...std,
          name: letters[idx] || `Std ${idx + 1}`,
          class: std.class && std.class !== 'Class' ? std.class : getRandomClass(),
        }))
      );
      changedResidents.push(updated);
      return updated;
    });

    if (changedResidents.length > 0) {
      setResidents(nextList);
      if (activeUidRef.current) {
        const uid = activeUidRef.current;
        runCloudWrite(async () => {
          await syncSnapshotToCloud({
            uid,
            residents: changedResidents,
            replaceAllResidents: false,
          });
        });
      }
    }

    return { updatedCount: changedResidents.length };
  };

  const addSuccession = (residentId: string, succession: Succession) => {
    const existing = residents.find((r) => r.id === residentId);
    if (!existing) return;

    const updated: Resident = {
      ...existing,
      successions: [...(existing.successions || []), succession],
    };
    setResidents((prev) => prev.map((r) => (r.id === residentId ? updated : r)));

    runCloudWrite(async () => {
      await saveResidentFull(updated, false);
    });
  };

  const promoteStudentsClassWise = (
    promotions: {
      residentId: string;
      studentId: string;
      targetClass: string;
      markCompleted?: boolean;
    }[],
    targetYear = selectedYear
  ) => {
    const promoMap = new Map<string, { targetClass: string; markCompleted?: boolean }>();
    promotions.forEach((p) => {
      promoMap.set(`${p.residentId}_${p.studentId}`, {
        targetClass: p.targetClass,
        markCompleted: p.markCompleted,
      });
    });

    const changedResidents: Resident[] = [];
    const nextList = residents.map((r) => {
      const yearList = getStudentsForYear(r, targetYear);
      const hasAnyPromo = yearList.some((s) => promoMap.has(`${r.id}_${s.id}`));
      if (!hasAnyPromo) return r;

      const updated = updateResidentStudentsForYear(r, targetYear, years, (curr) =>
        curr.map((s) => {
          const promo = promoMap.get(`${r.id}_${s.id}`);
          if (!promo) return s;
          if (promo.markCompleted) {
            return {
              ...s,
              stoppedYear: targetYear,
              stoppedMonthIdx: 0,
            };
          }
          return {
            ...s,
            class: promo.targetClass,
          };
        })
      );
      changedResidents.push(updated);
      return updated;
    });

    setResidents(nextList);

    if (changedResidents.length > 0 && activeUidRef.current) {
      const uid = activeUidRef.current;
      runCloudWrite(async () => {
        await syncSnapshotToCloud({
          uid,
          residents: changedResidents,
          replaceAllResidents: false,
        });
      });
    }

    return { count: promotions.length, success: true };
  };

  // Fee Rules (compute synchronously via ref so Cloud Firestore never receives an empty [])
  const updateFeeRule = (year: number, studentFee: number, mahalluFee: number) => {
    const cleanStudentFee = Math.max(0, Number.isFinite(Number(studentFee)) ? Number(studentFee) : 0);
    const cleanMahalluFee = Math.max(0, Number.isFinite(Number(mahalluFee)) ? Number(mahalluFee) : 0);

    const baseRules = feeRulesRef.current;
    const allYears = Array.from(
      new Set<number>([...yearsRef.current, ...baseRules.map((r) => r.year), year])
    ).sort((a, b) => a - b);

    const nextRules: FeeRuleYear[] = allYears.map((yr) => {
      if (yr === year) {
        return { year: yr, studentFee: cleanStudentFee, mahalluFee: cleanMahalluFee };
      }
      const existing = baseRules.find((r) => r.year === yr);
      return existing ? { ...existing } : getFeeRuleForYear(yr, baseRules);
    });

    feeRulesRef.current = nextRules;
    setFeeRules(nextRules);

    const uid = activeUidRef.current || firebaseUser?.uid;
    if (uid) {
      runCloudWrite(async () => {
        await saveSettingsCloud({ uid, feeRules: nextRules });
      });
    }
  };

  // Admin Account Provisioning
  const createAdminWithLogin = async ({
    name,
    email,
    password,
    switchImmediately = true,
  }: {
    name: string;
    email: string;
    password: string;
    switchImmediately?: boolean;
  }) => {
    if (!isCloudAdmin) {
      return { success: false, message: 'Only an existing Admin can add another Admin email.' };
    }
    try {
      setCloudStatus('syncing');
      const { uid, email: createdEmail } = await provisionStaffAuthAccount(email, password, {
        allowExisting: true,
      });
      const nowIso = new Date().toISOString();

      const profile: StaffProfileDoc = {
        uid,
        email: createdEmail,
        name: name.trim() || 'Madrasa Administrator',
        role: 'admin',
        collectorId: null,
        receiptBook: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveStaffProfileCloud(profile);

      if (switchImmediately && firebaseUser?.uid !== uid) {
        const {
          cfg: { auth },
          authMod: { signInWithEmailAndPassword },
        } = await loadAuthBundle();
        await signInWithEmailAndPassword(auth, createdEmail, password);
        setCloudStatus('synced');
        setLastSaved(new Date());
        return {
          success: true,
          switched: true,
          message: `Admin & Cloud Admin email switched to ${createdEmail}!`,
        };
      }

      setCloudStatus('synced');
      setLastSaved(new Date());
      return {
        success: true,
        switched: false,
        message: `Admin access granted to ${createdEmail}! You can now sign out and sign in with that email.`,
      };
    } catch (err: any) {
      setCloudStatus('error');
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const listAdminProfiles = async (): Promise<StaffProfileDoc[]> => {
    if (!isCloudAdmin) return [];
    try {
      return await fetchAdminProfilesCloud();
    } catch {
      return [];
    }
  };

  const removeAdminProfile = async (
    uid: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!isCloudAdmin) {
      return { success: false, message: 'Only an existing Admin can remove Admin access.' };
    }
    if (firebaseUser?.uid === uid) {
      return {
        success: false,
        message: 'Switch to your new official Admin email first before removing this account.',
      };
    }
    try {
      setCloudStatus('syncing');
      await deleteStaffProfileCloud(uid);
      setCloudStatus('synced');
      setLastSaved(new Date());
      return { success: true, message: 'Removed old Admin access from the cloud ledger.' };
    } catch (err: any) {
      setCloudStatus('error');
      return { success: false, message: err?.message || 'Could not remove Admin access.' };
    }
  };

  // Shared helper for provisioning or safely reusing a non-Admin Firebase Auth account for a Collector
  const resolveCollectorAuthAccount = async (
    email: string,
    password: string,
    targetCollectorId?: string,
    currentPassword?: string
  ): Promise<
    { uid: string; email: string; passwordUpdated?: boolean } | { errorMessage: string }
  > => {
    const { uid, email: resolvedEmail, passwordUpdated } = await provisionStaffAuthAccount(
      email,
      password,
      {
        allowExisting: true,
        currentPassword,
      }
    );

    if (uid === firebaseUser?.uid) {
      return {
        errorMessage:
          'This email is currently your active Cloud Admin login. First switch Admin to irshaduswibyan3774@gmail.com under Admin → Security (and remove this old email from Admins), or use a different email for this collector.',
      };
    }

    const existingProfile = await fetchStaffProfileCloud(uid);
    if (existingProfile?.role === 'admin') {
      return {
        errorMessage:
          'This email still has Cloud Admin access. First remove it under Admin → Security → Registered Cloud Admin Emails, then assign it to a Collector.',
      };
    }
    if (
      existingProfile?.role === 'usthad' &&
      existingProfile.collectorId &&
      existingProfile.collectorId !== targetCollectorId
    ) {
      return {
        errorMessage: `This email is already assigned to collector ${existingProfile.name}.`,
      };
    }

    return { uid, email: resolvedEmail, passwordUpdated };
  };

  // Collectors + Firebase Auth Provisioning
  const createCollectorWithLogin = async (
    data: Omit<CollectorUsthad, 'id'> & { email: string; password: string }
  ) => {
    if (!isCloudAdmin) {
      return { success: false, message: 'Only Admin can create staff accounts.' };
    }
    try {
      setCloudStatus('syncing');
      const collectorId = `col_${Date.now()}`;
      const authRes = await resolveCollectorAuthAccount(data.email, data.password, collectorId);
      if ('errorMessage' in authRes) {
        setCloudStatus('synced');
        return { success: false, message: authRes.errorMessage };
      }
      const { uid, email } = authRes;
      const nowIso = new Date().toISOString();

      const newCollector: CollectorUsthad = {
        id: collectorId,
        name: data.name.trim(),
        username: data.username.trim().toLowerCase() || email.split('@')[0],
        email,
        uid,
        receiptBook: data.receiptBook.trim(),
        currentReceiptNo: Math.max(0, Number(data.currentReceiptNo) || 1),
        phone: data.phone?.trim() || undefined,
        gpayPhone: data.gpayPhone?.trim() || null,
        upiId: data.upiId?.trim() || null,
      };

      const profile: StaffProfileDoc = {
        uid,
        email,
        name: newCollector.name,
        role: 'usthad',
        collectorId,
        receiptBook: newCollector.receiptBook,
        gpayPhone: newCollector.gpayPhone ?? null,
        upiId: newCollector.upiId ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveStaffProfileCloud(profile);
      await saveCollectorCloud(newCollector, true);

      setCollectors((prev) => sortCollectorsByDisplayOrder([...prev, newCollector]));
      setCloudStatus('synced');
      setLastSaved(new Date());
      return {
        success: true,
        message: `Created collector ${newCollector.name} with cloud login (${email}).`,
      };
    } catch (err: any) {
      setCloudStatus('error');
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const linkCollectorLogin = async (
    collectorId: string,
    email: string,
    password: string,
    currentPassword?: string
  ) => {
    if (!isCloudAdmin) {
      return { success: false, message: 'Only Admin can create staff logins.' };
    }
    const col = collectors.find((c) => c.id === collectorId);
    if (!col) {
      return { success: false, message: 'Collector not found.' };
    }
    try {
      setCloudStatus('syncing');
      const authRes = await resolveCollectorAuthAccount(
        email,
        password,
        col.id,
        currentPassword
      );
      if ('errorMessage' in authRes) {
        setCloudStatus('synced');
        return { success: false, message: authRes.errorMessage };
      }
      const { uid, email: createdEmail, passwordUpdated } = authRes;
      const oldUid = col.uid;
      const nowIso = new Date().toISOString();

      const updatedCollector: CollectorUsthad = {
        ...col,
        email: createdEmail,
        uid,
      };

      const profile: StaffProfileDoc = {
        uid,
        email: createdEmail,
        name: col.name,
        role: 'usthad',
        collectorId: col.id,
        receiptBook: col.receiptBook,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveStaffProfileCloud(profile);
      await saveCollectorCloud(updatedCollector, false);

      if (oldUid && oldUid !== uid && oldUid !== firebaseUser?.uid) {
        const oldProfile = await fetchStaffProfileCloud(oldUid);
        if (oldProfile?.role === 'usthad') {
          await deleteStaffProfileCloud(oldUid);
        }
      }

      setCollectors((prev) =>
        sortCollectorsByDisplayOrder(
          prev.map((c) => (c.id === collectorId ? updatedCollector : c))
        )
      );
      setCloudStatus('synced');
      setLastSaved(new Date());
      return {
        success: true,
        message: passwordUpdated
          ? `Password updated for ${col.name} (${createdEmail})!`
          : oldUid && oldUid !== uid
          ? `Updated cloud login for ${col.name} to ${createdEmail}. Previous email login removed.`
          : `Cloud login linked (${createdEmail}) for ${col.name}! They can now sign in on their phone.`,
      };
    } catch (err: any) {
      setCloudStatus('error');
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const addCollector = (data: Omit<CollectorUsthad, 'id'>) => {
    const newCollector: CollectorUsthad = {
      ...data,
      id: `col_${Date.now()}`,
    };
    setCollectors((prev) => [...prev, newCollector]);
    runCloudWrite(async () => {
      await saveCollectorCloud(newCollector, true);
    });
  };

  const updateCollector = (id: string, updates: Partial<CollectorUsthad>) => {
    const existing = collectors.find((c) => c.id === id);
    if (!existing) return;

    const nextBook =
      updates.receiptBook !== undefined
        ? updates.receiptBook.trim()
        : existing.receiptBook;
    if (updates.receiptBook !== undefined && !nextBook) {
      return;
    }

    const updated: CollectorUsthad = {
      ...existing,
      ...updates,
      receiptBook: nextBook,
    };
    const bookChanged =
      updates.receiptBook !== undefined && nextBook !== existing.receiptBook;

    setCollectors((prev) =>
      sortCollectorsByDisplayOrder(prev.map((col) => (col.id === id ? updated : col)))
    );

    let updatedLedgerIds: string[] = [];
    let updatedResidents: Resident[] = [];

    if (bookChanged) {
      const oldBookLower = (existing.receiptBook || '').trim().toLowerCase();
      const oldNameLower = (existing.name || '').trim().toLowerCase();
      const isGenericOldBook =
        !oldBookLower || oldBookLower === 'hard copy' || oldBookLower === 'direct pay';

      updatedLedgerIds = ledgerEntries
        .filter((entry) => {
          if (entry.receiptBook === nextBook) return false;
          const byStaff =
            Boolean(oldNameLower) &&
            (entry.collectorUsthad || '').trim().toLowerCase() === oldNameLower &&
            entry.receiptBook !== 'Hard Copy';
          const byOldBook =
            !isGenericOldBook &&
            (entry.receiptBook || '').trim().toLowerCase() === oldBookLower;
          return byStaff || byOldBook;
        })
        .map((e) => e.id);

      if (updatedLedgerIds.length > 0) {
        const updatedLedgerSet = new Set(updatedLedgerIds);
        setLedgerEntries((prev) =>
          prev.map((entry) =>
            updatedLedgerSet.has(entry.id)
              ? { ...entry, receiptBook: nextBook }
              : entry
          )
        );
      }

      const nextResidentsList = residents.map((res) => {
        let modified = false;
        const nextMonths = { ...res.months };
        Object.entries(res.months || {}).forEach(([k, p]) => {
          if (!p?.paid || p.receiptBook === nextBook) return;
          const byStaff =
            Boolean(oldNameLower) &&
            (p.staff || '').trim().toLowerCase() === oldNameLower &&
            p.receiptBook !== 'Hard Copy';
          const byOldBook =
            !isGenericOldBook &&
            (p.receiptBook || '').trim().toLowerCase() === oldBookLower;
          if (byStaff || byOldBook) {
            nextMonths[k] = { ...p, receiptBook: nextBook };
            modified = true;
          }
        });
        if (modified) {
          const updatedRes = { ...res, months: nextMonths };
          updatedResidents.push(updatedRes);
          return updatedRes;
        }
        return res;
      });

      if (updatedResidents.length > 0) {
        setResidents(nextResidentsList);
      }

      // Sync active session state if this collector matches the current signed-in / viewed user
      if (
        staffProfile &&
        (staffProfile.collectorId === id ||
          (existing.uid && staffProfile.uid === existing.uid) ||
          (staffProfile.role === 'usthad' &&
            staffProfile.name.trim().toLowerCase() === oldNameLower))
      ) {
        setStaffProfile((prev) => (prev ? { ...prev, receiptBook: nextBook } : prev));
      }
      if (
        currentUser.role === 'usthad' &&
        (currentUser.collectorId === id ||
          (existing.uid && currentUser.uid === existing.uid) ||
          currentUser.name.trim().toLowerCase() === oldNameLower)
      ) {
        setCurrentUser((prev) => ({ ...prev, assignedBook: nextBook }));
      }
    }

    runCloudWrite(async () => {
      await saveCollectorCloud(updated, false);
      if (bookChanged && isCloudAdmin) {
        await syncCollectorBookEverywhereCloud({
          collectorUid: existing.uid,
          newBook: nextBook,
          updatedLedgerIds,
          updatedResidents,
        });
      }
    });
  };

  const deleteCollector = (id: string) => {
    setCollectors((prev) => prev.filter((col) => col.id !== id));
    runCloudWrite(async () => {
      await deleteCollectorCloud(id);
    });
  };

  // Year Management
  const addNewYear = (newYear: number) => {
    if (!yearsRef.current.includes(newYear)) {
      const nextYears = [...yearsRef.current, newYear].sort((a, b) => a - b);
      const nextRules = feeRulesRef.current.some((r) => r.year === newYear)
        ? feeRulesRef.current
        : [...feeRulesRef.current, { year: newYear, studentFee: 150, mahalluFee: 100 }].sort(
            (a, b) => a.year - b.year
          );
      yearsRef.current = nextYears;
      feeRulesRef.current = nextRules;
      setYears(nextYears);
      setFeeRules(nextRules);
      setSelectedYear(newYear);

      if (activeUidRef.current) {
        const uid = activeUidRef.current;
        runCloudWrite(async () => {
          await saveSettingsCloud({ uid, years: nextYears, feeRules: nextRules });
        });
      }
    }
  };

  const deleteYear = (yearToDelete: number): { success: boolean; message?: string } => {
    if (yearsRef.current.length <= 1) {
      return { success: false, message: 'Cannot delete the only remaining calendar year.' };
    }
    const updatedYears = yearsRef.current.filter((y) => y !== yearToDelete);
    const updatedRules = feeRulesRef.current.filter((r) => r.year !== yearToDelete);
    yearsRef.current = updatedYears;
    feeRulesRef.current = updatedRules;
    setYears(updatedYears);
    setFeeRules(updatedRules);
    if (selectedYear === yearToDelete) {
      setSelectedYear(updatedYears[updatedYears.length - 1]);
    }
    if (activeUidRef.current) {
      const uid = activeUidRef.current;
      runCloudWrite(async () => {
        await saveSettingsCloud({ uid, years: updatedYears, feeRules: updatedRules });
      });
    }
    return { success: true };
  };

  const deleteYearsBefore = (
    cutoffYear = 2025
  ): {
    success: boolean;
    removedYears: number[];
    updatedResidentsCount: number;
    removedEntriesCount: number;
    message?: string;
  } => {
    const removedYears = yearsRef.current.filter((y) => y < cutoffYear);
    if (removedYears.length === 0) {
      return {
        success: false,
        removedYears: [],
        updatedResidentsCount: 0,
        removedEntriesCount: 0,
        message: `No years before ${cutoffYear} found.`,
      };
    }

    const nextYears = yearsRef.current.filter((y) => y >= cutoffYear);
    if (nextYears.length === 0) {
      return {
        success: false,
        removedYears: [],
        updatedResidentsCount: 0,
        removedEntriesCount: 0,
        message: `Cannot remove all years. Keep at least one year from ${cutoffYear} onward.`,
      };
    }

    const nextRules = feeRulesRef.current.filter((r) => r.year >= cutoffYear);
    const changedResidents: Resident[] = [];
    const nextResidents = residentsRef.current.map((r) => {
      const stripped = stripResidentDataBeforeYear(r, cutoffYear);
      if (stripped.changed) {
        changedResidents.push(stripped.resident);
      }
      return stripped.resident;
    });

    const removedEntryIds = ledgerEntriesRef.current
      .filter((e) => Number(e.year) < cutoffYear)
      .map((e) => e.id);
    const nextLedgerEntries = ledgerEntriesRef.current.filter(
      (e) => Number(e.year) >= cutoffYear
    );

    yearsRef.current = nextYears;
    feeRulesRef.current = nextRules;
    residentsRef.current = nextResidents;
    ledgerEntriesRef.current = nextLedgerEntries;

    setYears(nextYears);
    setFeeRules(nextRules);
    setResidents(nextResidents);
    setLedgerEntries(nextLedgerEntries);

    if (selectedYear < cutoffYear || !nextYears.includes(selectedYear)) {
      setSelectedYear(nextYears.includes(cutoffYear) ? cutoffYear : nextYears[0]);
    }

    if (activeUidRef.current) {
      const uid = activeUidRef.current;
      runCloudWrite(async () => {
        await deleteYearsBeforeCloud({
          uid,
          nextYears,
          nextFeeRules: nextRules,
          updatedResidents: changedResidents,
          deletedLedgerEntryIds: removedEntryIds,
        });
      });
    }

    return {
      success: true,
      removedYears,
      updatedResidentsCount: changedResidents.length,
      removedEntriesCount: removedEntryIds.length,
    };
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
    const nextYears = yearsRef.current.includes(newYear)
      ? yearsRef.current
      : [...yearsRef.current, newYear].sort((a, b) => a - b);
    const nextRules = feeRulesRef.current.some((r) => r.year === newYear)
      ? feeRulesRef.current
      : [...feeRulesRef.current, { year: newYear, studentFee: 150, mahalluFee: 100 }].sort(
          (a, b) => a.year - b.year
        );

    yearsRef.current = nextYears;
    feeRulesRef.current = nextRules;
    setYears(nextYears);
    setFeeRules(nextRules);

    const updatedResidentsList = residents.map((r) => {
      const orderEntry = memberOrder.find((m) => m.residentId === r.id);
      const newSerial = orderEntry
        ? orderEntry.newSerial
        : getMemberSerialForYear(r, selectedYear);

      const sourceActive = getEnrolledStudentsForYear(r, selectedYear);
      const nextYearStudents: Student[] = sourceActive.map((s) => {
        const cloned: Student = {
          ...s,
          joinedYear: Math.min(s.joinedYear || newYear, newYear),
          joinedMonthIdx: s.joinedMonthIdx ?? 0,
          stoppedYear: null,
          stoppedMonthIdx: null,
          periods: s.periods ? s.periods.map((p) => ({ ...p })) : undefined,
        };
        if (!promoteStudents) return cloned;
        const classIdx = CLASSES_LIST.indexOf(s.class as any);
        if (classIdx >= 0 && classIdx < CLASSES_LIST.length - 1) {
          return { ...cloned, class: CLASSES_LIST[classIdx + 1] };
        }
        return cloned;
      });

      const withUpdatedYear = updateResidentStudentsForYear(
        r,
        newYear,
        nextYears,
        () => nextYearStudents
      );

      return {
        ...withUpdatedYear,
        yearlySerials: {
          ...(withUpdatedYear.yearlySerials || {}),
          [newYear]: newSerial,
        },
      };
    });

    setResidents(updatedResidentsList);
    setSelectedYear(newYear);

    if (activeUidRef.current) {
      const uid = activeUidRef.current;
      runCloudWrite(async () => {
        await syncSnapshotToCloud({
          uid,
          residents: updatedResidentsList,
          years: nextYears,
          feeRules: nextRules,
          replaceAllResidents: false,
        });
      });
    }
  };

  // Backup & Restore
  const exportDataJSON = () => {
    const data = {
      version: '4.0.0',
      exportedAt: new Date().toISOString(),
      institution: 'IRSHADUSWIBYAN MADRASA THEKKUMURI-3774',
      residents,
      collectors: collectors.map(({ password: _p, ...rest }) => rest),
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
      const nextResidents = Array.isArray(parsed.residents) ? parsed.residents : residents;
      const nextCollectors = Array.isArray(parsed.collectors) ? parsed.collectors : collectors;
      const nextFeeRules = Array.isArray(parsed.feeRules) ? parsed.feeRules : feeRulesRef.current;
      const nextYears = Array.isArray(parsed.years) ? parsed.years : yearsRef.current;
      const nextLedger = Array.isArray(parsed.ledgerEntries) ? parsed.ledgerEntries : ledgerEntries;

      feeRulesRef.current = nextFeeRules;
      yearsRef.current = nextYears;
      setResidents(nextResidents);
      setCollectors(sortCollectorsByDisplayOrder(nextCollectors));
      setFeeRules(nextFeeRules);
      setYears(nextYears);
      setLedgerEntries(nextLedger);

      if (activeUidRef.current) {
        const uid = activeUidRef.current;
        runCloudWrite(async () => {
          await syncSnapshotToCloud({
            uid,
            residents: nextResidents,
            collectors: nextCollectors,
            feeRules: nextFeeRules,
            years: nextYears,
            ledgerEntries: nextLedger,
            replaceAllResidents: true,
          });
        });
      }
      return true;
    } catch (e) {
      console.error('Import error', e);
      return false;
    }
  };

  const resetToDefaultData = () => {
    loadSeedData().then(
      ({
        INITIAL_FEE_RULES,
        INITIAL_YEARS,
        INITIAL_RESIDENTS,
        INITIAL_COLLECTORS,
        INITIAL_LEDGER_ENTRIES,
      }) => {
        feeRulesRef.current = INITIAL_FEE_RULES;
        yearsRef.current = INITIAL_YEARS;
        setResidents(INITIAL_RESIDENTS);
        setCollectors(sortCollectorsByDisplayOrder(INITIAL_COLLECTORS));
        setFeeRules(INITIAL_FEE_RULES);
        setYears(INITIAL_YEARS);
        setLedgerEntries(INITIAL_LEDGER_ENTRIES);
        const currentYr = new Date().getFullYear();
        setSelectedYear(INITIAL_YEARS.includes(currentYr) ? currentYr : 2026);
        setSelectedMonthIdx(new Date().getMonth());
        setSelectedResidentId(null);

        if (activeUidRef.current) {
          const uid = activeUidRef.current;
          runCloudWrite(async () => {
            await syncSnapshotToCloud({
              uid,
              residents: INITIAL_RESIDENTS,
              collectors: INITIAL_COLLECTORS,
              feeRules: INITIAL_FEE_RULES,
              years: INITIAL_YEARS,
              ledgerEntries: INITIAL_LEDGER_ENTRIES,
              replaceAllResidents: true,
            });
          });
        }
      }
    );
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
        staffProfile,
        institutionProfile,
        isCloudAdmin,
        isAuthenticated,
        authLoading,
        hasSessionHint,
        needsBootstrapSetup,
        unregisteredEmailNotice,
        firebaseUserEmail: firebaseUser?.email || null,
        cloudStatus,
        cloudError,
        lastSaved,
        localBackupCount: legacyBackup?.residents?.length || 0,
        setSelectedYear,
        setSelectedMonthIdx,
        setSelectedResidentId,
        setIsUsthadMobileMode,
        warmupAuth,
        loginWithEmail,
        setupCloudAdmin,
        completeBootstrapForSignedInUser,
        sendPasswordReset,
        changeMyCloudPassword,
        updateMyProfile,
        updateInstitutionProfile,
        logout,
        switchUser,
        restoreAdminDeskView,
        uploadLocalBackupToCloud,
        dismissCloudError: () => setCloudError(null),
        getMemberSerialForYear,
        recordPayment,
        deletePayment,
        toggleMonthPaymentDirect,
        batchSetMonthsPaidDirect,
        addResident,
        updateResident,
        saveOpeningArrearsBatch,
        deleteResident,
        reorderYearSerialNumbers,
        bulkImportResidents,
        addStudent,
        updateStudent,
        toggleStudentStatus,
        restartStudent,
        deleteStudent,
        updateYearStudentCount,
        copyYearStudents,
        standardizeStudentsForYear,
        addSuccession,
        promoteStudentsClassWise,
        updateFeeRule,
        createAdminWithLogin,
        listAdminProfiles,
        removeAdminProfile,
        createCollectorWithLogin,
        linkCollectorLogin,
        addCollector,
        updateCollector,
        deleteCollector,
        addNewYear,
        deleteYear,
        deleteYearsBefore,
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

export const useMadrasa = () => {
  const context = useContext(MadrasaContext);
  if (!context) {
    throw new Error('useMadrasa must be used within a MadrasaProvider');
  }
  return context;
};
