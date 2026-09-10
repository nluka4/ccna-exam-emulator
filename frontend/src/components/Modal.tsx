import { ReactNode } from 'react';

export function Modal({
  open,
  title,
  children,
  onClose,
  footer,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-ink-800 border border-ink-500 rounded-xl max-w-md w-full shadow-2xl relative z-10">
        <div className="p-5 border-b border-ink-600">
          <h3 className="text-lg font-semibold text-slate-100">{title}</h3>
        </div>
        <div className="p-5 text-slate-300">{children}</div>
        <div className="p-5 border-t border-ink-600 flex justify-end gap-3">{footer}</div>
      </div>
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 cursor-default" />
    </div>
  );
}
