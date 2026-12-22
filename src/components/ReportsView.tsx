import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { DataScope, RevenueReport } from '../../shared/types.ts';
import { apiDownload, apiRequest } from '../lib/api.ts';
import { formatCurrency, formatDateTime, formatDuration, safeDownloadBlob } from '../lib/format.ts';

interface ReportsViewProps {
  scope: DataScope;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  refreshTick: number;
}

export function ReportsView({ scope, onNotify, refreshTick }: ReportsViewProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<RevenueReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ period, scope, date: anchorDate });
      const data = await apiRequest<RevenueReport>(`/api/reports?${params.toString()}`);
      setReport(data);
    } catch (err) {
      onNotify('error', 'Failed to load revenue report', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, scope, anchorDate, refreshTick]);

  const handleDownloadExcel = async () => {
    setExportingXlsx(true);
    try {
      const params = new URLSearchParams({ period, scope, date: anchorDate });
      const blob = await apiDownload(`/api/reports/export/excel?${params.toString()}`);
      safeDownloadBlob(blob, `parkledger-${period}-report-${anchorDate}.xls`);
      onNotify('success', 'Excel report downloaded', `Saved parkledger-${period}-report-${anchorDate}.xls`);
    } catch (err) {
      onNotify('error', 'Excel export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setExportingXlsx(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!report) return;
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      doc.setFontSize(18);
      doc.setTextColor(16, 24, 40);
      doc.text(`ParkLedger — ${period.charAt(0).toUpperCase() + period.slice(1)} Parking Revenue Report`, 40, 44);

      doc.setFontSize(10);
      doc.setTextColor(102, 112, 133);
      doc.text(`${report.dateLabel}  ·  Scope: ${scope.toUpperCase()}  ·  Generated ${new Date().toLocaleString()}`, 40, 62);

      autoTable(doc, {
        startY: 80,
        head: [['Total Revenue', 'Entries', 'Exits', 'Currently Parked', 'Avg Duration', 'Avg Fee']],
        body: [[
          formatCurrency(report.totalRevenue),
          String(report.totalEntries),
          String(report.totalExits),
          String(report.currentlyParked),
          formatDuration(report.averageDurationMinutes),
          formatCurrency(report.averageFee),
        ]],
        styles: { fontSize: 9, cellPadding: 6 },
        headStyles: { fillColor: [29, 78, 216] },
      });

      const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;

      autoTable(doc, {
        startY: afterSummaryY + 18,
        head: [['Ticket', 'Registration', 'Owner', 'Type', 'Slot', 'Entry', 'Exit', 'Duration', 'Amount', 'Payment', 'Source']],
        body: report.transactions.map((t) => [
          t.ticketCode,
          t.registrationNumber,
          t.ownerName,
          t.vehicleType,
          t.slotNumber,
          formatDateTime(t.entryTime),
          t.exitTime ? formatDateTime(t.exitTime) : 'Inside',
          formatDuration(t.durationMinutes),
          formatCurrency(t.totalAmount),
          t.paymentStatus.toUpperCase(),
          t.isDemo ? 'Demo' : 'Real',
        ]),
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [15, 23, 42] },
      });

      doc.save(`parkledger-${period}-report-${anchorDate}.pdf`);
      onNotify('success', 'PDF report downloaded', `Saved parkledger-${period}-report-${anchorDate}.pdf`);
    } catch (err) {
      onNotify('error', 'PDF export failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      {/* Report Controls Bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  period === p ? 'bg-white text-[#101828] shadow-sm' : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="h-9 rounded-lg border border-[#D0D5DD] bg-white px-3 text-xs text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            aria-label="Report reference date"
          />
          {report && (
            <span className="text-xs text-[#667085]">{report.dateLabel}</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!report}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-xs font-semibold text-[#344054] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            disabled={!report || exportingXlsx}
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{exportingXlsx ? 'Exporting...' : 'Export Excel'}</span>
          </button>
        </div>
      </div>

      {loading || !report ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 space-y-4">
          <div className="h-24 bg-[#F2F4F7] rounded-lg animate-pulse" />
          <div className="h-64 bg-[#F2F4F7] rounded-lg animate-pulse" />
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 col-span-2 lg:col-span-2">
              <p className="text-xs text-[#667085]">Revenue Collected</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-[#101828] tabular-nums">
                {formatCurrency(report.totalRevenue)}
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Entered</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-[#101828] tabular-nums">{report.totalEntries}</p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Exited</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-[#101828] tabular-nums">{report.totalExits}</p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Currently Parked</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-[#101828] tabular-nums">{report.currentlyParked}</p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
              <p className="text-xs text-[#667085]">Avg Fee</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-[#101828] tabular-nums">{formatCurrency(report.averageFee)}</p>
            </div>
          </div>

          {/* Chart & Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 bg-white border border-[#E4E7EC] rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-[#101828]">
                {period === 'daily' ? 'Hourly Revenue Breakdown' : 'Period Revenue Trend'}
              </h2>
              <p className="text-xs text-[#667085] mt-0.5 mb-5">Paid parking collections in Rs.</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.chartSeries} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#667085' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: 10, border: '1px solid #E4E7EC', fontSize: 12 }}
                      formatter={(value: unknown) => [formatCurrency(Number(value)), 'Revenue']}
                    />
                    <Bar dataKey="revenue" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-[#101828]">Revenue by Vehicle Type</h2>
              <p className="text-xs text-[#667085] mt-0.5 mb-4">Completed paid exits in selected window</p>
              <div className="divide-y divide-[#EAECF0]">
                {report.byVehicleType.map((item) => (
                  <div key={item.vehicleType} className="py-3 flex items-center justify-between text-sm tabular-nums">
                    <div>
                      <p className="font-medium text-[#101828]">{item.vehicleType}</p>
                      <p className="text-xs text-[#667085]">{item.count} paid exits · avg {formatCurrency(item.avgFee)}</p>
                    </div>
                    <p className="font-mono font-semibold text-[#101828]">{formatCurrency(item.revenue)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Vehicle-Wise Transaction Report Table */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAECF0] flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#101828]">Vehicle-Wise Parking Fees &amp; Status</h2>
                <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                  {report.transactions.length} transactions in {report.dateLabel}
                </p>
              </div>
            </div>

            {report.transactions.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#667085]">
                No parking transactions recorded for this date range and scope.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#EAECF0] text-xs font-medium text-[#667085]">
                    <tr>
                      <th className="py-3 px-5">Ticket</th>
                      <th className="py-3 px-4">Vehicle</th>
                      <th className="py-3 px-4">Slot</th>
                      <th className="py-3 px-4">Entry</th>
                      <th className="py-3 px-4">Exit</th>
                      <th className="py-3 px-4">Duration</th>
                      <th className="py-3 px-4 text-right">Fee</th>
                      <th className="py-3 px-5">Payment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0] text-xs tabular-nums">
                    {report.transactions.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F9FAFB]">
                        <td className="py-2.5 px-5 font-mono text-[#475467] whitespace-nowrap">{t.ticketCode}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-mono font-semibold text-[#101828]">{t.registrationNumber}</span>
                          <span className="text-[#667085] ml-1.5">{t.vehicleType}</span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#475467] whitespace-nowrap">{t.slotNumber}</td>
                        <td className="py-2.5 px-4 text-[#475467] whitespace-nowrap">{formatDateTime(t.entryTime)}</td>
                        <td className="py-2.5 px-4 text-[#475467] whitespace-nowrap">
                          {t.exitTime ? formatDateTime(t.exitTime) : 'Inside'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#101828] whitespace-nowrap">
                          {formatDuration(t.durationMinutes)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#101828] whitespace-nowrap">
                          {formatCurrency(t.totalAmount)}
                        </td>
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          <span
                            className={`font-medium capitalize ${
                              t.paymentStatus === 'paid' ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            {t.paymentStatus}
                          </span>
                          <span className="text-[#98A2B3] mx-1">·</span>
                          <span className="text-[#667085]">{t.isDemo ? 'Demo' : 'Real'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
