import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import { db } from './firestoreDb';
import {
  Resident,
  CollectorUsthad,
  LedgerEntry,
  FeeRuleYear,
  StaffProfileDoc,
  InstitutionProfile,
} from '../types';

const BATCH_LIMIT = 400;

/**
 * Recursively strips `undefined` properties so Firestore writes never fail.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefined(v);
      }
    }
    return clean as T;
  }
  return value;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? fallback).trim();
  const nonEmpty = s.length > 0 ? s : fallback;
  return nonEmpty.slice(0, maxLen);
}

function normalizeDateString(dateVal: unknown): string {
  const s = typeof dateVal === 'string' ? dateVal.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/.test(s)) {
    return s.slice(0, 40);
  }
  return new Date().toISOString().split('T')[0];
}

function sanitizeStudent(
  s: Resident['students'][number],
  residentId: string,
  idx: number
) {
  const base: Record<string, unknown> = {
    id: clampString(s.id, 64, `std_${residentId}_${idx + 1}`),
    name: clampString(s.name, 120, `Student ${idx + 1}`),
    class: clampString(s.class, 30, 'Class 1'),
    joinedYear: Math.min(2150, Math.max(1950, Math.trunc(Number(s.joinedYear) || 2026))),
    joinedMonthIdx: Math.min(11, Math.max(0, Math.trunc(Number(s.joinedMonthIdx) || 0))),
    stoppedYear:
      s.stoppedYear === null || s.stoppedYear === undefined
        ? null
        : Math.min(2150, Math.max(1950, Math.trunc(Number(s.stoppedYear)))),
    stoppedMonthIdx:
      s.stoppedMonthIdx === null || s.stoppedMonthIdx === undefined
        ? null
        : Math.min(11, Math.max(0, Math.trunc(Number(s.stoppedMonthIdx)))),
  };

  if (Array.isArray(s.periods) && s.periods.length > 0) {
    base.periods = s.periods.slice(0, 10).map((p) => ({
      joinedYear: Math.min(2150, Math.max(1950, Math.trunc(Number(p.joinedYear) || 2026))),
      joinedMonthIdx: Math.min(11, Math.max(0, Math.trunc(Number(p.joinedMonthIdx) || 0))),
      stoppedYear:
        p.stoppedYear === null || p.stoppedYear === undefined
          ? null
          : Math.min(2150, Math.max(1950, Math.trunc(Number(p.stoppedYear)))),
      stoppedMonthIdx:
        p.stoppedMonthIdx === null || p.stoppedMonthIdx === undefined
          ? null
          : Math.min(11, Math.max(0, Math.trunc(Number(p.stoppedMonthIdx)))),
    }));
  }

  if (typeof s.photoUrl === 'string' && s.photoUrl.trim()) {
    base.photoUrl = s.photoUrl.trim().slice(0, 50000);
  }

  return base;
}

export function toFirestoreResident(
  resident: Resident,
  options: { isNew?: boolean; nowIso?: string } = {}
): Record<string, unknown> {
  const nowIso = options.nowIso || new Date().toISOString();

  const cleanStudents = (resident.students || []).slice(0, 25).map((s, idx) =>
    sanitizeStudent(s, resident.id, idx)
  );

  const cleanSuccessions = (resident.successions || []).slice(0, 20).map((suc) => ({
    year: Math.min(2150, Math.max(1950, Math.trunc(Number(suc.year) || 2026))),
    predecessorName: clampString(suc.predecessorName, 120, 'Predecessor'),
    successorName: clampString(suc.successorName, 120, resident.name || 'Successor'),
    relation: typeof suc.relation === 'string' ? suc.relation.trim().slice(0, 120) : '',
  }));

  const payload: Record<string, unknown> = {
    id: clampString(resident.id, 64, '1'),
    permanentId: clampString(resident.permanentId, 32, 'PF-001'),
    serialNumber: Math.min(1000000, Math.max(0, Math.trunc(Number(resident.serialNumber) || 0))),
    formattedSerial: clampString(resident.formattedSerial, 32, `2026/${resident.serialNumber || 1}`),
    name: clampString(resident.name, 150, 'Member'),
    students: cleanStudents,
    months: stripUndefined(resident.months || {}),
    updatedAt: nowIso,
  };

  if (options.isNew) {
    payload.createdAt = nowIso;
  }
  if (resident.englishName && resident.englishName.trim()) {
    payload.englishName = resident.englishName.trim().slice(0, 150);
  }
  if (resident.houseName && resident.houseName.trim()) {
    payload.houseName = resident.houseName.trim().slice(0, 150);
  }
  if (resident.phone && resident.phone.trim()) {
    payload.phone = resident.phone.trim().slice(0, 30);
  }
  if (resident.yearlyNames && Object.keys(resident.yearlyNames).length > 0) {
    payload.yearlyNames = stripUndefined(resident.yearlyNames);
  }
  if (resident.yearlySerials && Object.keys(resident.yearlySerials).length > 0) {
    payload.yearlySerials = stripUndefined(resident.yearlySerials);
  }
  if (resident.yearlyStudents && Object.keys(resident.yearlyStudents).length > 0) {
    const cleanYearlyStudents: Record<string, ReturnType<typeof sanitizeStudent>[]> = {};
    Object.entries(resident.yearlyStudents)
      .slice(0, 50)
      .forEach(([yrKey, list]) => {
        const yrNum = Math.trunc(Number(yrKey));
        if (!Number.isNaN(yrNum) && yrNum >= 1950 && yrNum <= 2150 && Array.isArray(list)) {
          cleanYearlyStudents[String(yrNum)] = list
            .slice(0, 25)
            .map((s, idx) => sanitizeStudent(s, resident.id, idx));
        }
      });
    if (Object.keys(cleanYearlyStudents).length > 0) {
      payload.yearlyStudents = cleanYearlyStudents;
    }
  }
  if (resident.exemptMahalluFee !== undefined) {
    payload.exemptMahalluFee = Boolean(resident.exemptMahalluFee);
  }
  if (cleanSuccessions.length > 0) {
    payload.successions = cleanSuccessions;
  }
  if (
    resident.openingArrears !== undefined &&
    resident.openingArrears !== null &&
    !Number.isNaN(Number(resident.openingArrears))
  ) {
    payload.openingArrears = Math.min(
      10000000,
      Math.max(0, Number(resident.openingArrears))
    );
  }
  if (resident.oldLedgerName && resident.oldLedgerName.trim()) {
    payload.oldLedgerName = resident.oldLedgerName.trim().slice(0, 150);
  }
  if (resident.oldLedgerPageNo && resident.oldLedgerPageNo.trim()) {
    payload.oldLedgerPageNo = resident.oldLedgerPageNo.trim().slice(0, 40);
  }
  if (resident.oldLedgerOrderNo && resident.oldLedgerOrderNo.trim()) {
    payload.oldLedgerOrderNo = resident.oldLedgerOrderNo.trim().slice(0, 40);
  }

  return stripUndefined(payload);
}

export function toFirestoreCollector(
  collector: CollectorUsthad,
  options: { isNew?: boolean; nowIso?: string } = {}
): Record<string, unknown> {
  const nowIso = options.nowIso || new Date().toISOString();
  const payload: Record<string, unknown> = {
    id: clampString(collector.id, 64, 'col_1'),
    name: clampString(collector.name, 120, 'Collector'),
    receiptBook: clampString(collector.receiptBook, 64, 'Book #1'),
    currentReceiptNo: Math.min(
      10000000,
      Math.max(0, Math.trunc(Number(collector.currentReceiptNo) || 0))
    ),
    updatedAt: nowIso,
  };

  if (options.isNew) {
    payload.createdAt = nowIso;
  }
  if (collector.username && collector.username.trim()) {
    payload.username = collector.username.trim().slice(0, 64);
  }
  if (collector.email && collector.email.trim()) {
    payload.email = collector.email.trim().slice(0, 254);
  }
  if (collector.uid && collector.uid.trim()) {
    payload.uid = collector.uid.trim().slice(0, 128);
  }
  if (collector.phone && collector.phone.trim()) {
    payload.phone = collector.phone.trim().slice(0, 30);
  }
  if (collector.gpayPhone !== undefined) {
    payload.gpayPhone =
      typeof collector.gpayPhone === 'string' && collector.gpayPhone.trim()
        ? collector.gpayPhone.trim().slice(0, 30)
        : null;
  }
  if (collector.upiId !== undefined) {
    payload.upiId =
      typeof collector.upiId === 'string' && collector.upiId.trim()
        ? collector.upiId.trim().slice(0, 100)
        : null;
  }
  if (collector.photoUrl !== undefined) {
    payload.photoUrl =
      typeof collector.photoUrl === 'string' && collector.photoUrl.trim()
        ? collector.photoUrl.slice(0, 250000)
        : null;
  }

  // Note: password is NEVER persisted in Firestore (enforced by firestore.rules).
  return stripUndefined(payload);
}

export function toFirestoreLedgerEntry(
  entry: LedgerEntry,
  options: { isNew?: boolean; createdByUid?: string; nowIso?: string } = {}
): Record<string, unknown> {
  const nowIso = options.nowIso || new Date().toISOString();
  const payload: Record<string, unknown> = {
    id: clampString(entry.id, 64, `led_${Date.now()}`),
    slNo: Math.min(1000000, Math.max(0, Math.trunc(Number(entry.slNo) || 0))),
    residentId: clampString(entry.residentId, 64, '1'),
    residentName: clampString(entry.residentName, 150, 'Member'),
    monthsCovered: clampString(entry.monthsCovered, 200, 'Monthly Fee'),
    receiptBook: clampString(entry.receiptBook, 64, 'Book #1'),
    receiptNo: clampString(entry.receiptNo, 64, '0'),
    date: normalizeDateString(entry.date),
    amount: Math.min(10000000, Math.max(0, Number(entry.amount) || 0)),
    collectorUsthad: clampString(entry.collectorUsthad, 120, 'Admin'),
    collectionMonth: clampString(entry.collectionMonth, 40, 'January 2026'),
    year: Math.min(2100, Math.max(2000, Math.trunc(Number(entry.year) || 2026))),
    updatedAt: nowIso,
  };

  if (entry.permanentId && entry.permanentId.trim()) {
    payload.permanentId = entry.permanentId.trim().slice(0, 32);
  }
  if (entry.studentDetails !== undefined) {
    payload.studentDetails = String(entry.studentDetails).slice(0, 500);
  }
  if (entry.paymentMode && entry.paymentMode.trim()) {
    payload.paymentMode = entry.paymentMode.trim().slice(0, 20);
  }
  if (entry.refNo && entry.refNo.trim()) {
    payload.refNo = entry.refNo.trim().slice(0, 120);
  }
  if (options.isNew) {
    payload.createdAt = nowIso;
    if (options.createdByUid) {
      payload.createdByUid = options.createdByUid.slice(0, 128);
    }
  }

  return stripUndefined(payload);
}

export async function commitInChunks(
  operations: ((batch: WriteBatch) => void)[]
): Promise<void> {
  for (let i = 0; i < operations.length; i += BATCH_LIMIT) {
    const chunk = operations.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((op) => op(batch));
    await batch.commit();
  }
}

export async function fetchBootstrapAndUserProfile(uid: string): Promise<{
  isInitialized: boolean;
  profile: StaffProfileDoc | null;
}> {
  const [bootstrapSnap, userSnap] = await Promise.all([
    getDoc(doc(db, 'config', 'bootstrap')),
    getDoc(doc(db, 'users', uid)),
  ]);

  const profile = userSnap.exists() ? (userSnap.data() as StaffProfileDoc) : null;
  const isInitialized = bootstrapSnap.exists() && !!bootstrapSnap.data()?.initialized;
  return { isInitialized, profile };
}

/**
 * Atomically initializes /config/bootstrap, /users/{uid} (role: admin), and
 * /settings/madrasa_config first, then seeds all residents, collectors, and ledger entries.
 */
