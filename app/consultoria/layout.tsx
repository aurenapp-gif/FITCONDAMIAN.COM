import type { Metadata } from "next";
import "../panel-fcd/panel.css";

export const metadata: Metadata = {
  title: { absolute: "Datos FCD · Consultoría" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  referrer: "no-referrer",
};

export default function ConsultoriaLayout({ children }: { children: React.ReactNode }) {
  return <div className="pn">{children}</div>;
}
