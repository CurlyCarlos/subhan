import React, { useEffect, useState } from 'react';
import { LogIn, Search } from 'lucide-react';
import type { DataScope, ParkingSlot, ParkingTransaction, Vehicle } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatDateTime, formatLiveElapsed } from '../lib/format.ts';

interface EntryViewProps {
  scope: DataScope;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onDataChanged: () => void;
  onQuickExit: (plate: string) => void;
  refreshTick: number;
}

export function EntryView({ scope, onNotify, onDataChanged, onQuickExit, refreshTick }: EntryViewProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [availableSlots, setAvailableSlots] = useState<ParkingSlot[]>([]);
  const [activeTransactions, setActiveTransactions] = useState<ParkingTransaction[]>([]);
  const [plateInput, setPlateInput] = useState('');
  const [manualSlotId, setManualSlotId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [activeSearch, setActiveSearch] = useState('');

  const loadData = async () => {
    try {
      const [vRes, sRes, tRes] = await Promise.all([
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles?scope=all'),
        apiRequest<{ slots: ParkingSlot[] }>('/api/slots?status=available'),
        apiRequest<{ transactions: ParkingTransaction[] }>(`/api/transactions?status=active&scope=${scope}`),
      ]);
      setVehicles(vRes.vehicles);
      setAvailableSlots(sRes.slots);
      setActiveTransactions(tRes.transactions);
    } catch (err) {
      onNotify('error', 'Failed to load entry data', err instanceof Error ? err.message : undefined);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, refreshTick]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const normalizedInput = plateInput.trim().toUpperCase();
  const matchedVehicle = vehicles.find((v) => v.registrationNumber === normalizedInput);
  const activeForMatched = matchedVehicle
    ? activeTransactions.find((t) => t.vehicleId === matchedVehicle.id)
    : undefined;

  const matchingSuggestions =
    normalizedInput.length >= 1 && !matchedVehicle
      ? vehicles
          .filter(
            (v) =>
              v.registrationNumber.includes(normalizedInput) ||
              v.ownerName.toUpperCase().includes(normalizedInput)
          )
          .slice(0, 6)
      : [];

  const handleEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedInput) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ transaction: ParkingTransaction; slot: ParkingSlot }>('/api/entries', {
        method: 'POST',
        body: JSON.stringify({
          registrationNumber: normalizedInput,
          slotId: manualSlotId || undefined,
          notes,
        }),
      });
      onNotify(
        'success',
        `Entry recorded · ${res.transaction.registrationNumber}`,
        `Allocated slot ${res.slot.slotNumber} (${res.transaction.ticketCode}).`
      );
      setPlateInput('');
      setManualSlotId('');
      setNotes('');
      await loadData();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Entry rejected', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const recommendedSlots = matchedVehicle
    ? availableSlots.filter((s) => s.vehicleType === matchedVehicle.vehicleType)
    : availableSlots;

  const filteredActive = activeTransactions.filter((t) => {
    const q = activeSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.registrationNumber.toLowerCase().includes(q) ||
      t.ownerName.toLowerCase().includes(q) ||
      t.slotNumber.toLowerCase().includes(q)
    );
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Entry Gate Form */}
      <div className="xl:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6">
        <div className="mb-5">
          <h2 className="font-display text-base font-semibold text-[#101828]">Record Vehicle Entry</h2>
          <p className="text-xs text-[#667085] mt-0.5">
            Verify vehicle registration and allocate an available slot automatically or manually.
          </p>
        </div>

        <form onSubmit={handleEntry} className="space-y-4">
          <div className="relative">
            <label htmlFor="entry-plate" className="block text-xs font-medium text-[#344054] mb-1.5">
              Vehicle Registration Number
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="entry-plate"
                type="text"
                required
                value={plateInput}
                onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                placeholder="Search plate e.g. LEA-4821"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D0D5DD] font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                autoComplete="off"
              />
            </div>

            {matchingSuggestions.length > 0 && (
              <div className="absolute z-20 mt-1 w-full bg-white border border-[#E4E7EC] rounded-lg shadow-lg max-h-52 overflow-y-auto divide-y divide-[#F2F4F7]">
                {matchingSuggestions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setPlateInput(v.registrationNumber)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F9FAFB] flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span>
                      <span className="font-mono font-semibold text-[#101828]">{v.registrationNumber}</span>
                      <span className="text-[#667085] ml-2">{v.ownerName}</span>
                    </span>
                    <span className="text-[#667085]">{v.vehicleType}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Verification Summary */}
          {matchedVehicle && (
            <div className="py-3.5 border-y border-[#EAECF0] text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#667085]">Verification</span>
                <span className="font-semibold text-[#15803D]">Registered ({matchedVehicle.vehicleCode})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Owner</span>
                <span className="text-[#101828] font-medium">{matchedVehicle.ownerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Vehicle</span>
                <span className="text-[#101828]">{matchedVehicle.vehicleType} · {matchedVehicle.model}</span>
              </div>
              {activeForMatched && (
                <p className="pt-1 text-[#B91C1C] font-medium">
                  Already parked inside slot {activeForMatched.slotNumber}. Exit first before re-entry.
                </p>
              )}
            </div>
          )}

          {normalizedInput.length >= 4 && !matchedVehicle && matchingSuggestions.length === 0 && (
            <p className="text-xs text-[#B91C1C]">
              No registered vehicle found matching &ldquo;{normalizedInput}&rdquo;. Register it in Vehicle Registry first.
            </p>
          )}

          <div>
            <label htmlFor="entry-slot" className="block text-xs font-medium text-[#344054] mb-1.5">
              Slot Allocation ({availableSlots.length} available)
            </label>
            <select
              id="entry-slot"
              value={manualSlotId}
              onChange={(e) => setManualSlotId(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              <option value="">Auto-assign best available slot</option>
              {recommendedSlots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.slotNumber} — {slot.zone} ({slot.vehicleType})
                </option>
              ))}
              {matchedVehicle && availableSlots.length > recommendedSlots.length && (
                <optgroup label="Other available bays">
                  {availableSlots
                    .filter((s) => s.vehicleType !== matchedVehicle.vehicleType)
                    .map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {slot.slotNumber} — {slot.zone} ({slot.vehicleType})
                      </option>
                    ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label htmlFor="entry-notes" className="block text-xs font-medium text-[#344054] mb-1.5">
              Gate Notes (optional)
            </label>
            <input
              id="entry-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="North gate, visitor pass, etc."
              className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || Boolean(activeForMatched) || availableSlots.length === 0}
            className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{submitting ? 'Recording Entry...' : 'Confirm Entry & Allocate Slot'}</span>
          </button>
        </form>
      </div>

      {/* Currently Parked Table */}
      <div className="xl:col-span-7 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#EAECF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#101828]">Currently Parked Vehicles</h2>
            <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
              {filteredActive.length} active sessions inside the facility
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={activeSearch}
              onChange={(e) => setActiveSearch(e.target.value)}
              placeholder="Filter plate or slot..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D0D5DD] text-xs focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {filteredActive.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">No vehicles currently parked in this scope.</div>
        ) : (
          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#EAECF0] text-xs font-medium text-[#667085]">
                <tr>
                  <th className="py-2.5 px-4">Plate &amp; Type</th>
                  <th className="py-2.5 px-4">Slot</th>
                  <th className="py-2.5 px-4">Entry Time</th>
                  <th className="py-2.5 px-4">Elapsed</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-sm">
                {filteredActive.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono text-sm font-semibold text-[#101828]">{tx.registrationNumber}</p>
                      <p className="text-xs text-[#667085]">{tx.vehicleType} · {tx.ownerName}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
                      {tx.slotNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475467] tabular-nums whitespace-nowrap">
                      {formatDateTime(tx.entryTime)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-[#101828] tabular-nums whitespace-nowrap">
                      {formatLiveElapsed(tx.entryTime, nowMs)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onQuickExit(tx.registrationNumber)}
                        className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
                      >
                        Exit
                      </button>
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
