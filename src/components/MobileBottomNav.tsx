import React from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import type { AppWorkspaceView } from './Sidebar';
import {
  LayoutDashboard,
  Grid3X3,
  FileSpreadsheet,
  Menu,
} from 'lucide-react';

interface MobileBottomNavProps {
  activeView: AppWorkspaceView;
  hasSelectedResident: boolean;
  onSelectView: (view: AppWorkspaceView) => void;
  onOpenUsthadReport: () => void;
  onOpenMore: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  hasSelectedResident,
  onSelectView,
  onOpenUsthadReport,
  onOpenMore,
}) => {
  const { currentUser } = useMadrasa();
  const isAdmin = currentUser.role === 'admin';

  const tabClass = (isActive: boolean) =>
    `flex-1 min-h-[56px] py-1.5 px-1 flex flex-col items-center justify-center gap-1 text-[11px] transition cursor-pointer ${
      isActive
        ? 'text-emerald-700 font-extrabold'
        : 'text-slate-600 hover:text-slate-900 font-semibold'
    }`;

  const isLedgerActive = activeView === 'ledger' && !hasSelectedResident;
  const isMatrixActive = activeView === 'matrix' && !hasSelectedResident;
  const isScrActive = activeView === 'staff_report' && !hasSelectedResident;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xs border-t border-slate-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] print:hidden"
    >
      <div className="flex items-stretch justify-around max-w-lg mx-auto">
        <button
          type="button"
          onClick={() => onSelectView('ledger')}
          className={tabClass(isLedgerActive)}
          aria-current={isLedgerActive ? 'page' : undefined}
        >
          <LayoutDashboard
            className={`w-5 h-5 ${isLedgerActive ? 'text-emerald-700' : 'text-slate-500'}`}
            aria-hidden="true"
          />
          <span>Ledger</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('matrix')}
          className={tabClass(isMatrixActive)}
          aria-current={isMatrixActive ? 'page' : undefined}
        >
          <Grid3X3
            className={`w-5 h-5 ${isMatrixActive ? 'text-emerald-700' : 'text-slate-500'}`}
            aria-hidden="true"
          />
          <span>12-Mo Matrix</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isAdmin) {
              onSelectView('staff_report');
            } else {
              onOpenUsthadReport();
            }
          }}
          className={tabClass(isScrActive)}
          aria-current={isScrActive ? 'page' : undefined}
        >
          <FileSpreadsheet
            className={`w-5 h-5 ${isScrActive ? 'text-emerald-700' : 'text-slate-500'}`}
            aria-hidden="true"
          />
          <span>{isAdmin ? 'SCR Report' : 'My Report'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenMore}
          className={tabClass(false)}
          aria-label="Open more options drawer"
        >
          <Menu className="w-5 h-5 text-slate-500" aria-hidden="true" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
};
