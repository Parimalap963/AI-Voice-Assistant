"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Lock, X } from "lucide-react";

interface AuthDialogProps {
  open: boolean;
  supabase: SupabaseClient | null;
  onClose: () => void;
}

export function AuthDialog({ open, supabase, onClose }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const emailId = useId();
  const passwordId = useId();
  const nameId = useId();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "error" | "ok"; text: string } | null>(
    null,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setFeedback(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;

    setBusy(true);
    setFeedback(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setFeedback({ kind: "error", text: error.message });
        } else {
          setPassword("");
          onClose();
        }
      } else {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: displayName.trim() || undefined },
          },
        });
        if (error) {
          setFeedback({ kind: "error", text: error.message });
        } else {
          setFeedback({
            kind: "ok",
            text: "Account created. Check your inbox if email confirmation is enabled in Supabase.",
          });
          setPassword("");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="jarvis-dialog"
    >
      <div className="glass-panel rounded-2xl border border-slate-700/80 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/12 text-sky-200">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 id={titleId} className="font-display text-lg font-semibold text-slate-100">
              {supabase
                ? mode === "signin"
                  ? "Sign In to JARVIS"
                  : "Create Concierge Account"
                : "Supabase Not Configured"}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!supabase ? (
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
            <p>
              Authentication and cloud conversation history require Supabase environment
              variables on the server and client.
            </p>
            <ul className="space-y-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs text-sky-200">
              <li>NEXT_PUBLIC_SUPABASE_URL</li>
              <li>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</li>
              <li>SUPABASE_SECRET_KEY</li>
            </ul>
            <p className="text-xs text-slate-400">
              Run <code className="text-slate-200">supabase/schema.sql</code> in the
              Supabase SQL Editor to create tables and Row Level Security policies.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="flex rounded-xl border border-slate-800 bg-slate-950/60 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setFeedback(null);
                }}
                className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  mode === "signin"
                    ? "bg-sky-500/20 text-sky-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setFeedback(null);
                }}
                className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  mode === "signup"
                    ? "bg-sky-500/20 text-sky-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === "signup" && (
              <div className="space-y-1.5">
                <label htmlFor={nameId} className="block text-xs font-medium text-slate-300">
                  Display Name
                </label>
                <input
                  id={nameId}
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="name"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor={emailId} className="block text-xs font-medium text-slate-300">
                Email Address
              </label>
              <input
                id={emailId}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={passwordId}
                className="block text-xs font-medium text-slate-300"
              >
                Password
              </label>
              <input
                id={passwordId}
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            {feedback && (
              <p
                role={feedback.kind === "error" ? "alert" : "status"}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  feedback.kind === "error"
                    ? "border-rose-400/35 bg-rose-500/12 text-rose-200"
                    : "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full cursor-pointer rounded-xl border border-sky-400/40 bg-sky-500/20 py-2.5 text-sm font-medium text-sky-50 transition-colors hover:bg-sky-500/30 disabled:opacity-60"
            >
              {busy
                ? "Please wait..."
                : mode === "signin"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}
