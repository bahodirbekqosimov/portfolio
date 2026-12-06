"use client";

/* The inside of every emoji picker (post reactions, comments, the blog editor): a search over all emojis,
   section tabs on top (like Telegram) and the emojis grouped under their section headings.
   Emojis without a section are shown last, under "Other". */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { EmojiOut, EmojiSectionOut } from "@/types/api";
import { api } from "@/lib/api";

/* Sections are loaded once per page and shared by every picker. */
let sectionsPromise: Promise<EmojiSectionOut[]> | null = null;
function loadSections(): Promise<EmojiSectionOut[]> {
  sectionsPromise ??= api.get<EmojiSectionOut[]>("/api/v1/emoji_sections/").catch(() => {
    sectionsPromise = null;
    return [];
  });
  return sectionsPromise;
}

/** Emoji sections in picker order (empty while loading, or when there are none). */
export function useEmojiSections(): EmojiSectionOut[] {
  const [list, setList] = useState<EmojiSectionOut[]>([]);
  useEffect(() => {
    let alive = true;
    loadSections().then((items) => alive && setList(items));
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

type Group = { key: string; name: string; emojis: EmojiOut[] };

/** Emojis grouped by section in section order; the unsorted ones last under "Other". Empty sections are left out. */
export function groupEmojis(emojis: EmojiOut[], sections: EmojiSectionOut[]): Group[] {
  const byId = new Map<number, Group>(
    sections.map((section) => [section.id, { key: `s${section.id}`, name: section.name, emojis: [] }])
  );
  const other: Group = { key: "other", name: sections.length ? "Other" : "Emojis", emojis: [] };
  for (const emoji of emojis) {
    const group = emoji.section_id != null ? byId.get(emoji.section_id) : undefined;
    (group ?? other).emojis.push(emoji);
  }
  return [...byId.values(), other].filter((group) => group.emojis.length > 0);
}

export function EmojiGrid({
  emojis,
  onPick,
  selectedId = null,
  large = false,
}: {
  emojis: EmojiOut[];
  onPick: (emoji: EmojiOut) => void;
  /** Highlighted emoji (e.g. the reaction the reader already gave). */
  selectedId?: number | null;
  /** Bigger emojis (post reactions). */
  large?: boolean;
}) {
  const sections = useEmojiSections();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  // Section blocks (not their sticky headings, whose position changes while they stick).
  const blocks = useRef<(HTMLElement | null)[]>([]);
  // Where a tab click scrolled to: that scroll keeps the clicked tab lit, even for the last sections, which
  // cannot reach the top. The next scroll by the reader recomputes the tab.
  const jumpTop = useRef<number | null>(null);

  const groups = useMemo(() => groupEmojis(emojis, sections), [emojis, sections]);
  const query = search.trim().toLowerCase();
  const matches = useMemo(
    () => (query ? emojis.filter((emoji) => emoji.name.toLowerCase().includes(query)) : []),
    [emojis, query]
  );
  const showTabs = !query && groups.length > 1;

  // A new search starts from the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [query]);

  /** The tab of the section whose heading was scrolled past last. */
  const onScroll = () => {
    const box = scroller.current;
    if (!box || !showTabs) return;
    if (jumpTop.current !== null && Math.abs(box.scrollTop - jumpTop.current) < 2) return;
    jumpTop.current = null;
    let current = 0;
    blocks.current.slice(0, groups.length).forEach((block, i) => {
      if (block && block.offsetTop <= box.scrollTop + 8) current = i;
    });
    setActive(current);
  };

  const jumpTo = (index: number) => {
    const block = blocks.current[index];
    const box = scroller.current;
    if (!block || !box) return;
    jumpTop.current = Math.min(block.offsetTop, box.scrollHeight - box.clientHeight);
    box.scrollTo({ top: block.offsetTop });
    setActive(index);
  };

  const button = (emoji: EmojiOut) => (
    <button
      key={emoji.id}
      type="button"
      // keep the cursor where it is in the text field the emoji goes into
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => onPick(emoji)}
      className={`aspect-square rounded-lg flex items-center justify-center transition-colors ${
        emoji.id === selectedId ? "bg-orange-500/20 ring-1 ring-orange-500" : "hover:bg-orange-500/10"
      }`}
      title={emoji.name}
      aria-label={emoji.name}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={emoji.image} alt="" loading="lazy" draggable={false} className={`${large ? "w-9 h-9" : "w-6 h-6"} object-contain`} />
    </button>
  );

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="search"
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search emoji…"
          aria-label="Search emoji"
          className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:ring-1 focus:ring-orange-500"
        />
      </div>

      {showTabs && (
        <div className="flex gap-0.5 overflow-x-auto overscroll-contain [scrollbar-width:none] border-b border-[var(--border-color)] pb-1">
          {groups.map((group, i) => (
            <button
              key={group.key}
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => jumpTo(i)}
              title={group.name}
              aria-label={group.name}
              aria-current={i === active ? "true" : undefined}
              className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                i === active ? "bg-orange-500/15 ring-1 ring-orange-500/60" : "opacity-60 hover:opacity-100 hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={group.emojis[0].image} alt="" draggable={false} className="w-5 h-5 object-contain" />
            </button>
          ))}
        </div>
      )}

      <div ref={scroller} onScroll={onScroll} className={`relative ${large ? "h-72" : "h-60"} overflow-y-auto overscroll-contain pr-0.5`}>
        {emojis.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)]">Loading…</div>
        ) : query ? (
          matches.length ? (
            <div className={`grid ${large ? "grid-cols-7" : "grid-cols-8"} gap-0.5`}>{matches.map(button)}</div>
          ) : (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">No emoji found</div>
          )
        ) : (
          groups.map((group, i) => (
            <section
              key={group.key}
              aria-label={group.name}
              ref={(el) => {
                blocks.current[i] = el;
              }}
            >
              {groups.length > 1 && (
                <h3
                  className="sticky top-0 z-10 px-1 py-1 bg-[var(--bg-card)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {group.name}
                </h3>
              )}
              <div className={`grid ${large ? "grid-cols-7" : "grid-cols-8"} gap-0.5 pb-1`}>{group.emojis.map(button)}</div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
