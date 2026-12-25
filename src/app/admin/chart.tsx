"use client";
import { useRef, useState } from "react";
type Day = { day: string; revenue: number; cost: number };
const REV = "#8b63f5", COST = "#199e70";
const eur = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: n > 0 && n < 10 ? 2 : 0 }).format(n);
const day = (d: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));

export function DailyChart({ data }: { data: Day[] }) {
  const [at, setAt] = useState<number | null>(null), box = useRef<SVGSVGElement>(null);
  const W = 960, H = 250, L = 58, B = 26, T = 12, R = 12;
  const top = Math.max(1, ...data.flatMap((d) => [d.revenue, d.cost]));
  const mag = 10 ** Math.floor(Math.log10(top)), max = [1, 2, 5, 10].map((k) => k * mag).find((x) => x >= top)!;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, data.length - 1), y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (k: "revenue" | "cost") => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d[k]).toFixed(1)}`).join("");
  const cur = at === null ? null : data[at];
  const move = (cx: number) => { const r = box.current!.getBoundingClientRect(); setAt(Math.max(0, Math.min(data.length - 1, Math.round((((cx - r.left) / r.width) * W - L) / ((W - L - R) / (data.length - 1)))))); };
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-5 text-[14px] text-soft">{([["Revenus", REV], ["Coûts API", COST]] as const).map(([l, c]) => <span key={l} className="inline-flex items-center gap-2"><span className="h-0.5 w-4 rounded" style={{ background: c }} />{l}</span>)}</div>
      <div className="relative">
        <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label="Revenus et coûts API par jour sur 30 jours. Le détail est dans le tableau ci-dessous." tabIndex={0}
          onPointerMove={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={(e) => { if (e.key === "ArrowRight") setAt((i) => Math.min(data.length - 1, (i ?? -1) + 1)); if (e.key === "ArrowLeft") setAt((i) => Math.max(0, (i ?? data.length) - 1)); }}>
          {[0, 0.5, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="#2b2b35" /><text x={L - 10} y={y(max * f) + 4} textAnchor="end" fontSize="12" fill="#9a98aa">{eur(max * f)}</text></g>)}
          {data.map((d, i) => (i % 7 === 0 || i === data.length - 1) && !(i % 7 === 0 && data.length - 1 - i < 4 && i !== data.length - 1) && <text key={d.day} x={x(i)} y={H - 6} textAnchor={i === data.length - 1 ? "end" : "middle"} fontSize="12" fill="#9a98aa">{day(d.day)}</text>)}
          <path d={path("cost")} fill="none" stroke={COST} strokeWidth="2" strokeLinejoin="round" /><path d={path("revenue")} fill="none" stroke={REV} strokeWidth="2" strokeLinejoin="round" />
          {cur && at !== null && <><line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="#454553" /><circle cx={x(at)} cy={y(cur.cost)} r="4.5" fill={COST} stroke="#141419" strokeWidth="2" /><circle cx={x(at)} cy={y(cur.revenue)} r="4.5" fill={REV} stroke="#141419" strokeWidth="2" /></>}
        </svg>
        {cur && at !== null && <div className="pointer-events-none absolute top-0 rounded-lg border border-line-strong bg-raised px-3 py-2 text-[13px] whitespace-nowrap shadow-lg" style={{ left: `${(x(at) / W) * 100}%`, transform: `translateX(${at > data.length / 2 ? "calc(-100% - 10px)" : "10px"})` }}><p className="text-mute">{day(cur.day)}</p><p className="num">Revenus : {eur(cur.revenue)}</p><p className="num">Coûts API : {eur(cur.cost)}</p></div>}
      </div>
      <details className="mt-3 text-[14px]"><summary className="w-fit text-mute hover:text-fg">Voir le tableau</summary><div className="mt-2 max-h-64 overflow-y-auto"><table className="num w-full max-w-md"><thead className="text-left text-mute"><tr><th className="py-1 font-normal">Jour</th><th className="text-right font-normal">Revenus</th><th className="text-right font-normal">Coûts API</th></tr></thead><tbody>{data.toReversed().map((d) => <tr key={d.day} className="border-t border-line"><td className="py-1">{day(d.day)}</td><td className="text-right">{eur(d.revenue)}</td><td className="text-right">{eur(d.cost)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
