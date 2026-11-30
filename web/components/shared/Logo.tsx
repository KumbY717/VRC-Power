/* eslint-disable @next/next/no-img-element */

// The VRC Power logo (transparent PNGs in /public). Dark screens get a copy with the "VRC" letters in a light
// tint so they stay readable; globals.css shows the right one for the current light/dark mode.
export default function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const h = size === "lg" ? "h-20" : "h-12";
  return (
    <span role="img" aria-label="VRC Power" className="inline-flex shrink-0">
      <img src="/logo.png" alt="" width={640} height={367} className={`logo-for-light ${h} w-auto`} />
      <img src="/logo-dark.png" alt="" width={640} height={367} className={`logo-for-dark ${h} w-auto`} />
    </span>
  );
}
