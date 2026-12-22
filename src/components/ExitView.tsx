import React, { useEffect, useState } from 'react';
import { CheckCircle2, Printer, Search } from 'lucide-react';
import type {
  BillingMode,
  DataScope,
  ParkingExit,
  ParkingSlot,
  ParkingTransaction,
  PaymentMethod,
  PaymentRecord,
  Vehicle,
} from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatCurrency, formatDateTime, formatDuration } from '../lib/format.ts';

interface ExitPreview {
  transaction: ParkingTransaction;
  vehicle: Vehicle | undefined;
  slot: ParkingSlot | undefined;
  durationMinutes: number;
  billableMinutes: number;
  hourlyRate: number;
  totalAmount: number;
  billingMode: BillingMode;
  previewExitTime: string;
}

interface CompletedReceipt {
  transaction: ParkingTransaction;
  exit: ParkingExit;
  payment: PaymentRecord;
}

interface ExitViewProps {
  scope: DataScope;
  initialPlate: string;
  onClearInitialPlate: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onDataChanged: () => void;
  refreshTick: number;
}

export function ExitView({
  scope,
  initialPlate,
  onClearInitialPlate,
  onNotify,
  onDataChanged,
  refreshTick,
}: ExitViewProps) {
  const [activeTxs, setActiveTxs] = useState<ParkingTransaction[]>([]);
  const [queryPlate, setQueryPlate] = useState('');
  const [preview, setPreview] = useState<ExitPreview | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<CompletedReceipt | null>(null);

  const loadActive = async () => {
    try {
      const res = await apiRequest<{ transactions: ParkingTransaction[] }>(`/api/transactions?status=active&scope=${scope}`);
      setActiveTxs(res.transactions);
    } catch (err) {
      onNotify('error', 'Failed to load parked vehicles', err instanceof Error ? err.message : undefined);
    }
  };

  useEffect(() => {
    loadActive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, refreshTick]);

  const fetchPreview = async (plate: string) => {
    const clean = plate.trim().toUpperCase();
    if (!clean) return;
    setLoadingPreview(true);
    setReceipt(null);
    try {
      const data = await apiRequest<ExitPreview>(`/api/exits/preview?registrationNumber=${encodeURIComponent(clean)}`);
      setPreview(data);
      setQueryPlate(clean);
    } catch (err) {
      setPreview(null);
      onNotify('error', 'Vehicle not parked', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (initialPlate) {
      fetchPreview(initialPlate);
      onClearInitialPlate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPlate]);

  const handleConfirmExit = async () => {
    if (!preview) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<CompletedReceipt>('/api/exits', {
        method: 'POST',
        body: JSON.stringify({
          registrationNumber: preview.transaction.registrationNumber,
          paymentMethod,
        }),
      });
      setReceipt(res);
      setPreview(null);
      setQueryPlate('');
      onNotify(
        'success',
        `Exit completed · ${res.transaction.registrationNumber}`,
        `Slot ${res.transaction.slotNumber} released · Paid ${formatCurrency(res.payment.amount)}.`
      );
      await loadActive();
      onDataChanged();
    } catch (err) {
      onNotify('error', 'Exit failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Exit Lookup & Checkout Panel */}
      <div className="xl:col-span-6 space-y-5">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-[#101828]">Vehicle Exit Checkout</h2>
          <p className="text-xs text-[#667085] mt-0.5">
            Search an active registration number to calculate parking duration, final fee, and release the slot.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchPreview(queryPlate);
            }}
            className="mt-4 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryPlate}
                onChange={(e) => setQueryPlate(e.target.value.toUpperCase())}
                placeholder="Enter registration number (e.g. LEA-4821)"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D0D5DD] font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              disabled={loadingPreview || !queryPlate.trim()}
              className="h-10 px-4 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {loadingPreview ? 'Checking...' : 'Calculate Bill'}
            </button>
          </form>
        </div>

        {/* Exit Invoice Preview */}
        {preview && (
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-[#667085]">Exit Invoice Preview</p>
                <h3 className="font-mono text-xl font-bold text-[#101828] mt-0.5">
                  {preview.transaction.registrationNumber}
                </h3>
                <p className="text-xs text-[#475467] mt-0.5">
                  {preview.transaction.ownerName} · {preview.transaction.vehicleType} · {preview.transaction.model}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#667085]">Allocated Slot</p>
                <p className="font-mono text-lg font-bold text-[#B91C1C]">{preview.transaction.slotNumber}</p>
              </div>
            </div>

            <div className="border-y border-[#EAECF0] py-4 space-y-2.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#667085]">Ticket Code</span>
                <span className="font-mono text-[#101828]">{preview.transaction.ticketCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Entry Time</span>
                <span className="text-[#101828]">{formatDateTime(preview.transaction.entryTime)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Exit Time</span>
                <span className="text-[#101828]">{formatDateTime(preview.previewExitTime)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Total Duration</span>
                <span className="font-mono font-semibold text-[#101828]">
                  {formatDuration(preview.durationMinutes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Hourly Rate</span>
                <span className="font-mono text-[#101828]">
                  {formatCurrency(preview.hourlyRate)}/hr ({preview.billingMode === 'hourly_ceiling' ? 'Full hour' : 'Pro-rata'})
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-[#EAECF0]">
                <span className="font-semibold text-[#101828]">Total Payable</span>
                <span className="font-mono text-2xl font-bold text-[#1D4ED8]">
                  {formatCurrency(preview.totalAmount)}
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#344054] mb-2">Payment Method</p>
              <div className="grid grid-cols-3 gap-2">
                {(['cash', 'card', 'digital'] as PaymentMethod[]).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`h-9 rounded-lg border text-xs font-medium capitalize transition-colors cursor-pointer ${
                      paymentMethod === method
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#D0D5DD] bg-white text-[#475467] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmExit}
              className="w-full h-11 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Processing Exit...' : `Confirm Payment (${formatCurrency(preview.totalAmount)}) & Release Slot`}
            </button>
          </div>
        )}

        {/* Completed Receipt Card */}
        {receipt && (
          <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                <div>
                  <h3 className="font-display text-base font-semibold text-[#101828]">Payment Recorded</h3>
                  <p className="text-xs text-[#667085]">
                    Receipt {receipt.payment.receiptNumber} · Slot {receipt.transaction.slotNumber} is now available
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D0D5DD] text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer print:hidden"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-[#EAECF0] tabular-nums">
              <div>
                <p className="text-[#667085]">Vehicle</p>
                <p className="font-mono font-semibold text-[#101828] mt-0.5">{receipt.transaction.registrationNumber}</p>
              </div>
              <div>
                <p className="text-[#667085]">Duration</p>
                <p className="font-mono font-semibold text-[#101828] mt-0.5">{formatDuration(receipt.exit.durationMinutes)}</p>
              </div>
              <div>
                <p className="text-[#667085]">Method</p>
                <p className="capitalize font-medium text-[#101828] mt-0.5">{receipt.payment.paymentMethod}</p>
              </div>
              <div>
                <p className="text-[#667085]">Amount Paid</p>
                <p className="font-mono font-bold text-[#15803D] mt-0.5">{formatCurrency(receipt.payment.amount)}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Pick Parked Vehicles List */}
      <div className="xl:col-span-6 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAECF0]">
          <h2 className="font-display text-base font-semibold text-[#101828]">Select Parked Vehicle to Exit</h2>
          <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
            {activeTxs.length} vehicles currently inside
          </p>
        </div>

        {activeTxs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085]">No vehicles currently inside the parking facility.</div>
        ) : (
          <div className="divide-y divide-[#EAECF0] max-h-[540px] overflow-y-auto">
            {activeTxs.map((tx) => (
              <div
                key={tx.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[#101828]">{tx.registrationNumber}</span>
                    <span className="text-xs text-[#B91C1C] font-mono font-medium">{tx.slotNumber}</span>
                  </div>
                  <p className="text-xs text-[#667085] truncate mt-0.5">
                    {tx.ownerName} · {tx.vehicleType} · {formatDuration(tx.durationMinutes)}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs font-semibold text-[#101828] tabular-nums">
                    {formatCurrency(tx.totalAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => fetchPreview(tx.registrationNumber)}
                    className="h-8 px-3 rounded-lg border border-[#D0D5DD] hover:border-[#1D4ED8] hover:text-[#1D4ED8] text-xs font-medium text-[#344054] cursor-pointer whitespace-nowrap"
                  >
                    Checkout
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
