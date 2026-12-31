"use client";
// Informe mensual para el consultor: se rellena solo con los datos del panel y cada casilla se puede corregir a mano.
// Lo corregido se guarda por mes (blob «informe_consultor») y se exporta a Excel o se copia para pegar en una hoja.
import { useMemo, useState } from "react";

export type AutoInforme = Record<string, number | null>;
export type MesGuardado = { v?: Record<string, number>; foto?: Record<string, number>; actualizado?: string };
type Tipo = "int" | "eur" | "pct" | "ratio" | "check";
type Fila = { k: string; t: string; tipo: Tipo; ayuda: string; f?: (g: (k: string) => number | null) => number | null; manual?: boolean };

const div = (a: number | null, b: number | null) => (a == null || b == null || !b ? null : a / b);
const suma = (...xs: (number | null)[]) => (xs.every((x) => x == null) ? null : xs.reduce<number>((t, x) => t + (x || 0), 0));
const pc = (a: number | null, b: number | null) => { const r = div(a, b); return r == null ? null : Math.round(r * 1000) / 10; };

export const SECCIONES: { t: string; filas: Fila[] }[] = [
  { t: "Captación", filas: [
    { k: "seguidores", t: "Nuevos seguidores", tipo: "int", ayuda: "Altas de seguidores en Instagram en el mes (anuncios y orgánico)." },
    { k: "inversion", t: "Inversión en Anuncios", tipo: "eur", ayuda: "Gasto total en Meta Ads del mes (tráfico y mensajes)." },
    { k: "cps", t: "Coste por seguidor", tipo: "eur", ayuda: "Inversión en anuncios ÷ nuevos seguidores.", f: (g) => div(g("inversion"), g("seguidores")) },
  ] },
  { t: "Ventas", filas: [
    { k: "incorporaciones", t: "Nuevas incorporaciones", tipo: "int", ayuda: "Clientas nuevas del mes: primera compra de un programa (300 € o más) o venta cerrada en llamada aún sin cobro. No cuenta renovaciones." },
  ] },
  { t: "Finanzas", filas: [
    { k: "facturacion", t: "Facturación Total", tipo: "eur", ayuda: "Valor total de las ventas cerradas en el mes, también lo que queda por cobrar a plazos (nuevas y renovaciones)." },
    { k: "cash", t: "Cash Collected Total", tipo: "eur", ayuda: "Todo lo cobrado en el mes tras comisiones (Hotmart, Stripe, Whop, Sequra…), incluidas las cuotas de ventas anteriores." },
    { k: "feccu", t: "FECCU", tipo: "eur", ayuda: "Front End Cash Collected Upfront: primer pago (o pago único) de las clientas nuevas cobrado en el mes." },
    { k: "feccp", t: "FECCP", tipo: "eur", ayuda: "Front End Cash Collected Plazos: cuotas cobradas en el mes de clientas nuevas que pagan a plazos (sin el primer pago)." },
    { k: "beccu", t: "BECCU", tipo: "eur", ayuda: "Back End Cash Collected Upfront: primer pago de renovaciones y ventas a clientas que ya tenían un programa." },
    { k: "beccp", t: "BECCP", tipo: "eur", ayuda: "Back End Cash Collected Plazos: cuotas de renovaciones y ventas a clientas que ya tenían un programa." },
    { k: "confirmacion", t: "Confirmación", tipo: "check", ayuda: "FECCU + FECCP + BECCU + BECCP. Tiene que dar lo mismo que el Cash Collected Total.", f: (g) => suma(g("feccu"), g("feccp"), g("beccu"), g("beccp")) },
    { k: "pfront", t: "% Front", tipo: "pct", ayuda: "(FECCU + FECCP) ÷ Cash Collected Total.", f: (g) => pc(suma(g("feccu"), g("feccp")), g("cash")) },
    { k: "pback", t: "% Back", tipo: "pct", ayuda: "(BECCU + BECCP) ÷ Cash Collected Total.", f: (g) => pc(suma(g("beccu"), g("beccp")), g("cash")) },
    { k: "gastos", t: "Gastos Totales", tipo: "eur", ayuda: "Meta Ads + todos los gastos apuntados en «Gastos y beneficio» para el mes (los mensuales, en proporción a los días activos)." },
    { k: "gastosAdq", t: "Gastos de Adquisición", tipo: "eur", ayuda: "Meta Ads + los gastos marcados como de captación (agencia, setter, consultoría, contenido…)." },
    { k: "beneficio", t: "Beneficio antes de impuestos", tipo: "eur", ayuda: "Cash Collected Total − Gastos Totales.", f: (g) => (g("cash") == null && g("gastos") == null ? null : (g("cash") || 0) - (g("gastos") || 0)) },
    { k: "feccuCac", t: "FECCU:CAC", tipo: "ratio", ayuda: "FECCU ÷ Gastos de Adquisición: cuántos euros entran de clientas nuevas por cada euro invertido en captarlas.", f: (g) => div(g("feccu"), g("gastosAdq")) },
  ] },
  { t: "Servicio", filas: [
    { k: "activos", t: "Clientes activos", tipo: "int", ayuda: "Clientas de la lista «Clientas activas» (Ofertas clientas). Solo se rellena sola en el mes actual y el anterior; el resto, a mano." },
    { k: "arenovar", t: "Clientes a renovar", tipo: "int", manual: true, ayuda: "Clientas a las que se les acaba el programa este mes. A mano." },
    { k: "renovaciones", t: "Renovaciones", tipo: "int", ayuda: "Compras de un programa en el mes de clientas que ya habían comprado uno antes." },
    { k: "prenov", t: "% Renovaciones/A renovar", tipo: "pct", ayuda: "Renovaciones ÷ clientes a renovar.", f: (g) => pc(g("renovaciones"), g("arenovar")) },
    { k: "bajas", t: "Bajas", tipo: "int", manual: true, ayuda: "Clientas que terminan y no siguen. A mano." },
    { k: "pbajas", t: "% Bajas/Total clientes", tipo: "pct", ayuda: "Bajas ÷ clientes activos.", f: (g) => pc(g("bajas"), g("activos")) },
    { k: "gsLanzados", t: "Grand Slam lanzados", tipo: "int", manual: true, ayuda: "Ofertas Grand Slam presentadas a clientas en el mes. A mano." },
    { k: "gsAceptados", t: "Grand Slam aceptados", tipo: "int", manual: true, ayuda: "Ofertas Grand Slam que las clientas aceptaron. A mano." },
    { k: "pgs", t: "% Grand Slam/Total clientes", tipo: "pct", ayuda: "Grand Slam aceptados ÷ clientes activos.", f: (g) => pc(g("gsAceptados"), g("activos")) },
  ] },
];
export const SECCIONES_SETTING: { t: string; filas: Fila[] }[] = [
  { t: "Setting", filas: [
    { k: "bienv", t: "Bienvenidas", tipo: "int", ayuda: "Mensajes de bienvenida enviados a seguidoras nuevas en el mes." },
    { k: "bienvResp", t: "Respuesta a Bienvenidas", tipo: "int", ayuda: "Bienvenidas del mes que recibieron respuesta." },
    { k: "pBienvResp", t: "%Respuesta Bienvenidas", tipo: "pct", ayuda: "Respuestas ÷ bienvenidas enviadas.", f: (g) => pc(g("bienvResp"), g("bienv")) },
    { k: "agBienv", t: "Agendas Bienvenidas", tipo: "int", ayuda: "Llamadas agendadas en el mes cuya conversación empezó con una bienvenida." },
    { k: "pAgBienv", t: "% Agendas Bienvenidas", tipo: "pct", ayuda: "Agendas de bienvenidas ÷ bienvenidas enviadas.", f: (g) => pc(g("agBienv"), g("bienv")) },
    { k: "inbounds", t: "Inbounds", tipo: "int", ayuda: "Personas que nos escriben primero por privado sin palabra clave." },
    { k: "agInb", t: "Agendas Inbounds", tipo: "int", ayuda: "Llamadas agendadas en el mes de personas que nos escribieron primero." },
    { k: "pAgInb", t: "% Agendas Inbounds", tipo: "pct", ayuda: "Agendas inbound ÷ inbounds.", f: (g) => pc(g("agInb"), g("inbounds")) },
    { k: "outbound", t: "Outbound", tipo: "int", ayuda: "Mensajes de apertura enviados a seguidoras que ya nos seguían (y otros mensajes nuestros de apertura, sin bienvenidas ni historias)." },
    { k: "agOut", t: "Agendas Outbound", tipo: "int", ayuda: "Llamadas agendadas en el mes cuya conversación empezó con un mensaje nuestro a una seguidora." },
    { k: "pAgOut", t: "% Agendas Outbound", tipo: "pct", ayuda: "Agendas outbound ÷ outbound enviados.", f: (g) => pc(g("agOut"), g("outbound")) },
    { k: "agLmCont", t: "Agendas Lead Magnet contenido", tipo: "int", ayuda: "Llamadas agendadas de personas que comentaron una palabra clave en una publicación." },
    { k: "agCtaCont", t: "Agendas CTA contenido", tipo: "int", ayuda: "Llamadas agendadas de personas que escribieron por privado la palabra clave de una publicación (QUIERO…)." },
    { k: "agLmHist", t: "Agendas Historias Lead Magnet", tipo: "int", ayuda: "Llamadas agendadas de personas que respondieron a una historia con una palabra clave." },
    { k: "agCtaHist", t: "Agendas Historias CTA", tipo: "int", ayuda: "Llamadas agendadas de personas que respondieron o reaccionaron a una historia sin palabra clave (también cuando les escribimos tras reaccionar)." },
  ] },
  { t: "Ventas", filas: [
    { k: "agendas", t: "Agendas", tipo: "int", ayuda: "Llamadas reservadas en el mes (sin las canceladas)." },
    { k: "confirmadas", t: "Confirmadas", tipo: "int", ayuda: "Llamadas con fecha en el mes que siguen en pie (no canceladas)." },
    { k: "realizadas", t: "Realizadas", tipo: "int", ayuda: "Llamadas del mes a las que la persona vino." },
    { k: "pRealizadas", t: "% Realizadas", tipo: "pct", ayuda: "Realizadas ÷ confirmadas.", f: (g) => pc(g("realizadas"), g("confirmadas")) },
    { k: "cerradas", t: "Cerradas", tipo: "int", ayuda: "Llamadas del mes que acabaron en venta." },
    { k: "pCierre", t: "% Cierre", tipo: "pct", ayuda: "Cerradas ÷ realizadas.", f: (g) => pc(g("cerradas"), g("realizadas")) },
  ] },
];
const INFORMES = { negocio: { t: "Negocio", hoja: "Negocio", secciones: SECCIONES }, setting: { t: "Setting y llamadas", hoja: "Setting y llamadas", secciones: SECCIONES_SETTING } };
type Cual = keyof typeof INFORMES;
const FILAS = [...SECCIONES, ...SECCIONES_SETTING].flatMap((s) => s.filas);
const BLOQUES = ["feccu", "feccp", "beccu", "beccp"];
const MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (mm: string) => `${MESES_L[Number(mm.slice(5, 7)) - 1]} ${mm.slice(0, 4)}`;
const restarMes = (mm: string, n: number) => { const d = new Date(Date.UTC(Number(mm.slice(0, 4)), Number(mm.slice(5, 7)) - 1 - n, 1)); return d.toISOString().slice(0, 7); };

