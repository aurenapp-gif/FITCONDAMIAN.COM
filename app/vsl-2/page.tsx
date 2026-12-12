import type { Metadata } from "next";
import VslRhs from "../_components/VslRhs";

export const metadata: Metadata = {
  title: "Vídeo | Fit con Damián",
  robots: { index: false, follow: false },
};

// Variante B del test de titulares. Contenido y diseño en public/fcd-vsl.js.
export default function Vsl2Page() {
  return <VslRhs variante="b" />;
}
