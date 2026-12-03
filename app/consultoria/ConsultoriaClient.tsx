"use client";

import { useMemo, useState } from "react";
import type { DatosConsul } from "../_panel/consultoria";

// Vista para la consultoría: embudo, respuestas, agendas, asistencia y cierre. Sin importes ni gastos (no llegan al navegador).
const ORIGENES: [string, string][] = [
  ["bienvenida", "Bienvenidas (seguidoras nuevas)"], ["saludo", "Mensajes a seguidoras existentes"], ["historia", "Reaccionan a una historia"],
  ["leadmagnet", "Lead magnet en publicación"], ["palabra", "Escriben una palabra clave"], ["comentario", "Otros comentarios"], ["mensaje", "Nos escriben ellas"],
];
const OBJ = { responden: 15, final: 25, datos: 70, vienen: 70, compran: 25 };
const PERIODOS: (number | "mes")[] = ["mes", 7, 14, 30, 90, 120, 180, 360];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
const sumar = (iso: string, d: number) => { const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const dia = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`;
const int = (n: number) => Math.round(n).toLocaleString("es-ES");
const ratio = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
const pct = (v: number | null) => (v == null ? "—" : `${v}%`);
const tono = (v: number | null, o: number) => (v == null ? "neutro" : v >= o ? "ok" : v >= o * 0.7 ? "warn" : "bad");

function Kpi({ e, v, p, t = "neutro", d }: { e: string; v: string; p?: string; t?: string; d?: boolean }) {
  return <div className={`pn-kpi tono-${t}${d ? " is-dest" : ""}`}><div className="pn-kpi-top"><span className="pn-kpi-label">{e}</span>{t !== "neutro" && <span className={`pn-dot tono-${t}`} aria-hidden="true" />}</div><span className="pn-kpi-valor">{v}</span>{p && <span className="pn-kpi-pie">{p}</span>}</div>;
}
function Barra({ et, v, max, der, t = "neutro" }: { et: string; v: number; max: number; der: string; t?: string }) {
  return <div className={`pn-fb tono-${t}`}><div className="pn-fb-top"><span>{et}</span><b>{der}</b></div><div className="pn-fb-barra"><div style={{ width: `${max ? Math.max(2, (100 * v) / max) : 0}%` }} /></div></div>;
}

export default function ConsultoriaClient({ datos }: { datos: DatosConsul }) {
  const [periodo, setPeriodo] = useState<number | "mes">("mes");
  const hoy = fmt.format(new Date());
  const desde = periodo === "mes" ? `${hoy.slice(0, 8)}01` : sumar(hoy, -periodo);
  const nombre = periodo === "mes" ? `en ${MESES[Number(hoy.slice(5, 7)) - 1]}` : `en los últimos ${periodo} días`;

  const r = useMemo(() => {
    const dias = datos.dias.filter((d) => d.fecha >= desde && d.fecha <= hoy);
    const s = (k: string) => dias.reduce((t, d) => t + (Number(d[k]) || 0), 0);
    const porOrigen = ORIGENES.map(([o, n]) => ({ o, n, entran: s(`${o}_entran`), conversan: s(`${o}_conversan`), final: s(`${o}_final`), datos: s(`${o}_datos`) })).filter((x) => x.entran > 0);
    const tot = porOrigen.reduce((t, x) => ({ entran: t.entran + x.entran, conversan: t.conversan + x.conversan, final: t.final + x.final, datos: t.datos + x.datos }), { entran: 0, conversan: 0, final: 0, datos: 0 });
    const ll = datos.llamadas.filter((l) => l.estado !== "CANCELLED");
    const reservadas = ll.filter((l) => l.reservada >= desde && l.reservada <= hoy).length;
    const canceladas = datos.llamadas.filter((l) => l.estado === "CANCELLED" && l.reservada >= desde).length;
    const pas = ll.filter((l) => l.pasada && l.dia >= desde && l.dia <= hoy);
    const vinieron = pas.filter((l) => l.asistio === "si").length, noVinieron = pas.filter((l) => l.asistio === "no").length;
    const cerradas = pas.filter((l) => l.vendido === "si").length, noCerradas = pas.filter((l) => l.vendido === "no").length;
    const semanas = new Map<string, { x: string; agendadas: number; vinieron: number; noVinieron: number; cerradas: number; noCerradas: number; sinMarcar: number }>();
    const lunes = (iso: string) => { const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    pas.forEach((l) => { const k = lunes(l.dia); const w = semanas.get(k) || { x: k, agendadas: 0, vinieron: 0, noVinieron: 0, cerradas: 0, noCerradas: 0, sinMarcar: 0 }; w.agendadas++; if (l.asistio === "si") w.vinieron++; if (l.asistio === "no") w.noVinieron++; if (l.vendido === "si") w.cerradas++; if (l.vendido === "no") w.noCerradas++; if (!l.asistio || (l.asistio === "si" && !l.vendido)) w.sinMarcar++; semanas.set(k, w); });
    const motivos = (f: (l: (typeof pas)[number]) => boolean) => Array.from(pas.filter(f).reduce((m, l) => { const k = l.motivo || "Sin motivo"; m.set(k, (m.get(k) || 0) + 1); return m; }, new Map<string, number>()).entries()).sort((a, b) => (a[0] === "Sin motivo" ? 1 : b[0] === "Sin motivo" ? -1 : b[1] - a[1]));
    return {
      dias, porOrigen, tot, reservadas, canceladas, vinieron, noVinieron, cerradas, noCerradas,
      apB: s("ap_b"), apBr: s("ap_b_resp"), apS: s("ap_s"), apSr: s("ap_s_resp"), seguidoras: s("seguidoras"),
      semanas: Array.from(semanas.values()).sort((a, b) => (a.x < b.x ? 1 : -1)),
      motNo: motivos((l) => l.vendido === "no"), motSi: motivos((l) => l.vendido === "si"), motNoVino: motivos((l) => l.asistio === "no"),
      setter: ll.filter((l) => l.reservada >= desde && l.setter).length,
    };
  }, [datos, desde, hoy]);

  const pasos = [
    { n: "Entran", v: r.tot.entran }, { n: "Responden", v: r.tot.conversan, o: OBJ.responden }, { n: "Llegan al final", v: r.tot.final, o: OBJ.final },
    { n: "Dan sus datos", v: r.tot.datos, o: OBJ.datos }, { n: "Agendan llamada", v: r.reservadas }, { n: "Vienen", v: r.vinieron, o: OBJ.vienen }, { n: "Compran", v: r.cerradas, o: OBJ.compran },
  ];
  async function salir() { await fetch("/api/consultoria/logout", { method: "POST" }); window.location.reload(); }

  return (
    <main className="pn-main pn-consul">
      <header className="pn-top">
        <div>
          <span className="pn-fecha">Fit con Damián · datos del embudo para la consultoría</span>
          <h1>Embudo y llamadas</h1>
          <p className="pn-sub">{nombre.charAt(0).toUpperCase() + nombre.slice(1)}{datos.actualizado ? ` · actualizado el ${dia(datos.actualizado.slice(0, 10))} a las ${datos.actualizado.slice(11, 16)} (UTC)` : ""} · sin datos económicos</p>
        </div>
        <div className="pn-top-acc">
          <div className="pn-chips" role="group" aria-label="Periodo">
            {PERIODOS.map((p) => <button key={p} type="button" aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>{p === "mes" ? "Este mes" : `${p} d`}</button>)}
          </div>
          <button type="button" className="pn-link" onClick={salir}>Salir</button>
        </div>
      </header>

      <div className="pn-kpis">
        <Kpi d e="Personas que entran" v={int(r.tot.entran)} p={`${int(r.seguidoras)} seguidoras nuevas en Instagram`} />
        <Kpi e="Responden a la bienvenida" v={pct(ratio(r.apBr, r.apB))} t={tono(ratio(r.apBr, r.apB), OBJ.responden)} p={`${int(r.apBr)} de ${int(r.apB)} bienvenidas`} />
        <Kpi e="Responden a seguidoras existentes" v={pct(ratio(r.apSr, r.apS))} t={tono(ratio(r.apSr, r.apS), OBJ.responden)} p={`${int(r.apSr)} de ${int(r.apS)} mensajes`} />
        <Kpi e="Llegan al final" v={pct(ratio(r.tot.final, r.tot.conversan))} t={tono(ratio(r.tot.final, r.tot.conversan), OBJ.final)} p={`${int(r.tot.final)} de ${int(r.tot.conversan)} que conversan`} />
        <Kpi e="Dan sus datos" v={pct(ratio(r.tot.datos, r.tot.final))} t={tono(ratio(r.tot.datos, r.tot.final), OBJ.datos)} p={`${int(r.tot.datos)} de las que llegan al final`} />
        <Kpi e="Agendas" v={int(r.reservadas)} p={`${int(r.canceladas)} canceladas · ${int(r.setter)} las agendó el setter`} />
        <Kpi e="Asistencia (show rate)" v={pct(ratio(r.vinieron, r.vinieron + r.noVinieron))} t={tono(ratio(r.vinieron, r.vinieron + r.noVinieron), OBJ.vienen)} p={`${int(r.vinieron)} vinieron · ${int(r.noVinieron)} no`} />
        <Kpi e="Tasa de cierre" v={pct(ratio(r.cerradas, r.cerradas + r.noCerradas))} t={tono(ratio(r.cerradas, r.cerradas + r.noCerradas), OBJ.compran)} p={`${int(r.cerradas)} ventas · ${int(r.noCerradas)} no compraron`} />
      </div>

      <section className="pn-panel">
        <div className="pn-panel-head"><div><h2>Embudo</h2><p className="pn-sub">Cuántas personas pasan cada paso y qué porcentaje del paso anterior.</p></div></div>
        <div className="pn-consul-embudo">
          {pasos.map((p, i) => { const t = i ? ratio(p.v, pasos[i - 1].v) : null; return (
            <div key={p.n} className="pn-consul-paso">
              <span>{p.n}</span>
              <div className="pn-fb-barra"><div style={{ width: `${Math.max(2, (100 * p.v) / Math.max(1, pasos[0].v))}%` }} /></div>
              <b>{int(p.v)}</b>
              <small className={p.o ? `pn-pill tono-${tono(t, p.o)}` : "pn-sub"}>{i ? `${pct(t)}${p.o ? ` · obj. ${p.o}%` : ""}` : ""}</small>
            </div>
          ); })}
        </div>
      </section>

      <section className="pn-panel">
        <div className="pn-panel-head"><div><h2>Por dónde entran</h2><p className="pn-sub">Conversión de cada vía de entrada.</p></div></div>
        <div className="pn-tablewrap">
          <table className="pn-table">
            <thead><tr><th>Entrada</th><th className="r">Entran</th><th className="r">Responden</th><th className="r">Llegan al final</th><th className="r">Dan datos</th></tr></thead>
            <tbody>
              {r.porOrigen.map((x) => (
                <tr key={x.o}><td>{x.n}</td><td className="r">{int(x.entran)}</td>
                  <td className="r">{int(x.conversan)} <span className={`pn-pill tono-${tono(ratio(x.conversan, x.entran), OBJ.responden)}`}>{pct(ratio(x.conversan, x.entran))}</span></td>
                  <td className="r">{int(x.final)} <span className="pn-sub">{pct(ratio(x.final, x.conversan))}</span></td><td className="r">{int(x.datos)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pn-panel">
        <div className="pn-panel-head"><div><h2>Primeros mensajes cada día</h2><p className="pn-sub">Bienvenidas a seguidoras nuevas y mensajes a seguidoras existentes, enviados y respondidos.</p></div></div>
        <div className="pn-tablewrap">
          <table className="pn-table">
            <thead><tr><th>Día</th><th className="r">Seguidoras nuevas</th><th className="r">Bienvenidas</th><th className="r">Responden</th><th className="r">%</th><th className="r">A seguidoras</th><th className="r">Responden</th><th className="r">%</th></tr></thead>
            <tbody>
              {r.dias.slice().reverse().map((d) => (
                <tr key={d.fecha}><td>{dia(d.fecha)}</td><td className="r">{int(d.seguidoras)}</td><td className="r">{int(d.ap_b)}</td><td className="r">{int(d.ap_b_resp)}</td><td className="r">{pct(ratio(d.ap_b_resp, d.ap_b))}</td><td className="r">{int(d.ap_s)}</td><td className="r">{int(d.ap_s_resp)}</td><td className="r">{pct(ratio(d.ap_s_resp, d.ap_s))}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pn-panel">
        <div className="pn-panel-head"><div><h2>Llamadas por semana</h2><p className="pn-sub">Llamadas ya pasadas: asistencia y cierre.</p></div></div>
        <div className="pn-tablewrap">
          <table className="pn-table">
            <thead><tr><th>Semana</th><th className="r">Llamadas</th><th className="r">Vinieron</th><th className="r">No vinieron</th><th className="r">Compraron</th><th className="r">No compraron</th><th className="r">Cierre</th><th className="r">Sin marcar</th></tr></thead>
            <tbody>
              {r.semanas.map((w) => (
                <tr key={w.x}><td>sem. {dia(w.x)}</td><td className="r">{int(w.agendadas)}</td><td className="r">{int(w.vinieron)}</td><td className="r">{int(w.noVinieron)}</td><td className="r">{int(w.cerradas)}</td><td className="r">{int(w.noCerradas)}</td><td className="r">{pct(ratio(w.cerradas, w.cerradas + w.noCerradas))}</td><td className="r">{int(w.sinMarcar)}</td></tr>
              ))}
              {!r.semanas.length && <tr><td colSpan={8} className="pn-vacio">Sin llamadas pasadas en este periodo.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pn-panel">
        <div className="pn-panel-head"><div><h2>Por qué compran y por qué no</h2><p className="pn-sub">Motivo marcado en cada llamada.</p></div></div>
        <div className="pn-motivos">
          {([["Por qué no compraron", r.motNo, "bad"], ["Por qué compraron", r.motSi, "ok"], ["Por qué no vinieron", r.motNoVino, "warn"]] as const).map(([t, l, c]) => (
            <div key={t} className="pn-motivos-col">
              <h4>{t}</h4>
              {l.length ? l.map(([k, v]) => <Barra key={k} et={k} v={v} max={Math.max(1, ...l.map((x) => x[1]))} der={int(v)} t={k === "Sin motivo" ? "neutro" : k.startsWith("No cualifica") ? "bad" : c} />) : <p className="pn-vacio">Nada todavía.</p>}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
