import type { Metadata } from "next";
import { NewProduct } from "@/components/create-pages";
import { PageHead } from "@/components/ui";
export const metadata: Metadata = { title: "Nouveau produit" };
export default function Page() { return <><PageHead title="Importer un produit" text="Plus les photos sont nettes, mieux l'emballage et les inscriptions sont respectés." /><NewProduct /></>; }
