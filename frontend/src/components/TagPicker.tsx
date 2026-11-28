"use client";

/* Multi-select for post tags: tick any number of existing tags in the list, or type a new name and press Enter
   (or comma) to add it. New tags are created by the backend when the post is saved. */
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";

export type TagChoice = { name: string; posts_count?: number };

/** The same clean-up the backend does, so "#Python " and "python" are one tag. */
export const normalizeTag = (raw: string) => raw.trim().replace(/^#+/, "").trim().toLowerCase();

type Row = { kind: "create"; name: string } | { kind: "tag"; tag: TagChoice; isNew: boolean };

const GAP = 6;
const MARGIN = 8;
const MAX_HEIGHT = 340;

/* The list floats above the page (it is not inside the field's box), so a scrolling editor can never cut it off.
   It opens below the field, or above it when there is more room there, and follows the field while scrolling. */
function place(popup: HTMLElement, field: HTMLElement) {
  const r = field.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - GAP - MARGIN;
  const above = r.top - GAP - MARGIN;
  const downwards = below >= 240 || below >= above;
  popup.style.left = `${Math.max(MARGIN, r.left)}px`;
  popup.style.width = `${Math.min(r.width, window.innerWidth - 2 * MARGIN)}px`;
  popup.style.maxHeight = `${Math.max(160, Math.min(MAX_HEIGHT, downwards ? below : above))}px`;
  popup.style.top = downwards ? `${r.bottom + GAP}px` : "";
  popup.style.bottom = downwards ? "" : `${window.innerHeight - r.top + GAP}px`;
}

export function TagPicker({
  value,
  onChange,
  options,
  placeholder = "Choose tags…",
}: {
  /** Selected tag names. */
  value: string[];
  onChange: (next: string[]) => void;
  /** Every existing tag. */
  options: TagChoice[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const selected = useMemo(() => new Set(value), [value]);
  const typed = normalizeTag(query);

  // Tags picked here that are not saved yet come first, then every existing tag.
  const rows = useMemo<Row[]>(() => {
    const known = new Set(options.map((o) => o.name));
    const all: Row[] = [
      ...value.filter((name) => !known.has(name)).map((name): Row => ({ kind: "tag", tag: { name }, isNew: true })),
      ...options.map((tag): Row => ({ kind: "tag", tag, isNew: false })),
    ];
    const matching = typed ? all.filter((row) => row.kind === "tag" && row.tag.name.includes(typed)) : all;
    const exists = all.some((row) => row.kind === "tag" && row.tag.name === typed);
    return typed && !exists ? [{ kind: "create", name: typed }, ...matching] : matching;
  }, [options, value, typed]);

  const toggle = (name: string) => onChange(selected.has(name) ? value.filter((n) => n !== name) : [...value, name]);
  const add = (name: string) => {
    if (name && !selected.has(name)) onChange([...value, name]);
  };
  const remove = (name: string) => onChange(value.filter((n) => n !== name));

  const close = (focusToggle = false) => {
    setOpen(false);
    setQuery("");
    setActive(-1);
    if (focusToggle) toggleRef.current?.focus();
  };

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  // Keep the floating list next to the field: on open, while anything scrolls, and when the window resizes.
  useLayoutEffect(() => {
    if (!open) return;
    const follow = () => {
      if (popup.current && field.current) place(popup.current, field.current);
    };
    follow();
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  // A tap anywhere outside the field and the list closes the list.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const target = e.target as Node;
      if (root.current?.contains(target) || popup.current?.contains(target)) return;
      setOpen(false);
      setQuery("");
      setActive(-1);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // Keep the row picked with the arrow keys in view.
  useEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!rows.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 ? (step > 0 ? 0 : rows.length - 1) : (i + step + rows.length) % rows.length));
    } else if (e.key === "Enter" || e.key === ",") {
      // Enter adds exactly what was typed (an existing tag or a new one); with a row picked by arrows, toggles it.
      e.preventDefault();
      const row = active >= 0 ? rows[active] : null;
      if (row) {
        if (row.kind === "create") add(row.name);
        else toggle(row.tag.name);
      } else {
        add(typed);
      }
      setQuery("");
      setActive(-1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Backspace" && !query && value.length) {
      remove(value[value.length - 1]);
    } else if (e.key === "Tab") {
      // back on the field first, so Tab carries on to the next field of the form
      close(true);
    }
  };

  return (
    <div ref={root} className="relative">
      <div
        ref={field}
        onClick={() => setOpen(true)}
        className={`flex flex-wrap items-center gap-1.5 min-h-[42px] py-1.5 pl-2 pr-1 rounded-xl border bg-[var(--bg-subtle)] cursor-pointer transition-colors ${
          open ? "border-orange-500 ring-1 ring-orange-500" : "border-[var(--border-color)] hover:border-orange-500/50"
        }`}
      >
        {value.length === 0 && <span className="px-1 text-xs text-[var(--text-subtle)]">{placeholder}</span>}
        {value.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded bg-orange-500/15 text-orange-500 text-xs font-medium"
          >
            #{name}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                remove(name);
              }}
              className="p-0.5 rounded hover:text-red-500"
              aria-label={`Remove tag ${name}`}
              title="Remove"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <button
          ref={toggleRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (open) close();
            else setOpen(true);
          }}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={open ? "Close tag list" : "Choose tags"}
          className="ml-auto p-1 rounded-lg text-[var(--text-muted)] hover:text-orange-500"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open &&
        createPortal(
          <div
            ref={popup}
            style={{ position: "fixed" }}
            className="z-[60] flex flex-col gap-1.5 p-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl"
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                maxLength={150}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(-1);
                }}
                onKeyDown={onSearchKey}
                placeholder="Search, or type a new tag and press Enter"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                aria-label="Search or add a tag"
                className="w-full pl-8 pr-2 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-subtle)] focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <ul
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label="Tags"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-0.5"
            >
              {rows.map((row, i) => {
                const highlighted = i === active;
                const base = `flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer select-none ${
                  highlighted ? "bg-orange-500/10" : "hover:bg-[var(--bg-subtle)]"
                }`;
                if (row.kind === "create") {
                  return (
                    <li
                      key="__create"
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={false}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        add(row.name);
                        setQuery("");
                        setActive(-1);
                        searchRef.current?.focus();
                      }}
                      className={`${base} text-orange-500 font-semibold`}
                    >
                      <Plus className="w-4 h-4" />
                      <span className="flex-1 truncate">Add new tag #{row.name}</span>
                      <kbd className="px-1.5 py-0.5 rounded border border-[var(--border-color)] text-[9px] font-sans text-[var(--text-muted)]">
                        Enter
                      </kbd>
                    </li>
                  );
                }
                const isSelected = selected.has(row.tag.name);
                return (
                  <li
                    key={row.tag.name}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      toggle(row.tag.name);
                      searchRef.current?.focus();
                    }}
                    className={base}
                  >
                    <span
                      className={`flex items-center justify-center w-4 h-4 rounded border shrink-0 transition-colors ${
                        isSelected ? "bg-orange-600 border-orange-600 text-white" : "border-[var(--border-color)]"
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 truncate text-[var(--text-main)]">#{row.tag.name}</span>
                    {row.isNew ? (
                      <span className="text-[10px] font-semibold text-orange-500">new</span>
                    ) : typeof row.tag.posts_count === "number" ? (
                      <span className="text-[10px] text-[var(--text-subtle)] tabular-nums" title="Posts with this tag">
                        {row.tag.posts_count}
                      </span>
                    ) : null}
                  </li>
                );
              })}
              {rows.length === 0 && (
                <li className="px-2 py-4 text-center text-xs text-[var(--text-muted)]">
                  No tags yet. Type a name and press Enter.
                </li>
              )}
            </ul>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-color)] text-[11px] text-[var(--text-muted)]">
              <span>{value.length} selected</span>
              <button
                type="button"
                onClick={() => close(true)}
                className="px-2.5 py-1 rounded-lg font-semibold text-orange-500 hover:bg-orange-500/10"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
