import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
          );

        const borderClass =
          toast.type === 'success'
            ? 'border-[#BBF7D0]'
            : toast.type === 'error'
            ? 'border-[#FECACA]'
            : 'border-[#BFDBFE]';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 bg-white border ${borderClass} rounded-xl px-4 py-3 shadow-lg shadow-slate-900/5 transition-all duration-200`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#101828] leading-snug">{toast.title}</p>
              {toast.message && (
                <p className="text-xs text-[#475467] mt-0.5 leading-relaxed">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-[#667085] hover:text-[#101828] p-0.5 rounded-md transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
