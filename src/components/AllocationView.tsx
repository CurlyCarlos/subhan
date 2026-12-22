import { useEffect, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import type { DataScope, ParkingSlot, ParkingTransaction, VehicleType } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatDateTime, formatDuration } from '../lib/format.ts';

interface AllocationViewProps {
  scope: DataScope;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onDataChanged: () => void;
  refreshTick: number;
}

export function AllocationView({ scope, onNotify, onDataChanged, refreshTick }: AllocationViewProps) {
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [activeTxs, setActiveTxs] = useState<ParkingTransaction[]>([]);
  const [targetSlots, setTargetSlots] = useState<Record<string, string>>({});
  const [busyTxId, setBusyTxId] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [sRes, tRes] = await Promise.all([
        apiRequest<{ slots: ParkingSlot[] }>('/api/slots'),
        apiRequest<{ transactions: ParkingTransaction[] }>(`/api/transactions?status=active&scope=${scope}`),
      ]);
      setSlots(sRes.slots);
      setActiveTxs(tRes.transactions);
    } catch (err) {
      onNotify('error', 'Failed to load allocations', err instanceof Error ? err.message : undefined);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, refreshTick]);

  const availableSlots = slots.filter((s) => s.status === 'available');
  const zoneTypes: VehicleType[] = ['Car', 'Bike', 'SUV', 'Van'];

  const handleReassign = async (tx: ParkingTransaction) => {
    const newSlotId = targetSlots[tx.id];
    if (!newSlotId) {
      onNotify('info', 'Select a target slot', 'Choose an available bay before reassigning.');
      return;
    }
    setBusyTxId(tx.id);
    try {
      const res = await apiRequest<{ slot: ParkingSlot }>('/api/allocations/reassign', {
        method: 'POST',
        body: JSON.stringify({ transactionId: tx.id, newSlotId }),
      });
      onNotify(
        'success',
        `Slot reassigned · ${tx.registrationNumber}`,
        `Moved from ${tx.slotNumber} to ${res.slot.slotNumber}.`
      );
      setTargetSlots((prev) => {
        const next = { ...prev };
        delete next[tx.id];
        return next;
      });
      await loadAll();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Reassignment failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyTxId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Zone Capacity Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {zoneTypes.map((vt) => {
          const zSlots = slots.filter((s) => s.vehicleType === vt);
          const occ = zSlots.filter((s) => s.status === 'occupied').length;
          const resv = zSlots.filter((s) => s.status === 'reserved').length;
          const avail = zSlots.filter((s) => s.status === 'available').length;
          const pct = zSlots.length > 0 ? Math.round((occ / zSlots.length) * 100) : 0;
          return (
            <div key={vt} className="bg-white border border-[#E4E7EC] rounded-xl p-5">
              <div className="flex items-baseline justify-between">
                <h3 className="font-display text-sm font-semibold text-[#101828]">{vt} Zone</h3>
                <span className="font-mono text-xs text-[#667085] tabular-nums">{pct}% full</span>
              </div>
              <div className="mt-3 h-2 w-full bg-[#F2F4F7] rounded-full overflow-hidden flex">
                <div className="bg-[#DC2626] h-full transition-all" style={{ width: `${zSlots.length ? (occ / zSlots.length) * 100 : 0}%` }} />
                <div className="bg-[#D97706] h-full transition-all" style={{ width: `${zSlots.length ? (resv / zSlots.length) * 100 : 0}%` }} />
              </div>
              <p className="mt-2.5 text-xs text-[#667085] tabular-nums">
                {avail} available · {occ} occupied · {resv} reserved
              </p>
            </div>
          );
        })}
      </div>

      {/* Reassignment Table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAECF0]">
          <h2 className="font-display text-base font-semibold text-[#101828]">Active Slot Assignments</h2>
          <p className="text-xs text-[#667085] mt-0.5">
            Move parked vehicles between available bays without losing their entry timestamp or ticket.
          </p>
        </div>

        {activeTxs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">No active vehicle assignments to manage.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F9FAFB] border-b border-[#EAECF0] text-xs font-medium text-[#667085]">
                  <th className="py-3 px-5">Ticket</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Current Slot</th>
                  <th className="py-3 px-4">Entry &amp; Duration</th>
                  <th className="py-3 px-5 text-right">Reassign To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-sm">
                {activeTxs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-5 font-mono text-xs text-[#475467] tabular-nums whitespace-nowrap">
                      {tx.ticketCode}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono font-semibold text-[#101828]">{tx.registrationNumber}</p>
                      <p className="text-xs text-[#667085]">{tx.vehicleType} · {tx.ownerName}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-sm font-semibold text-[#B91C1C] whitespace-nowrap">
                      {tx.slotNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475467] tabular-nums whitespace-nowrap">
                      {formatDateTime(tx.entryTime)} · {formatDuration(tx.durationMinutes)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <select
                          value={targetSlots[tx.id] || ''}
                          onChange={(e) => setTargetSlots((prev) => ({ ...prev, [tx.id]: e.target.value }))}
                          className="h-8 rounded-lg border border-[#D0D5DD] bg-white px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                        >
                          <option value="">Choose slot...</option>
                          {availableSlots.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.slotNumber} ({s.vehicleType})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busyTxId === tx.id || !targetSlots[tx.id]}
                          onClick={() => handleReassign(tx)}
                          className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Move</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
