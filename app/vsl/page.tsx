import type { Metadata } from "next";
import VslRhs from "../_components/VslRhs";

export const metadata: Metadata = {
  title: "Vídeo | Fit con Damián",
  robots: { index: false, follow: false },
};

// Variante A del test de titulares. Contenido y diseño en public/fcd-vsl.js.
export default function VslPage() {
  return <VslRhs variante="a" />;
}
