import { useCallback, useEffect, useState } from 'react';
import { Menu, Play, Square } from 'lucide-react';
import type {
  AuthStatusResponse,
  DashboardStats,
  DataScope,
  SafeAdministrator,
  SimulationStatus,
} from '../shared/types.ts';
import { apiRequest, setAuthToken, setOnUnauthorized } from './lib/api.ts';
import { LoginView } from './components/LoginView.tsx';
import { Sidebar, type NavTab } from './components/Sidebar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { VehiclesView } from './components/VehiclesView.tsx';
import { SlotsView } from './components/SlotsView.tsx';
import { EntryView } from './components/EntryView.tsx';
import { AllocationView } from './components/AllocationView.tsx';
import { FeesView } from './components/FeesView.tsx';
import { ExitView } from './components/ExitView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { ToastContainer, type ToastItem } from './components/Toast.tsx';

const TAB_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Facility overview, slot availability, and revenue metrics' },
  vehicles: { title: 'Vehicle Registry', subtitle: 'Register, search, update, and inspect vehicle parking history' },
  slots: { title: 'Parking Slots', subtitle: 'Live green, red, and yellow availability map across all zones' },
  entry: { title: 'Vehicle Entry', subtitle: 'Verify registration and allocate parking slots on arrival' },
  allocation: { title: 'Slot Allocation', subtitle: 'Zone utilization and manual bay reassignment' },
  fees: { title: 'Duration & Fees', subtitle: 'Live running timers, configurable hourly rates, and payment ledger' },
  exit: { title: 'Vehicle Exit', subtitle: 'Checkout calculation, payment recording, and automatic slot release' },
  reports: { title: 'Revenue Reports', subtitle: 'Daily, weekly, and monthly summaries with PDF and Excel exports' },
};

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [admin, setAdmin] = useState<SafeAdministrator | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [scope, setScope] = useState<DataScope>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exitInitialPlate, setExitInitialPlate] = useState('');

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [simulation, setSimulation] = useState<SimulationStatus>({
    running: false,
    intervalMs: 3500,
    eventsGenerated: 0,
    lastEventAt: null,
    recentEvents: [],
  });
  const [refreshTick, setRefreshTick] = useState(0);
  const [simBusy, setSimBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  // Check initial auth status
  useEffect(() => {
    setOnUnauthorized(() => {
      setAdmin(null);
      notify('info', 'Session ended', 'Please sign in again to continue.');
    });

    const checkStatus = async () => {
      try {
        const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
        setAuthStatus(status);
      } catch (err) {
        setBootError(err instanceof Error ? err.message : 'Unable to reach ParkLedger server.');
      }
    };
    checkStatus();
  }, [notify]);

  const loadDashboard = useCallback(async () => {
    if (!admin) return;
    try {
      const data = await apiRequest<{
        stats: DashboardStats;
        simulation: SimulationStatus;
      }>(`/api/dashboard?scope=${scope}`);
      setStats(data.stats);
      setSimulation(data.simulation);
    } catch (err) {
      console.error('Dashboard fetch failed:', err);
    }
  }, [admin, scope]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshTick]);

  // Poll cleanly while live simulation is active
  useEffect(() => {
    if (!admin || !simulation.running) return;
    const id = setInterval(() => {
      setRefreshTick((t) => t + 1);
    }, 3000);
    return () => clearInterval(id);
  }, [admin, simulation.running]);

  const handleToggleSimulation = async () => {
    setSimBusy(true);
    try {
      const endpoint = simulation.running ? '/api/simulation/stop' : '/api/simulation/start';
      const nextStatus = await apiRequest<SimulationStatus>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ intervalMs: 3500 }),
      });
      setSimulation(nextStatus);
      setRefreshTick((t) => t + 1);
      notify(
        'info',
        nextStatus.running ? 'Live simulation started' : 'Live simulation stopped',
        nextStatus.running
          ? 'Random demo entries and exits will update availability automatically.'
          : 'Automatic demo traffic is now paused.'
      );
    } catch (err) {
      notify('error', 'Simulation action failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSimBusy(false);
    }
  };

  const handleStepSimulation = async () => {
    setSimBusy(true);
    try {
      const res = await apiRequest<{ event: { message: string } | null; status: SimulationStatus }>(
        '/api/simulation/step',
        { method: 'POST' }
      );
      setSimulation(res.status);
      setRefreshTick((t) => t + 1);
      if (res.event) {
        notify('info', 'Simulation event', res.event.message);
      }
    } catch (err) {
      notify('error', 'Simulation step failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSimBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setSimBusy(true);
    try {
      const res = await apiRequest<{ seededVehicles: number; seededTransactions: number }>('/api/demo/seed', {
        method: 'POST',
        body: JSON.stringify({ count: 42 }),
      });
      setRefreshTick((t) => t + 1);
      notify(
        'success',
        'Demo data regenerated',
        `Created ${res.seededVehicles} sample vehicles and ${res.seededTransactions} transactions. Real records were kept untouched.`
      );
    } catch (err) {
      notify('error', 'Could not reset demo data', err instanceof Error ? err.message : undefined);
    } finally {
      setSimBusy(false);
    }
  };

  const handleQuickExit = (plate: string) => {
    setExitInitialPlate(plate);
    setActiveTab('exit');
  };

  const handleLogout = async () => {
    if (simulation.running) {
      try {
        await apiRequest('/api/simulation/stop', { method: 'POST' });
      } catch {
        // ignore on sign out
      }
    }
    setAuthToken(null);
    setAdmin(null);
    setStats(null);
    // Refresh auth status in case first admin was just created
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      // ignore
    }
  };

  if (bootError) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 max-w-md w-full text-center">
          <h1 className="font-display text-lg font-semibold text-[#101828]">Unable to connect</h1>
          <p className="text-sm text-[#475467] mt-2">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center">
        <p className="text-sm text-[#667085]">Loading ParkLedger...</p>
      </div>
    );
  }

  if (!admin) {
    return (
      <>
        <LoginView
          authStatus={authStatus}
          onAuthenticated={(signedInAdmin) => {
            setAdmin(signedInAdmin);
            setAuthStatus((prev) => (prev ? { ...prev, needsSetup: false, adminCount: Math.max(1, prev.adminCount) } : prev));
            notify('success', `Welcome, ${signedInAdmin.fullName}`, 'Parking facility dashboard is ready.');
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const headerInfo = TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        admin={admin}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        <header className="h-16 bg-white border-b border-[#E4E7EC] sticky top-0 z-30 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#475467] hover:text-[#101828] rounded-lg cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#101828] truncate leading-tight">
                {headerInfo.title}
              </h1>
              <p className="hidden sm:block text-xs text-[#667085] truncate">
                {headerInfo.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Data Scope Toggle (Real / Demo / All) */}
            <div className="hidden md:inline-flex items-center gap-0.5 p-1 bg-[#F2F4F7] rounded-lg" role="group" aria-label="Data scope filter">
              {([
                { id: 'all', label: 'All' },
                { id: 'real', label: 'Real' },
                { id: 'demo', label: 'Demo' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    scope === opt.id ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467] hover:text-[#101828]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={simBusy}
              onClick={handleToggleSimulation}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                simulation.running
                  ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
              }`}
            >
              {simulation.running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{simulation.running ? 'Stop Simulation' : 'Start Simulation'}</span>
              <span className="sm:hidden">{simulation.running ? 'Stop' : 'Simulate'}</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            stats ? (
              <DashboardView
                stats={stats}
                simulation={simulation}
                onNavigate={setActiveTab}
                onToggleSimulation={handleToggleSimulation}
                onStepSimulation={handleStepSimulation}
                onResetDemo={handleResetDemo}
                simBusy={simBusy}
              />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-28 bg-white border border-[#E4E7EC] rounded-xl animate-pulse" />
                  ))}
                </div>
                <div className="h-80 bg-white border border-[#E4E7EC] rounded-xl animate-pulse" />
              </div>
            )
          )}

          {activeTab === 'vehicles' && (
            <VehiclesView
              scope={scope}
              onNotify={notify}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
            />
          )}

          {activeTab === 'slots' && (
            <SlotsView
              onNotify={notify}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onQuickExit={handleQuickExit}
              refreshTick={refreshTick}
            />
          )}

          {activeTab === 'entry' && (
            <EntryView
              scope={scope}
              onNotify={notify}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onQuickExit={handleQuickExit}
              refreshTick={refreshTick}
            />
          )}

          {activeTab === 'allocation' && (
            <AllocationView
              scope={scope}
              onNotify={notify}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              refreshTick={refreshTick}
            />
          )}

          {activeTab === 'fees' && (
            <FeesView
              scope={scope}
              onNotify={notify}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              refreshTick={refreshTick}
            />
          )}

          {activeTab === 'exit' && (
            <ExitView
              scope={scope}
              initialPlate={exitInitialPlate}
              onClearInitialPlate={() => setExitInitialPlate('')}
              onNotify={notify}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              refreshTick={refreshTick}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              scope={scope}
              onNotify={notify}
              refreshTick={refreshTick}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
