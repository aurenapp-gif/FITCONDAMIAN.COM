// Meta Ads e Instagram (Graph API) con el token de un usuario del sistema.
// Variables: META_ACCESS_TOKEN y META_AD_ACCOUNT_ID (también sin guiones bajos). Opcional: META_IG_ID.

const env = (...n: string[]) => n.map((k) => process.env[k]).find((v) => v && v.trim())?.trim() || "";
// Además de los nombres exactos, acepta cualquier variable con un nombre parecido (META_TOKEN, FB_ACCESS_TOKEN…).
const parecida = (re: RegExp) => Object.keys(process.env).filter((k) => re.test(k)).map((k) => process.env[k]).find((v) => v && v.trim())?.trim() || "";
const token = () => env("META_ACCESS_TOKEN", "METAACCESSTOKEN") || parecida(/^(META|FB|FACEBOOK)_?(ADS_?)?(ACCESS_?)?TOKEN$/i);
const cuenta = () => (env("META_AD_ACCOUNT_ID", "METAADACCOUNTID") || parecida(/^(META|FB|FACEBOOK)_?(AD_?)?(ACCOUNT|CUENTA)(_?ID)?$/i)).replace(/^act_/i, "").replace(/\D/g, "");
const BASE = `https://graph.facebook.com/${env("META_API_VERSION") || "v26.0"}`;

export const metaListo = () => Boolean(token());

