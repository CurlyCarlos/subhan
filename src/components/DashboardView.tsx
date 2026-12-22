import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, LogIn, LogOut, Play, Square, RotateCcw } from 'lucide-react';
import type { DashboardStats, SimulationStatus } from '../../shared/types.ts';
import { formatCurrency, formatTimeOnly } from '../lib/format.ts';
import type { NavTab } from './Sidebar.tsx';

interface DashboardViewProps {
  stats: DashboardStats;
  simulation: SimulationStatus;
  onNavigate: (tab: NavTab) => void;
  onToggleSimulation: () => void;
  onStepSimulation: () => void;
  onResetDemo: () => void;
  simBusy: boolean;
}

const OCCUPANCY_COLORS: Record<string, string> = {
  available: '#16A34A',
  occupied: '#DC2626',
  reserved: '#D97706',
};

export function DashboardView({
  stats,
  simulation,
  onNavigate,
  onToggleSimulation,
  onStepSimulation,
  onResetDemo,
  simBusy,
}: DashboardViewProps) {
  return (
    <div className="space-y-6">
      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#667085]">Today's Total Revenue</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatCurrency(stats.todaysRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085] tabular-nums">
            All time: {formatCurrency(stats.totalRevenueAllTime)}
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#667085]">Vehicles Currently Inside</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {stats.vehiclesCurrentlyInside}
          </p>
          <p className="mt-1.5 text-xs text-[#667085] tabular-nums">
            {stats.occupancyRate}% of {stats.totalParkingSlots} slots occupied
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#667085]">Entries / Exits Today</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {stats.totalEntriesToday} <span className="text-[#98A2B3] font-normal">/</span> {stats.totalExitsToday}
          </p>
          <p className="mt-1.5 text-xs text-[#667085] tabular-nums">
            {stats.totalEntriesToday} entered · {stats.totalExitsToday} exited
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#667085]">Total Registered Vehicles</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {stats.totalRegisteredVehicles}
          </p>
          <p className="mt-1.5 text-xs text-[#667085] tabular-nums">
            {stats.realVehicleCount} real · {stats.demoVehicleCount} demo
          </p>
        </div>
      </div>

      {/* Secondary Facility Breakdown Strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-y-4 gap-x-6 divide-y sm:divide-y-0 divide-[#E4E7EC]">
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#667085]">Total Slots</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#101828] tabular-nums">{stats.totalParkingSlots}</p>
        </div>
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#15803D] font-medium">Available</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#15803D] tabular-nums">{stats.availableParkingSlots}</p>
        </div>
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#B91C1C] font-medium">Occupied</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#B91C1C] tabular-nums">{stats.occupiedParkingSlots}</p>
        </div>
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#B45309] font-medium">Reserved</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#B45309] tabular-nums">{stats.reservedParkingSlots}</p>
        </div>
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#667085]">Total Cars</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#101828] tabular-nums">{stats.totalCars}</p>
        </div>
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#667085]">Total Bikes</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#101828] tabular-nums">{stats.totalBikes}</p>
        </div>
        <div className="pt-2 sm:pt-0">
          <p className="text-xs text-[#667085]">SUVs &amp; Vans</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#101828] tabular-nums">
            {stats.totalSuvs + stats.totalVans}
          </p>
        </div>
      </div>

      {/* Charts Grid Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#101828]">Daily Parking Revenue</h2>
              <p className="text-xs text-[#667085] mt-0.5">Collected fees over the last 14 days (Rs.)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer whitespace-nowrap"
            >
              <span>Open full reports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.dailyRevenueSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E4E7EC',
                    boxShadow: '0 4px 14px rgba(16,24,40,0.06)',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown) => [formatCurrency(Number(value)), 'Revenue']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#revGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#101828]">Slot Occupancy</h2>
              <p className="text-xs text-[#667085] mt-0.5">Live breakdown across {stats.totalParkingSlots} bays</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('slots')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer whitespace-nowrap"
            >
              View grid
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.slotOccupancySeries}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  {stats.slotOccupancySeries.map((entry) => (
                    <Cell key={entry.status} fill={OCCUPANCY_COLORS[entry.status]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E4E7EC',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => [`${value} slots`, String(name)]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 pt-3 border-t border-[#EAECF0] text-center tabular-nums">
            {stats.slotOccupancySeries.map((item) => (
              <div key={item.status}>
                <p className="text-xs text-[#667085] flex items-center justify-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-sm inline-block shrink-0"
                    style={{ backgroundColor: OCCUPANCY_COLORS[item.status] }}
                  />
                  <span>{item.name}</span>
                </p>
                <p className="font-mono text-sm font-semibold text-[#101828] mt-0.5">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Grid Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-5">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-[#101828]">Vehicle Entry &amp; Exit Activity</h2>
            <p className="text-xs text-[#667085] mt-0.5">Today's traffic grouped in 2-hour windows</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.entryExitHourlySeries} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E4E7EC',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="entries" name="Entries" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="exits" name="Exits" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-5">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-[#101828]">Vehicle Category Distribution</h2>
            <p className="text-xs text-[#667085] mt-0.5">Registered fleet vs. currently parked by type</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.vehicleCategorySeries} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475467' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E4E7EC',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="registered" name="Registered" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="parked" name="Currently Parked" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Simulation & Quick Operations Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#101828]">Live Traffic Simulation</h2>
              <p className="text-xs text-[#667085] mt-0.5">
                {simulation.running ? 'Running automatically on demo vehicles only' : 'Paused · Start to generate random entries & exits'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={simBusy}
                onClick={onToggleSimulation}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                  simulation.running
                    ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                    : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                }`}
              >
                {simulation.running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{simulation.running ? 'Stop Simulation' : 'Start Simulation'}</span>
              </button>
              <button
                type="button"
                disabled={simBusy}
                onClick={onStepSimulation}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#344054] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <span>Step Once</span>
              </button>
              <button
                type="button"
                disabled={simBusy}
                onClick={onResetDemo}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#344054] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                title="Regenerate 42 fresh demo records (real records are preserved)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset Demo</span>
              </button>
            </div>
          </div>

          {simulation.recentEvents.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[#E4E7EC] rounded-lg">
              <p className="text-sm text-[#475467]">No simulation events yet</p>
              <p className="text-xs text-[#667085] mt-1">Click Start Simulation or Step Once to observe live entries and exits.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#EAECF0] max-h-56 overflow-y-auto">
              {simulation.recentEvents.slice(0, 8).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ev.type === 'entry' ? (
                      <LogIn className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    )}
                    <span className="text-[#101828] truncate">{ev.message}</span>
                  </div>
                  <span className="font-mono text-[#667085] shrink-0 tabular-nums">
                    {formatTimeOnly(ev.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#101828]">Quick Desk Actions</h2>
            <p className="text-xs text-[#667085] mt-0.5">Jump directly into daily gate workflows</p>
            <div className="mt-4 divide-y divide-[#EAECF0]">
              {[
                { label: 'Register a new vehicle', meta: 'Add owner & plate record', tab: 'vehicles' as NavTab },
                { label: 'Record vehicle entry', meta: 'Verify plate & assign slot', tab: 'entry' as NavTab },
                { label: 'Process vehicle exit', meta: 'Calculate fee & collect payment', tab: 'exit' as NavTab },
                { label: 'Update hourly parking rates', meta: 'Cars, Bikes, SUVs & Vans', tab: 'fees' as NavTab },
                { label: 'Download revenue report', meta: 'PDF or Excel export', tab: 'reports' as NavTab },
              ].map((action) => (
                <button
                  key={action.tab}
                  type="button"
                  onClick={() => onNavigate(action.tab)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] px-2 -mx-2 rounded-lg transition-colors cursor-pointer group"
                >
                  <div>
                    <p className="text-sm font-medium text-[#101828] group-hover:text-[#1D4ED8] transition-colors">
                      {action.label}
                    </p>
                    <p className="text-xs text-[#667085]">{action.meta}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#98A2B3] group-hover:text-[#1D4ED8] shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
