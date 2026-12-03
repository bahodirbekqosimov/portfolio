"use client";

/* Google Translate inside the blog editor, so writing posts in English never means leaving the site.
   The browser asks Google itself (the admin's own connection). If that is blocked (an ad blocker, the network,
   too many requests), the site's backend asks instead: POST /api/v1/admin/translate/. */
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Check, Copy, Languages, LoaderCircle, Plus, X } from "lucide-react";
import { api } from "@/lib/api";

const LANGUAGES: { code: string; name: string }[] = [
  { code: "en", name: "English" },
  { code: "uz", name: "Uzbek" },
  { code: "ru", name: "Russian" },
  { code: "tr", name: "Turkish" },
  { code: "de", name: "German" },
  { code: "fr", name: "French" },
  { code: "es", name: "Spanish" },
  { code: "ar", name: "Arabic" },
  { code: "ko", name: "Korean" },
  { code: "ja", name: "Japanese" },
  { code: "zh-CN", name: "Chinese" },
];
const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

/** The longest text one request takes (the backend refuses more). */
const MAX_CHARS = 5000;

type Translation = { text: string; detected: string | null };

const GOOGLE = "https://translate.googleapis.com/translate_a/single";
/* After the first failed direct request, this page load goes through the backend. "Try again" resets it. */
let askGoogleDirectly = true;

