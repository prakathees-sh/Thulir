import { useEffect, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export default function ImageDropzone({ file, onChange, error, onError, describedBy }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const validateAndSelect = (selectedFile) => {
    if (!selectedFile) return;

    if (!ALLOWED_TYPES.includes(selectedFile.type)) {
      onError?.(t('dropzone.invalidType'));
      return;
    }

    if (selectedFile.size > MAX_SIZE_BYTES) {
      onError?.(t('dropzone.maxSize'));
      return;
    }

    onError?.(undefined);
    onChange(selectedFile);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const droppedFile = event.dataTransfer?.files?.[0];
    validateAndSelect(droppedFile);
  };

  const handleFileInput = (event) => {
    const pickedFile = event.target.files?.[0];
    validateAndSelect(pickedFile);
    // Reset input value so selecting the same file again still triggers onChange
    event.target.value = '';
  };

  const openPicker = () => {
    inputRef.current?.click();
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileInput}
        className="hidden"
        aria-label={t('dropzone.uploadAria')}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'report-photo-error' : describedBy}
      />

      {file && previewUrl ? (
        <div className="overflow-hidden rounded-lg border border-border-default bg-surface-muted">
          <img
            src={previewUrl}
            alt={t('dropzone.previewAlt')}
            decoding="async"
            loading="lazy"
            className="max-h-72 w-full object-cover"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-white px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-charcoal-900">
                {file.name}
              </p>
              <p className="text-xs text-charcoal-500">
                {(file.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openPicker}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border-default bg-white px-3 py-2 text-xs font-medium text-charcoal-700 transition-colors hover:border-brand-600 hover:text-brand-700"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('dropzone.replace')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onError?.(undefined);
                  onChange(null);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border-default bg-white px-3 py-2 text-xs font-medium text-charcoal-700 transition-colors hover:border-red-300 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('dropzone.remove')}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          aria-label={t('dropzone.uploadAria')}
          aria-describedby={error ? 'report-photo-error' : describedBy}
          aria-invalid={Boolean(error)}
          tabIndex={0}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
            isDragging
              ? 'border-brand-600 bg-brand-50'
              : 'border-border-default bg-surface-muted/70 hover:border-brand-600 hover:bg-surface-muted'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-700 ring-1 ring-border-subtle">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-medium text-charcoal-900">
            {t('dropzone.prompt')}
          </p>
          <p className="mt-1 text-xs text-charcoal-500">
            {t('dropzone.hint')}
          </p>
        </div>
      )}

      {error && <p id="report-photo-error" role="alert" className="mt-1.5 text-sm text-red-800">{error}</p>}
    </div>
  );
}
