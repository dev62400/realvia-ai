import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Realvia AI, publicités vidéo avec personnages IA", template: "%s · Realvia AI" },
  description: "Importez un produit, choisissez un personnage fictif, validez le storyboard : Realvia produit votre publicité vidéo.",
};
export const viewport: Viewport = { themeColor: "#0b0b0e" };

export default function Root({ children }: { children: ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>;
}
