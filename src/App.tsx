import React, { Suspense } from 'react';
import { MadrasaProvider, useMadrasa } from './context/MadrasaContext';
import { LoginPage } from './components/LoginPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Loader2 } from 'lucide-react';

// Lazy-load the full authenticated dashboard so initial login loads rapidly on mobile
const AuthenticatedApp = React.lazy(() => import('./components/AuthenticatedApp'));

const MadrasaAppContent: React.FC = () => {
  const { isAuthenticated, authLoading, hasSessionHint, institutionProfile } = useMadrasa();

  // Only show the blocking splash when restoring a known signed-in session;
  // new/signed-out visitors see LoginPage immediately on Frame 1 for fast LCP.
  if (authLoading && hasSessionHint) {
    return (
      <main className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex flex-col items-center justify-center text-white p-6 gap-3">
        <div className="w-20 h-20 rounded-full bg-slate-900/90 border-2 border-emerald-400/50 flex items-center justify-center shadow-xl overflow-hidden p-0.5">
          <img
            src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
            alt={institutionProfile.institutionName}
            width={80}
            height={80}
            fetchPriority="high"
            decoding="async"
            className="w-full h-full rounded-full object-cover"
          />
        </div>
        <h1 className="font-serif font-bold text-base tracking-wide uppercase text-center">
          {institutionProfile.institutionName}
        </h1>
        {(institutionProfile.address || institutionProfile.place) && (
          <p className="text-xs text-slate-300 text-center">
            {institutionProfile.address || institutionProfile.place}
          </p>
        )}
        <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium mt-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>Loading...</span>
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <ErrorBoundary variant="page">
      <Suspense
        fallback={
          <main className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex flex-col items-center justify-center text-white p-6 gap-3">
            <div className="inline-flex items-center gap-2 text-sm text-emerald-300 font-semibold">
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span>Opening Register...</span>
            </div>
          </main>
        }
      >
        <AuthenticatedApp />
      </Suspense>
    </ErrorBoundary>
  );
};

export default function App() {
  return (
    <MadrasaProvider>
      <MadrasaAppContent />
    </MadrasaProvider>
  );
}