async function fromGoogle(text: string, source: string, target: string, signal: AbortSignal): Promise<Translation> {
  const query = new URLSearchParams({ client: "gtx", dt: "t", sl: source, tl: target });
  const response = await fetch(`${GOOGLE}?${query}`, {
    method: "POST",
    body: new URLSearchParams({ q: text }),
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error(`Google answered ${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body) || !Array.isArray(body[0])) throw new Error("Unexpected answer from Google");
  const translated = (body[0] as unknown[])
    .map((part) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
    .join("");
  return { text: translated, detected: typeof body[2] === "string" ? body[2] : null };
}

async function translateText(text: string, source: string, target: string, signal: AbortSignal): Promise<Translation> {
  if (askGoogleDirectly) {
    try {
      return await fromGoogle(text, source, target, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      askGoogleDirectly = false;
    }
  }
  return api.post<Translation>("/api/v1/admin/translate/", { text, source, target }, { signal });
}

const selectClass =
  "max-w-[9.5rem] py-1.5 pl-2 pr-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-main)] focus:outline-none focus:ring-1 focus:ring-orange-500";
const smallButton =
  "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-orange-500/60 hover:text-orange-500 disabled:opacity-40 disabled:pointer-events-none transition-colors";

/** Options for a language select; a code outside the list (e.g. a detected one) is shown too. */
function languageOptions(value: string) {
  const list = LANGUAGES.some((l) => l.code === value) || value === "auto" ? LANGUAGES : [...LANGUAGES, { code: value, name: value }];
  return list.map((l) => (
    <option key={l.code} value={l.code}>
      {l.name}
    </option>
  ));
}

/** A button that does something with the finished translation, e.g. "Add as text block" or "Use as title". */
export type TranslateAction = {
  label: string;
  /** Shown for a moment after the button was pressed, e.g. "Added". */
  done: string;
  /** Tooltip saying what the button does. */
  title: string;
  run: (translation: string) => void;
};

/**
 * Translator for writing posts: type or paste on the left, the translation appears on the right while typing.
 * The translation can be copied, or handed to `action`. "docked" spans the bottom of the post editor; "card" sits
 * inside a form.
 */
export function TranslatePanel({
  open,
  onClose,
  action,
  variant = "docked",
}: {
  open: boolean;
  onClose: () => void;
  action?: TranslateAction;
  variant?: "docked" | "card";
}) {
  const [source, setSource] = useState("auto");
  const [target, setTarget] = useState("en");
  const [input, setInput] = useState("");
  const [result, setResult] = useState<Translation | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  const [attempt, setAttempt] = useState(0);
  const [flash, setFlash] = useState<"copied" | "done" | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const flashTimer = useRef<number | undefined>(undefined);

  // Translate while typing, after a short pause (like Google Translate). A newer request cancels the older one.
  useEffect(() => {
    if (!input.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("busy");
      try {
        setResult(await translateText(input, source, target, controller.signal));
        setStatus("idle");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [input, source, target, attempt]);

  // Opening the panel with the button puts the cursor in it; a panel that is simply still open from last time
  // does not grab the cursor (on a phone that would pop up the keyboard).
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) inputRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const hasText = input.trim() !== "";
  const busy = hasText && status === "busy";
  const failed = hasText && status === "error";
  // While typing the previous translation stays (dimmed) until the new one comes; after a failure it is hidden,
  // so an old translation is never taken for the new text.
  const shown = hasText && !failed ? (result?.text ?? "") : "";
  const detected = hasText && !failed && source === "auto" ? (result?.detected ?? null) : null;

  const showFlash = (kind: "copied" | "done") => {
    setFlash(kind);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1600);
  };

  /* Swap like Google Translate: the languages trade places and the translation becomes the text to translate. */
  const swap = () => {
    let from = source === "auto" ? detected : source;
    if (!from || from === target) from = target === "en" ? "uz" : "en";
    setSource(target);
    setTarget(from);
    if (shown) setInput(shown);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown);
      showFlash("copied");
    } catch {
      /* clipboard blocked: the text can still be selected and copied by hand */
    }
  };

  return (
    <section
      aria-label="Google Translate"
      className={`bg-[var(--bg-subtle)] space-y-2.5 ${
        variant === "docked"
          ? "border-t border-[var(--border-color)] p-3 sm:px-6 sm:py-4 max-h-[40vh] sm:max-h-[45vh] overflow-y-auto"
          : "rounded-xl border border-[var(--border-color)] p-3"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-main)] mr-auto">
          <Languages className="w-4 h-4 text-orange-500" />
          Google Translate
        </span>
        <div className="flex items-center gap-1.5">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            aria-label="Translate from"
            className={selectClass}
          >
            <option value="auto">{detected ? `${languageName(detected)} (detected)` : "Detect language"}</option>
            {languageOptions(source)}
          </select>
          <button
            type="button"
            onClick={swap}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-orange-500 hover:bg-orange-500/10 transition-colors"
            title="Swap languages"
            aria-label="Swap languages"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label="Translate to"
            className={selectClass}
          >
            {languageOptions(target)}
          </select>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
          title="Close translator"
          aria-label="Close translator"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <div className="relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={MAX_CHARS}
              rows={3}
              placeholder="Type or paste text to translate…"
              aria-label="Text to translate"
              className="block w-full min-h-[4.5rem] sm:min-h-[6.5rem] p-2.5 pr-8 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-subtle)] focus:outline-none focus:ring-1 focus:ring-orange-500 resize-y"
            />
            {input && (
              <button
                type="button"
                onClick={() => {
                  setInput("");
                  inputRef.current?.focus();
                }}
                className="absolute top-1.5 right-1.5 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)]"
                title="Clear text"
                aria-label="Clear text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="text-right text-[10px] text-[var(--text-subtle)] tabular-nums">
            {input.length} / {MAX_CHARS}
          </div>
        </div>

        <div className="space-y-1.5">
          <div
            aria-live="polite"
            aria-label="Translation"
            className={`min-h-[4.5rem] sm:min-h-[6.5rem] p-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm whitespace-pre-wrap break-words transition-opacity ${
              busy ? "opacity-60" : ""
            } ${shown ? "text-[var(--text-main)]" : "text-[var(--text-subtle)]"}`}
          >
            {shown || (busy ? "Translating…" : "Translation")}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-muted)] min-h-[1rem]">
              {busy ? (
                <span className="inline-flex items-center gap-1">
                  <LoaderCircle className="w-3 h-3 animate-spin" /> Translating…
                </span>
              ) : failed ? (
                <span className="text-red-500">
                  Could not translate.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      askGoogleDirectly = true;
                      setAttempt((n) => n + 1);
                    }}
                    className="underline underline-offset-2 font-semibold"
                  >
                    Try again
                  </button>
                </span>
              ) : null}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={copy} disabled={!shown} className={smallButton}>
                {flash === "copied" ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                {flash === "copied" ? "Copied" : "Copy"}
              </button>
              {action && (
                <button
                  type="button"
                  onClick={() => {
                    action.run(shown);
                    showFlash("done");
                  }}
                  disabled={!shown}
                  className={smallButton}
                  title={action.title}
                >
                  {flash === "done" ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Plus className="w-3.5 h-3.5" />}
                  {flash === "done" ? action.done : action.label}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
