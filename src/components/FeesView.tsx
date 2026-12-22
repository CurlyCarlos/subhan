import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { BillingMode, DataScope, ParkingTransaction, PaymentRecord, RateSetting, VehicleType } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatCurrency, formatDateTime, formatDuration, formatLiveElapsed } from '../lib/format.ts';

interface FeesViewProps {
  scope: DataScope;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onDataChanged: () => void;
  refreshTick: number;
}

export function FeesView({ scope, onNotify, onDataChanged, refreshTick }: FeesViewProps) {
  const [rates, setRates] = useState<RateSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { hourlyRate: string; minimumChargeHours: string; billingMode: BillingMode }>>({});
  const [activeTxs, setActiveTxs] = useState<ParkingTransaction[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [savingType, setSavingType] = useState<VehicleType | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [tab, setTab] = useState<'live' | 'payments'>('live');

  const loadData = async () => {
    try {
      const [rRes, tRes, pRes] = await Promise.all([
        apiRequest<{ rates: RateSetting[] }>('/api/rates'),
        apiRequest<{ transactions: ParkingTransaction[] }>(`/api/transactions?status=active&scope=${scope}`),
        apiRequest<{ payments: PaymentRecord[] }>(`/api/payments?scope=${scope}`),
      ]);
      setRates(rRes.rates);
      const nextDrafts: typeof drafts = {};
      for (const r of rRes.rates) {
        nextDrafts[r.vehicleType] = {
          hourlyRate: String(r.hourlyRate),
          minimumChargeHours: String(r.minimumChargeHours),
          billingMode: r.billingMode,
        };
      }
      setDrafts(nextDrafts);
      setActiveTxs(tRes.transactions);
      setPayments(pRes.payments);
    } catch (err) {
      onNotify('error', 'Failed to load pricing data', err instanceof Error ? err.message : undefined);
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

  const handleSaveRate = async (vehicleType: VehicleType) => {
    const draft = drafts[vehicleType];
    if (!draft) return;
    setSavingType(vehicleType);
    try {
      await apiRequest(`/api/rates/${vehicleType}`, {
        method: 'PUT',
        body: JSON.stringify({
          hourlyRate: Number(draft.hourlyRate),
          minimumChargeHours: Number(draft.minimumChargeHours),
          billingMode: draft.billingMode,
        }),
      });
      onNotify('success', `${vehicleType} rate updated`, `New hourly rate: Rs. ${Number(draft.hourlyRate).toLocaleString()}/hr.`);
      await loadData();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Failed to update rate', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingType(null);
    }
  };

  const computeLiveFee = (tx: ParkingTransaction) => {
    const rate = rates.find((r) => r.vehicleType === tx.vehicleType);
    if (!rate) return tx.totalAmount;
    const elapsedMin = Math.max(1, Math.round((nowMs - Date.parse(tx.entryTime)) / 60000));
    if (rate.billingMode === 'hourly_ceiling') {
      const hrs = Math.max(rate.minimumChargeHours, Math.ceil(elapsedMin / 60));
      return hrs * rate.hourlyRate;
    }
    const billMin = Math.max(rate.minimumChargeHours * 60, elapsedMin);
    const raw = (billMin / 60) * rate.hourlyRate;
    return Math.max(rate.hourlyRate * rate.minimumChargeHours, Math.round(raw / 5) * 5);
  };

  return (
    <div className="space-y-6">
      {/* Editable Hourly Rates Section */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
        <div className="mb-4">
          <h2 className="font-display text-base font-semibold text-[#101828]">Hourly Parking Rates</h2>
          <p className="text-xs text-[#667085] mt-0.5">
            Changes take effect immediately across live fee previews and new vehicle exits.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {rates.map((rate) => {
            const d = drafts[rate.vehicleType];
            if (!d) return null;
            return (
              <div key={rate.vehicleType} className="border border-[#EAECF0] rounded-xl p-4 space-y-3 bg-[#F9FAFB]/50">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-[#101828]">{rate.vehicleType}</h3>
                  <span className="font-mono text-xs text-[#667085]">Rs. {rate.hourlyRate}/hr</span>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#475467] mb-1">Hourly Rate (Rs.)</label>
                  <input
                    type="number"
                    min={10}
                    max={50000}
                    value={d.hourlyRate}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [rate.vehicleType]: { ...d, hourlyRate: e.target.value } }))
                    }
                    className="w-full h-9 rounded-lg border border-[#D0D5DD] bg-white px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#475467] mb-1">Min Hours</label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={d.minimumChargeHours}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [rate.vehicleType]: { ...d, minimumChargeHours: e.target.value } }))
                      }
                      className="w-full h-9 rounded-lg border border-[#D0D5DD] bg-white px-2.5 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#475467] mb-1">Billing</label>
                    <select
                      value={d.billingMode}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [rate.vehicleType]: { ...d, billingMode: e.target.value as BillingMode } }))
                      }
                      className="w-full h-9 rounded-lg border border-[#D0D5DD] bg-white px-2 text-xs"
                    >
                      <option value="pro_rata">Pro-Rata</option>
                      <option value="hourly_ceiling">Full Hour</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingType === rate.vehicleType}
                  onClick={() => handleSaveRate(rate.vehicleType)}
                  className="w-full h-8 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingType === rate.vehicleType ? 'Saving...' : 'Update Rate'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Accrued Fees & Payment Ledger */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAECF0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#101828]">
              {tab === 'live' ? 'Live Duration & Accrued Fees' : 'Completed Payment Records'}
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              {tab === 'live'
                ? 'Real-time timers update every second for all currently parked vehicles.'
                : 'Stored exit payment receipts and methods.'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('live')}
              className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'live' ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467]'
              }`}
            >
              Active Timers ({activeTxs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('payments')}
              className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'payments' ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467]'
              }`}
            >
              Payment Ledger ({payments.length})
            </button>
          </div>
        </div>

        {tab === 'live' ? (
          activeTxs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#667085]">No active parking timers right now.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFB] border-b border-[#EAECF0] text-xs font-medium text-[#667085]">
                    <th className="py-3 px-5">Plate</th>
                    <th className="py-3 px-4">Type &amp; Slot</th>
                    <th className="py-3 px-4">Entry Time</th>
                    <th className="py-3 px-4">Live Duration</th>
                    <th className="py-3 px-4 text-right">Hourly Rate</th>
                    <th className="py-3 px-5 text-right">Estimated Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-sm tabular-nums">
                  {activeTxs.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 px-5 font-mono font-semibold text-[#101828]">{tx.registrationNumber}</td>
                      <td className="py-3 px-4 text-xs text-[#475467]">
                        {tx.vehicleType} · <span className="font-mono font-medium text-[#101828]">{tx.slotNumber}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475467]">{formatDateTime(tx.entryTime)}</td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1D4ED8]">
                        {formatLiveElapsed(tx.entryTime, nowMs)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#475467]">
                        {formatCurrency(tx.hourlyRate)}/hr
                      </td>
                      <td className="py-3 px-5 text-right font-mono font-semibold text-[#101828]">
                        {formatCurrency(computeLiveFee(tx))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">No completed payments recorded yet.</div>
        ) : (
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#EAECF0] text-xs font-medium text-[#667085]">
                <tr>
                  <th className="py-3 px-5">Receipt</th>
                  <th className="py-3 px-4">Plate</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Paid At</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-sm tabular-nums">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-5 font-mono text-xs text-[#475467]">{p.receiptNumber}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#101828]">{p.registrationNumber}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#475467]">{formatDuration(p.durationMinutes)}</td>
                    <td className="py-3 px-4 text-xs capitalize text-[#475467]">{p.paymentMethod}</td>
                    <td className="py-3 px-4 text-xs text-[#475467]">{formatDateTime(p.paidAt)}</td>
                    <td className="py-3 px-5 text-right font-mono font-semibold text-[#15803D]">
                      {formatCurrency(p.amount)}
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
