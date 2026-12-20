"use client";

import Script from "next/script";
import "../_styles/er.css";

// El camino de vídeos lo pinta public/fcd-camino.js, el mismo script que se
// usa en el código de GoHighLevel (ghl-export/antes-de-tu-llamada.html).
declare global {
  interface Window { FCDCamino?: { mountAll: () => void } }
}

export default function CaminoClient() {
  return (
    <main className="er-page rhs">
      <header className="er-logo">
        <p aria-label="Método RTV"><span className="t">método</span><span className="b">RTV<i>.</i></span></p>
      </header>
      <div data-fcd="camino" style={{ minHeight: "80vh" }} />
      <Script src="/fcd-camino.js?v=20261220" strategy="afterInteractive" onReady={() => window.FCDCamino?.mountAll()} />
      <footer className="er-footer">
        © {new Date().getFullYear()} Fit con Damián · fitcondamian.com
      </footer>
    </main>
  );
}
