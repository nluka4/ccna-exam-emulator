import { ReactNode } from 'react';

<<<<<<< HEAD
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
=======
export function Modal({ open, title, children, footer, onClose }: {
  open: boolean;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="w-full max-w-md rounded-2xl border border-ink-500 bg-ink-850 shadow-panel"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="border-b border-ink-600 px-5 py-4"><h2 id="dialog-title" className="font-semibold text-white">{title}</h2></div>
        <div className="px-5 py-5 text-sm leading-6 text-slate-300">{children}</div>
        {footer && <div className="flex justify-end gap-3 border-t border-ink-600 px-5 py-4">{footer}</div>}
      </div>
>>>>>>> origin/main
    </div>
  );
}
