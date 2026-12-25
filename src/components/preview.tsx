import type { Format } from "@/core/catalog";
import { DISCLOSURE } from "@/core/compliance";
import { cx, media } from "./ui";

/** Aperçu permanent de la publicité : il se complète à chaque choix. */
export function AdPreview({ format, person, product, line, place, price, lang = "fr", className }: { format: Format; person?: string | null; product?: string | null; line?: string; place?: string; price?: string; lang?: string; className?: string }) {
  const words = (line ?? "").split(/\s+/).filter(Boolean).slice(0, 4);
  return (
    <figure className={className}>
      <div className="relative mx-auto max-h-[62vh] w-full overflow-hidden rounded-[22px] border border-line-strong bg-raised shadow-[0_30px_80px_-30px_#5b35ff66]" style={{ aspectRatio: format.replace(":", "/") }}>
        {person ? <img src={media(person)} alt="" className="absolute inset-0 size-full object-cover" /> : <div className="absolute inset-0 grid justify-items-center px-6 pt-[42%] text-center text-[14px] text-mute">Votre personnage apparaîtra ici</div>}
        <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-black/25" />
        <span className="absolute top-3 left-3 text-[11px] text-white/85">{DISCLOSURE[lang]}</span>
        {product && <img src={media(product)} alt="" className="absolute right-3 bottom-[34%] size-[26%] max-w-24 rounded-xl border-2 border-white/90 object-cover shadow-lg" />}
        {words.length > 0 && <p className="absolute inset-x-3 bottom-[19%] text-center text-[clamp(15px,1.5vw,21px)] leading-tight font-extrabold text-white uppercase [text-shadow:0_2px_6px_#000]">{words.slice(0, -1).join(" ")} <span className="text-violet-soft">{words.at(-1)}</span></p>}
        {(place || price) && <p className="absolute inset-x-3 bottom-3 flex justify-between gap-2 text-[12px] text-white/85"><span className="truncate">{place}</span><span className="shrink-0 font-semibold">{price}</span></p>}
      </div>
      <figcaption className={cx("mt-2.5 text-center text-[13px] text-mute")}>Aperçu de composition, pas le rendu final</figcaption>
    </figure>
  );
}
