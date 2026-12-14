import { AlertTriangle } from 'lucide-react';

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
      <AlertTriangle size={36} className="text-amber-400" />
      <p className="text-sm">{message || 'Something went wrong'}</p>
      {onRetry && (
        <button className="btn-secondary mt-2" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, subtitle, action }: { icon?: React.ReactNode; title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-2 text-center">
      {icon && <div className="text-slate-600 mb-1">{icon}</div>}
      <h3 className="text-lg font-semibold text-slate-200">{title}</h3>
      {subtitle && <p className="text-sm text-slate-500 max-w-sm">{subtitle}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
