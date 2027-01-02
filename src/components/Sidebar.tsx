import React from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { getLiveCollectorBook } from '../utils/feeCalculator';
import {
  LayoutDashboard,
  Grid3X3,
  FileSpreadsheet,
  Users,
  Settings,
  KeyRound,
  LogOut,
  PlusCircle,
  Shield,
  UserCheck,
  Cloud,
  Download,
  X,
  Calculator,
} from 'lucide-react';

export type AppWorkspaceView = 'ledger' | 'matrix' | 'staff_report' | 'collectors';

interface SidebarProps {
  activeView: AppWorkspaceView;
  hasSelectedResident: boolean;
  onSelectView: (view: AppWorkspaceView) => void;
  onOpenAdmin: () => void;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
  onOpenAddResident: () => void;
  onOpenUsthadReport: () => void;
  onOpenDuesLookup: () => void;
  onExportCSV?: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  hasSelectedResident,
  onSelectView,
  onOpenAdmin,
  onOpenLogin,
  onOpenProfile,
  onOpenAddResident,
  onOpenUsthadReport,
  onOpenDuesLookup,
  onExportCSV,
  isMobileOpen,
  onCloseMobile,
}) => {
  const {
    collectors,
    currentUser,
    institutionProfile,
    isCloudAdmin,
    cloudStatus,
    restoreAdminDeskView,
    logout,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const liveAssignedBook = getLiveCollectorBook(collectors, currentUser);

  const getUserCode = (): string => {
    if (isAdmin || currentUser.username.toLowerCase() === 'admin') return 'AD';
    const uName = (currentUser.name || currentUser.username || '').trim().toUpperCase();
    if (uName.startsWith('JAFAR') || currentUser.username.toLowerCase().startsWith('jafar')) return 'JA';
    if (uName.startsWith('IRSHAD') || currentUser.username.toLowerCase().startsWith('irshad')) return 'IR';
    if (currentUser.username.toLowerCase().includes('musthafa_k') || uName.includes('MUSTHAFA K')) return 'MK';
    if (currentUser.username.toLowerCase().includes('musthafa_p') || uName.includes('MUSTHAFA P')) return 'MP';
    return uName.replace(/[^A-Z]/g, '').substring(0, 2) || 'US';
  };

  const userCode = getUserCode();

  const handleNavClick = (view: AppWorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const handleModalClick = (cb: () => void) => {
    onCloseMobile();
    cb();
  };

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
      isActive
        ? 'bg-emerald-500/20 text-white border border-emerald-400/30 shadow-xs font-bold'
        : 'text-emerald-100/85 hover:text-white hover:bg-white/10 border border-transparent'
    }`;

  const SidebarInner = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#063B27] via-[#064E3B] to-[#022C22] text-white select-none">
      {/* Brand Header Block */}
      <div className="px-4 py-4 border-b border-emerald-800/60">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-950/90 ring-2 ring-emerald-400/40 p-0.5 overflow-hidden shrink-0">
              <img
                src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
                alt={institutionProfile.institutionName}
                width={40}
                height={40}
                decoding="async"
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-xs tracking-tight text-white leading-snug line-clamp-2 uppercase">
                {institutionProfile.institutionName}
              </div>
              <div className="text-[11px] text-emerald-200 font-medium truncate mt-0.5">
                Reg No: {institutionProfile.regNo} · Thekkumuri
              </div>
            </div>
          </div>

          {isMobileOpen && (
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Cloud Sync Pill */}
        <div className="mt-3 flex items-center">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              cloudStatus === 'synced'
                ? 'bg-emerald-950/70 text-emerald-200 border-emerald-500/35'
                : cloudStatus === 'error'
                ? 'bg-rose-950/70 text-rose-200 border-rose-500/40'
                : 'bg-emerald-950/60 text-emerald-100 border-emerald-400/30'
            }`}
          >
            <Cloud className="w-3 h-3 text-emerald-300" aria-hidden="true" />
            <span>
              {cloudStatus === 'synced'
                ? 'Cloud Synced'
                : cloudStatus === 'syncing'
                ? 'Syncing...'
                : cloudStatus === 'error'
                ? 'Sync Alert'
                : 'Connecting...'}
            </span>
          </span>
        </div>
      </div>

      {/* Main Navigation Links */}
      <nav aria-label="Primary sidebar navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
          Ledger Workspace
        </div>

        <button
          type="button"
          onClick={() => handleNavClick('ledger')}
          className={navItemClass(activeView === 'ledger' && !hasSelectedResident)}
        >
          <LayoutDashboard className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>Master Ledger</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('matrix')}
          className={navItemClass(activeView === 'matrix' && !hasSelectedResident)}
        >
          <Grid3X3 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>12-Month Matrix</span>
        </button>

        <button
          type="button"
          onClick={() => handleModalClick(onOpenDuesLookup)}
          className={navItemClass(false)}
        >
          <Calculator className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>Get Dues</span>
        </button>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => handleNavClick('staff_report')}
            className={navItemClass(activeView === 'staff_report' && !hasSelectedResident)}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>Staff Report (SCR)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleModalClick(onOpenUsthadReport)}
            className={navItemClass(false)}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>My Collection Report</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleNavClick('collectors')}
          className={navItemClass(activeView === 'collectors' && !hasSelectedResident)}
        >
          <Users className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>Collectors &amp; Desks</span>
        </button>

        {!isAdmin && isCloudAdmin && (
          <button
            type="button"
            onClick={() => handleModalClick(restoreAdminDeskView)}
            className="w-full mt-2 flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-600/30 hover:bg-emerald-600/40 text-white border border-emerald-400/40 cursor-pointer transition"
          >
            <Shield className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
            <span>Return to Admin</span>
          </button>
        )}

        {isAdmin && (
          <div className="pt-4 mt-4 border-t border-emerald-800/60 space-y-1">
            <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
              Administration
            </div>

            <button
              type="button"
              onClick={() => handleModalClick(onOpenAddResident)}
              className="lg:hidden w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-emerald-100/90 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Add Resident</span>
            </button>

            <button
              type="button"
              onClick={() => handleModalClick(onOpenAdmin)}
              className={`${navItemClass(false)} min-h-[44px] lg:min-h-0`}
            >
              <Settings className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>System Settings &amp; Admin</span>
            </button>

            <button
              type="button"
              onClick={() => handleModalClick(onOpenLogin)}
              className={`${navItemClass(false)} min-h-[44px] lg:min-h-0`}
            >
              <KeyRound className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Access / Switch User</span>
            </button>
          </div>
        )}

        {onExportCSV && (
          <div className="lg:hidden pt-3 mt-3 border-t border-emerald-800/60 space-y-1">
            <button
              type="button"
              onClick={() => handleModalClick(onExportCSV)}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-emerald-100/90 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Export CSV Register</span>
            </button>
          </div>
        )}
      </nav>

      {/* Bottom Logged-In User Profile Card */}
      <div className="p-3 border-t border-emerald-800/60 bg-emerald-950/50 space-y-2">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-9 h-9 rounded-full bg-emerald-700 ring-1 ring-emerald-400/40 text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
            {currentUser.photoUrl ? (
              <img
                src={currentUser.photoUrl}
                alt={currentUser.name}
                width={36}
                height={36}
                className="w-full h-full object-cover"
              />
            ) : (
              userCode
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-xs text-white truncate">
              {isAdmin ? currentUser.name || 'Super Admin' : currentUser.name}
            </div>
            <div className="text-[11px] text-emerald-200 truncate">
              {isAdmin ? 'Super Admin' : `Collector · ${liveAssignedBook}`}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleModalClick(onOpenProfile)}
            className="min-h-[44px] lg:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-emerald-100 hover:text-white text-[11px] font-semibold cursor-pointer transition"
          >
            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => handleModalClick(logout)}
            className="min-h-[44px] lg:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white border border-rose-400/20 text-[11px] font-semibold cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed 240px Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[240px] lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-40 shadow-lg">
        {SidebarInner}
      </aside>

      {/* Mobile Collapsible Slide-Over Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-[260px] max-w-[85vw] z-50 shadow-2xl animate-slideRight">
            {SidebarInner}
          </aside>
        </div>
      )}
    </>
  );
};
