"use client";

/* Opened from the link in a new-post email: stops those emails, no sign-in needed. */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoaderCircle, MailCheck, MailX } from "lucide-react";
import { api } from "@/lib/api";

export default function UnsubscribeClient() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"working" | "done" | "invalid">(token ? "working" : "invalid");

  useEffect(() => {
    if (!token) return;
    let alive = true;
    api
      .post(`/api/v1/notifications/unsubscribe/?token=${encodeURIComponent(token)}`)
      .then(() => alive && setState("done"))
      .catch(() => alive && setState("invalid"));
    return () => {
      alive = false;
    };
  }, [token]);

  return (
    <div className="p-8 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-sm text-center space-y-4">
      {state === "working" ? (
        <>
          <LoaderCircle className="w-10 h-10 mx-auto text-orange-500 animate-spin" />
          <p className="text-sm text-[var(--text-muted)]">Updating your email settings…</p>
        </>
      ) : state === "done" ? (
        <>
          <MailX className="w-10 h-10 mx-auto text-orange-500" />
          <h1 className="text-xl font-bold text-[var(--text-main)]">You will not get emails about new posts</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Changed your mind? Turn them back on in your profile at any time.
          </p>
          <Link
            href="/blog/profile"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
          >
            <MailCheck className="w-4 h-4" />
            Email settings
          </Link>
        </>
      ) : (
        <>
          <MailX className="w-10 h-10 mx-auto text-[var(--text-muted)]" />
          <h1 className="text-xl font-bold text-[var(--text-main)]">This link does not work</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Sign in and turn off &ldquo;Email me about new posts&rdquo; in your profile instead.
          </p>
          <Link
            href="/blog/profile"
            className="inline-block px-4 py-2 rounded-xl text-sm font-semibold border border-[var(--border-color)] text-[var(--text-main)]"
          >
            Open profile
          </Link>
        </>
      )}
    </div>
  );
}
