"use client";

import Script from "next/script";

// Landing VSL del Método RHS: la pinta public/fcd-vsl.js, el mismo script que
// usan los códigos de GoHighLevel (ghl-export/vsl*.html).
declare global {
  interface Window { FCDVsl?: { mountAll: () => void } }
}

export default function VslRhs({ variante, testimonios = true }: { variante: "a" | "b"; testimonios?: boolean }) {
  return (
    <main style={{ background: "#232226", minHeight: "100vh" }}>
      <div data-fcd="vsl" data-variante={variante} data-testimonios={testimonios ? "1" : "0"} style={{ minHeight: "100vh" }} />
      <Script src="/fcd-vsl.js?v=20261211e" strategy="afterInteractive" onReady={() => window.FCDVsl?.mountAll()} />
    </main>
  );
}
