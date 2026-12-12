/* ─────────────────────────────────────────────────────────────────────────
   Fit con Damián · Landing VSL del Método RTV (estilo oscuro premium)

   Un solo script para la web (/vsl, /vsl-2) y para GoHighLevel:
     <div data-fcd="vsl" data-variante="a"></div>
     <script src="https://fitcondamian.com/fcd-vsl.js"></script>

   data-variante: "a" (titular principal) o "b" (titular del test A/B)

   Arriba la píldora de filtro, el titular y el VSL. Debajo, «Si sientes que
   esto resuena contigo, agenda una valoración gratuita conmigo» y el
   calendario de GoHighLevel, BLOQUEADO hasta que termina el vídeo (evento
   «ended» de Vimeo o el 97 % visto). Si vuelve a la página, sigue abierto.
   Si la API de Vimeo no carga, se abre para no perder la reserva.
   ───────────────────────────────────────────────────────────────────────── */
(function () {
  "use strict";
  if (window.FCDVsl) { window.FCDVsl.mountAll(); return; }

  var SCRIPT = document.currentScript;
  var BASE = "https://fitcondamian.com";
  try { if (SCRIPT && SCRIPT.src) BASE = new URL(SCRIPT.src, location.href).origin; } catch (e) {}

  var VIMEO_ID = "1251069815";
  var VIMEO_SRC = "https://player.vimeo.com/video/" + VIMEO_ID + "?title=0&byline=0&portrait=0&badge=0&color=FFCFFD&quality=1080p";
  var CALENDARIO = "https://links.fitcondamian.com/widget/booking/ZW1BMfIE9nqeZvmsoNRy";
  var UMBRAL = 0.97;
  var CLAVE = "fcd_vsl_visto_" + VIMEO_ID;

  var VARIANTES = {
    a: {
      h1: 'Consigue el <em>físico que deseas</em> <span class="u">sin tener que cambiar tu vida</span>, aunque trabajes <span class="u">a&nbsp;turnos</span>, tengas <span class="u">jornadas interminables</span> y apenas encuentres <span class="u">tiempo para&nbsp;ti</span>.',
      sub: "<b>Recuperando tu energía</b> para volver a <b>disfrutar de tus días libres</b>, sin sentir que tu cuerpo está <b>agotado constantemente</b>."
    },
    b: {
      h1: 'Cómo volver a sentirte <em>atractiva</em>, ponerte de nuevo esa <span class="u">ropa que tanto te gustaba</span> y verte en el espejo <span class="u">como hace 10 años</span>, con una metodología adaptada a los <span class="u">cambios hormonales</span> de tu cuerpo',
      sub: "Elimina <b>la flacidez</b>, <b>el cansancio</b> desde que te levantas y <b>los dolores físicos</b> del trabajo."
    }
  };

  function track(name, data) { try { if (typeof window.va === "function") window.va("event", { name: name, data: data }); } catch (e) {} }
  function visto() { try { return localStorage.getItem(CLAVE) === "1"; } catch (e) { return false; } }
  function marcarVisto() { try { localStorage.setItem(CLAVE, "1"); } catch (e) {} }
  function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60); return m >= 1 ? "unos " + (m + (s % 60 >= 30 ? 1 : 0)) + " min" : s + " s"; }
  function cargarScript(src) {
    return new Promise(function (ok, ko) {
      var ya = document.querySelector('script[src="' + src + '"]');
      if (ya) { if (window.Vimeo || !/vimeo/.test(src)) ok(); else { ya.addEventListener("load", ok); ya.addEventListener("error", ko); } return; }
      var s = document.createElement("script"); s.src = src; s.async = true; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }

  var SANS = "var(--font-inter,Inter),-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif";
  var CSS = [
    /* Paleta Método RTV: negro ceniza #343337 (fondo) · beige #FFF7D2 (texto) · rosa #FFCFFD (acentos) */
    ".fcdv{--rosa:#FFCFFD;--beige:#FFF7D2;--ink:#343337;--deep:#232226;--tx:#FFF7D2;--mu:rgba(255,247,210,.62);--ln:rgba(255,247,210,.12);position:relative;overflow:hidden;color:var(--tx);font-family:" + SANS + ";line-height:1.5;-webkit-font-smoothing:antialiased;min-height:100vh;" +
      "background:radial-gradient(70% 45% at 50% 0%,rgba(255,207,253,.16),transparent 70%),radial-gradient(60% 50% at 50% 62%,rgba(255,247,210,.07),transparent 70%),linear-gradient(180deg,#3a393d 0%,var(--ink) 38%,var(--deep) 100%)}",
    ".fcdv::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 80% at 50% 50%,transparent 55%,rgba(0,0,0,.35) 100%)}",
    ".fcdv *,.fcdv *::before,.fcdv *::after{box-sizing:border-box}",
    ".fcdv :where(h1,h2,h3,p){margin:0}",
    ".fcdv .wrap{position:relative;z-index:1;max-width:760px;margin:0 auto;padding:22px 18px 40px;text-align:center}",
    ".fcdv .logo{display:inline-block;text-align:left;font-family:var(--font-sora,Sora),sans-serif;font-size:19px;line-height:1;letter-spacing:-.05em;opacity:.92}",
    ".fcdv .logo span{display:block}.fcdv .logo .t{font-weight:300}.fcdv .logo .b{font-weight:800;margin-top:.04em}.fcdv .logo i{font-style:normal;color:var(--rosa)}",
    /* píldora de filtro */
    ".fcdv .chip{display:inline-flex;align-items:center;gap:8px;margin-top:22px;padding:7px 8px 7px 14px;border-radius:99px;background:rgba(255,247,210,.06);border:1px solid rgba(255,247,210,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 8px 24px rgba(0,0,0,.25);font-size:12.5px;font-weight:600;letter-spacing:.1px;color:var(--beige);text-wrap:balance;max-width:100%}",
    ".fcdv .chip b{flex:0 0 auto;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--rosa);color:var(--ink);font-size:12px}",
    /* titular */
    ".fcdv h1{font-family:" + SANS + ";font-weight:600;font-size:clamp(23px,6.3vw,44px);line-height:1.16;letter-spacing:-.025em;margin:20px auto 0;max-width:680px;text-wrap:balance;color:var(--beige)}",
    ".fcdv.largo h1{font-size:clamp(21px,5.6vw,34px)}",
    ".fcdv h1 em{font-style:normal;color:var(--rosa)}",
    ".fcdv h1 .u{background:linear-gradient(180deg,transparent 64%,rgba(255,207,253,.38) 64%,rgba(255,207,253,.38) 92%,transparent 92%);-webkit-box-decoration-break:clone;box-decoration-break:clone;padding:0 .06em}",
    ".fcdv .sub b{color:var(--beige);font-weight:600}",
    ".fcdv .sub{color:var(--mu);font-size:clamp(14.5px,3.9vw,16.5px);line-height:1.6;max-width:520px;margin:16px auto 0;text-wrap:balance}",
    /* vídeo */
    ".fcdv .vid{position:relative;margin:28px auto 0;max-width:720px;aspect-ratio:16/9;border-radius:20px;overflow:hidden;background:#111;border:1px solid rgba(255,247,210,.18);box-shadow:0 0 0 6px rgba(255,247,210,.04),0 30px 80px rgba(0,0,0,.55),0 0 90px rgba(255,207,253,.14)}",
    ".fcdv .vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}",
    /* progreso del vídeo */
    ".fcdv .pr{max-width:720px;margin:14px auto 0;text-align:left}",
    ".fcdv .pr .tt{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;font-weight:600;color:var(--mu);margin-bottom:8px}",
    ".fcdv .pr .tt b{color:var(--beige)}",
    ".fcdv .pr .tt>span:first-child{white-space:nowrap}",
    ".fcdv .pr .tt .rest{text-align:right}",
    ".fcdv .pr .bar{height:6px;border-radius:99px;background:rgba(255,247,210,.1);overflow:hidden}",
    ".fcdv .pr .bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,var(--beige),var(--rosa));box-shadow:0 0 14px rgba(255,207,253,.6);transition:width .5s ease}",
    /* bloqueo del calendario */
    ".fcdv .lockbox{position:relative;margin-top:18px;border-radius:20px;overflow:hidden;border:1px dashed rgba(255,247,210,.25);background:rgba(255,247,210,.04)}",
    ".fcdv .fake{padding:22px;filter:blur(6px);opacity:.5;pointer-events:none;user-select:none}",
    ".fcdv .fake .m{height:14px;width:40%;border-radius:6px;background:rgba(255,247,210,.3);margin:0 auto 18px}",
    ".fcdv .fake .g{display:grid;grid-template-columns:repeat(7,1fr);gap:10px;max-width:420px;margin:0 auto}",
    ".fcdv .fake .g span{aspect-ratio:1;border-radius:50%;background:rgba(255,247,210,.14)}",
    ".fcdv .fake .g span:nth-child(5n+2){background:rgba(255,207,253,.5)}",
    ".fcdv .fake .h{display:flex;flex-wrap:wrap;gap:10px;max-width:420px;margin:18px auto 0}",
    ".fcdv .fake .h span{flex:1 0 28%;height:38px;border-radius:10px;border:1px solid rgba(255,247,210,.25)}",
    ".fcdv .lk{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:18px;background:linear-gradient(180deg,rgba(35,34,38,.35),rgba(35,34,38,.75))}",
    ".fcdv .lk .ic{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,207,253,.14);border:1px solid rgba(255,207,253,.45);box-shadow:0 0 30px rgba(255,207,253,.25);margin-bottom:6px}",
    ".fcdv .lk b{font-size:16px;color:var(--beige)}",
    ".fcdv .lk span{font-size:13.5px;color:var(--mu);max-width:320px}",
    ".fcdv .agenda.open .cal{animation:fcdv-pop .7s ease}",
    "@keyframes fcdv-pop{0%{transform:scale(.97);opacity:.5}60%{transform:scale(1.01)}100%{transform:none;opacity:1}}",
    /* calendario */
    ".fcdv .agenda{max-width:720px;margin:30px auto 0;scroll-margin-top:16px}",
    ".fcdv .agenda h2{font-family:" + SANS + ";font-weight:600;font-size:clamp(20px,5.4vw,28px);line-height:1.25;letter-spacing:-.02em;max-width:560px;margin:0 auto;text-wrap:balance;color:var(--beige)}",
    ".fcdv .agenda h2 em{font-style:normal;color:var(--rosa)}",
    ".fcdv .agenda .nt{font-size:13px;color:var(--mu);margin-top:8px}",
    ".fcdv .cal{margin-top:18px;border-radius:20px;overflow:hidden;background:#fff;border:1px solid rgba(255,247,210,.18);box-shadow:0 0 0 6px rgba(255,247,210,.04),0 30px 70px rgba(0,0,0,.45)}",
    ".fcdv .cal iframe{width:100%;min-height:720px;border:0;display:block}",
    /* prueba social */
    ".fcdv .proof{display:inline-flex;align-items:center;gap:10px;margin-top:22px;font-size:12.5px;color:var(--mu)}",
    ".fcdv .proof .av{display:flex}",
    ".fcdv .proof img{width:28px;height:28px;border-radius:50%;object-fit:cover;border:2px solid var(--ink);margin-left:-8px;background:#555}",
    ".fcdv .proof img:first-child{margin-left:0}",
    ".fcdv .proof .st{color:var(--rosa);letter-spacing:2px;font-size:12px;display:block;line-height:1}",
    ".fcdv .proof .tx{text-align:left;line-height:1.3}",
    ".fcdv .proof .tx b{color:var(--beige)}",
    ".fcdv .foot{position:relative;z-index:1;text-align:center;font-size:11.5px;color:rgba(255,247,210,.4);padding:18px 18px 26px}",
    ".fcdv .foot a{color:rgba(255,247,210,.4);text-decoration:none}",
    ".fcdv a:focus-visible{outline:2px solid var(--rosa);outline-offset:3px}",
    "@media (min-width:720px){.fcdv .wrap{padding-top:34px}.fcdv .chip{font-size:13px}}",
    "@media (prefers-reduced-motion:reduce){.fcdv *{animation:none!important;transition:none!important}}"
  ].join("\n");

  function estilos() {
    if (document.getElementById("fcdv-css")) return;
    var st = document.createElement("style"); st.id = "fcdv-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  function montar(root) {
    var v = VARIANTES[root.getAttribute("data-variante")] || VARIANTES.a;
    root.classList.add("fcdv");
    if (root.getAttribute("data-variante") === "b") root.classList.add("largo");

    root.innerHTML =
      '<div class="wrap">' +
      '<p class="logo" aria-label="Método RTV"><span class="t">método</span><span class="b">RTV<i>.</i></span></p><br>' +
      '<p class="chip">Para mujeres con trabajos exigentes y horarios irregulares <b aria-hidden="true">→</b></p>' +
      "<h1>" + v.h1 + "</h1>" +
      '<p class="sub">' + v.sub + "</p>" +
      '<div class="vid"><iframe src="' + VIMEO_SRC + '" title="Vídeo Método RTV" allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>' +
      '<div class="pr" aria-live="polite"><div class="tt"><span><b class="pct">0 %</b> visto</span><span class="rest">Mira el vídeo completo para agendar</span></div><div class="bar"><i></i></div></div>' +
      '<section class="agenda" id="agendar" aria-labelledby="fcdv-ag"><h2 id="fcdv-ag">Si sientes que esto resuena contigo, <em>agenda una valoración gratuita</em> conmigo</h2>' +
      '<p class="nt">Gratis y sin compromiso · elige el día y la hora que mejor te vengan</p>' +
      '<div class="slot"></div></section>' +
      '<div class="proof"><span class="av" aria-hidden="true"><img src="' + BASE + '/avatar-1.jpg?v=2" alt=""><img src="' + BASE + '/avatar-2.jpg?v=2" alt=""><img src="' + BASE + '/avatar-3.jpg?v=2" alt=""></span>' +
      '<span class="tx"><span class="st" aria-label="5 estrellas">★★★★★</span><b>+1.000 mujeres</b> ya lo han conseguido</span></div>' +
      "</div>" +
      '<footer class="foot">© ' + new Date().getFullYear() + ' Fit con Damián · <a href="' + BASE + '/privacidad">Privacidad</a> · <a href="' + BASE + '/politica-cookies">Cookies</a> · <a href="' + BASE + '/aviso-legal">Aviso Legal</a></footer>';

    var q = function (s) { return root.querySelector(s); };
    var agenda = q(".agenda"), slot = q(".slot");
    var abierto = visto(), pctMax = 0;
    var LOCK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFCFFD" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

    function pintarProgreso(pct, restante) {
      pctMax = Math.max(pctMax, pct || 0);
      var p = abierto ? 100 : Math.round(pctMax * 100);
      q(".pct").textContent = p + " %";
      q(".pr .bar i").style.width = p + "%";
      if (!abierto && restante != null) q(".rest").textContent = "Te quedan " + mmss(restante) + " para desbloquear el calendario";
    }

    function pintarEstado() {
      if (abierto) {
        q(".rest").textContent = "¡Listo! Ya puedes agendar tu valoración";
        if (!slot.querySelector("iframe")) {
          slot.innerHTML = '<div class="cal"><iframe src="' + CALENDARIO + '" id="ZW1BMfIE9nqeZvmsoNRy_vslrhs" title="Agenda tu valoración gratuita con Damián" scrolling="no"></iframe></div>';
          // El calendario de GoHighLevel necesita su script para ajustar la altura.
          cargarScript("https://links.fitcondamian.com/js/form_embed.js").catch(function () {});
        }
        agenda.classList.add("open");
      } else {
        slot.innerHTML = '<div class="lockbox"><div class="fake" aria-hidden="true"><div class="m"></div><div class="g">' + new Array(22).join("<span></span>") + '</div><div class="h"><span></span><span></span><span></span><span></span><span></span><span></span></div></div>' +
          '<div class="lk"><div class="ic">' + LOCK + '</div><b>Se desbloquea al terminar el vídeo</b><span>Mira el vídeo completo y aquí aparecerá el calendario para elegir tu día y tu hora.</span></div></div>';
      }
      pintarProgreso(abierto ? 1 : pctMax, null);
    }

    function desbloquear(motivo) {
      if (abierto) return;
      abierto = true;
      marcarVisto();
      track("vsl_completado", { motivo: motivo });
      pintarEstado();
      if (motivo === "97" || motivo === "fin") setTimeout(function () { agenda.scrollIntoView({ behavior: "smooth", block: "start" }); }, 600);
    }

    pintarEstado();

    // Si el vídeo no llega a cargar (error de Vimeo, navegador de Instagram…),
    // se abre el calendario para que nadie se quede sin poder reservar.
    function sinVideo(motivo) {
      if (abierto) return;
      desbloquear(motivo);
      q(".rest").textContent = "¿No se ve el vídeo? Ábrelo desde Safari o Chrome";
    }
    var vigia = setTimeout(function () { sinVideo("video_no_carga"); }, 15000);

    cargarScript("https://player.vimeo.com/api/player.js").then(function () {
      if (!window.Vimeo) { sinVideo("sin_api"); return; }
      var pl = new window.Vimeo.Player(q(".vid iframe"));
      var preparado = false;
      pl.ready().then(function () { preparado = true; clearTimeout(vigia); }).catch(function () { sinVideo("error_video"); });
      // Solo cuenta como fallo si el vídeo no llegó a cargar (no por errores de reproducción posteriores).
      pl.on("error", function () { if (!preparado) sinVideo("error_video"); });
      var hitos = {};
      pl.on("play", function () { if (!hitos.play) { hitos.play = 1; track("vsl_play"); } });
      pl.on("timeupdate", function (d) {
        if (!d) return;
        pintarProgreso(d.percent || 0, (d.duration || 0) - (d.seconds || 0));
        [25, 50, 75].forEach(function (h) { if (!hitos[h] && d.percent * 100 >= h) { hitos[h] = 1; track("vsl_progreso", { pct: h }); } });
        if (d.percent >= UMBRAL) desbloquear("97");
      });
      pl.on("ended", function () { desbloquear("fin"); });
      pl.getDuration().then(function (t) { if (!abierto && t && pctMax === 0) q(".rest").textContent = "Dura " + mmss(t) + " · al terminar se desbloquea el calendario"; }).catch(function () {});
    }).catch(function () { sinVideo("sin_api"); });
  }

  function mountAll() {
    estilos();
    document.querySelectorAll('[data-fcd="vsl"]').forEach(function (el) {
      if (el.getAttribute("data-fcd-on")) return;
      el.setAttribute("data-fcd-on", "1");
      montar(el);
    });
  }
  window.FCDVsl = { mountAll: mountAll };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll);
  else mountAll();
})();
