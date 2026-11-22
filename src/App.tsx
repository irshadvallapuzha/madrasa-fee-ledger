import React, { useState } from 'react';
import { MadrasaProvider, useMadrasa } from './context/MadrasaContext';
import { Header } from './components/Header';
import { KpiScorecards } from './components/KpiScorecards';
import { CollectionDesk } from './components/CollectionDesk';
import { LedgerTable } from './components/LedgerTable';
import { LoginPage } from './components/LoginPage';
import { DirectPayModal } from './components/modals/DirectPayModal';
import { AddResidentModal } from './components/modals/AddResidentModal';
import { EditResidentModal } from './components/modals/EditResidentModal';
import { StaffReportModal } from './components/modals/StaffReportModal';
import { UsthadReportModal } from './components/modals/UsthadReportModal';
import { AdminModal } from './components/modals/AdminModal';
import { LoginModal } from './components/modals/LoginModal';
import { NewYearWizardModal } from './components/modals/NewYearWizardModal';
import { StudentPromotionModal } from './components/modals/StudentPromotionModal';
import { BulkMemberImportModal } from './components/modals/BulkMemberImportModal';
import { ReceiptModal, ReceiptData } from './components/modals/ReceiptModal';
import { exportYearRegisterToCSV } from './utils/exportUtils';
import { Resident } from './types';
import { Building2, ShieldCheck } from 'lucide-react';

const MadrasaAppContent: React.FC = () => {
  const {
    selectedYear,
    isAuthenticated,
    residents,
    feeRules,
    getMemberSerialForYear,
  } = useMadrasa();

  // Modals state
  const [isDirectPayOpen, setIsDirectPayOpen] = useState(false);
  const [preSelectedResident, setPreSelectedResident] = useState<Resident | null>(null);

  const [isAddResidentOpen, setIsAddResidentOpen] = useState(false);
  const [isEditResidentOpen, setIsEditResidentOpen] = useState(false);
  const [editResidentId, setEditResidentId] = useState<string | null>(null);

  const [isStaffReportOpen, setIsStaffReportOpen] = useState(false);
  const [isUsthadReportOpen, setIsUsthadReportOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isNewYearWizardOpen, setIsNewYearWizardOpen] = useState(false);
  const [isStudentPromotionOpen, setIsStudentPromotionOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  // If not authenticated, render the dedicated full-screen login gate (with member dues lookup)
  if (!isAuthenticated) {
    return <LoginPage />;
  }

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
      {/* Institutional Header */}
      <Header
        onOpenDirectPay={() => handleOpenDirectPay()}
        onOpenAddResident={() => setIsAddResidentOpen(true)}
        onOpenStaffReport={() => setIsStaffReportOpen(true)}
        onOpenUsthadReport={() => setIsUsthadReportOpen(true)}
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenLogin={() => setIsLoginOpen(true)}
        onOpenStudentPromotion={() => setIsStudentPromotionOpen(true)}
        onExportCSV={handleExportCSV}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* KPI Summary Scorecards */}
        <KpiScorecards />

        {/* Quick Lookup & 3-Column Collection Desk */}
        <CollectionDesk
          onShowReceipt={handleShowReceipt}
          onOpenEditResident={handleOpenEditResident}
        />

        {/* Unified General Fee Ledger Table */}
        <LedgerTable
          onQuickPay={(res) => handleOpenDirectPay(res)}
          onEditResident={handleOpenEditResident}
          onOpenReceipt={handleOpenReceiptFromTable}
        />
      </main>

      {/* Institutional Footer */}
      <footer className="bg-slate-950 text-slate-400 border-t border-slate-800 py-6 text-xs print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-400" />
            <span className="font-serif font-bold text-white tracking-wide">
              IRSHADUSWIBYAN MADRASA THEKKUMURI-3774
            </span>
            <span>•</span>
            <span className="text-slate-500">Malappuram Dt, Kerala</span>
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

      {/* Modals & Dialogs */}
      <UsthadReportModal
        isOpen={isUsthadReportOpen}
        onClose={() => setIsUsthadReportOpen(false)}
      />

      <DirectPayModal
        isOpen={isDirectPayOpen}
        onClose={() => {
          setIsDirectPayOpen(false);
          setPreSelectedResident(null);
        }}
        preSelectedResident={preSelectedResident}
        onShowReceipt={handleShowReceipt}
      />

      <AddResidentModal
        isOpen={isAddResidentOpen}
        onClose={() => setIsAddResidentOpen(false)}
      />

      <EditResidentModal
        isOpen={isEditResidentOpen}
        residentId={editResidentId}
        onClose={() => {
          setIsEditResidentOpen(false);
          setEditResidentId(null);
        }}
      />

      <StaffReportModal
        isOpen={isStaffReportOpen}
        onClose={() => setIsStaffReportOpen(false)}
      />

      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        onOpenNewYearWizard={() => setIsNewYearWizardOpen(true)}
        onOpenStudentPromotion={() => setIsStudentPromotionOpen(true)}
        onExportCSV={handleExportCSV}
        onOpenBulkImport={() => setIsBulkImportOpen(true)}
      />

      <NewYearWizardModal
        isOpen={isNewYearWizardOpen}
        onClose={() => setIsNewYearWizardOpen(false)}
      />

      <LoginModal
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
      />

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

      <ReceiptModal
        isOpen={!!receiptData}
        data={receiptData}
        onClose={() => setReceiptData(null)}
      />
    </div>
  );
};

export default function App() {
  return (
    <MadrasaProvider>
      <MadrasaAppContent />
    </MadrasaProvider>
  );
}