async function graph<T>(ruta: string, params: Record<string, string> = {}): Promise<T> {
  const url = ruta.startsWith("http") ? new URL(ruta) : new URL(`${BASE}/${ruta.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!url.searchParams.has("access_token")) url.searchParams.set("access_token", token());
  const r = await fetch(url, { cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
  if (!r.ok || j.error) throw new Error(`Meta: ${String(j.error?.message || r.status).replace(/EAA[A-Za-z0-9]{10,}/g, "[token]")}`);
  return j;
}

type Accion = { action_type: string; value: string };
export type FilaAnuncio = { fecha: string; campana: string; conjunto: string; anuncio: string; anuncio_id: string; gasto: number; impresiones: number; alcance: number; clics: number; conversaciones: number; seguidores: number; visitas_perfil: number; objetivo?: string };

export async function anunciosMeta(desde: string, hasta: string): Promise<FilaAnuncio[]> {
  if (!cuenta()) throw new Error("Falta META_AD_ACCOUNT_ID");
  const filas: FilaAnuncio[] = [];
  const ruta = `act_${cuenta()}/insights`;
  const params: Record<string, string> = {
    level: "ad", time_increment: "1", limit: "500",
    fields: "date_start,campaign_name,adset_name,ad_name,ad_id,objective,spend,impressions,reach,clicks,actions",
    time_range: JSON.stringify({ since: desde, until: hasta }),
  };
  // Se pagina con el cursor "after" y la misma versión de la API (el enlace "next" de Meta apunta a una versión antigua).
  let despues = "";
  for (let i = 0; i < 40; i++) {
    const r: { data: (Record<string, string> & { actions?: Accion[] })[]; paging?: { next?: string; cursors?: { after?: string } } } = await graph(ruta, despues ? { ...params, after: despues } : params);
    for (const d of r.data || []) {
      const acc = (tipo: RegExp) => (d.actions || []).filter((a) => tipo.test(a.action_type)).reduce((t, a) => t + (Number(a.value) || 0), 0);
      filas.push({
        fecha: d.date_start, campana: d.campaign_name || "", conjunto: d.adset_name || "", anuncio: d.ad_name || "", anuncio_id: d.ad_id || "",
        gasto: Number(d.spend) || 0, impresiones: Number(d.impressions) || 0, alcance: Number(d.reach) || 0, clics: Number(d.clicks) || 0,
        conversaciones: acc(/messaging_conversation_started/),
        seguidores: acc(/(^|\.)(follow|like)$|instagram_profile_follow|page_like/),
        visitas_perfil: acc(/profile_visit|instagram_profile_visit/),
        objetivo: d.objective || undefined,
      });
    }
    despues = r.paging?.next ? r.paging?.cursors?.after || "" : "";
    if (!despues) break;
  }
  return filas;
}

// Cuenta de Instagram ligada al token (por las páginas a las que tiene acceso) o la de META_IG_ID.
export async function idInstagram(): Promise<string> {
  const fijo = env("META_IG_ID", "METAIGID");
  if (fijo) return fijo;
  const r = await graph<{ data: { instagram_business_account?: { id: string } }[] }>("me/accounts", { fields: "instagram_business_account" });
  const id = (r.data || []).map((p) => p.instagram_business_account?.id).find(Boolean);
  if (!id) throw new Error("El token no tiene acceso a ninguna página con Instagram");
  return id;
}

export async function instagramMeta(mediaIds: string[]): Promise<{ seguidores_dia: Record<string, number>; medios: Record<string, Record<string, number>>; avisos: string[] }> {
  const ig = await idInstagram();
  const avisos: string[] = [];
  const seguidores_dia: Record<string, number> = {};
  try {
    const hasta = Math.floor(Date.now() / 1000), desde = hasta - 29 * 86400;
    const r = await graph<{ data: { name: string; values: { value: number; end_time: string }[] }[] }>(`${ig}/insights`, { metric: "follower_count", period: "day", since: String(desde), until: String(hasta) });
    for (const v of r.data?.[0]?.values || []) seguidores_dia[v.end_time.slice(0, 10)] = Number(v.value) || 0;
  } catch (e) { avisos.push(`seguidores: ${e instanceof Error ? e.message : e}`); }

  const medios: Record<string, Record<string, number>> = {};
  const metricas = ["reach", "views", "saved", "shares", "follows", "profile_visits", "total_interactions"];
  for (const id of mediaIds.slice(0, 30)) {
    const res: Record<string, number> = {};
    try {
      const r = await graph<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(`${id}/insights`, { metric: metricas.join(",") });
      for (const m of r.data || []) res[m.name] = Number(m.total_value?.value ?? m.values?.[0]?.value) || 0;
    } catch {
      // Si alguna métrica no existe para ese tipo de publicación, se piden una a una.
      for (const m of metricas) {
        try {
          const r = await graph<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(`${id}/insights`, { metric: m });
          const d = r.data?.[0]; if (d) res[d.name] = Number(d.total_value?.value ?? d.values?.[0]?.value) || 0;
        } catch {}
      }
    }
    medios[id] = res;
  }
  return { seguidores_dia, medios, avisos };
}

// Textos y formato de cada anuncio (para estudiar qué mensajes funcionan).
export type Creativo = { titulo?: string; texto?: string; textos?: string[]; miniatura?: string; formato?: string; video?: boolean; enlace_ig?: string; cta?: string };
export async function creativosMeta(adIds: string[]): Promise<Record<string, Creativo>> {
  const out: Record<string, Creativo> = {};
  type Cr = { title?: string; body?: string; thumbnail_url?: string; object_type?: string; video_id?: string; instagram_permalink_url?: string; call_to_action_type?: string; asset_feed_spec?: { bodies?: { text?: string }[]; titles?: { text?: string }[] } };
  // Todos los anuncios de la cuenta con su creatividad, paginando por cursor (la v26 no admite "ids").
  const quiero = new Set(adIds);
  let despues = "";
  for (let i = 0; i < 20; i++) {
    const params: Record<string, string> = { fields: "id,creative{title,body,thumbnail_url,object_type,video_id,instagram_permalink_url,call_to_action_type,asset_feed_spec}", limit: "100" };
    if (despues) params.after = despues;
    const r = await graph<{ data: { id: string; creative?: Cr }[]; paging?: { next?: string; cursors?: { after?: string } } }>(`act_${cuenta()}/ads`, params);
    for (const v of r.data || []) {
      if (!quiero.has(v.id)) continue;
      const id = v.id;
      const c = v.creative || {};
      const textos = (c.asset_feed_spec?.bodies || []).map((b: { text?: string }) => b.text || "").filter(Boolean);
      out[id] = {
        titulo: c.title || c.asset_feed_spec?.titles?.[0]?.text || undefined, texto: c.body || textos[0] || undefined, textos: textos.length > 1 ? textos : undefined,
        miniatura: c.thumbnail_url, formato: c.object_type, video: Boolean(c.video_id), enlace_ig: c.instagram_permalink_url, cta: c.call_to_action_type,
      };
    }
    despues = r.paging?.next ? r.paging?.cursors?.after || "" : "";
    if (!despues) break;
  }
  return out;
}

// Publicaciones públicas de otras cuentas profesionales de Instagram (business discovery), para estudiar el sector.
export type CuentaAjena = { usuario: string; nombre?: string; seguidores?: number; publicaciones: { fecha: string; tipo: string; texto: string; enlace: string; likes: number | null; comentarios: number | null }[]; error?: string };
export async function competenciaMeta(usuarios: string[]): Promise<CuentaAjena[]> {
  const ig = await idInstagram();
  const out: CuentaAjena[] = [];
  for (const u of usuarios.slice(0, 15)) {
    try {
      type M = { caption?: string; like_count?: number; comments_count?: number; media_type?: string; media_product_type?: string; permalink?: string; timestamp?: string };
      const r = await graph<{ business_discovery?: { username: string; name?: string; followers_count?: number; media?: { data: M[] } } }>(ig, {
        fields: `business_discovery.username(${u}){username,name,followers_count,media.limit(30){caption,like_count,comments_count,media_type,media_product_type,permalink,timestamp}}`,
      });
      const b = r.business_discovery;
      if (!b) { out.push({ usuario: u, publicaciones: [], error: "sin datos" }); continue; }
      out.push({
        usuario: b.username, nombre: b.name, seguidores: b.followers_count,
        publicaciones: (b.media?.data || []).map((m) => ({ fecha: m.timestamp || "", tipo: m.media_product_type === "REELS" ? "Reel" : m.media_type || "", texto: (m.caption || "").slice(0, 600), enlace: m.permalink || "", likes: m.like_count ?? null, comentarios: m.comments_count ?? null })),
      });
    } catch (e) { out.push({ usuario: u, publicaciones: [], error: e instanceof Error ? e.message : String(e) }); }
  }
  return out;
}

// Detalle diario de seguidores: altas brutas (follower_count) y, día a día, seguir/dejar de seguir (follows_and_unfollows).
export async function seguidoresDetalle(dias: number): Promise<{ dia: string; nuevos?: number; follows?: number; unfollows?: number; error?: string }[]> {
  const ig = await idInstagram();
  const out: { dia: string; nuevos?: number; follows?: number; unfollows?: number; error?: string }[] = [];
  const hoy0 = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) / 1000;
  const nuevos: Record<string, number> = {};
  try {
    const r = await graph<{ data: { values: { value: number; end_time: string }[] }[] }>(`${ig}/insights`, { metric: "follower_count", period: "day", since: String(hoy0 - (dias + 1) * 86400), until: String(hoy0 + 86400) });
    for (const v of r.data?.[0]?.values || []) nuevos[v.end_time.slice(0, 10)] = Number(v.value) || 0;
  } catch { /* sigue con el resto */ }
  for (let i = dias; i >= 0; i--) {
    const ini = hoy0 - i * 86400, dia = new Date(ini * 1000).toISOString().slice(0, 10);
    const fila: { dia: string; nuevos?: number; follows?: number; unfollows?: number; error?: string } = { dia, nuevos: nuevos[dia] ?? nuevos[new Date((ini + 86400) * 1000).toISOString().slice(0, 10)] };
    try {
      const r = await graph<{ data: { total_value?: { breakdowns?: { results?: { dimension_values: string[]; value: number }[] }[] } }[] }>(`${ig}/insights`, { metric: "follows_and_unfollows", period: "day", metric_type: "total_value", breakdown: "follow_type", since: String(ini), until: String(ini + 86400) });
      for (const x of r.data?.[0]?.total_value?.breakdowns?.[0]?.results || []) {
        if (/^FOLLOWER$/i.test(x.dimension_values[0])) fila.follows = x.value;
        else if (/NON_FOLLOWER/i.test(x.dimension_values[0])) fila.unfollows = x.value;
      }
    } catch (e) { fila.error = e instanceof Error ? e.message.slice(0, 160) : String(e); }
    out.push(fila);
  }
  return out;
}

// Diagnóstico: tipos de acción por campaña en los últimos días (para saber qué cuenta Meta como seguidor o conversación).
export async function accionesRecientes(dias: number) {
  const hasta = new Date().toISOString().slice(0, 10), desde = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);
  const r = await graph<{ data: (Record<string, string> & { actions?: Accion[] })[] }>(`act_${cuenta()}/insights`, { level: "campaign", fields: "campaign_name,objective,spend,actions", time_range: JSON.stringify({ since: desde, until: hasta }), limit: "50" });
  return (r.data || []).map((d) => ({ campana: d.campaign_name, objetivo: d.objective, gasto: d.spend, acciones: Object.fromEntries((d.actions || []).map((a) => [a.action_type, a.value])) }));
}

// Historias activas (últimas 24 h) con sus métricas. Instagram solo las da mientras la historia está publicada.
export type Historia = { id: string; fecha: string; tipo: string; enlace?: string; imagen?: string; video?: string; texto?: string; m: Record<string, number>; nav?: Record<string, number> };
export async function historiasMeta(): Promise<{ historias: Historia[]; avisos: string[] }> {
  const ig = await idInstagram();
  const avisos: string[] = [];
  const r = await graph<{ data: { id: string; media_type: string; media_url?: string; thumbnail_url?: string; permalink?: string; timestamp: string; caption?: string }[] }>(`${ig}/stories`, { fields: "id,media_type,media_url,thumbnail_url,permalink,timestamp,caption", limit: "100" });
  const historias: Historia[] = [];
  for (const s of r.data || []) {
    const h: Historia = { id: s.id, fecha: s.timestamp, tipo: s.media_type, enlace: s.permalink, imagen: s.thumbnail_url || s.media_url, video: s.media_type === "VIDEO" ? s.media_url : undefined, texto: s.caption, m: {} };
    try {
      const x = await graph<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(`${s.id}/insights`, { metric: "reach,views,replies,shares,follows,profile_visits,total_interactions" });
      for (const d of x.data || []) h.m[d.name] = Number(d.total_value?.value ?? d.values?.[0]?.value ?? 0);
    } catch (e) { avisos.push(`${s.id}: ${e instanceof Error ? e.message : e}`); }
    try {
      const n = await graph<{ data: { total_value?: { breakdowns?: { results?: { dimension_values: string[]; value: number }[] }[] } }[] }>(`${s.id}/insights`, { metric: "navigation", breakdown: "story_navigation_action_type" });
      h.nav = Object.fromEntries((n.data?.[0]?.total_value?.breakdowns?.[0]?.results || []).map((z) => [z.dimension_values[0], z.value]));
    } catch (e) { avisos.push(`nav ${s.id}: ${e instanceof Error ? e.message : e}`); }
    historias.push(h);
  }
  return { historias, avisos };
}

// Lo pegado en META_USER_TOKEN puede llevar espacios, saltos o texto alrededor: se sacan los tokens que contenga
// (el más largo primero, que suele ser el ampliado).
function tokensUsuario(): string[] {
  const crudo = env("META_USER_TOKEN", "METAUSERTOKEN");
  const m = crudo.match(/EAA[A-Za-z0-9]{20,}/g) || [];
  return Array.from(new Set(m)).sort((a, b) => b.length - a.length);
}

// Token de la página para leer los mensajes. Sale de META_PAGE_TOKEN, o se obtiene una vez con META_USER_TOKEN
// (token de usuario largo) y se guarda: el token de página que da un token de usuario largo no caduca.
export async function tokenPagina(): Promise<{ token: string; pagina: string; ig?: string } | null> {
  const { leer, guardar } = await import("./store");
  const guardado = await leer<{ token?: string; pagina?: string; ig?: string; de?: string }>("conexion_meta", {});
  const usuario = tokensUsuario()[0] || "";
  const huella = usuario ? usuario.slice(-12) : "";
  if (guardado.token && guardado.pagina && (!usuario || guardado.de === huella)) return { token: guardado.token, pagina: guardado.pagina, ig: guardado.ig };
  const fijo = env("META_PAGE_TOKEN", "METAPAGETOKEN");
  const base = usuario || fijo;
  if (!base) return null;
  const r = await graph<{ data: { id: string; access_token?: string; instagram_business_account?: { id: string } }[] }>("me/accounts", { fields: "id,access_token,instagram_business_account", access_token: base }).catch(() => null);
  const pag = r?.data?.find((p) => p.instagram_business_account);
  if (pag?.access_token) {
    await guardar("conexion_meta", { token: pag.access_token, pagina: pag.id, ig: pag.instagram_business_account?.id, de: huella, guardado: new Date().toISOString() });
    return { token: pag.access_token, pagina: pag.id, ig: pag.instagram_business_account?.id };
  }
  return fijo ? { token: fijo, pagina: "me" } : null;
}

// Prueba de acceso a los mensajes directos de Instagram (API de conversaciones de Meta). Solo recuentos y permisos.
export async function pruebaDMs() {
  const out: Record<string, unknown> = {};
  const candidatos = tokensUsuario();
  out.usuario_candidatos = candidatos.map((t) => t.length);
  const ut = candidatos[0];
  if (ut) {
    try { const pm = await graph<{ data: { permission: string; status: string }[] }>("me/permissions", { access_token: ut }); out.usuario_permisos = (pm.data || []).map((p) => `${p.permission}:${p.status}`); } catch (e) { out.usuario_permisos_error = String(e).slice(0, 200); }
    try { const ac = await graph<{ data: { id: string; name: string; access_token?: string; instagram_business_account?: { id: string } }[] }>("me/accounts", { fields: "id,name,access_token,instagram_business_account", access_token: ut }); out.usuario_paginas = (ac.data || []).map((p) => ({ nombre: p.name, ig: Boolean(p.instagram_business_account), token: Boolean(p.access_token) })); } catch (e) { out.usuario_paginas_error = String(e).slice(0, 200); }
    try { const dbg = await graph<{ data: { type?: string; expires_at?: number; is_valid?: boolean; app_id?: string; granular_scopes?: { scope: string; target_ids?: string[] }[] } }>("debug_token", { input_token: ut, access_token: ut }); out.usuario_token = { tipo: dbg.data?.type, valido: dbg.data?.is_valid, caduca: dbg.data?.expires_at ? new Date(dbg.data.expires_at * 1000).toISOString() : "nunca", alcances: (dbg.data?.granular_scopes || []).map((g) => `${g.scope}(${(g.target_ids || []).length || "todos"})`) }; } catch (e) { out.usuario_token_error = String(e).slice(0, 200); }
  }
  const tp = await tokenPagina().catch((e) => { out.token_pagina_error = String(e); return null; });
  out.token_pagina = Boolean(tp);
  if (tp) {
    try {
      const c = await graph<{ data: { id: string; updated_time: string }[]; paging?: { next?: string } }>(`${tp.pagina}/conversations`, { platform: "instagram", fields: "updated_time", limit: "25", access_token: tp.token });
      out.conversaciones_con_token_pagina = (c.data || []).length; out.ultima = c.data?.[0]?.updated_time;
    } catch (e) { out.conversaciones_con_token_pagina_error = String(e).slice(0, 220); }
  }
  try {
    const perm = await graph<{ data: { permission: string; status: string }[] }>("me/permissions");
    out.permisos = (perm.data || []).filter((p) => p.status === "granted").map((p) => p.permission);
  } catch (e) { out.permisos_error = String(e); }
  const pags = await graph<{ data: { id: string; name: string; access_token?: string; instagram_business_account?: { id: string } }[] }>("me/accounts", { fields: "id,name,access_token,instagram_business_account" });
  const pag = (pags.data || []).find((p) => p.instagram_business_account);
  out.pagina = pag ? { nombre: pag.name, tiene_token: Boolean(pag.access_token) } : null;
  if (!pag) return out;
  const tk = pag.access_token || token();
  try {
    const c = await graph<{ data: { id: string; updated_time: string; messages?: { data: { created_time: string; from?: { id: string } }[] } }[]; paging?: { next?: string } }>(`${pag.id}/conversations`, { platform: "instagram", fields: "updated_time,messages.limit(3){created_time,from}", limit: "25", access_token: tk });
    out.conversaciones = (c.data || []).length; out.mas_paginas = Boolean(c.paging?.next);
    out.ultima = c.data?.[0]?.updated_time; out.mensajes_muestra = (c.data || []).reduce((t, x) => t + (x.messages?.data?.length || 0), 0);
  } catch (e) { out.conversaciones_error = String(e); }
  try {
    const c2 = await graph<{ data: unknown[] }>(`${pags.data.find((p) => p.instagram_business_account)?.instagram_business_account?.id}/conversations`, { platform: "instagram", limit: "5", access_token: tk });
    out.via_ig = (c2.data || []).length;
  } catch (e) { out.via_ig_error = String(e).slice(0, 200); }
  return out;
}

// Perfil y últimas publicaciones de Instagram directamente de Meta (sin depender del setter).
export async function perfilMeta(): Promise<{ username?: string; followers_count: number; media_count?: number }> {
  return graph(await idInstagram(), { fields: "username,followers_count,media_count" });
}
export async function publicacionesMeta(n = 30): Promise<{ id: string; permalink?: string; timestamp?: string; media_type?: string; caption?: string; like_count?: number; comments_count?: number }[]> {
  const r = await graph<{ data: { id: string; permalink?: string; timestamp?: string; media_type?: string; caption?: string; like_count?: number; comments_count?: number }[] }>(`${await idInstagram()}/media`, { fields: "id,permalink,timestamp,media_type,caption,like_count,comments_count", limit: String(n) });
  return r.data || [];
}
