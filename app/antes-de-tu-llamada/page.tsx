import type { Metadata } from "next";
import CaminoClient from "./CaminoClient";

export const metadata: Metadata = {
  title: "Antes de tu llamada",
  robots: { index: false, follow: false },
};

export default function AntesDeTuLlamadaPage() {
  return <CaminoClient />;
}
