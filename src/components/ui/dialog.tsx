"use client";

import { useEffect, useId, useRef } from "react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  /** "center" for forms and confirmations, "side" for the task details sheet. */
  placement?: "center" | "side";
  width?: string;
}

/**
 * Modal dialog built on the native <dialog> element: focus is moved inside and trapped by the
 * browser, Escape closes it, and focus returns to the element that opened it.
 */
export function Dialog({ open, onClose, title, description, children, placement = "center", width = "max-w-lg" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const position =
    placement === "side"
      ? `m-0 ml-auto h-dvh max-h-dvh w-full max-w-full ${width} border-l`
      : `m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] ${width} rounded-xl border`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Click on the backdrop (outside the panel) closes the dialog.
        if (event.target === ref.current) onClose();
      }}
      className={`${position} border-line bg-surface p-0 text-ink`}
    >
      {open ? (
        <div className="flex h-full max-h-[inherit] flex-col">
          <header className="flex items-start gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-semibold">
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="mt-0.5 text-sm text-ink-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="-mr-1 inline-flex size-8 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-hover hover:text-ink"
              aria-label="Zamknij"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
