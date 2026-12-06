"use client";

/* Bell in the header for signed-in readers: new blog posts since they last opened it.
   Opening it marks them seen (the dots stay until it closes, so the reader can see which ones were new). */
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import type { NotificationsOut } from "@/types/api";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function NotificationBell({ align = "right" }: { align?: "left" | "right" }) {
  const pathname = usePathname();
  const [data, setData] = useState<NotificationsOut | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // The "seen" request from the last opening: a reload waits for it, or the old count could come back.
  const seenRequest = useRef<Promise<unknown>>(Promise.resolve());

  const load = useCallback(async () => {
    try {
      await seenRequest.current;
      setData(await api.get<NotificationsOut>("/api/v1/notifications/"));
    } catch {
      /* signed out or offline: the bell just shows no count */
    }
  }, []);

  // On page change and when the tab comes back into view.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API, sets state when it answers
    load();
  }, [load, pathname]);
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  /** Every way of closing ends here: the list reloads, so the "new" dots go. */
  const close = useCallback(() => {
    setOpen(false);
    load();
  }, [load]);

  // A tap outside closes the list.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, close]);

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    setOpen(true);
    if (data?.unread) {
      // Seen now; the count goes, the "new" dots stay until the list is closed and reloaded.
      setData({ ...data, unread: 0 });
      seenRequest.current = api.post("/api/v1/notifications/seen/").catch(() => {});
    }
  };

  const unread = data?.unread ?? 0;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications: ${unread} new post${unread === 1 ? "" : "s"}` : "Notifications"}
        aria-expanded={open}
        title="New posts"
        className="relative p-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold leading-[18px] text-center tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`max-md:fixed max-md:inset-x-4 max-md:top-16 md:absolute ${
            align === "right" ? "md:right-0" : "md:left-0"
          } md:mt-2 md:w-80 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-xl z-50 animate-in fade-in zoom-in-95`}
        >
          <div className="px-4 py-3 border-b border-[var(--border-color)] text-sm font-bold text-[var(--text-main)]">
            New posts
          </div>
          {!data || data.items.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">No posts yet.</div>
          ) : (
            <ul className="max-h-80 overflow-y-auto overscroll-contain py-1">
              {data.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/blog/${item.slug}`}
                    onClick={close}
                    className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors"
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${item.unread ? "bg-orange-500" : "bg-transparent"}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span
                        className={`block text-sm leading-snug line-clamp-2 ${
                          item.unread ? "font-semibold text-[var(--text-main)]" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {item.title}
                        {item.unread && <span className="sr-only"> (new)</span>}
                      </span>
                      <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">
                        {formatDate(item.published_at)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/blog/profile"
            onClick={close}
            className="block px-4 py-2.5 border-t border-[var(--border-color)] text-xs text-[var(--text-muted)] hover:text-orange-500"
          >
            Email settings
          </Link>
        </div>
      )}
    </div>
  );
}