const ver = (tipo: Tipo, v: number | null) => {
  if (v == null || Number.isNaN(v)) return "—";
  if (tipo === "eur" || tipo === "check") return `${v.toLocaleString("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
  if (tipo === "pct") return `${v.toLocaleString("es-ES", { maximumFractionDigits: 1 })}%`;
  if (tipo === "ratio") return `${v.toLocaleString("es-ES", { maximumFractionDigits: 2 })} : 1`;
  return Math.round(v).toLocaleString("es-ES");
};
const leerNumero = (s: string): number | null | undefined => {
  let t = s.trim().replace(/[€%\s]/g, "").replace(/:1$/, "");
  if (!t) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

// ---------- Excel (.xlsx) sin librerías: un zip sin comprimir con las 6 piezas mínimas ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(archivos: { nombre: string; texto: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = []; const central: Uint8Array[] = []; let pos = 0;
  archivos.forEach(({ nombre, texto }) => {
    const n = enc.encode(nombre), d = enc.encode(texto), crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(12, 33, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 33, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, pos, true);
    partes.push(new Uint8Array(h.buffer), n, d); central.push(new Uint8Array(c.buffer), n);
    pos += 30 + n.length + d.length;
  });
  const tamC = central.reduce((t, x) => t + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true); fin.setUint32(12, tamC, true); fin.setUint32(16, pos, true);
  const todo = [...partes, ...central, new Uint8Array(fin.buffer)];
  const out = new Uint8Array(todo.reduce((t, x) => t + x.length, 0)); let o = 0; todo.forEach((x) => { out.set(x, o); o += x.length; });
  return out;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ESTILO: Record<Tipo, number> = { int: 3, eur: 4, check: 4, pct: 5, ratio: 6 };
function excel(meses: string[], valor: (mm: string, f: Fila) => number | null): Blob {
  const hojas = (Object.keys(INFORMES) as Cual[]).map((c) => {
  const col = (i: number) => String.fromCharCode(65 + i);
  const txt = (r: string, s: string, est = 0) => `<c r="${r}" t="inlineStr"${est ? ` s="${est}"` : ""}><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
  const filas: string[] = []; let r = 1;
  filas.push(`<row r="${r}">${txt(`A${r}`, `Fit con Damián · Informe para el consultor · ${INFORMES[c].t}`, 1)}</row>`); r += 2;
  filas.push(`<row r="${r}">${txt(`A${r}`, "Métrica", 2)}${meses.map((m, i) => txt(`${col(i + 1)}${r}`, nombreMes(m), 2)).join("")}</row>`); r++;
  INFORMES[c].secciones.forEach((s) => {
    filas.push(`<row r="${r}">${txt(`A${r}`, s.t, 2)}${meses.map((_, i) => txt(`${col(i + 1)}${r}`, "", 2)).join("")}</row>`); r++;
    s.filas.forEach((f) => {
      const celdas = meses.map((m, i) => { const v = valor(m, f); if (v == null) return ""; const x = f.tipo === "pct" ? v / 100 : v; return `<c r="${col(i + 1)}${r}" s="${ESTILO[f.tipo]}"><v>${Math.round(x * 10000) / 10000}</v></c>`; }).join("");
      filas.push(`<row r="${r}">${txt(`A${r}`, f.t)}${celdas}</row>`); r++;
    });
  });
  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="34" customWidth="1"/><col min="2" max="${meses.length + 1}" width="18" customWidth="1"/></cols><sheetData>${filas.join("")}</sheetData></worksheet>`;
  return hoja;
  });
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="0.00&quot; : 1&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFEAE4"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const datos = zip([
    { nombre: "[Content_Types].xml", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, n) => `<Override PartName="/xl/worksheets/sheet${n + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { nombre: "_rels/.rels", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nombre: "xl/workbook.xml", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${(Object.keys(INFORMES) as Cual[]).map((c, n) => `<sheet name="${INFORMES[c].hoja}" sheetId="${n + 1}" r:id="rId${n + 1}"/>`).join("")}</sheets></workbook>` },
    { nombre: "xl/_rels/workbook.xml.rels", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, n) => `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    ...hojas.map((h, n) => ({ nombre: `xl/worksheets/sheet${n + 1}.xml`, texto: h })),
    { nombre: "xl/styles.xml", texto: estilos },
  ]);
  return new Blob([datos.buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export default function InformeConsultor({ auto, guardadosIniciales, hoy }: { auto: (mm: string) => AutoInforme; guardadosIniciales: Record<string, MesGuardado>; hoy: string }) {
  const mesDefecto = Number(hoy.slice(8, 10)) <= 10 ? restarMes(hoy.slice(0, 7), 1) : hoy.slice(0, 7);
  const [mes, setMes] = useState(mesDefecto);
  const [nCols, setNCols] = useState(1);
  const [cual, setCual] = useState<Cual>("negocio");
  const secciones = INFORMES[cual].secciones;
  const [guardados, setGuardados] = useState<Record<string, MesGuardado>>(guardadosIniciales || {});
  const [editando, setEditando] = useState<{ mm: string; k: string; texto: string } | null>(null);
  const [aviso, setAviso] = useState("");
  const [guardando, setGuardando] = useState(false);
  const opcionesMes = useMemo(() => Array.from({ length: 24 }, (_, i) => restarMes(hoy.slice(0, 7), i)), [hoy]);
  const meses = useMemo(() => Array.from({ length: nCols }, (_, i) => restarMes(mes, nCols - 1 - i)), [mes, nCols]);
  const autos = useMemo(() => { const o: Record<string, AutoInforme> = {}; meses.forEach((m) => { o[m] = auto(m); }); return o; }, [meses, auto]);

  // Valor de una fila: lo escrito a mano manda; si no, la fórmula (con los valores ya corregidos) o el dato automático.
  const valorDe = (mm: string, f: Fila, a: AutoInforme = autos[mm] || auto(mm), prof = 0): number | null => {
    const g = guardados[mm];
    if (g?.v && typeof g.v[f.k] === "number") return g.v[f.k];
    if (f.f && prof < 4) return f.f((k) => { const x = FILAS.find((y) => y.k === k); return x ? valorDe(mm, x, a, prof + 1) : null; });
    const base = (k: string) => { const v = a[k]; return v != null ? v : g?.foto && typeof g.foto[k] === "number" ? g.foto[k] : null; };
    // Si el cash total está corregido a mano, FECCU/FECCP/BECCU/BECCP sin corregir se reparten en la misma proporción para que cuadre.
    if (BLOQUES.includes(f.k) && typeof g?.v?.cash === "number") {
      const manuales = BLOQUES.filter((k) => typeof g.v![k] === "number");
      const resto = g.v.cash - manuales.reduce((t, k) => t + g.v![k], 0);
      const libres = BLOQUES.filter((k) => !manuales.includes(k));
      const sumaLibres = libres.reduce((t, k) => t + (base(k) || 0), 0);
      if (sumaLibres > 0) return Math.round(((base(f.k) || 0) * resto / sumaLibres) * 100) / 100;
      return f.k === libres[0] ? Math.round(resto * 100) / 100 : 0;
    }
    return base(f.k);
  };
  const automatico = (mm: string, f: Fila) => (f.f ? null : autos[mm]?.[f.k] ?? guardados[mm]?.foto?.[f.k] ?? null);

  async function guardar(mm: string, k: string, valor: number | null) {
    setGuardando(true); setAviso("");
    const prev = guardados;
    const foto: Record<string, number> = {}; Object.entries(autos[mm] || auto(mm)).forEach(([kk, v]) => { if (typeof v === "number") foto[kk] = Math.round(v * 100) / 100; });
    setGuardados((g) => { const m = { ...(g[mm] || {}), v: { ...(g[mm]?.v || {}) }, foto }; if (valor == null) delete m.v![k]; else m.v![k] = valor; return { ...g, [mm]: m }; });
    try {
      const r = await fetch("/api/panel/informe-consultor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mes: mm, k, valor, foto }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `error ${r.status}`);
      setGuardados((g) => ({ ...g, [mm]: j.mes }));
    } catch (e) { setGuardados(prev); setAviso(`No se ha guardado: ${e instanceof Error ? e.message : "error"}`); }
    setGuardando(false);
  }
  function confirmarEdicion() {
    if (!editando) return;
    const f = FILAS.find((x) => x.k === editando.k)!;
    const n = leerNumero(editando.texto);
    if (n === undefined) { setAviso("Escribe un número (por ejemplo 1.250,50)."); return; }
    const actual = valorDe(editando.mm, f);
    setEditando(null);
    if (n === actual || (n != null && actual != null && Math.abs(n - actual) < 0.005)) return;
    guardar(editando.mm, editando.k, n);
  }
  // Guarda la foto de los datos automáticos de los meses exportados, para que el informe no cambie después.
  function guardarFotos() {
    meses.forEach((mm) => {
      const foto: Record<string, number> = {}; Object.entries(autos[mm]).forEach(([kk, v]) => { if (typeof v === "number") foto[kk] = Math.round(v * 100) / 100; });
      fetch("/api/panel/informe-consultor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mes: mm, foto }) })
        .then((r) => r.json()).then((j) => { if (j.ok) setGuardados((g) => ({ ...g, [mm]: j.mes })); }).catch(() => null);
    });
  }
  function descargar() {
    const b = excel(meses, (mm, f) => valorDe(mm, f));
    const url = URL.createObjectURL(b);
    const a = document.createElement("a"); a.href = url; a.download = `Informe consultor ${meses.length > 1 ? `${nombreMes(meses[0])} - ` : ""}${nombreMes(meses[meses.length - 1])}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    guardarFotos(); setAviso("Excel descargado (una hoja por informe).");
  }
  function copiar() {
    const cab = ["Métrica", ...meses.map(nombreMes)].join("\t");
    const lineas: string[] = [cab];
    secciones.forEach((s) => { lineas.push(s.t); s.filas.forEach((f) => lineas.push([f.t, ...meses.map((mm) => { const v = valorDe(mm, f); return v == null ? "" : String(Math.round((f.tipo === "pct" ? v / 100 : v) * 10000) / 10000); })].join("\t"))); });
    navigator.clipboard?.writeText(lineas.join("\n")).then(() => { setAviso("Copiado: pégalo en Google Sheets o Excel."); guardarFotos(); }, () => setAviso("No se ha podido copiar."));
  }

  return (
    <>
      <div className="pn-inf-barra">
        <div className="pn-seg" role="group" aria-label="Informe">{(Object.keys(INFORMES) as Cual[]).map((c) => <button key={c} type="button" aria-pressed={cual === c} className={cual === c ? "is-on" : undefined} onClick={() => { setCual(c); setEditando(null); }}>{INFORMES[c].t}</button>)}</div>
        <label>Mes <select className="pn-input" value={mes} onChange={(e) => setMes(e.target.value)}>{opcionesMes.map((m) => <option key={m} value={m}>{nombreMes(m)}{m === hoy.slice(0, 7) ? " (en curso)" : ""}</option>)}</select></label>
        <label>Ver <select className="pn-input" value={nCols} onChange={(e) => setNCols(Number(e.target.value))}>{[1, 3, 6, 12].map((n) => <option key={n} value={n}>{n === 1 ? "solo este mes" : `${n} meses`}</option>)}</select></label>
        <span className="pn-inf-acciones">
          <button type="button" className="pn-btn" onClick={descargar}>Descargar Excel</button>
          <button type="button" className="pn-btn pn-btn-sec" onClick={copiar}>Copiar tabla</button>
        </span>
        {(aviso || guardando) && <span className="pn-sub" role="status">{guardando ? "Guardando…" : aviso}</span>}
      </div>
      <div className="pn-tablewrap">
        <table className="pn-table pn-inf">
          <thead><tr><th>Métrica</th>{meses.map((m) => <th key={m} className="r">{nombreMes(m)}{m === hoy.slice(0, 7) && <span className="pn-vivo">en curso</span>}</th>)}</tr></thead>
          <tbody>
            {secciones.map((s) => (
              <Seccion key={s.t} titulo={s.t} n={meses.length}>
                {s.filas.map((f) => (
                  <tr key={f.k}>
                    <td title={f.ayuda}>{f.t}{f.manual && <small className="pn-sub"> · a mano</small>}</td>
                    {meses.map((mm) => {
                      const v = valorDe(mm, f);
                      const aMano = typeof guardados[mm]?.v?.[f.k] === "number";
                      const enEdicion = editando && editando.mm === mm && editando.k === f.k;
                      let extra: React.ReactNode = null;
                      if (f.tipo === "check" && v != null) {
                        const cash = valorDe(mm, FILAS.find((x) => x.k === "cash")!);
                        extra = cash != null && Math.abs(cash - v) < 1 ? <span className="pn-pill tono-ok">cuadra</span> : <span className="pn-pill tono-warn">no cuadra</span>;
                      }
                      return (
                        <td key={mm} className={`r pn-inf-celda${aMano ? " is-mano" : ""}${v == null ? " is-vacia" : ""}`}>
                          {enEdicion ? (
                            <input autoFocus className="pn-input pn-inf-input" inputMode="decimal" value={editando.texto}
                              onChange={(e) => setEditando({ ...editando, texto: e.target.value })}
                              onBlur={confirmarEdicion} onKeyDown={(e) => { if (e.key === "Enter") confirmarEdicion(); if (e.key === "Escape") setEditando(null); }} />
                          ) : (
                            <button type="button" className="pn-inf-valor" title={`${f.ayuda}\nPulsa para corregirlo.`} onClick={() => setEditando({ mm, k: f.k, texto: v == null ? "" : String(Math.round(v * 100) / 100).replace(".", ",") })}>
                              {ver(f.tipo, v)} {extra}
                            </button>
                          )}
                          {aMano && !enEdicion && <button type="button" className="pn-inf-reset" title={`Volver al dato automático${automatico(mm, f) != null ? ` (${ver(f.tipo, automatico(mm, f))})` : ""}`} onClick={() => guardar(mm, f.k, null)}>↺</button>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Seccion>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pn-sub">Pulsa cualquier casilla para corregirla; lo que escribas a mano queda en <b>negrita con un punto</b> y se guarda para ese mes (↺ vuelve al dato automático). Los % y ratios se recalculan con lo que corrijas, y si corriges el Cash Collected Total, FECCU, FECCP, BECCU y BECCP se reparten en la misma proporción para que cuadre. Las filas «a mano» no salen de ningún sistema: rellénalas tú. El cash es lo que llega tras las comisiones de cada plataforma. Pasa el ratón por el nombre de cada fila para ver cómo se calcula.</p>
    </>
  );
}

function Seccion({ titulo, n, children }: { titulo: string; n: number; children: React.ReactNode }) {
  return (
    <>
      <tr className="pn-inf-sec"><td colSpan={n + 1}>{titulo}</td></tr>
      {children}
    </>
  );
}
