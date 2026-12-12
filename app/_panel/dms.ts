// Mensajes directos de Instagram leídos de Meta (API de conversaciones) con el token de la página.
// Sustituye a Ninjo como fuente de conversaciones: vale para cualquier setter (The Collie, manual…).
import { tokenPagina } from "./meta";

const BASE = `https://graph.facebook.com/${process.env.META_API_VERSION || "v26.0"}`;

export async function grafoPagina<T>(ruta: string, params: Record<string, string>, tk: string): Promise<T> {
  const url = ruta.startsWith("http") ? new URL(ruta) : new URL(`${BASE}/${ruta}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", tk);
  const r = await fetch(url, { cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
  if (!r.ok || j.error) throw new Error(`Meta: ${String(j.error?.message || r.status).replace(/EAA[A-Za-z0-9]{10,}/g, "[token]")}`);
  return j;
}

export const CAMPOS_MSG = "id,created_time,from,to,message,attachments{mime_type,image_data,video_data,file_url,name},story,reply_to,is_unsupported,shares{link,name}";

// Diagnóstico: estructura de unas pocas conversaciones (textos recortados).
export async function muestraDMs(n = 3) {
  const tp = await tokenPagina();
  if (!tp) throw new Error("Sin token de página");
  const r = await grafoPagina<{ data: { id: string; updated_time: string; participants?: { data: { id: string; username?: string }[] }; messages?: { data: Record<string, unknown>[]; paging?: unknown } }[] }>(
    `${tp.pagina}/conversations`, { platform: "instagram", fields: `id,updated_time,participants,messages.limit(20){${CAMPOS_MSG}}`, limit: String(n) }, tp.token);
  return (r.data || []).map((c) => ({
    updated: c.updated_time, participantes: (c.participants?.data || []).map((p) => (p.id === tp.ig ? "NOSOTROS" : "persona")),
    n: c.messages?.data?.length, hay_mas: Boolean(c.messages?.paging && JSON.stringify(c.messages.paging).includes("next")),
    mensajes: (c.messages?.data || []).slice(0, 8).map((m) => ({ ...Object.fromEntries(Object.entries(m).filter(([k]) => !["from", "to", "message", "id"].includes(k)).map(([k, v]) => [k, JSON.stringify(v).slice(0, 160)])), de: (m.from as { id?: string })?.id === tp.ig ? "NOSOTROS" : "persona", texto: String(m.message || "").slice(0, 50) })),
  }));
}

// Diagnóstico: hasta qué fecha deja Meta paginar conversaciones y cuántas hay por día.
export async function sondeoDMs(maxPaginas = 40) {
  const tp = await tokenPagina();
  if (!tp) throw new Error("Sin token de página");
  let url: string | null = `${tp.pagina}/conversations`;
  let params: Record<string, string> = { platform: "instagram", fields: "id,updated_time", limit: "100" };
  const porDia: Record<string, number> = {}; let n = 0, paginas = 0, ultima = "", error = "";
  const t0 = Date.now();
  while (url && paginas < maxPaginas) {
    try {
      const r: { data: { updated_time: string }[]; paging?: { next?: string } } = await grafoPagina(url, params, tp.token);
      paginas++; params = {};
      for (const c of r.data || []) { n++; ultima = c.updated_time; const d = c.updated_time.slice(0, 10); porDia[d] = (porDia[d] || 0) + 1; }
      url = r.paging?.next ? r.paging.next.replace(/access_token=[^&]+&?/, "") : null;
    } catch (e) { error = String(e); break; }
  }
  return { n, paginas, mas: Boolean(url), ultima, segundos: Math.round((Date.now() - t0) / 1000), error, porDia };
}
