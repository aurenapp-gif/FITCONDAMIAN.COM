// Ventas desde Hotmart y Stripe. Cada fuente se activa sola si tiene sus claves en Vercel
// (se aceptan los nombres con o sin guiones bajos: HOTMART_CLIENT_ID o HOTMARTCLIENTID).

// importe = lo que paga la clienta (bruto); neto = lo que te llega tras la comisión de la plataforma.
export type Venta = { id: string; fuente: "hotmart" | "stripe" | "whop"; fecha: string; estado: string; importe: number; neto?: number; comision?: number; moneda: string; producto: string; email: string; nombre: string };

const env = (...nombres: string[]) => nombres.map((n) => process.env[n]).find((v) => v && v.trim())?.trim() || "";
const hotmart = () => ({
  id: env("HOTMART_CLIENT_ID", "HOTMARTCLIENTID"),
  secreto: env("HOTMART_CLIENT_SECRET", "HOTMARTCLIENTSECRET"),
  basic: env("HOTMART_BASIC", "HOTMARTBASIC").replace(/^Basic\s+/i, ""),
});
const stripeClave = () => env("STRIPE_SECRET_KEY", "STRIPESECRETKEY");

export const hotmartListo = () => { const h = hotmart(); return Boolean(h.id && h.secreto && h.basic); };
export const stripeListo = () => Boolean(stripeClave());
// Whop: clave de API de la cuenta (Account API key con el permiso payment:basic:read; member:email:read para ver el correo).
const whopClave = () => process.env.WHOP_API_KEY || "";
export const whopListo = () => Boolean(whopClave());

