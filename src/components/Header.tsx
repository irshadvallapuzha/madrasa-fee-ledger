import React, { useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES } from '../types';
import { getLiveCollectorBook } from '../utils/feeCalculator';
import {
  PlusCircle,
  CreditCard,
  FileSpreadsheet,
  Settings,
  Calendar,
  KeyRound,
  LogOut,
  Download,
  Menu,
  X,
  UserCheck,
  ChevronRight,
  ChevronDown,
  Cloud,
  Shield,
} from 'lucide-react';

interface HeaderProps {
  onOpenDirectPay: () => void;
  onOpenAddResident: () => void;
  onOpenStaffReport: () => void;
  onOpenAdmin: () => void;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
  onOpenUsthadReport: () => void;
  onOpenStudentPromotion?: () => void;
  onExportCSV: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenDirectPay,
  onOpenAddResident,
  onOpenStaffReport,
  onOpenAdmin,
  onOpenLogin,
  onOpenProfile,
  onOpenUsthadReport,
  onOpenStudentPromotion,
  onExportCSV,
}) => {
  const {
    years,
    selectedYear,
    setSelectedYear,
    selectedMonthIdx,
    setSelectedMonthIdx,
    residents,
    collectors,
    currentUser,
    institutionProfile,
    isCloudAdmin,
    cloudStatus,
    restoreAdminDeskView,
    logout,
  } = useMadrasa();

  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const isAdmin = currentUser.role === 'admin';
  const liveAssignedBook = getLiveCollectorBook(collectors, currentUser);

  // Compute 2-letter user avatar code: AD for Admin, JA for Jafar, IR for Irshad, etc.
  const getUserCode = (): string => {
    if (isAdmin || currentUser.username.toLowerCase() === 'admin') {
      return 'AD';
    }
    const uName = (currentUser.name || currentUser.username || '').trim().toUpperCase();
    if (uName.startsWith('JAFAR') || currentUser.username.toLowerCase().startsWith('jafar')) {
      return 'JA';
    }
    if (uName.startsWith('IRSHAD') || currentUser.username.toLowerCase().startsWith('irshad')) {
      return 'IR';
    }
    if (currentUser.username.toLowerCase().includes('musthafa_k') || uName.includes('MUSTHAFA K')) {
      return 'MK';
    }
    if (currentUser.username.toLowerCase().includes('musthafa_p') || uName.includes('MUSTHAFA P')) {
      return 'MP';
    }
    return uName.replace(/[^A-Z]/g, '').substring(0, 2) || 'US';
  };

  const userCode = getUserCode();

  // Calculate monthly payment count for each pill
  const getMonthStats = (mIdx: number) => {
    const monthKey = `${MONTH_NAMES[mIdx]} ${selectedYear}`;
    let paidCount = 0;
    residents.forEach((r) => {
      if (r.months[monthKey]?.paid) {
        paidCount++;
      }
    });
    return { paidCount, total: residents.length };
  };

  const handleAction = (callback: () => void) => {
    setIsMobileDrawerOpen(false);
    callback();
  };

  return (
    <header className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white shadow-xl border-b border-slate-800/80 sticky top-0 z-30">
      {/* Top Institutional Header Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-2">
          {/* Institution Brand */}
          <div className="flex items-center space-x-3">
            <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 p-0.5 shadow-lg shadow-emerald-950/40 flex items-center justify-center flex-shrink-0">
              <div className="w-full h-full bg-slate-950 rounded-full flex items-center justify-center text-emerald-400 font-bold text-lg overflow-hidden">
                <img
                  src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
                  alt={institutionProfile.institutionName}
                  width={48}
                  height={48}
                  decoding="async"
                  className="w-full h-full rounded-full object-cover"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg lg:text-xl font-bold tracking-tight text-white font-serif uppercase leading-tight">
                  {institutionProfile.institutionName}
                </h1>
                <span className="bg-emerald-500/20 text-emerald-300 text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full font-semibold border border-emerald-400/30">
                  Reg: {institutionProfile.regNo}
                </span>
                {institutionProfile.place && (
                  <span className="hidden sm:inline text-xs text-blue-300 font-medium tracking-wide uppercase">
                    {institutionProfile.place}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300 mt-0.5">
                <span className="tracking-wider uppercase font-medium text-[10px] sm:text-[11px] text-emerald-300">
                  {institutionProfile.subtitle || 'Monthly Fee Register & Ledger System'}
                </span>
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    cloudStatus === 'synced'
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                      : cloudStatus === 'error'
                      ? 'bg-rose-950/70 text-rose-300 border-rose-500/40'
                      : 'bg-blue-950/70 text-blue-300 border-blue-500/40'
                  }`}
                >
                  <Cloud className="w-3 h-3" />
                  <span>
                    {cloudStatus === 'synced'
                      ? 'Cloud Synced'
                      : cloudStatus === 'syncing'
                      ? 'Syncing...'
                      : cloudStatus === 'error'
                      ? 'Sync Error'
                      : 'Connecting...'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* DESKTOP MAIN HEADER ACTION BUTTONS (Single Line, No Wrap) */}
          <div className="hidden lg:flex items-center gap-2">
            {/* Access / Login Switcher Button - ADMIN ONLY */}
            {isAdmin && (
              <button
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-md bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white border-emerald-500 whitespace-nowrap flex-shrink-0"
                title="Access & Switch User"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Access / Login</span>
              </button>
            )}

            {/* Usthad-only: Print Collection Report (+ Return to Admin if Admin previewing Usthad) */}
            {!isAdmin && (
              <>
                <button
                  onClick={onOpenUsthadReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-900/80 hover:bg-blue-800 text-blue-100 font-semibold text-xs border border-blue-700/60 shadow-sm transition cursor-pointer whitespace-nowrap flex-shrink-0"
                  title="Print current collection report"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-300" />
                  <span>My Collection Report</span>
                </button>
                {isCloudAdmin && (
                  <button
                    onClick={restoreAdminDeskView}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs border border-emerald-500 shadow-sm transition cursor-pointer whitespace-nowrap flex-shrink-0"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Return to Admin</span>
                  </button>
                )}
              </>
            )}

            {/* Admin-only buttons */}
            {isAdmin && (
              <>
                <button
                  onClick={onOpenAddResident}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-100 font-medium text-xs border border-slate-700/80 shadow-sm transition cursor-pointer whitespace-nowrap flex-shrink-0"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Add Resident</span>
                </button>

                <button
                  onClick={onOpenStaffReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-950/90 hover:bg-blue-900 text-blue-100 font-medium text-xs border border-blue-800/80 shadow-sm transition cursor-pointer whitespace-nowrap flex-shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400" />
                  <span>Staff Report (SCR)</span>
                </button>

                <button
                  onClick={onExportCSV}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 font-medium text-xs border border-slate-700/80 shadow-sm transition cursor-pointer whitespace-nowrap flex-shrink-0"
                  title="Export Register to Excel / CSV"
                >
                  <Download className="w-3.5 h-3.5 text-blue-400" />
                  <span>Export CSV</span>
                </button>

                <button
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 font-medium text-xs border border-slate-700/80 shadow-sm transition cursor-pointer whitespace-nowrap flex-shrink-0"
                  title="Admin Settings"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-300" />
                  <span>Admin</span>
                </button>
              </>
            )}

            {/* USER PROFILE AVATAR BUTTON (AD for Admin, JA for Jafar, etc.) */}
            <div className="relative flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-slate-900/95 hover:bg-slate-800 text-white border border-slate-700/80 shadow-sm transition cursor-pointer whitespace-nowrap group select-none"
                title={`${isAdmin ? 'Administrator' : currentUser.name} - Click for profile & logout`}
              >
                {/* 2-Letter Badge Code or Photo */}
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-xs flex items-center justify-center shadow-xs tracking-wider overflow-hidden">
                  {currentUser.photoUrl ? (
                    <img
                      src={currentUser.photoUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    userCode
                  )}
                </div>
                <div className="text-left hidden xl:block">
                  <span className="block text-xs font-bold leading-tight">
                    {isAdmin ? currentUser.name || 'Admin' : currentUser.name}
                  </span>
                  <span className="block text-[9px] text-emerald-300 font-medium leading-none">
                    {isAdmin ? 'Management' : liveAssignedBook}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-300 transition" />
              </button>

              {/* Profile Dropdown Popover */}
              {isProfileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-10 z-50 bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl p-2 w-60 text-left animate-in fade-in zoom-in-95 duration-100 font-sans">
                    {/* Account Header */}
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100 mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-sm flex items-center justify-center shadow-xs flex-shrink-0 overflow-hidden">
                          {currentUser.photoUrl ? (
                            <img
                              src={currentUser.photoUrl}
                              alt={currentUser.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            userCode
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <div className="font-bold text-xs text-slate-900 truncate">
                            {isAdmin ? currentUser.name || 'System Administrator' : currentUser.name}
                          </div>
                          <div className="text-[10px] text-slate-500 font-medium truncate">
                            {isAdmin ? 'Full Management Authority' : `Collector · ${liveAssignedBook}`}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenProfile();
                      }}
                      className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-800 hover:bg-emerald-50 flex items-center gap-2 transition cursor-pointer mb-1 border border-transparent hover:border-emerald-200"
                    >
                      <UserCheck className="w-4 h-4 text-emerald-700" />
                      <span>
                        {isCloudAdmin ? 'My Profile & Institution' : 'My Profile & Password'}
                      </span>
                    </button>

                    {/* Logout Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        logout();
                      }}
                      className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-red-700 hover:bg-red-50 flex items-center gap-2 transition cursor-pointer border border-transparent hover:border-red-200"
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      <span>Logout Session</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* TABLET & MOBILE SIDE AREA (Visible on < lg screens) */}
          <div className="flex lg:hidden items-center gap-2">
            {/* Mobile User Avatar Button - Clicking shows Profile & Logout Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-xs flex items-center justify-center shadow-xs tracking-wider border border-emerald-400/40 cursor-pointer active:scale-95 transition overflow-hidden"
                title={`${isAdmin ? 'Administrator' : currentUser.name} - Tap for profile & logout`}
              >
                {currentUser.photoUrl ? (
                  <img
                    src={currentUser.photoUrl}
                    alt={currentUser.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userCode
                )}
              </button>

              {/* Mobile Profile Dropdown Popover */}
              {isProfileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-10 z-50 bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl p-2.5 w-60 text-left animate-in fade-in zoom-in-95 duration-100 font-sans">
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100 mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-sm flex items-center justify-center shadow-xs flex-shrink-0 overflow-hidden">
                          {currentUser.photoUrl ? (
                            <img
                              src={currentUser.photoUrl}
                              alt={currentUser.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            userCode
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <div className="font-bold text-xs text-slate-900 truncate">
                            {isAdmin ? currentUser.name || 'System Administrator' : currentUser.name}
                          </div>
                          <div className="text-[10px] text-slate-500 font-medium truncate">
                            {isAdmin ? 'Full Management Authority' : `Collector · ${liveAssignedBook}`}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenProfile();
                      }}
                      className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-800 hover:bg-emerald-50 flex items-center gap-2 transition cursor-pointer mb-1 border border-transparent hover:border-emerald-200"
                    >
                      <UserCheck className="w-4 h-4 text-emerald-700" />
                      <span>
                        {isCloudAdmin ? 'My Profile & Institution' : 'My Profile & Password'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        logout();
                      }}
                      className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-red-700 hover:bg-red-50 flex items-center gap-2 transition cursor-pointer border border-transparent hover:border-red-200"
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      <span>Logout Session</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 text-xs font-bold shadow-md cursor-pointer transition active:scale-95 whitespace-nowrap"
              aria-label="Open Mobile Menu"
            >
              <Menu className="w-4 h-4 text-emerald-400" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </div>

      {/* UNDER-HEAD NAVIGATION BAR (Year, Month & Pay Directly) */}
      <div className="bg-slate-950/95 border-t border-slate-800/80 px-3 sm:px-6 lg:px-8 py-2 shadow-inner">
        <div className="max-w-7xl mx-auto flex items-center justify-between sm:justify-start gap-1.5 sm:gap-3 flex-nowrap overflow-x-auto sm:overflow-visible">
          {/* 1. Year Selector */}
          <div className="flex items-center bg-slate-900/95 border border-slate-700/80 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs text-white flex-shrink-0 shadow-xs">
            <Calendar className="w-3.5 h-3.5 text-emerald-400 mr-1 sm:mr-1.5" aria-hidden="true" />
            <span className="hidden sm:inline text-slate-300 mr-1 font-medium text-[11px]">YEAR:</span>
            <select
              aria-label="Select Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-white font-bold focus:outline-none cursor-pointer text-xs"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-slate-950 text-white">
                  {y}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Month Selector: 12-Month Pills on Desktop (>= lg) */}
          <div className="hidden lg:flex items-center space-x-1 flex-shrink-0">
            {MONTH_SHORT_NAMES.map((mShort, idx) => {
              const isSelected = selectedMonthIdx === idx;
              return (
                <button
                  key={mShort}
                  onClick={() => setSelectedMonthIdx(idx)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center flex-shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-gradient-to-b from-emerald-600 to-teal-700 text-white font-black shadow-md shadow-emerald-950/40 ring-2 ring-emerald-400/80 scale-105'
                      : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800'
                  }`}
                  title={`Select ${MONTH_NAMES[idx]}`}
                >
                  <span>{mShort}</span>
                </button>
              );
            })}
          </div>

          {/* Month Selector: Dropdown on Tablet & Mobile (< lg) */}
          <div className="flex lg:hidden items-center bg-slate-900/95 border border-slate-700/80 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs text-white flex-shrink-0 shadow-xs">
            <span className="hidden sm:inline text-slate-300 mr-1 font-medium text-[11px]">MONTH:</span>
            <select
              aria-label="Select Month"
              value={selectedMonthIdx}
              onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
              className="bg-transparent text-white font-bold focus:outline-none cursor-pointer text-xs uppercase"
            >
              {MONTH_NAMES.map((mName, idx) => (
                <option key={mName} value={idx} className="bg-slate-950 text-white">
                  {mName}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Pay Directly Button in Sapphire Blue (Immediately AFTER Month Selector) */}
          <button
            onClick={onOpenDirectPay}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs border border-blue-500 shadow-sm transition cursor-pointer flex-shrink-0"
            title="Open Direct Pay & Collection Desk"
          >
            <CreditCard className="w-3.5 h-3.5 text-white" />
            <span>
              Pay<span className="hidden sm:inline"> Directly</span>
            </span>
          </button>
        </div>
      </div>

      {/* MOBILE & TABLET SLIDE-OVER SIDE DRAWER */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileDrawerOpen(false)}
          />

          {/* Off-canvas Side Drawer */}
          <div className="fixed inset-y-0 right-0 max-w-xs w-full bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-white z-50 shadow-2xl flex flex-col justify-between border-l border-slate-800 animate-slideLeft">
            {/* Drawer Top / Header */}
            <div>
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-full bg-slate-950 border border-emerald-400/50 text-white flex items-center justify-center font-bold shadow overflow-hidden flex-shrink-0">
                    <img
                      src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
                      alt={institutionProfile.institutionName}
                      width={36}
                      height={36}
                      decoding="async"
                      className="w-full h-full rounded-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm tracking-tight leading-tight truncate">
                      {institutionProfile.institutionName}
                    </h3>
                    <span className="text-[10px] text-emerald-300 font-semibold block truncate">
                      Reg No: {institutionProfile.regNo}
                      {institutionProfile.place ? ` • ${institutionProfile.place}` : ''}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer flex-shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Active User Card */}
              <div className="p-4 bg-slate-900/70 border-b border-slate-800/70 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-sm flex items-center justify-center shadow-md flex-shrink-0 tracking-wider overflow-hidden">
                  {currentUser.photoUrl ? (
                    <img
                      src={currentUser.photoUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    userCode
                  )}
                </div>
                <div className="overflow-hidden">
                  <div className="text-[10px] font-bold uppercase text-emerald-300 tracking-wider">
                    {isAdmin ? 'System Administrator' : 'Collector Usthad'}
                  </div>
                  <div className="font-bold text-sm text-white truncate">
                    {currentUser.name || 'Administrator'}
                  </div>
                  <div className="text-xs text-blue-300 truncate">
                    {isAdmin ? 'Full Management Access' : `Book ${liveAssignedBook}`}
                  </div>
                </div>
              </div>

              {/* Action List Items */}
              <div className="p-3 space-y-1 overflow-y-auto max-h-[60vh]">
                <button
                  onClick={() => handleAction(onOpenProfile)}
                  className="w-full text-left px-3 py-2.5 rounded-xl bg-blue-950/60 hover:bg-blue-900/70 text-blue-100 border border-blue-700/40 text-xs font-bold flex items-center justify-between transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <UserCheck className="w-4 h-4 text-blue-300" />
                    <span>{isCloudAdmin ? 'My Profile & Institution' : 'My Profile & Password'}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-blue-400/70" />
                </button>
                {/* Access / Login - ADMIN ONLY */}
                {isAdmin && (
                  <button
                    onClick={() => handleAction(onOpenLogin)}
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center justify-between transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <KeyRound className="w-4 h-4 text-emerald-400" />
                      <span>Access / Login</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400/70" />
                  </button>
                )}

                {/* Usthad Report (+ Return to Admin if Admin previewing Usthad) */}
                {!isAdmin && (
                  <>
                    <button
                      onClick={() => handleAction(onOpenUsthadReport)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-blue-900/60 text-blue-100 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileSpreadsheet className="w-4 h-4 text-blue-300" />
                        <span>My Collection Report (UCR)</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-blue-400/60" />
                    </button>
                    {isCloudAdmin && (
                      <button
                        onClick={() => handleAction(restoreAdminDeskView)}
                        className="w-full text-left px-3 py-2.5 rounded-xl bg-emerald-700/40 hover:bg-emerald-700/60 text-emerald-200 border border-emerald-500/40 text-xs font-bold flex items-center justify-between transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Shield className="w-4 h-4 text-emerald-300" />
                          <span>Return to Admin Desk</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-emerald-300" />
                      </button>
                    )}
                  </>
                )}

                {/* Pay Directly */}
                <button
                  onClick={() => handleAction(onOpenDirectPay)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-blue-900/60 text-blue-100 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-blue-400" />
                    <span>Pay Directly Desk</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-blue-400/60" />
                </button>

                {/* Admin-only options */}
                {isAdmin && (
                  <>
                    <button
                      onClick={() => handleAction(onOpenAddResident)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-800 text-slate-100 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <PlusCircle className="w-4 h-4 text-emerald-400" />
                        <span>Add New Resident</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    <button
                      onClick={() => handleAction(onOpenStaffReport)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-blue-950/60 text-blue-100 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileSpreadsheet className="w-4 h-4 text-blue-400" />
                        <span>Staff Report (SCR)</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-blue-400/60" />
                    </button>

                    <button
                      onClick={() => handleAction(onExportCSV)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-800 text-slate-100 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Download className="w-4 h-4 text-blue-400" />
                        <span>Export Register (Excel / CSV)</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    <button
                      onClick={() => handleAction(onOpenAdmin)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-800 text-slate-100 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Settings className="w-4 h-4 text-slate-300" />
                        <span>Admin Settings</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Drawer Bottom / Logout */}
            <div className="p-4 border-t border-slate-800 bg-slate-950">
              <button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  logout();
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-red-950/80 hover:bg-red-900 text-red-200 text-xs font-bold flex items-center justify-center gap-2 border border-red-800/60 cursor-pointer transition"
              >
                <LogOut className="w-4 h-4 text-red-400" />
                <span>Logout Session</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </header>
  );
};
