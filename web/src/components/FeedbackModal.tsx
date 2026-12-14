"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, MessageSquarePlus, Send, X } from "lucide-react";

const CATEGORIES = [
  { value: "DATA_ERROR", label: "Errore nei dati / risultato / palestra" },
  { value: "BUG", label: "Bug tecnico dell'interfaccia" },
  { value: "SUGGESTION", label: "Suggerimento o nuova funzione" },
  { value: "OTHER", label: "Altro" },
];

export function FeedbackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [category, setCategory] = useState("DATA_ERROR");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState(""); // honeypot anti-spam
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleClose = () => {
    setError(null);
    setSubmitted(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (message.trim().length < 5) {
      setError("Scrivi almeno 5 caratteri per descrivere la segnalazione.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          message: message.trim(),
          contact: contact.trim() || undefined,
          pageUrl:
            typeof window !== "undefined"
              ? `${window.location.pathname}${window.location.search}`
              : undefined,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data.error === "string"
            ? data.error
            : "Impossibile inviare la segnalazione."
        );
        return;
      }
      setSubmitted(true);
      setMessage("");
      setContact("");
      setWebsite("");
    } catch {
      setError("Errore di rete. Riprova tra qualche istante.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <button
        type="button"
        aria-label="Chiudi modale feedback"
        onClick={handleClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
      />

      <div className="relative z-10 w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400">
              <MessageSquarePlus className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="feedback-modal-title"
                className="text-sm font-extrabold text-slate-900 dark:text-slate-100"
              >
                Segnala un errore o suggerisci una modifica
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Invio anonimo, nessuna registrazione richiesta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Chiudi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center dark:border-blue-900 dark:bg-blue-950/40">
            <CheckCircle2 className="mx-auto h-8 w-8 text-blue-700 dark:text-blue-400" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Grazie per il tuo contributo!
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                La segnalazione è stata registrata correttamente.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="mt-1 inline-flex items-center justify-center rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Chiudi
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {/* Honeypot anti-spam invisibile */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="vb-website">Website</label>
              <input
                id="vb-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="vb-feedback-category"
                className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Tipo di segnalazione
              </label>
              <select
                id="vb-feedback-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-500"
              >
                {CATEGORIES.map((c) => (
                  <option
                    key={c.value}
                    value={c.value}
                    className="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="vb-feedback-message"
                className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Dettagli *
              </label>
              <textarea
                id="vb-feedback-message"
                required
                rows={4}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Es. Indirizzo palestra errato, risultato da aggiornare, campionato mancante..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="vb-feedback-contact"
                className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Contatto (opzionale)
              </label>
              <input
                id="vb-feedback-contact"
                type="text"
                maxLength={200}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Email o Telegram se desideri una risposta"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? "Invio..." : "Invia segnalazione"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
