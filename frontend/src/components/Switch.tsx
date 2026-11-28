"use client";

/** An on/off switch. On: the knob sits on the right and the track is green. Off: the knob sits on the left. */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  size = "md",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** What the switch turns on and off, read by screen readers and shown on hover. */
  label: string;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  const track = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const knob = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  const moved = size === "sm" ? "translate-x-4" : "translate-x-5";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex ${track} shrink-0 items-center rounded-full border p-px transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] disabled:opacity-60 disabled:cursor-wait ${
        checked ? "bg-green-500 border-green-500" : "bg-[var(--bg-subtle)] border-[var(--border-color)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`${knob} rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-transform duration-200 ${
          checked ? moved : "translate-x-0"
        }`}
      />
    </button>
  );
}
