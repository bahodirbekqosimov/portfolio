"use client";

import React, { useState } from "react";
import { Plus, Smile } from "lucide-react";
import { EmojiOut, ReactionSummary } from "@/types/api";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import LoginPromptModal from "@/components/LoginPromptModal";
import { EmojiGrid } from "@/components/EmojiGrid";
import { useSiteEmojis } from "@/components/EmojiText";

/** The picker's grid; the full emoji list (~1700) is loaded only when the picker is first opened. */
function ReactionPicker({ selectedId, onPick }: { selectedId: number | null; onPick: (emoji: EmojiOut) => void }) {
  const emojis = useSiteEmojis();
  return <EmojiGrid large emojis={emojis} selectedId={selectedId} onPick={onPick} />;
}

interface BlogReactionsProps {
  slug: string;
  initialReactions: ReactionSummary[];
}

export default function BlogReactions({
  slug,
  initialReactions,
}: BlogReactionsProps) {
  const { isAuthenticated } = useAuth();
  const [reactions, setReactions] = useState<ReactionSummary[]>(initialReactions);
  const [showPicker, setShowPicker] = useState(false);
  const [loadingEmojiId, setLoadingEmojiId] = useState<number | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const closePicker = () => setShowPicker(false);

  // A user has at most one reaction per post; highlight it in the picker.
  const myEmojiId = reactions.find((r) => r.reacted_by_me)?.emoji_id ?? null;

  const handleToggleReaction = async (emojiId: number) => {
    if (!isAuthenticated) {
      setShowLoginModal(true);
      return;
    }

    setLoadingEmojiId(emojiId);
    closePicker();
    try {
      const res = await api.post<{ reacted: boolean; reactions: ReactionSummary[] }>(
        `/api/v1/blog_posts/${slug}/reactions/`,
        { emoji_id: emojiId }
      );
      setReactions(res.reactions);
    } catch (err) {
      console.error("Failed to toggle reaction:", err);
    } finally {
      setLoadingEmojiId(null);
    }
  };

  // Only display reactions where count > 0
  const activeReactions = reactions.filter((r) => r.count > 0);

  return (
    <div className="flex flex-wrap items-center gap-2 py-4">
      <LoginPromptModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        title="Sign In to React"
        message="Please sign in to react to this article and join the community."
      />

      {/* Render existing reactions with count > 0 */}
      {activeReactions.map((r) => (
        <button
          key={r.emoji_id}
          onClick={() => handleToggleReaction(r.emoji_id)}
          disabled={loadingEmojiId === r.emoji_id}
          className={`inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full text-sm sm:text-base font-semibold border transition-all ${
            r.reacted_by_me
              ? "bg-orange-500/15 border-orange-500 text-orange-500 shadow-sm"
              : "border-[var(--border-color)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)]"
          }`}
          title={`React with ${r.name}`}
        >
          {r.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.image} alt={r.name} className="w-8 h-8 object-contain inline-block" />
          ) : (
            <span>{r.name}</span>
          )}
          <span className="tabular-nums">{r.count}</span>
        </button>
      ))}

      {/* Add Reaction Button */}
      <div className="relative">
        <button
          onClick={() => {
            if (!isAuthenticated) {
              setShowLoginModal(true);
            } else {
              setShowPicker(!showPicker);
            }
          }}
          className="inline-flex items-center gap-1.5 h-11 px-4 rounded-full text-sm sm:text-base font-medium border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)] text-[var(--text-muted)] hover:text-orange-500 transition-colors"
          title="Add a reaction"
        >
          <Smile className="w-5 h-5" />
          <span>React</span>
          <Plus className="w-3 h-3" />
        </button>

        {/* Emoji picker popup: section tabs, search, scrolls inside */}
        {showPicker && (
          <>
            <div className="fixed inset-0 z-30" onClick={closePicker} />
            <div
              className="absolute left-0 bottom-full mb-2 w-[min(24rem,calc(100vw-2rem))] p-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-xl z-40 animate-in fade-in zoom-in-95"
              onKeyDown={(e) => e.key === "Escape" && closePicker()}
            >
              <ReactionPicker selectedId={myEmojiId} onPick={(emoji) => handleToggleReaction(emoji.id)} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
