import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { ParkingSlot, ParkingTransaction, SlotStatus, VehicleType } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatCurrency, formatDateTime, formatDuration } from '../lib/format.ts';

interface EnrichedSlot extends ParkingSlot {
  activeTransaction: ParkingTransaction | null;
}

interface SlotsViewProps {
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onDataChanged: () => void;
  onQuickExit: (registrationNumber: string) => void;
  refreshTick: number;
}

const VEHICLE_TYPES: VehicleType[] = ['Car', 'Bike', 'SUV', 'Van'];

export function SlotsView({ onNotify, onDataChanged, onQuickExit, refreshTick }: SlotsViewProps) {
  const [slots, setSlots] = useState<EnrichedSlot[]>([]);
  const [summary, setSummary] = useState({ total: 0, available: 0, occupied: 0, reserved: 0 });
  const [typeFilter, setTypeFilter] = useState<'all' | VehicleType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SlotStatus>('all');
  const [loading, setLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<EnrichedSlot | null>(null);
  const [reserveName, setReserveName] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newSlot, setNewSlot] = useState({ slotNumber: '', zone: 'Zone A', floor: 'Level 1', vehicleType: 'Car' as VehicleType });

  const loadSlots = async () => {
    try {
      const params = new URLSearchParams({ type: typeFilter, status: statusFilter });
      const data = await apiRequest<{
        slots: EnrichedSlot[];
        summary: { total: number; available: number; occupied: number; reserved: number };
      }>(`/api/slots?${params.toString()}`);
      setSlots(data.slots);
      setSummary(data.summary);
    } catch (err) {
      onNotify('error', 'Failed to load parking slots', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSlots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeFilter, statusFilter, refreshTick]);

  const handleToggleReserve = async (slot: EnrichedSlot, targetStatus: 'available' | 'reserved') => {
    try {
      await apiRequest(`/api/slots/${slot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: targetStatus,
          reservedFor: targetStatus === 'reserved' ? reserveName || 'Reserved Bay' : undefined,
        }),
      });
      onNotify(
        'success',
        targetStatus === 'reserved' ? `Slot ${slot.slotNumber} reserved` : `Slot ${slot.slotNumber} released`,
        targetStatus === 'reserved' ? `Held for ${reserveName || 'Reserved Bay'}.` : 'Slot is now available for entry.'
      );
      setSelectedSlot(null);
      setReserveName('');
      await loadSlots();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Could not update slot', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ slot: ParkingSlot }>('/api/slots', {
        method: 'POST',
        body: JSON.stringify(newSlot),
      });
      onNotify('success', 'Slot added', `Created bay ${res.slot.slotNumber} in ${res.slot.zone}.`);
      setAddModalOpen(false);
      setNewSlot({ slotNumber: '', zone: 'Zone A', floor: 'Level 1', vehicleType: 'Car' });
      await loadSlots();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Could not create slot', err instanceof Error ? err.message : undefined);
    }
  };

  // Group slots by Zone
  const zones = Array.from(new Set(slots.map((s) => `${s.floor} · ${s.zone}`)));

  return (
    <div className="space-y-5">
      {/* Availability Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#667085]">Total Parking Slots</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#101828] tabular-nums">{summary.total}</p>
        </div>
        <div className="bg-white border border-[#BBF7D0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#15803D]">Available (Green)</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#15803D] tabular-nums">{summary.available}</p>
        </div>
        <div className="bg-white border border-[#FECACA] rounded-xl p-5">
          <p className="text-xs font-medium text-[#B91C1C]">Occupied (Red)</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums">{summary.occupied}</p>
        </div>
        <div className="bg-white border border-[#FDE68A] rounded-xl p-5">
          <p className="text-xs font-medium text-[#B45309]">Reserved (Yellow)</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#B45309] tabular-nums">{summary.reserved}</p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg">
            {(['all', 'available', 'occupied', 'reserved'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === s ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                {s === 'all' ? 'All Status' : s}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg">
            {(['all', ...VEHICLE_TYPES] as const).map((vt) => (
              <button
                key={vt}
                type="button"
                onClick={() => setTypeFilter(vt)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === vt ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                {vt === 'all' ? 'All Zones' : vt}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Slot</span>
        </button>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-5 text-xs text-[#475467] px-1">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#F0FDF4] border border-[#16A34A]" />
          <span>Available — Ready for assignment</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#FEF2F2] border border-[#DC2626]" />
          <span>Occupied — Vehicle currently parked</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#FFFBEB] border border-[#D97706]" />
          <span>Reserved — Held by administrator</span>
        </span>
      </div>

      {/* Zone Grids */}
      {loading ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-24 bg-[#F2F4F7] rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
      ) : slots.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-12 text-center">
          <p className="text-sm font-medium text-[#101828]">No parking slots match this filter</p>
          <p className="text-xs text-[#667085] mt-1">Switch filters above to view all bays in the facility.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {zones.map((zoneLabel) => {
            const zoneSlots = slots.filter((s) => `${s.floor} · ${s.zone}` === zoneLabel);
            const sampleType = zoneSlots[0]?.vehicleType;
            const zoneAvail = zoneSlots.filter((s) => s.status === 'available').length;
            return (
              <div key={zoneLabel} className="bg-white border border-[#E4E7EC] rounded-xl p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4 pb-3 border-b border-[#EAECF0]">
                  <h3 className="font-display text-sm font-semibold text-[#101828]">
                    {zoneLabel} <span className="text-[#667085] font-normal">· {sampleType} Bays</span>
                  </h3>
                  <span className="text-xs text-[#667085] tabular-nums">
                    {zoneAvail} of {zoneSlots.length} available
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-3">
                  {zoneSlots.map((slot) => {
                    const styles =
                      slot.status === 'available'
                        ? 'bg-[#F0FDF4] border-[#86EFAC] hover:border-[#16A34A] text-[#14532D]'
                        : slot.status === 'occupied'
                        ? 'bg-[#FEF2F2] border-[#FCA5A5] hover:border-[#DC2626] text-[#7F1D1D]'
                        : 'bg-[#FFFBEB] border-[#FCD34D] hover:border-[#D97706] text-[#78350F]';
                    const statusLabel =
                      slot.status === 'available' ? 'Available' : slot.status === 'occupied' ? 'Occupied' : 'Reserved';
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => {
                          setSelectedSlot(slot);
                          setReserveName(slot.reservedFor || '');
                        }}
                        className={`border rounded-lg p-3 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[96px] ${styles}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-sm font-bold tabular-nums">{slot.slotNumber}</span>
                          <span className="text-[10px] font-medium uppercase tracking-wide opacity-80">
                            {statusLabel}
                          </span>
                        </div>

                        {slot.status === 'occupied' && slot.activeTransaction ? (
                          <div className="mt-2 min-w-0">
                            <p className="font-mono text-xs font-semibold truncate">
                              {slot.activeTransaction.registrationNumber}
                            </p>
                            <p className="text-[11px] opacity-80 tabular-nums mt-0.5">
                              {formatDuration(slot.activeTransaction.durationMinutes)}
                            </p>
                          </div>
                        ) : slot.status === 'reserved' ? (
                          <p className="text-[11px] opacity-90 truncate mt-2">
                            {slot.reservedFor || 'Reserved bay'}
                          </p>
                        ) : (
                          <p className="text-[11px] opacity-80 mt-2">{slot.vehicleType} slot</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slot Detail / Action Modal */}
      {selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#101828]">
                  Slot <span className="font-mono">{selectedSlot.slotNumber}</span>
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  {selectedSlot.floor} · {selectedSlot.zone} · {selectedSlot.vehicleType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="p-1 text-[#667085] hover:text-[#101828] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedSlot.status === 'occupied' && selectedSlot.activeTransaction ? (
              <div className="space-y-4">
                <div className="border-t border-b border-[#EAECF0] py-4 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Status</span>
                    <span className="font-medium text-[#B91C1C]">Occupied</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Registration</span>
                    <span className="font-mono font-semibold text-[#101828]">
                      {selectedSlot.activeTransaction.registrationNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Owner</span>
                    <span className="text-[#101828]">{selectedSlot.activeTransaction.ownerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Entry Time</span>
                    <span className="tabular-nums text-[#101828]">
                      {formatDateTime(selectedSlot.activeTransaction.entryTime)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Elapsed</span>
                    <span className="font-mono tabular-nums text-[#101828]">
                      {formatDuration(selectedSlot.activeTransaction.durationMinutes)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Estimated Fee</span>
                    <span className="font-mono font-semibold tabular-nums text-[#101828]">
                      {formatCurrency(selectedSlot.activeTransaction.totalAmount)}
                    </span>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="h-9 px-4 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const plate = selectedSlot.activeTransaction!.registrationNumber;
                      setSelectedSlot(null);
                      onQuickExit(plate);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                  >
                    Process Exit
                  </button>
                </div>
              </div>
            ) : selectedSlot.status === 'reserved' ? (
              <div className="space-y-4">
                <p className="text-sm text-[#475467]">
                  This slot is currently reserved for <strong className="text-[#101828]">{selectedSlot.reservedFor || 'a permit holder'}</strong>. Releasing it makes the bay immediately available for incoming vehicles.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="h-9 px-4 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleReserve(selectedSlot, 'available')}
                    className="h-9 px-4 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                  >
                    Mark Available
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-[#475467]">
                  This bay is currently available. You can reserve it for a VIP guest, staff permit, or maintenance hold.
                </p>
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Reservation label</label>
                  <input
                    type="text"
                    value={reserveName}
                    onChange={(e) => setReserveName(e.target.value)}
                    placeholder="Executive Guest / Staff Permit"
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="h-9 px-4 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleReserve(selectedSlot, 'reserved')}
                    className="h-9 px-4 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Reserve Slot
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Slot Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-semibold text-[#101828]">Add Parking Slot</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 text-[#667085] hover:text-[#101828] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSlot} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#344054] mb-1.5">Slot Number</label>
                <input
                  type="text"
                  required
                  value={newSlot.slotNumber}
                  onChange={(e) => setNewSlot({ ...newSlot, slotNumber: e.target.value.toUpperCase() })}
                  placeholder="A-21"
                  className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 font-mono text-sm uppercase"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Floor</label>
                  <input
                    type="text"
                    required
                    value={newSlot.floor}
                    onChange={(e) => setNewSlot({ ...newSlot, floor: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Zone</label>
                  <input
                    type="text"
                    required
                    value={newSlot.zone}
                    onChange={(e) => setNewSlot({ ...newSlot, zone: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#344054] mb-1.5">Vehicle Type</label>
                <select
                  value={newSlot.vehicleType}
                  onChange={(e) => setNewSlot({ ...newSlot, vehicleType: e.target.value as VehicleType })}
                  className="w-full h-10 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm"
                >
                  {VEHICLE_TYPES.map((vt) => (
                    <option key={vt} value={vt}>
                      {vt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-[#EAECF0]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                >
                  Create Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
