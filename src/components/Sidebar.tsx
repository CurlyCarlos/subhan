import {
  BarChart3,
  Car,
  Clock,
  GitBranch,
  LayoutDashboard,
  LogIn,
  LogOut,
  ParkingSquare,
  Power,
  X,
} from 'lucide-react';
import type { SafeAdministrator } from '../../shared/types.ts';
import { useState } from 'react';

export type NavTab =
  | 'dashboard'
  | 'vehicles'
  | 'slots'
  | 'entry'
  | 'allocation'
  | 'fees'
  | 'exit'
  | 'reports';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  admin: SafeAdministrator;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    heading: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    heading: 'Operations',
    items: [
      { id: 'vehicles', label: 'Vehicle Registry', icon: Car },
      { id: 'slots', label: 'Parking Slots', icon: ParkingSquare },
      { id: 'entry', label: 'Vehicle Entry', icon: LogIn },
      { id: 'allocation', label: 'Slot Allocation', icon: GitBranch },
      { id: 'fees', label: 'Duration & Fees', icon: Clock },
      { id: 'exit', label: 'Vehicle Exit', icon: LogOut },
    ],
  },
  {
    heading: 'Analytics',
    items: [{ id: 'reports', label: 'Revenue Reports', icon: BarChart3 }],
  },
];

const AVATAR_IMAGE = '/src/assets/images/admin_avatar_1797980670057.jpg';

export function Sidebar({ activeTab, onSelect, admin, onLogout, mobileOpen, onCloseMobile }: SidebarProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const initials = admin.fullName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const content = (
    <aside className="flex flex-col h-full bg-white border-r border-[#E4E7EC] w-[248px] shrink-0">
      <div className="h-16 px-6 flex items-center justify-between border-b border-[#E4E7EC]">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="font-display text-lg font-bold tracking-tight text-[#101828] whitespace-nowrap cursor-pointer"
        >
          ParkLedger
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#667085] hover:text-[#101828] rounded-lg cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <p className="px-3 mb-2 text-xs font-medium text-[#667085]">
              {group.heading}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1D4ED8]' : 'text-[#667085]'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-[#E4E7EC]">
        <div className="flex items-center gap-3 mb-3">
          {!avatarFailed ? (
            <img
              src={AVATAR_IMAGE}
              alt={admin.fullName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-full object-cover border border-[#E4E7EC] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center text-xs font-semibold shrink-0">
              {initials || 'AD'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#101828] truncate">{admin.fullName}</p>
            <p className="text-xs text-[#667085] truncate">{admin.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#344054] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Power className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-screen sticky top-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
