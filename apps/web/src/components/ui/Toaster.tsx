import clsx from 'clsx';
import { useToastStore } from '../../lib/toast-store';

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={clsx(
            'cursor-pointer rounded-md px-4 py-2.5 text-sm text-white shadow-lg',
            t.variant === 'success' ? 'bg-gray-900' : 'bg-red-600',
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
