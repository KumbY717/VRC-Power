"use client";

import { createContext, useContext } from "react";
import { ArrowLeft } from "lucide-react";
import { useClosing } from "./Motion";
import { cn } from "@/lib/cn";

/** Set to true by a screen that shows these pages beside its menu (a wide window), instead of over the whole screen. */
export const PaneContext = createContext(false);

/**
 * A page opened from a menu. On a phone it covers the screen with a back button.
 * Inside a PaneContext it is drawn in place, next to the menu that opened it.
 */
export default function SubPage({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const embedded = useContext(PaneContext);
  const { closing, close } = useClosing(onBack, 260);
  if (embedded) {
    return (
      <div className="space-y-5">
        <h2 className="font-heading text-3xl font-bold">{title}</h2>
        <div className="stagger space-y-4">{children}</div>
      </div>
    );
  }
  return (
    <div className={cn("fixed inset-0 z-[55] flex flex-col bg-bg", closing ? "slide-page-out" : "slide-page-in")}>
      <header className="flex items-center gap-3 border-b border-line px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          onClick={close}
          aria-label="Back"
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface"
        >
          <ArrowLeft size={20} />
        </button>
        <h2 className="font-heading text-2xl font-bold">{title}</h2>
      </header>
      <div className="flex-1 overflow-y-auto px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4">
        <div className="stagger mx-auto max-w-xl space-y-4">{children}</div>
      </div>
    </div>
  );
}