export async function bootstrapCloudDatabase(params: {
  uid: string;
  email: string;
  adminName: string;
  years: number[];
  feeRules: FeeRuleYear[];
  residents: Resident[];
  collectors: CollectorUsthad[];
  ledgerEntries: LedgerEntry[];
}): Promise<StaffProfileDoc> {
  const nowIso = new Date().toISOString();

  const adminProfile: StaffProfileDoc = {
    uid: params.uid,
    email: params.email.trim(),
    name: clampString(params.adminName, 120, 'Sadar Mudarris / General Secretary'),
    role: 'admin',
    collectorId: null,
    receiptBook: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Phase 1: Atomic Admin bootstrap (must commit before writing /residents or /collectors)
  const bootstrapBatch = writeBatch(db);
  bootstrapBatch.set(doc(db, 'config', 'bootstrap'), {
    initialized: true,
    ownerUid: params.uid,
    ownerEmail: params.email.trim(),
    createdAt: nowIso,
  });
  bootstrapBatch.set(doc(db, 'users', params.uid), adminProfile);
  bootstrapBatch.set(doc(db, 'settings', 'madrasa_config'), {
    years: params.years.map((y) => Math.trunc(Number(y))),
    feeRules: params.feeRules.map((r) => ({
      year: Math.trunc(Number(r.year)),
      studentFee: Number(r.studentFee),
      mahalluFee: Number(r.mahalluFee),
    })),
    institutionName: 'IRSHADUSWIBYAN MADRASA THEKKUMURI-3774',
    regNo: '3774',
    place: 'Malappuram Dt, Kerala',
    initialized: true,
    version: '3.0.0',
    createdAt: nowIso,
    updatedAt: nowIso,
    createdByUid: params.uid,
    updatedByUid: params.uid,
  });
  await bootstrapBatch.commit();

  // Phase 2: Seed collectors, residents, and ledger entries in chunked batches
  const ops: ((batch: WriteBatch) => void)[] = [];

  params.collectors.forEach((col) => {
    ops.push((b) =>
      b.set(
        doc(db, 'collectors', col.id),
        toFirestoreCollector(col, { isNew: true, nowIso })
      )
    );
  });

  params.residents.forEach((res) => {
    ops.push((b) =>
      b.set(
        doc(db, 'residents', res.id),
        toFirestoreResident(res, { isNew: true, nowIso })
      )
    );
  });

  params.ledgerEntries.forEach((entry) => {
    ops.push((b) =>
      b.set(
        doc(db, 'ledgerEntries', entry.id),
        toFirestoreLedgerEntry(entry, {
          isNew: true,
          createdByUid: params.uid,
          nowIso,
        })
      )
    );
  });

  if (ops.length > 0) {
    await commitInChunks(ops);
  }

  return adminProfile;
}

/**
 * Replaces cloud residents/collectors/settings/ledgerEntries (used when migrating
 * local PC Excel imports or restoring full JSON backup as Admin).
 */
export async function syncSnapshotToCloud(params: {
  uid: string;
  residents: Resident[];
  collectors?: CollectorUsthad[];
  feeRules?: FeeRuleYear[];
  years?: number[];
  ledgerEntries?: LedgerEntry[];
  replaceAllResidents?: boolean;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const ops: ((batch: WriteBatch) => void)[] = [];

  const existingCreatedAtMap = new Map<string, unknown>();
  const existingSnap = await getDocs(collection(db, 'residents'));
  const nextIds = new Set(params.residents.map((r) => r.id));
  existingSnap.forEach((docSnap) => {
    existingCreatedAtMap.set(docSnap.id, docSnap.data()?.createdAt);
    if (params.replaceAllResidents && !nextIds.has(docSnap.id)) {
      ops.push((b) => b.delete(docSnap.ref));
    }
  });

  params.residents.forEach((res) => {
    const existingCreatedAt = existingCreatedAtMap.get(res.id);
    const payload = toFirestoreResident(res, {
      isNew: !existingCreatedAt,
      nowIso,
    });
    if (existingCreatedAt !== undefined && existingCreatedAt !== null) {
      payload.createdAt = existingCreatedAt;
    }
    ops.push((b) => b.set(doc(db, 'residents', res.id), payload));
  });

  if (params.collectors) {
    const existingColSnap = await getDocs(collection(db, 'collectors'));
    const existingColCreatedAt = new Map<string, unknown>();
    existingColSnap.forEach((d) => existingColCreatedAt.set(d.id, d.data()?.createdAt));

    params.collectors.forEach((col) => {
      const prevCreated = existingColCreatedAt.get(col.id);
      const payload = toFirestoreCollector(col, { isNew: !prevCreated, nowIso });
      if (prevCreated !== undefined && prevCreated !== null) {
        payload.createdAt = prevCreated;
      }
      ops.push((b) => b.set(doc(db, 'collectors', col.id), payload));
    });
  }

  if (params.ledgerEntries) {
    const existingLedSnap = await getDocs(collection(db, 'ledgerEntries'));
    const existingLedMap = new Map<string, { createdAt?: unknown; createdByUid?: unknown }>();
    existingLedSnap.forEach((d) =>
      existingLedMap.set(d.id, {
        createdAt: d.data()?.createdAt,
        createdByUid: d.data()?.createdByUid,
      })
    );

    params.ledgerEntries.forEach((entry) => {
      const prev = existingLedMap.get(entry.id);
      const payload = toFirestoreLedgerEntry(entry, {
        isNew: !prev,
        createdByUid: params.uid,
        nowIso,
      });
      if (prev?.createdAt !== undefined && prev.createdAt !== null) {
        payload.createdAt = prev.createdAt;
      }
      if (prev?.createdByUid !== undefined && prev.createdByUid !== null) {
        payload.createdByUid = prev.createdByUid;
      }
      ops.push((b) => b.set(doc(db, 'ledgerEntries', entry.id), payload));
    });
  }

  if (params.years || params.feeRules) {
    const settingsPayload: Record<string, unknown> = {
      updatedAt: nowIso,
      updatedByUid: params.uid,
    };
    if (params.years) {
      settingsPayload.years = params.years.map((y) => Math.trunc(Number(y)));
    }
    if (params.feeRules) {
      settingsPayload.feeRules = params.feeRules.map((r) => ({
        year: Math.trunc(Number(r.year)),
        studentFee: Number(r.studentFee),
        mahalluFee: Number(r.mahalluFee),
      }));
    }
    ops.push((b) =>
      b.set(doc(db, 'settings', 'madrasa_config'), settingsPayload, { merge: true })
    );
  }

  if (ops.length > 0) {
    await commitInChunks(ops);
  }
}

export async function saveResidentMonthsOnly(
  residentId: string,
  months: Resident['months']
): Promise<void> {
  await updateDoc(doc(db, 'residents', residentId), {
    months: stripUndefined(months),
    updatedAt: new Date().toISOString(),
  });
}

export async function saveResidentFull(
  resident: Resident,
  isNew = false
): Promise<void> {
  const payload = toFirestoreResident(resident, { isNew });
  const docRef = doc(db, 'residents', resident.id);
  if (isNew) {
    await setDoc(docRef, payload);
  } else {
    // Include null for cleared optional fields so updateDoc clears them while keeping createdAt intact
    const updatePayload: Record<string, unknown> = {
      ...payload,
      englishName: resident.englishName?.trim() ? resident.englishName.trim().slice(0, 150) : null,
      houseName: resident.houseName?.trim() ? resident.houseName.trim().slice(0, 150) : null,
      phone: resident.phone?.trim() ? resident.phone.trim().slice(0, 30) : null,
      exemptMahalluFee: resident.exemptMahalluFee ? true : false,
      openingArrears:
        resident.openingArrears !== undefined &&
        resident.openingArrears !== null &&
        !Number.isNaN(Number(resident.openingArrears))
          ? Math.min(10000000, Math.max(0, Number(resident.openingArrears)))
          : null,
      oldLedgerName: resident.oldLedgerName?.trim()
        ? resident.oldLedgerName.trim().slice(0, 150)
        : null,
      oldLedgerPageNo: resident.oldLedgerPageNo?.trim()
        ? resident.oldLedgerPageNo.trim().slice(0, 40)
        : null,
      oldLedgerOrderNo: resident.oldLedgerOrderNo?.trim()
        ? resident.oldLedgerOrderNo.trim().slice(0, 40)
        : null,
    };
    try {
      await updateDoc(docRef, updatePayload);
    } catch {
      await setDoc(docRef, toFirestoreResident(resident, { isNew: true }));
    }
  }
}

export async function deleteResidentCloud(residentId: string): Promise<void> {
  await deleteDoc(doc(db, 'residents', residentId));
}

function buildResidentSerialUpdateOp(
  res: Resident,
  nowIso: string
): (batch: WriteBatch) => void {
  const updatePayload: Record<string, unknown> = {
    serialNumber: Math.min(1000000, Math.max(0, Math.trunc(Number(res.serialNumber) || 0))),
    formattedSerial: clampString(res.formattedSerial, 32, `2026/${res.serialNumber || 1}`),
    updatedAt: nowIso,
  };
  if (res.yearlySerials && Object.keys(res.yearlySerials).length > 0) {
    updatePayload.yearlySerials = stripUndefined(res.yearlySerials);
  }
  return (b) => b.update(doc(db, 'residents', res.id), updatePayload);
}

export async function reorderResidentsBatchCloud(updatedResidents: Resident[]): Promise<void> {
  if (updatedResidents.length === 0) return;
  const nowIso = new Date().toISOString();
  await commitInChunks(updatedResidents.map((res) => buildResidentSerialUpdateOp(res, nowIso)));
}

export async function saveResidentArrearsBatchCloud(
  updatedResidents: Resident[]
): Promise<void> {
  if (updatedResidents.length === 0) return;
  const nowIso = new Date().toISOString();
  const ops = updatedResidents.map((res) => (b: WriteBatch) => {
    const cleanArrears =
      res.openingArrears !== undefined &&
      res.openingArrears !== null &&
      !Number.isNaN(Number(res.openingArrears))
        ? Math.min(10000000, Math.max(0, Number(res.openingArrears)))
        : null;
    b.update(doc(db, 'residents', res.id), {
      openingArrears: cleanArrears,
      oldLedgerName: res.oldLedgerName?.trim() ? res.oldLedgerName.trim().slice(0, 150) : null,
      oldLedgerPageNo: res.oldLedgerPageNo?.trim()
        ? res.oldLedgerPageNo.trim().slice(0, 40)
        : null,
      oldLedgerOrderNo: res.oldLedgerOrderNo?.trim()
        ? res.oldLedgerOrderNo.trim().slice(0, 40)
        : null,
      updatedAt: nowIso,
    });
  });
  await commitInChunks(ops);
}

export async function deleteYearsBeforeCloud(params: {
  uid: string;
  nextYears: number[];
  nextFeeRules: FeeRuleYear[];
  updatedResidents: Resident[];
  deletedLedgerEntryIds: string[];
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const ops: ((batch: WriteBatch) => void)[] = [];

  ops.push((b) =>
    b.set(
      doc(db, 'settings', 'madrasa_config'),
      {
        years: params.nextYears.map((y) => Math.trunc(Number(y))),
        feeRules: params.nextFeeRules.map((r) => ({
          year: Math.trunc(Number(r.year)),
          studentFee: Number(r.studentFee),
          mahalluFee: Number(r.mahalluFee),
        })),
        updatedAt: nowIso,
        updatedByUid: params.uid,
      },
      { merge: true }
    )
  );

  params.updatedResidents.forEach((res) => {
    const base = toFirestoreResident(res, { isNew: false, nowIso });
    const updatePayload: Record<string, unknown> = {
      ...base,
      yearlyNames:
        base.yearlyNames !== undefined ? base.yearlyNames : null,
      yearlySerials:
        base.yearlySerials !== undefined ? base.yearlySerials : null,
      yearlyStudents:
        base.yearlyStudents !== undefined ? base.yearlyStudents : null,
    };
    ops.push((b) => b.update(doc(db, 'residents', res.id), updatePayload));
  });

  params.deletedLedgerEntryIds.forEach((entryId) => {
    ops.push((b) => b.delete(doc(db, 'ledgerEntries', entryId)));
  });

  if (ops.length > 0) {
    await commitInChunks(ops);
  }
}

export async function deleteResidentWithOptionalReorderCloud(params: {
  residentId: string;
  removedLedgerEntryIds: string[];
  reorderedResidents: Resident[];
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const ops: ((batch: WriteBatch) => void)[] = [];

  ops.push((b) => b.delete(doc(db, 'residents', params.residentId)));
  params.removedLedgerEntryIds.forEach((entryId) => {
    ops.push((b) => b.delete(doc(db, 'ledgerEntries', entryId)));
  });
  params.reorderedResidents.forEach((res) => {
    ops.push(buildResidentSerialUpdateOp(res, nowIso));
  });

  if (ops.length > 0) {
    await commitInChunks(ops);
  }
}

export async function saveLedgerEntryCloud(
  entry: LedgerEntry,
  uid?: string
): Promise<void> {
  await setDoc(
    doc(db, 'ledgerEntries', entry.id),
    toFirestoreLedgerEntry(entry, { isNew: true, createdByUid: uid })
  );
}

export async function deleteLedgerEntriesCloud(entryIds: string[]): Promise<void> {
  const ops = entryIds.map((id) => (b: WriteBatch) =>
    b.delete(doc(db, 'ledgerEntries', id))
  );
  if (ops.length > 0) {
    await commitInChunks(ops);
  }
}

export async function saveCollectorCloud(
  collector: CollectorUsthad,
  isNew = false
): Promise<void> {
  await setDoc(
    doc(db, 'collectors', collector.id),
    toFirestoreCollector(collector, { isNew }),
    { merge: true }
  );
}

/**
 * Propagates a collector's updated Book No across their /users profile doc,
 * matching /ledgerEntries, and matching /residents month payment maps.
 */
export async function syncCollectorBookEverywhereCloud(params: {
  collectorUid?: string | null;
  newBook: string;
  updatedLedgerIds: string[];
  updatedResidents: Resident[];
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const cleanBook = clampString(params.newBook, 64, 'Book #1');
  const ops: ((batch: WriteBatch) => void)[] = [];

  if (params.collectorUid) {
    const uid = params.collectorUid;
    ops.push((b) =>
      b.update(doc(db, 'users', uid), {
        receiptBook: cleanBook,
        updatedAt: nowIso,
      })
    );
  }

  params.updatedLedgerIds.forEach((entryId) => {
    ops.push((b) =>
      b.update(doc(db, 'ledgerEntries', entryId), {
        receiptBook: cleanBook,
        updatedAt: nowIso,
      })
    );
  });

  params.updatedResidents.forEach((res) => {
    ops.push((b) =>
      b.update(doc(db, 'residents', res.id), {
        months: stripUndefined(res.months),
        updatedAt: nowIso,
      })
    );
  });

  if (ops.length > 0) {
    await commitInChunks(ops);
  }
}

export async function incrementCollectorReceiptCloud(
  collectorId: string,
  nextReceiptNo: number
): Promise<void> {
  await updateDoc(doc(db, 'collectors', collectorId), {
    currentReceiptNo: Math.max(0, Math.trunc(nextReceiptNo)),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteCollectorCloud(collectorId: string): Promise<void> {
  await deleteDoc(doc(db, 'collectors', collectorId));
}

export async function saveStaffProfileCloud(profile: StaffProfileDoc): Promise<void> {
  const userRef = doc(db, 'users', profile.uid);
  const existing = await getDoc(userRef);
  if (existing.exists()) {
    const existingData = existing.data() as Partial<StaffProfileDoc>;
    const payload = stripUndefined({
      ...profile,
      createdAt: existingData.createdAt || profile.createdAt,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(userRef, payload, { merge: true });
    return;
  }
  await setDoc(userRef, stripUndefined(profile));
}

export async function fetchAdminProfilesCloud(): Promise<StaffProfileDoc[]> {
  const q = query(collection(db, 'users'), where('role', '==', 'admin'));
  const snap = await getDocs(q);
  const admins: StaffProfileDoc[] = [];
  snap.forEach((d) => {
    admins.push(d.data() as StaffProfileDoc);
  });
  return admins.sort((a, b) => a.email.localeCompare(b.email));
}

export async function fetchStaffProfileCloud(uid: string): Promise<StaffProfileDoc | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? (snap.data() as StaffProfileDoc) : null;
}

export async function deleteStaffProfileCloud(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid));
}

export function buildPublicBrandingPayload(inst: InstitutionProfile) {
  return {
    institutionName: clampString(inst.institutionName, 200, 'IRSHADUSWIBYAN MADRASA'),
    regNo: clampString(inst.regNo, 50, '3774'),
    place: (inst.place || '').trim().slice(0, 200),
    address: (inst.address || '').trim().slice(0, 250),
    subtitle: (inst.subtitle || '').trim().slice(0, 200),
    logoUrl:
      typeof inst.logoUrl === 'string' && inst.logoUrl.trim()
        ? inst.logoUrl.slice(0, 250000)
        : null,
    updatedAt: new Date().toISOString(),
  };
}

export async function savePublicBrandingCloud(inst: InstitutionProfile): Promise<void> {
  await setDoc(doc(db, 'public', 'branding'), buildPublicBrandingPayload(inst));
}

export async function fetchPublicBrandingCloud(): Promise<InstitutionProfile | null> {
  const snap = await getDoc(doc(db, 'public', 'branding'));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    institutionName:
      typeof data.institutionName === 'string' && data.institutionName.trim()
        ? data.institutionName.trim()
        : 'IRSHADUSWIBYAN MADRASA',
    regNo:
      typeof data.regNo === 'string' && data.regNo.trim()
        ? data.regNo.trim()
        : '3774',
    place: typeof data.place === 'string' ? data.place : '',
    address:
      typeof data.address === 'string'
        ? data.address
        : typeof data.place === 'string'
        ? data.place
        : '',
    subtitle:
      typeof data.subtitle === 'string' && data.subtitle.trim()
        ? data.subtitle.trim()
        : undefined,
    logoUrl: typeof data.logoUrl === 'string' && data.logoUrl.trim() ? data.logoUrl : null,
  };
}

export async function saveSettingsCloud(params: {
  uid: string;
  years?: number[];
  feeRules?: FeeRuleYear[];
  institutionProfile?: InstitutionProfile;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
    updatedByUid: params.uid,
  };
  if (params.years) {
    payload.years = params.years.map((y) => Math.trunc(Number(y)));
  }
  if (params.feeRules) {
    payload.feeRules = params.feeRules.map((r) => ({
      year: Math.trunc(Number(r.year)),
      studentFee: Number(r.studentFee),
      mahalluFee: Number(r.mahalluFee),
    }));
  }
  if (params.institutionProfile) {
    const inst = params.institutionProfile;
    payload.institutionName = clampString(inst.institutionName, 200, 'IRSHADUSWIBYAN MADRASA');
    payload.regNo = clampString(inst.regNo, 50, '3774');
    payload.place = (inst.place || '').trim().slice(0, 200);
    payload.address = (inst.address || '').trim().slice(0, 250);
    payload.subtitle = (inst.subtitle || '').trim().slice(0, 200);
    payload.logoUrl =
      typeof inst.logoUrl === 'string' && inst.logoUrl.trim()
        ? inst.logoUrl.slice(0, 250000)
        : null;
  }
  await setDoc(doc(db, 'settings', 'madrasa_config'), payload, { merge: true });
  if (params.institutionProfile) {
    await savePublicBrandingCloud(params.institutionProfile);
  }
}

export async function saveMyProfileCloud(params: {
  uid: string;
  collectorId?: string | null;
  name: string;
  phone?: string;
  gpayPhone?: string | null;
  upiId?: string | null;
  photoUrl?: string | null;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const cleanName = clampString(params.name, 120, 'Staff Member');
  const cleanPhone = params.phone?.trim() ? params.phone.trim().slice(0, 30) : null;
  const cleanPhoto =
    typeof params.photoUrl === 'string' && params.photoUrl.trim()
      ? params.photoUrl.slice(0, 250000)
      : null;

  const updates: Record<string, unknown> = {
    name: cleanName,
    phone: cleanPhone,
    photoUrl: cleanPhoto,
    updatedAt: nowIso,
  };

  if (params.gpayPhone !== undefined) {
    updates.gpayPhone =
      typeof params.gpayPhone === 'string' && params.gpayPhone.trim()
        ? params.gpayPhone.trim().slice(0, 30)
        : null;
  }
  if (params.upiId !== undefined) {
    updates.upiId =
      typeof params.upiId === 'string' && params.upiId.trim()
        ? params.upiId.trim().slice(0, 100)
        : null;
  }

  await updateDoc(doc(db, 'users', params.uid), updates);

  if (params.collectorId) {
    await updateDoc(doc(db, 'collectors', params.collectorId), updates);
  }
}
