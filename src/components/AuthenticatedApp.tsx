import React, { Suspense, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { Header } from './Header';
import { KpiScorecards } from './KpiScorecards';
import { CollectionDesk } from './CollectionDesk';
import { LedgerTable } from './LedgerTable';
import { ErrorBoundary } from './ErrorBoundary';
import { exportYearRegisterToCSV } from '../utils/exportUtils';
import type { ReceiptData } from './modals/ReceiptModal';
import { Resident } from '../types';
import {
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Cloud,
  Upload,
  X,
} from 'lucide-react';

// Code-split heavy modal dialogs and PDF libraries so initial dashboard loads faster
const DirectPayModal = React.lazy(() =>
  import('./modals/DirectPayModal').then((m) => ({ default: m.DirectPayModal }))
);
const AddResidentModal = React.lazy(() =>
  import('./modals/AddResidentModal').then((m) => ({ default: m.AddResidentModal }))
);
const EditResidentModal = React.lazy(() =>
  import('./modals/EditResidentModal').then((m) => ({ default: m.EditResidentModal }))
);
const StaffReportModal = React.lazy(() =>
  import('./modals/StaffReportModal').then((m) => ({ default: m.StaffReportModal }))
);
const UsthadReportModal = React.lazy(() =>
  import('./modals/UsthadReportModal').then((m) => ({ default: m.UsthadReportModal }))
);
const AdminModal = React.lazy(() =>
  import('./modals/AdminModal').then((m) => ({ default: m.AdminModal }))
);
const LoginModal = React.lazy(() =>
  import('./modals/LoginModal').then((m) => ({ default: m.LoginModal }))
);
const ProfileModal = React.lazy(() =>
  import('./modals/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);
const NewYearWizardModal = React.lazy(() =>
  import('./modals/NewYearWizardModal').then((m) => ({ default: m.NewYearWizardModal }))
);
const StudentPromotionModal = React.lazy(() =>
  import('./modals/StudentPromotionModal').then((m) => ({ default: m.StudentPromotionModal }))
);
const BulkMemberImportModal = React.lazy(() =>
  import('./modals/BulkMemberImportModal').then((m) => ({ default: m.BulkMemberImportModal }))
);
const ReceiptModal = React.lazy(() =>
  import('./modals/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);

const AuthenticatedApp: React.FC = () => {
  const {
    selectedYear,
    isCloudAdmin,
    institutionProfile,
    residents,
    feeRules,
    getMemberSerialForYear,
    cloudError,
    dismissCloudError,
    localBackupCount,
    uploadLocalBackupToCloud,
  } = useMadrasa();

  const [isDirectPayOpen, setIsDirectPayOpen] = useState(false);
  const [preSelectedResident, setPreSelectedResident] = useState<Resident | null>(null);

  const [isAddResidentOpen, setIsAddResidentOpen] = useState(false);
  const [isEditResidentOpen, setIsEditResidentOpen] = useState(false);
  const [editResidentId, setEditResidentId] = useState<string | null>(null);

  const [isStaffReportOpen, setIsStaffReportOpen] = useState(false);
  const [isUsthadReportOpen, setIsUsthadReportOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNewYearWizardOpen, setIsNewYearWizardOpen] = useState(false);
  const [isStudentPromotionOpen, setIsStudentPromotionOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [migratingLocal, setMigratingLocal] = useState(false);
  const [migrationBannerDismissed, setMigrationBannerDismissed] = useState(false);
  const [migrationMsg, setMigrationMsg] = useState<string | null>(null);

  const handleOpenDirectPay = (resident?: Resident) => {
    setPreSelectedResident(resident || null);
    setIsDirectPayOpen(true);
  };

  const handleOpenEditResident = (residentId: string) => {
    setEditResidentId(residentId);
    setIsEditResidentOpen(true);
  };

  const handleShowReceipt = (data: ReceiptData) => {
    setReceiptData(data);
  };

  const handleExportCSV = () => {
    exportYearRegisterToCSV({
      residents,
      year: selectedYear,
      feeRules,
      getMemberSerialForYear,
    });
  };

  const handleOpenReceiptFromTable = (
    paymentDetails: any,
    resident: Resident,
    monthName: string
  ) => {
    setReceiptData({
      receiptNo: paymentDetails.receiptSheet,
      receiptBook: paymentDetails.receiptBook,
      collector: paymentDetails.staff,
      residentName: resident.name,
      folio: `${selectedYear}/#${getMemberSerialForYear(resident, selectedYear)} (${resident.permanentId})`,
      monthsSpan: paymentDetails.monthsPaidSpan || `${monthName} ${selectedYear}`,
      amount: paymentDetails.amount,
      date: paymentDetails.date,
      residentId: resident.id,
      residentPhone: resident.phone,
      permanentId: resident.permanentId,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans text-slate-800">
      <Header
        onOpenDirectPay={() => handleOpenDirectPay()}
        onOpenAddResident={() => setIsAddResidentOpen(true)}
        onOpenStaffReport={() => setIsStaffReportOpen(true)}
        onOpenUsthadReport={() => setIsUsthadReportOpen(true)}
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenLogin={() => setIsLoginOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenStudentPromotion={() => setIsStudentPromotionOpen(true)}
        onExportCSV={handleExportCSV}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {cloudError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>Cloud Sync Alert: {cloudError}</span>
            </div>
            <button
              type="button"
              onClick={dismissCloudError}
              aria-label="Dismiss alert"
              className="p-1 text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {migrationMsg && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <span>{migrationMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setMigrationMsg(null)}
              aria-label="Dismiss notice"
              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {isCloudAdmin && !migrationBannerDismissed && localBackupCount > residents.length && (
          <div className="mb-4 p-3.5 bg-blue-50 border border-blue-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
            <div className="flex items-start gap-2.5">
              <Cloud className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-blue-950 text-sm">
                  Found {localBackupCount} Members Saved on This Browser!
                </div>
                <p className="text-blue-800">
                  Cloud currently has {residents.length} members. Upload your saved local register so your phone and all devices see all {localBackupCount} families live.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                disabled={migratingLocal}
                onClick={async () => {
                  setMigratingLocal(true);
                  const res = await uploadLocalBackupToCloud();
                  setMigratingLocal(false);
                  setMigrationMsg(res.message);
                  if (res.success) setMigrationBannerDismissed(true);
                }}
                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow cursor-pointer"
              >
                {migratingLocal ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Upload {localBackupCount} Members to Cloud</span>
              </button>
              <button
                type="button"
                onClick={() => setMigrationBannerDismissed(true)}
                aria-label="Dismiss local backup banner"
                className="p-1.5 text-blue-600 hover:text-blue-900 cursor-pointer"
                title="Dismiss (you can still upload from Admin → Backup)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <KpiScorecards />

        <CollectionDesk
          onShowReceipt={handleShowReceipt}
          onOpenEditResident={handleOpenEditResident}
        />

        <LedgerTable
          onQuickPay={(res) => handleOpenDirectPay(res)}
          onEditResident={handleOpenEditResident}
          onOpenReceipt={handleOpenReceiptFromTable}
        />
      </main>

      <footer className="bg-slate-950 text-slate-400 border-t border-slate-800 py-6 text-xs print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
            <img
              src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
              alt={institutionProfile.institutionName}
              width={20}
              height={20}
              decoding="async"
              className="w-5 h-5 rounded-full object-cover border border-emerald-500/40"
            />
            <span className="font-serif font-bold text-white tracking-wide uppercase">
              {institutionProfile.institutionName} • Reg: {institutionProfile.regNo}
            </span>
            {(institutionProfile.address || institutionProfile.place) && (
              <>
                <span>•</span>
                <span className="text-slate-400">
                  {institutionProfile.address || institutionProfile.place}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="flex items-center gap-1 text-teal-300">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
              Official Fee Ledger & Register System
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">Permanent Family IDs (PF-XXX) Enabled</span>
          </div>
        </div>
      </footer>

      <ErrorBoundary
        variant="modal"
        onReset={() => {
          setIsDirectPayOpen(false);
          setPreSelectedResident(null);
          setIsAddResidentOpen(false);
          setIsEditResidentOpen(false);
          setEditResidentId(null);
          setIsStaffReportOpen(false);
          setIsUsthadReportOpen(false);
          setIsAdminOpen(false);
          setIsLoginOpen(false);
          setIsProfileOpen(false);
          setIsNewYearWizardOpen(false);
          setIsStudentPromotionOpen(false);
          setIsBulkImportOpen(false);
          setReceiptData(null);
        }}
      >
        <Suspense fallback={null}>
        {isUsthadReportOpen && (
          <UsthadReportModal
            isOpen={isUsthadReportOpen}
            onClose={() => setIsUsthadReportOpen(false)}
          />
        )}

        {isDirectPayOpen && (
          <DirectPayModal
            isOpen={isDirectPayOpen}
            onClose={() => {
              setIsDirectPayOpen(false);
              setPreSelectedResident(null);
            }}
            preSelectedResident={preSelectedResident}
            onShowReceipt={handleShowReceipt}
          />
        )}

        {isAddResidentOpen && (
          <AddResidentModal
            isOpen={isAddResidentOpen}
            onClose={() => setIsAddResidentOpen(false)}
          />
        )}

        {isEditResidentOpen && (
          <EditResidentModal
            isOpen={isEditResidentOpen}
            residentId={editResidentId}
            onClose={() => {
              setIsEditResidentOpen(false);
              setEditResidentId(null);
            }}
          />
        )}

        {isStaffReportOpen && (
          <StaffReportModal
            isOpen={isStaffReportOpen}
            onClose={() => setIsStaffReportOpen(false)}
          />
        )}

        {isAdminOpen && (
          <AdminModal
            isOpen={isAdminOpen}
            onClose={() => setIsAdminOpen(false)}
            onOpenNewYearWizard={() => setIsNewYearWizardOpen(true)}
            onOpenStudentPromotion={() => setIsStudentPromotionOpen(true)}
            onExportCSV={handleExportCSV}
            onOpenBulkImport={() => setIsBulkImportOpen(true)}
          />
        )}

        {isNewYearWizardOpen && (
          <NewYearWizardModal
            isOpen={isNewYearWizardOpen}
            onClose={() => setIsNewYearWizardOpen(false)}
          />
        )}

        {isLoginOpen && (
          <LoginModal
            isOpen={isLoginOpen}
            onClose={() => setIsLoginOpen(false)}
          />
        )}

        {isProfileOpen && (
          <ProfileModal
            isOpen={isProfileOpen}
            onClose={() => setIsProfileOpen(false)}
          />
        )}

        {isStudentPromotionOpen && (
          <StudentPromotionModal
            isOpen={isStudentPromotionOpen}
            onClose={() => setIsStudentPromotionOpen(false)}
          />
        )}

        {isBulkImportOpen && (
          <BulkMemberImportModal
            isOpen={isBulkImportOpen}
            onClose={() => setIsBulkImportOpen(false)}
          />
        )}

        {receiptData && (
          <ReceiptModal
            isOpen={!!receiptData}
            data={receiptData}
            onClose={() => setReceiptData(null)}
          />
        )}
        </Suspense>
      </ErrorBoundary>
    </div>
  );
};

export default AuthenticatedApp;