// ---------- Hotmart ----------
async function tokenHotmart(): Promise<string> {
  const h = hotmart();
  const url = new URL("https://api-sec-vlc.hotmart.com/security/oauth/token");
  url.searchParams.set("grant_type", "client_credentials");
  url.searchParams.set("client_id", h.id);
  url.searchParams.set("client_secret", h.secreto);
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Basic ${h.basic}`, "Content-Type": "application/json" }, cache: "no-store" });
  if (!r.ok) throw new Error(`Hotmart no acepta las credenciales (${r.status}): ${(await r.text()).slice(0, 160)}`);
  const j = (await r.json()) as { access_token?: string };
  if (!j.access_token) throw new Error("Hotmart no devolvió token");
  return j.access_token;
}

type ItemHotmart = {
  product?: { id?: number; name?: string };
  buyer?: { name?: string; email?: string };
  purchase?: { transaction?: string; order_date?: number; approved_date?: number; status?: string; price?: { value?: number; currency_code?: string }; hotmart_fee?: { total?: number; fixed?: number; percentage?: number; base?: number } };
};

// Hotmart no acepta rangos muy largos: se pide año a año hacia atrás hasta desdeMs (o hasta que un tramo falle o venga vacío dos veces).
export async function ventasHotmart(desdeMs: number): Promise<{ ventas: Venta[]; total: number }> {
  const token = await tokenHotmart();
  const ventas: Venta[] = []; let total = 0; let vacios = 0;
  for (let fin = Date.now(); fin > desdeMs; fin -= 360 * 864e5) {
    const ini = Math.max(desdeMs, fin - 360 * 864e5);
    try {
      const r = await ventasHotmartTramo(token, ini, fin);
      ventas.push(...r.ventas); total += r.total;
      vacios = r.ventas.length ? 0 : vacios + 1;
      if (vacios >= 2) break;
    } catch (e) { if (!ventas.length) throw e; break; }
  }
  return { ventas, total };
}

async function ventasHotmartTramo(token: string, desdeMs: number, hastaMs: number): Promise<{ ventas: Venta[]; total: number }> {
  const ventas: Venta[] = [];
  let pagina: string | undefined;
  let total = 0;
  for (let i = 0; i < 40; i++) {
    const url = new URL("https://developers.hotmart.com/payments/api/v1/sales/history");
    url.searchParams.set("start_date", String(desdeMs));
    url.searchParams.set("end_date", String(hastaMs));
    url.searchParams.set("max_results", "500");
    if (pagina) url.searchParams.set("page_token", pagina);
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, cache: "no-store" });
    if (!r.ok) throw new Error(`Hotmart ventas respondió ${r.status}: ${(await r.text()).slice(0, 160)}`);
    const j = (await r.json()) as { items?: ItemHotmart[]; page_info?: { next_page_token?: string; total_results?: number } };
    total = j.page_info?.total_results ?? total;
    for (const it of j.items || []) {
      const p = it.purchase || {};
      const f = p.approved_date || p.order_date;
      if (!p.transaction || !f) continue;
      const bruto = Number(p.price?.value) || 0;
      const fee = Number(p.hotmart_fee?.total);
      ventas.push({
        id: `hotmart:${p.transaction}`, fuente: "hotmart", fecha: new Date(f).toISOString(), estado: String(p.status || ""),
        importe: bruto, ...(Number.isFinite(fee) && fee > 0 ? { comision: Math.round(fee * 100) / 100, neto: Math.round((bruto - fee) * 100) / 100 } : {}), moneda: String(p.price?.currency_code || "EUR"), producto: String(it.product?.name || ""),
        email: String(it.buyer?.email || "").toLowerCase(), nombre: String(it.buyer?.name || ""),
      });
    }
    pagina = j.page_info?.next_page_token;
    if (!pagina) break;
  }
  return { ventas, total };
}

// ---------- Stripe ----------
type CargoStripe = { id: string; created: number; status: string; paid: boolean; refunded: boolean; amount: number; amount_refunded: number; currency: string; balance_transaction?: { fee?: number; net?: number } | string | null; description?: string | null; receipt_email?: string | null; billing_details?: { email?: string | null; name?: string | null } };

export async function ventasStripe(desdeMs: number): Promise<{ ventas: Venta[]; total: number }> {
  const ventas: Venta[] = [];
  let despues: string | undefined;
  for (let i = 0; i < 40; i++) {
    const url = new URL("https://api.stripe.com/v1/charges");
    url.searchParams.set("limit", "100");
    url.searchParams.append("expand[]", "data.balance_transaction"); // comisión real de cada cobro
    url.searchParams.set("created[gte]", String(Math.floor(desdeMs / 1000)));
    if (despues) url.searchParams.set("starting_after", despues);
    const r = await fetch(url, { headers: { Authorization: `Bearer ${stripeClave()}` }, cache: "no-store" });
    if (!r.ok) throw new Error(`Stripe respondió ${r.status}: ${(await r.text()).slice(0, 160)}`);
    const j = (await r.json()) as { data: CargoStripe[]; has_more: boolean };
    for (const c of j.data) {
      if (!c.paid || c.status !== "succeeded") continue;
      const neto = (c.amount - (c.amount_refunded || 0)) / 100; // lo pagado por la clienta, menos devoluciones
      if (neto <= 0) continue;
      const bt = typeof c.balance_transaction === "object" && c.balance_transaction ? c.balance_transaction : null;
      const fee = bt && typeof bt.fee === "number" ? bt.fee / 100 : null;
      ventas.push({
        id: `stripe:${c.id}`, fuente: "stripe", fecha: new Date(c.created * 1000).toISOString(), estado: c.refunded ? "REFUNDED" : "PAID",
        importe: neto, ...(fee != null ? { comision: Math.round(fee * 100) / 100, neto: Math.round((neto - fee) * 100) / 100 } : {}), moneda: c.currency.toUpperCase(), producto: String(c.description || ""),
        email: String(c.billing_details?.email || c.receipt_email || "").toLowerCase(), nombre: String(c.billing_details?.name || ""),
      });
    }
    if (!j.has_more || !j.data.length) break;
    despues = j.data[j.data.length - 1].id;
  }
  return { ventas, total: ventas.length };
}

// ---------- Whop ----------
// API v1: GET https://api.whop.com/api/v1/payments (paginación con first/after y page_info). Los importes vienen en
// unidades (no céntimos), a veces como objeto { amount, currency }, y las fechas en ISO.
type DineroWhop = number | string | { amount?: number | string; currency?: string } | null | undefined;
type PagoWhop = {
  id: string; status?: string; substatus?: string; created_at?: string; paid_at?: string | null; currency?: string;
  total?: DineroWhop; subtotal?: DineroWhop; amount_after_fees?: DineroWhop; refunded_amount?: DineroWhop;
  customer_email?: string | null; user?: { name?: string | null; username?: string | null; email?: string | null } | null;
  line_items?: { product_title?: string | null; variant_title?: string | null; label?: string | null }[] | null;
  product?: { title?: string | null } | null; billing_reason?: string | null;
};
const importeWhop = (d: DineroWhop): number | null => {
  const v = d && typeof d === "object" ? d.amount : d;
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const monedaWhop = (p: PagoWhop) => String((p.total && typeof p.total === "object" && p.total.currency) || p.currency || "eur").toUpperCase();

export async function ventasWhop(desdeMs: number): Promise<{ ventas: Venta[]; total: number }> {
  const ventas: Venta[] = [];
  let despues: string | undefined;
  for (let i = 0; i < 100; i++) {
    const url = new URL("https://api.whop.com/api/v1/payments");
    url.searchParams.set("first", "100");
    url.searchParams.set("created_after", new Date(desdeMs).toISOString());
    if (despues) url.searchParams.set("after", despues);
    const r = await fetch(url, { headers: { Authorization: `Bearer ${whopClave()}`, Accept: "application/json" }, cache: "no-store" });
    if (!r.ok) {
      const pista = r.status === 401 ? " (la clave de Whop no es válida)" : r.status === 403 ? " (a la clave de Whop le falta el permiso payment:basic:read)" : "";
      throw new Error(`Whop respondió ${r.status}${pista}: ${(await r.text()).slice(0, 160)}`);
    }
    const j = (await r.json()) as { data?: PagoWhop[]; page_info?: { has_next_page?: boolean; end_cursor?: string | null } };
    for (const p of j.data || []) {
      if (String(p.status || "").toLowerCase() !== "paid") continue; // solo cobros hechos
      const total = importeWhop(p.total) ?? importeWhop(p.subtotal) ?? 0;
      const devuelto = importeWhop(p.refunded_amount) || 0;
      const pagado = Math.round((total - devuelto) * 100) / 100; // lo pagado por la clienta, menos devoluciones
      if (pagado <= 0) continue;
      const tras = importeWhop(p.amount_after_fees);
      // Comisión real de Whop: lo pagado menos lo que te queda (proporcional si hubo devolución parcial).
      const neto = tras != null && total > 0 ? Math.round(tras * (pagado / total) * 100) / 100 : null;
      const li = (p.line_items || [])[0];
      const producto = [li?.product_title || p.product?.title || li?.label || "", li?.variant_title || ""].filter(Boolean).join(" · ");
      ventas.push({
        id: `whop:${p.id}`, fuente: "whop", fecha: new Date(p.paid_at || p.created_at || Date.now()).toISOString(),
        estado: "PAID", // las devueltas del todo ya se han saltado; las parciales cuentan por lo que queda
        importe: pagado, ...(neto != null ? { neto, comision: Math.round((pagado - neto) * 100) / 100 } : {}), moneda: monedaWhop(p), producto,
        email: String(p.customer_email || p.user?.email || "").toLowerCase(), nombre: String(p.user?.name || p.user?.username || ""),
      });
    }
    if (!j.page_info?.has_next_page || !j.page_info.end_cursor) break;
    despues = j.page_info.end_cursor;
  }
  return { ventas, total: ventas.length };
}

// Estados de Hotmart que cuentan como venta cobrada.
export const ESTADOS_COBRADOS = new Set(["APPROVED", "COMPLETE", "PAID"]);
