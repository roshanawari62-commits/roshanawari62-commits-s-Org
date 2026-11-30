import React from 'react';
import { CheckCircle2, AlertCircle, Bell, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'info' | 'warning' | 'error';
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none no-print"
    >
      {toasts.map((t) => {
        const Icon =
          t.variant === 'error' || t.variant === 'warning'
            ? AlertCircle
            : t.variant === 'info'
            ? Bell
            : CheckCircle2;
        const iconColor =
          t.variant === 'error'
            ? 'text-red-600'
            : t.variant === 'warning'
            ? 'text-amber-600'
            : t.variant === 'info'
            ? 'text-emerald-700'
            : 'text-emerald-600';

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 bg-white border border-stone-200 rounded-xl p-3.5 shadow-lg transition-all duration-200"
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-stone-900">{t.title}</p>
              {t.description && <p className="text-xs text-stone-600 mt-0.5">{t.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-stone-400 hover:text-stone-700 p-1 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
