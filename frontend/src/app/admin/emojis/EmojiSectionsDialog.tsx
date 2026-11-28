"use client";

/* Manage emoji sections: the tabs of every emoji picker, in this order. Add, rename, reorder, delete,
   and sort the standard emojis into the Unicode sections in one click. */
import React, { useState } from "react";
import { ArrowDown, ArrowUp, Layers, LoaderCircle, Plus, Trash2, WandSparkles, X } from "lucide-react";
import { api } from "@/lib/api";
import { confirmDialog } from "@/lib/dialog";
import type { EmojiAutoSortOut, EmojiSectionAdminOut } from "@/types/api";

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function EmojiSectionsDialog({
  sections,
  counts,
  unsorted,
  onClose,
  onChanged,
  onNotice,
}: {
  sections: EmojiSectionAdminOut[];
  /** Emojis per section id. */
  counts: Map<number, number>;
  /** Emojis without a section. */
  unsorted: number;
  onClose: () => void;
  /** Reload sections and emojis after a change. */
  onChanged: () => Promise<void>;
  onNotice: (message: string) => void;
}) {
  const [newName, setNewName] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await onChanged();
    } catch (err) {
      setError(errorText(err, "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const dropDraft = (id: number) =>
    setDrafts((all) => {
      const next = { ...all };
      delete next[id];
      return next;
    });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    run(async () => {
      await api.post("/api/v1/admin/emoji_sections/", { name });
      setNewName("");
    });
  };

  const rename = (section: EmojiSectionAdminOut) => {
    const name = (drafts[section.id] ?? section.name).trim();
    if (!name || name === section.name) {
      dropDraft(section.id);
      return;
    }
    run(async () => {
      await api.patch(`/api/v1/admin/emoji_sections/${section.id}/`, { name });
      dropDraft(section.id);
    });
  };

  const move = (index: number, step: -1 | 1) => {
    const ids = sections.map((section) => section.id);
    const other = index + step;
    if (other < 0 || other >= ids.length) return;
    [ids[index], ids[other]] = [ids[other], ids[index]];
    run(async () => {
      await api.post("/api/v1/admin/emoji_sections/reorder/", { ids });
    });
  };

  const remove = async (section: EmojiSectionAdminOut) => {
    const count = counts.get(section.id) ?? 0;
    const ok = await confirmDialog(
      count === 0
        ? "The section is empty."
        : count === 1
          ? 'Its emoji stays on the site and moves to "Unsorted".'
          : `Its ${count} emojis stay on the site and move to "Unsorted".`,
      { title: `Delete section "${section.name}"?`, confirmLabel: "Delete", danger: true }
    );
    if (!ok) return;
    run(async () => {
      await api.delete(`/api/v1/admin/emoji_sections/${section.id}/`);
    });
  };

  const autoSort = () =>
    run(async () => {
      const result = await api.post<EmojiAutoSortOut>("/api/v1/admin/emoji_sections/auto_sort/");
      const created = result.sections_created ? `, ${plural(result.sections_created, "new section")}` : "";
      const left = result.unmatched
        ? ` ${plural(result.unmatched, "emoji")} without a standard code (your own uploads) ${
            result.unmatched === 1 ? "stays" : "stay"
          } in "Unsorted".`
        : "";
      onNotice(
        result.sorted
          ? `Sorted ${plural(result.sorted, "emoji")} into sections${created}.${left}`
          : `Nothing to sort.${left}`
      );
    });

  const iconButton =
    "p-1.5 rounded-lg text-[var(--text-muted)] hover:text-orange-500 hover:bg-orange-500/10 disabled:opacity-30 disabled:pointer-events-none";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-color)]">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
              <Layers className="w-5 h-5 text-orange-500" />
              Emoji Sections
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Sections are the tabs of every emoji picker, in this order.
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-500">{error}</div>
          )}

          <div className="flex items-start gap-3 p-3 rounded-xl border border-orange-500/30 bg-orange-500/5">
            <div className="flex-1 text-xs text-[var(--text-muted)]">
              <div className="font-semibold text-[var(--text-main)]">Auto-sort standard emojis</div>
              Puts unsorted standard emojis into Smileys, People, Animals, Food, Travel, Activities, Objects, Symbols
              and Flags. Emojis you placed yourself are not moved; your own uploads stay unsorted.
            </div>
            <button
              type="button"
              onClick={autoSort}
              disabled={busy || unsorted === 0}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-40"
            >
              {busy ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <WandSparkles className="w-3.5 h-3.5" />}
              Auto-sort
            </button>
          </div>

          <ul className="space-y-1.5">
            {sections.map((section, index) => (
              <li
                key={section.id}
                className="flex items-center gap-1.5 p-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]"
              >
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={busy || index === 0}
                    className={iconButton}
                    title="Move up"
                    aria-label={`Move ${section.name} up`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={busy || index === sections.length - 1}
                    className={iconButton}
                    title="Move down"
                    aria-label={`Move ${section.name} down`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  value={drafts[section.id] ?? section.name}
                  onChange={(e) => setDrafts((all) => ({ ...all, [section.id]: e.target.value }))}
                  onBlur={() => rename(section)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      dropDraft(section.id);
                      e.currentTarget.blur();
                    }
                  }}
                  maxLength={50}
                  aria-label={`Name of section ${section.name}`}
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-transparent bg-transparent text-sm font-medium text-[var(--text-main)] hover:border-[var(--border-color)] focus:border-orange-500 focus:bg-[var(--bg-card)] focus:outline-none"
                />
                <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                  {plural(counts.get(section.id) ?? 0, "emoji")}
                </span>
                <button
                  type="button"
                  onClick={() => remove(section)}
                  disabled={busy}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 disabled:opacity-30"
                  title="Delete section"
                  aria-label={`Delete section ${section.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
            {sections.length === 0 && (
              <li className="p-4 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-color)] rounded-xl">
                No sections yet. Use Auto-sort, or add one below.
              </li>
            )}
          </ul>

          <p className="text-xs text-[var(--text-muted)]">
            Unsorted: <strong className="text-[var(--text-main)]">{plural(unsorted, "emoji")}</strong>
            {unsorted > 0 && " (shown last in pickers, under “Other”)"}.
          </p>
        </div>

        <form onSubmit={add} className="flex gap-2 p-5 border-t border-[var(--border-color)]">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={50}
            placeholder="New section name (e.g. Football)"
            aria-label="New section name"
            className="flex-1 min-w-0 p-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:ring-1 focus:ring-orange-500"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </div>
    </div>
  );
}
