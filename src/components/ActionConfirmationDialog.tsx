"use client";

import { useEffect, useId, useRef } from "react";
import { ShieldAlert, X } from "lucide-react";
import type { JarvisActionProposal } from "@/lib/types";

interface ActionConfirmationDialogProps {
  action: JarvisActionProposal | null;
  onConfirm: (action: JarvisActionProposal) => void;
  onCancel: () => void;
}

export function ActionConfirmationDialog({
  action,
  onConfirm,
  onCancel,
}: ActionConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const isOpen = Boolean(action);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const result = dialog.returnValue;
    dialog.returnValue = "";
    if (result === "confirm" && action) {
      onConfirm(action);
    } else {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="jarvis-dialog"
    >
      {action && (
        <div className="glass-panel rounded-2xl border border-amber-300/30 p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/30 bg-amber-400/12 text-amber-200">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 id={titleId} className="font-display text-lg font-semibold text-slate-100">
                Confirm Action
              </h1>
            </div>
            <form method="dialog">
              <button
                type="submit"
                value="cancel"
                aria-label="Close confirmation dialog"
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          <p className="mt-4 text-sm font-medium text-slate-100">{action.label}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            {action.description ||
              "This action modifies your settings or conversation history. Please confirm to proceed."}
          </p>

          <dl className="mt-4 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Action Type</dt>
              <dd className="font-mono text-slate-200">{action.type}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Target</dt>
              <dd className="font-mono text-slate-200">{action.destination}</dd>
            </div>
            {action.payload && Object.keys(action.payload).length > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Parameters</dt>
                <dd className="font-mono text-amber-200">
                  {JSON.stringify(action.payload)}
                </dd>
              </div>
            )}
          </dl>

          <form method="dialog" className="mt-6 flex items-center justify-end gap-3">
            <button
              type="submit"
              value="cancel"
              autoFocus
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              value="confirm"
              className="cursor-pointer rounded-xl border border-amber-300/45 bg-amber-400/20 px-4 py-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/30"
            >
              Confirm &amp; Execute
            </button>
          </form>
        </div>
      )}
    </dialog>
  );
}
