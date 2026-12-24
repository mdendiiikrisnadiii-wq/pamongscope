import { cn } from "@/lib/utils";

type Props = { byRank: Record<string, number>; total: number; className?: string };

/**
 * Signature visual: the six SINTA tiers drawn as concentric rings of a scope,
 * SINTA 1 at the centre. Counts come from verified, published SK data only.
 * One ambient element (the bearing line) rotates slowly; paused on hover and
 * static under prefers-reduced-motion.
 */
export function ScopeDial({ byRank, total, className }: Props) {
  const rings = [1, 2, 3, 4, 5, 6];
  const radius = (rank: number) => 38 + (rank - 1) * 27;
  return (
    <figure className={cn("group relative", className)}>
      <svg viewBox="0 0 400 400" className="h-auto w-full" role="img" aria-labelledby="scope-title scope-desc">
        <title id="scope-title">Sebaran jurnal terakreditasi per peringkat SINTA</title>
        <desc id="scope-desc">
          {rings.map((r) => `SINTA ${r}: ${byRank[String(r)] ?? 0} jurnal`).join(", ")}. Total {total} jurnal terverifikasi.
        </desc>
        <defs>
          <linearGradient id="bearing" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#D9BC82" stopOpacity="0" />
            <stop offset="1" stopColor="#D9BC82" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        {[0, 45, 90, 135].map((deg) => (
          <line
            key={deg}
            x1="200" y1="14" x2="200" y2="386"
            stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1"
            transform={`rotate(${deg} 200 200)`}
          />
        ))}
        {rings.map((rank) => {
          const r = radius(rank);
          const count = byRank[String(rank)] ?? 0;
          return (
            <g key={rank}>
              <circle
                cx="200" cy="200" r={r} fill="none"
                stroke={rank === 1 ? "#D9BC82" : "#C9D6E3"}
                strokeOpacity={rank === 1 ? 0.95 : 0.22 + (6 - rank) * 0.05}
                strokeWidth={rank === 1 ? 1.6 : 1}
                strokeDasharray={count === 0 ? "2 5" : undefined}
              />
              <text
                x={200 + r * Math.cos(-Math.PI / 4) + 6}
                y={200 + r * Math.sin(-Math.PI / 4) - 4}
                fill={rank === 1 ? "#D9BC82" : "#E3EAF2"}
                fontSize="11"
                fontWeight="600"
                style={{ fontFamily: "var(--font-sans)" }}
              >
                S{rank} · {count}
              </text>
            </g>
          );
        })}
        <g className="origin-center animate-sweep group-hover:[animation-play-state:paused]" style={{ transformOrigin: "200px 200px" }}>
          <line x1="200" y1="200" x2="200" y2="20" stroke="url(#bearing)" strokeWidth="2" />
        </g>
        <circle cx="200" cy="200" r="4" fill="#D9BC82" />
        <text x="200" y="232" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="600" style={{ fontFamily: "var(--font-display)" }}>
          {total}
        </text>
        <text x="200" y="250" textAnchor="middle" fill="#C9D6E3" fontSize="10.5" letterSpacing="1.2" style={{ fontFamily: "var(--font-sans)" }}>
          JURNAL TERVERIFIKASI
        </text>
      </svg>
      <figcaption className="mt-3 text-center text-xs text-navy-200">
        {total === 0
          ? "Database masih kosong. Angka akan muncul setelah operator memverifikasi dan menerbitkan SK akreditasi."
          : "Angka langsung dari database: hanya SK yang telah diverifikasi operator."}
      </figcaption>
    </figure>
  );
}
