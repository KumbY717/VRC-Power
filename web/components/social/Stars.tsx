"use client";

import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

/** Five stars showing a rating (whole stars; the number beside it carries the decimals). */
export function StarRow({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  const full = Math.round(value);
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= full ? "text-sun" : "text-line"} fill="currentColor" />
      ))}
    </span>
  );
}

export const RATING_WORDS = ["", "Not great", "Okay", "Good", "Really good", "Loved it!"];

/** Big tappable stars for giving a rating. */
export function StarPicker({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div>
      <div role="radiogroup" aria-label="Your rating" className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}`}
            disabled={disabled}
            onClick={() => onChange(n)}
            className="grid h-11 w-11 place-items-center rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:opacity-50"
          >
            <Star size={32} className={n <= value ? "text-sun" : "text-line"} fill="currentColor" />
          </button>
        ))}
      </div>
      <p className="h-5 text-sm font-bold text-sun" aria-live="polite">{RATING_WORDS[value] ?? ""}</p>
    </div>
  );
}
