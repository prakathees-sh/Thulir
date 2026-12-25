import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  onConfirm,
  onCancel,
}) {
  const { t } = useTranslation();
  const dialogRef = useRef(null);
  useDialogFocus(open, dialogRef, onCancel);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" tabIndex={-1} className="fixed inset-0 bg-forest-950/55" onClick={onCancel} aria-label={t('common.cancel')} />
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title" className="relative z-10 w-full max-w-md rounded-panel border border-border-subtle bg-surface p-6 shadow-[var(--shadow-overlay)] animate-fade-in">
        <h3
          id="confirm-dialog-title"
          className="text-lg font-semibold text-charcoal-900"
        >
          {title}
        </h3>
        {message && (
          <p className="mt-2 text-sm leading-relaxed text-charcoal-500">{message}</p>
        )}
        <div className="mt-6 flex items-center justify-end gap-3">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel || t('common.cancel')}
          </Button>
          <Button variant={variant} size="sm" onClick={onConfirm}>
            {confirmLabel || t('common.confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}
