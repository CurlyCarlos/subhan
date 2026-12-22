import React, { useEffect, useState } from 'react';
import { History, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { DataScope, ParkingTransaction, Vehicle, VehicleType } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatCurrency, formatDateTime, formatDuration } from '../lib/format.ts';

interface VehiclesViewProps {
  scope: DataScope;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onDataChanged: () => void;
}

const VEHICLE_TYPES: VehicleType[] = ['Car', 'Bike', 'SUV', 'Van'];

interface VehicleFormState {
  registrationNumber: string;
  ownerName: string;
  contactNumber: string;
  vehicleType: VehicleType;
  model: string;
  color: string;
}

const EMPTY_FORM: VehicleFormState = {
  registrationNumber: '',
  ownerName: '',
  contactNumber: '',
  vehicleType: 'Car',
  model: '',
  color: 'White',
};

export function VehiclesView({ scope, onNotify, onDataChanged }: VehiclesViewProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | VehicleType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [historyData, setHistoryData] = useState<{ vehicle: Vehicle; transactions: ParkingTransaction[] } | null>(null);

  const loadVehicles = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ scope, type: typeFilter, search });
      const data = await apiRequest<{ vehicles: Vehicle[] }>(`/api/vehicles?${params.toString()}`);
      setVehicles(data.vehicles);
    } catch (err) {
      onNotify('error', 'Failed to load vehicles', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVehicles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, typeFilter, search]);

  const openCreateModal = () => {
    setEditingVehicle(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setForm({
      registrationNumber: vehicle.registrationNumber,
      ownerName: vehicle.ownerName,
      contactNumber: vehicle.contactNumber,
      vehicleType: vehicle.vehicleType,
      model: vehicle.model,
      color: vehicle.color,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingVehicle) {
        await apiRequest(`/api/vehicles/${editingVehicle.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onNotify('success', 'Vehicle updated', `${form.registrationNumber.toUpperCase()} has been saved.`);
      } else {
        const res = await apiRequest<{ vehicle: Vehicle }>('/api/vehicles', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onNotify('success', 'Vehicle registered', `Assigned ID ${res.vehicle.vehicleCode} to ${res.vehicle.registrationNumber}.`);
      }
      setModalOpen(false);
      await loadVehicles();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Could not save vehicle', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/vehicles/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', 'Vehicle deleted', `${deleteTarget.registrationNumber} removed from registry.`);
      setDeleteTarget(null);
      await loadVehicles();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Delete failed', err instanceof Error ? err.message : undefined);
      setDeleteTarget(null);
    }
  };

  const openHistory = async (vehicle: Vehicle) => {
    try {
      const data = await apiRequest<{ vehicle: Vehicle; transactions: ParkingTransaction[] }>(`/api/vehicles/${vehicle.id}/history`);
      setHistoryData(data);
    } catch (err) {
      onNotify('error', 'Could not load parking history', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plate, owner, ID, or model..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg self-start">
            {(['all', ...VEHICLE_TYPES] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === t ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                {t === 'all' ? 'All Types' : t}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Register Vehicle</span>
        </button>
      </div>

      {/* Registry Table */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAECF0] flex items-center justify-between text-xs text-[#667085]">
          <span className="tabular-nums">{vehicles.length} vehicle records</span>
          <span>Scope: {scope === 'all' ? 'All records' : scope === 'real' ? 'Real records only' : 'Demo records only'}</span>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-10 bg-[#F2F4F7] rounded animate-pulse" />
            ))}
          </div>
        ) : vehicles.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-[#101828]">No vehicles match your search</p>
            <p className="text-xs text-[#667085] mt-1">Register a new vehicle or clear the current filter.</p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register First Vehicle</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F9FAFB] border-b border-[#EAECF0] text-xs font-medium text-[#667085]">
                  <th className="py-3 px-5 whitespace-nowrap">Vehicle ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Registration No.</th>
                  <th className="py-3 px-4 whitespace-nowrap">Owner</th>
                  <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                  <th className="py-3 px-4 whitespace-nowrap">Type &amp; Model</th>
                  <th className="py-3 px-4 whitespace-nowrap">Record</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-sm">
                {vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F9FAFB] transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-[#475467] tabular-nums whitespace-nowrap">
                      {v.vehicleCode}
                    </td>
                    <td className="py-3 px-4 font-mono text-sm font-semibold text-[#101828] whitespace-nowrap">
                      {v.registrationNumber}
                    </td>
                    <td className="py-3 px-4 text-[#101828] whitespace-nowrap">{v.ownerName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#475467] tabular-nums whitespace-nowrap">
                      {v.contactNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475467] whitespace-nowrap">
                      <span className="font-medium text-[#101828]">{v.vehicleType}</span>
                      <span className="mx-1.5 text-[#D0D5DD]">·</span>
                      <span>{v.model}</span>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span className={v.isDemo ? 'text-[#667085]' : 'text-[#1D4ED8] font-medium'}>
                        {v.isDemo ? 'Demo' : 'Real'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openHistory(v)}
                          className="p-1.5 rounded-md text-[#475467] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                          title="View parking history"
                          aria-label={`History for ${v.registrationNumber}`}
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          className="p-1.5 rounded-md text-[#475467] hover:text-[#101828] hover:bg-[#F2F4F7] transition-colors cursor-pointer"
                          title="Edit vehicle"
                          aria-label={`Edit ${v.registrationNumber}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(v)}
                          className="p-1.5 rounded-md text-[#475467] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                          title="Delete vehicle"
                          aria-label={`Delete ${v.registrationNumber}`}
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add/Edit Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-semibold text-[#101828]">
                {editingVehicle ? `Edit ${editingVehicle.registrationNumber}` : 'Register New Vehicle'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#667085] hover:text-[#101828] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Registration Number</label>
                  <input
                    type="text"
                    required
                    value={form.registrationNumber}
                    onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })}
                    placeholder="LEA-4821"
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Vehicle Type</label>
                  <select
                    value={form.vehicleType}
                    onChange={(e) => setForm({ ...form, vehicleType: e.target.value as VehicleType })}
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  >
                    {VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Owner Name</label>
                  <input
                    type="text"
                    required
                    value={form.ownerName}
                    onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                    placeholder="Ayesha Malik"
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Contact Number</label>
                  <input
                    type="text"
                    required
                    value={form.contactNumber}
                    onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                    placeholder="+92 300 1234567"
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Vehicle Model</label>
                  <input
                    type="text"
                    required
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    placeholder="Toyota Corolla GLi"
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#344054] mb-1.5">Color</label>
                  <input
                    type="text"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    placeholder="Pearl White"
                    className="w-full h-10 rounded-lg border border-[#D0D5DD] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#EAECF0]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingVehicle ? 'Save Changes' : 'Register Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-sm p-6 shadow-xl">
            <h3 className="font-display text-base font-semibold text-[#101828]">Delete vehicle record?</h3>
            <p className="text-sm text-[#475467] mt-2 leading-relaxed">
              This will remove <span className="font-mono font-semibold text-[#101828]">{deleteTarget.registrationNumber}</span> ({deleteTarget.ownerName}) from the vehicle registry. Currently parked vehicles cannot be deleted.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-9 px-4 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vehicle Parking History Modal */}
      {historyData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-2xl p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#101828]">
                  Parking History · <span className="font-mono">{historyData.vehicle.registrationNumber}</span>
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  {historyData.vehicle.ownerName} · {historyData.vehicle.vehicleType} · {historyData.vehicle.model}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="p-1 text-[#667085] hover:text-[#101828] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto border border-[#EAECF0] rounded-lg">
              {historyData.transactions.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#667085]">No parking sessions recorded for this vehicle yet.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F9FAFB] border-b border-[#EAECF0] text-[#667085]">
                      <th className="py-2.5 px-3">Slot</th>
                      <th className="py-2.5 px-3">Entry</th>
                      <th className="py-2.5 px-3">Exit</th>
                      <th className="py-2.5 px-3">Duration</th>
                      <th className="py-2.5 px-3 text-right">Fee</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0] tabular-nums">
                    {historyData.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-3 font-mono font-medium text-[#101828]">{t.slotNumber}</td>
                        <td className="py-2.5 px-3 text-[#475467]">{formatDateTime(t.entryTime)}</td>
                        <td className="py-2.5 px-3 text-[#475467]">{t.exitTime ? formatDateTime(t.exitTime) : 'Inside'}</td>
                        <td className="py-2.5 px-3 font-mono">{formatDuration(t.durationMinutes)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium text-[#101828]">{formatCurrency(t.totalAmount)}</td>
                        <td className="py-2.5 px-3">
                          <span className={t.status === 'active' ? 'text-[#B91C1C] font-medium' : 'text-[#15803D] font-medium'}>
                            {t.status === 'active' ? 'Parked' : 'Paid'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
