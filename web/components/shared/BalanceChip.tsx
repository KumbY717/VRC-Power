import { Plus, Zap } from "lucide-react";
import { RULES, money } from "@/lib/mock";

/** Balance pill. The tinted fill shows progress toward the minimum rental balance. Tap it to top up. */
export default function BalanceChip({ balance, onTopUp }: { balance: number; onTopUp: () => void }) {
  const pct = Math.min(100, Math.round((balance / RULES.minBalance) * 100));
  return (
    <button
      onClick={onTopUp}
      className="flex items-center gap-2 rounded-full border border-line bg-surface map-glass py-2 pl-3.5 pr-2 shadow-card hover:border-lime"
      style={{
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, var(--lime) 20%, transparent) ${pct}%, transparent ${pct}%)`,
      }}
      aria-label={`Balance ${money(balance)}. Top up`}
    >
      <Zap size={16} className="text-lime" fill="currentColor" />
      <span className="font-heading text-lg font-bold leading-none">{money(balance)}</span>
      <span className="hidden text-xs text-muted sm:inline">{balance.toFixed(2)} cr</span>
      <span className="grid h-6 w-6 place-items-center rounded-full bg-lime text-ink" aria-hidden="true">
        <Plus size={14} strokeWidth={3} />
      </span>
    </button>
  );
}
