/* ─────────────────────────────────────────────────────────────────────────
   Fit con Damián · Landing VSL del Método RHS (estilo oscuro premium)

   Un solo script para la web (/vsl, /vsl-2) y para GoHighLevel:
     <div data-fcd="vsl" data-variante="a"></div>
     <script src="https://fitcondamian.com/fcd-vsl.js"></script>

   data-variante: "a" (titular principal) o "b" (titular del test A/B)

   Arriba la píldora de filtro, el titular y el VSL. Debajo, solo WhatsApp
   (695 417 089) con el mensaje ya escrito y la franja horaria que elija.
   El bloque de WhatsApp está BLOQUEADO hasta que termina el vídeo (evento
   «ended» de Vimeo o el 97 % visto). Si vuelve a la página, sigue abierto.
   Si la API de Vimeo no carga, se abre para no perder el contacto.
   ───────────────────────────────────────────────────────────────────────── */
(function () {
  "use strict";
  if (window.FCDVsl) { window.FCDVsl.mountAll(); return; }

  var SCRIPT = document.currentScript;
  var BASE = "https://fitcondamian.com";
  try { if (SCRIPT && SCRIPT.src) BASE = new URL(SCRIPT.src, location.href).origin; } catch (e) {}

  var VIMEO_ID = "1251069815";
  var VIMEO_SRC = "https://player.vimeo.com/video/" + VIMEO_ID + "?title=0&byline=0&portrait=0&badge=0&color=FFCFFD&quality=1080p";
  var WHATSAPP = "34695417089";
  var HORAS = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"];
  function mensajeWA(desde, hasta) {
    var franja = desde && hasta ? "de " + desde + " a " + hasta : desde ? "a partir de las " + desde : hasta ? "antes de las " + hasta : "de ___ a ___";
    return "Damián, quiero mejorar mi situación y quiero que hablemos, ¿me puedes llamar " + franja + "? Muchas gracias 🩷";
  }
  var UMBRAL = 0.97;
  var CLAVE = "fcd_vsl_visto_" + VIMEO_ID;

  var VARIANTES = {
    a: {
      h1: 'Consigue el <em>físico que deseas</em> sin tener que cambiar tu vida, aunque trabajes a turnos, tengas jornadas interminables y apenas encuentres tiempo para ti.',
      sub: "Así volverás a tener energía y recuperar tu esencia, para disfrutar de tus días libres sin sentir que vives en batería baja constantemente."
    },
    b: {
      h1: 'Cómo volver a sentirte <em>atractiva</em>, ponerte de nuevo esa ropa que tanto te gustaba y verte en el espejo como hace 10 años, con una metodología adaptada a los cambios hormonales de tu cuerpo',
      sub: "Elimina la flacidez, el cansancio desde que te levantas y los dolores físicos del trabajo."
    }
  };

  function track(name, data) { try { if (typeof window.va === "function") window.va("event", { name: name, data: data }); } catch (e) {} }
  function visto() { try { return localStorage.getItem(CLAVE) === "1"; } catch (e) { return false; } }
  function marcarVisto() { try { localStorage.setItem(CLAVE, "1"); } catch (e) {} }
  function cargarScript(src) {
    return new Promise(function (ok, ko) {
      var ya = document.querySelector('script[src="' + src + '"]');
      if (ya) { if (window.Vimeo) ok(); else { ya.addEventListener("load", ok); ya.addEventListener("error", ko); } return; }
      var s = document.createElement("script"); s.src = src; s.async = true; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }
  function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60); return m >= 1 ? "unos " + (m + (s % 60 >= 30 ? 1 : 0)) + " min" : s + " s"; }

  var SANS = "var(--font-inter,Inter),-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif";
  var CSS = [
    /* Paleta Método RHS: negro ceniza #343337 (fondo) · beige #FFF7D2 (texto) · rosa #FFCFFD (acentos) */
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
    ".fcdv .sub{color:var(--mu);font-size:clamp(14.5px,3.9vw,16.5px);line-height:1.6;max-width:520px;margin:16px auto 0;text-wrap:balance}",
    /* vídeo */
    ".fcdv .vid{position:relative;margin:28px auto 0;max-width:720px;aspect-ratio:16/9;border-radius:20px;overflow:hidden;background:#111;border:1px solid rgba(255,247,210,.18);box-shadow:0 0 0 6px rgba(255,247,210,.04),0 30px 80px rgba(0,0,0,.55),0 0 90px rgba(255,207,253,.14)}",
    ".fcdv .vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}",
    ".fcdv .pr{max-width:720px;margin:14px auto 0;text-align:left}",
    ".fcdv .pr .tt{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;font-weight:600;color:var(--mu);margin-bottom:8px}",
    ".fcdv .pr .tt b{color:var(--beige)}",
    ".fcdv .pr .tt>span:first-child{white-space:nowrap}",
    ".fcdv .pr .tt .rest{text-align:right}",
    ".fcdv .pr .bar{height:6px;border-radius:99px;background:rgba(255,247,210,.1);overflow:hidden}",
    ".fcdv .pr .bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,var(--beige),var(--rosa));box-shadow:0 0 14px rgba(255,207,253,.6);transition:width .5s ease}",
    /* WhatsApp */
    ".fcdv .wa{max-width:520px;margin:26px auto 0;border-radius:22px;padding:20px 18px;background:linear-gradient(180deg,rgba(255,247,210,.07),rgba(255,247,210,.03));border:1px solid rgba(255,247,210,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 20px 50px rgba(0,0,0,.3);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);scroll-margin-top:16px}",
    ".fcdv .wa h2{font-size:17px;font-weight:700;letter-spacing:-.01em}",
    ".fcdv .wa .nt{font-size:13.5px;color:var(--mu);margin-top:4px}",
    ".fcdv .lock{display:flex;align-items:center;gap:12px;text-align:left;margin-top:16px;padding:14px;border-radius:16px;background:rgba(0,0,0,.2);border:1px dashed rgba(255,247,210,.2)}",
    ".fcdv .lock .ic{flex:0 0 40px;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,207,253,.14);border:1px solid rgba(255,207,253,.4)}",
    ".fcdv .lock p{font-size:13.5px;color:var(--mu);line-height:1.45}",
    ".fcdv .lock p b{display:block;color:var(--beige);font-size:14.5px}",
    ".fcdv .hrs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;text-align:left}",
    ".fcdv .hrs label{display:block;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:var(--mu);margin-bottom:6px}",
    ".fcdv .hrs select{width:100%;font:inherit;font-size:16px;font-weight:600;color:var(--beige);padding:12px 12px;border-radius:12px;border:1px solid rgba(255,247,210,.2);background-color:rgba(0,0,0,.25);-webkit-appearance:none;appearance:none;background-image:linear-gradient(45deg,transparent 50%,#FFF7D2 50%),linear-gradient(135deg,#FFF7D2 50%,transparent 50%);background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%;background-size:5px 5px;background-repeat:no-repeat}",
    ".fcdv .hrs select option{color:#343337}",
    ".fcdv .hrs select:focus{outline:none;border-color:var(--rosa)}",
    ".fcdv .pv{margin-top:14px;text-align:left;border-radius:14px 14px 14px 4px;background:rgba(37,211,102,.1);border:1px solid rgba(37,211,102,.28);padding:11px 13px;font-size:14px;line-height:1.5;color:var(--beige)}",
    ".fcdv .pv small{display:block;font-size:10.5px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#7fe0a6;margin-bottom:3px}",
    ".fcdv .go{display:inline-flex;align-items:center;justify-content:center;gap:10px;margin-top:16px;width:100%;border-radius:99px;padding:15px 18px;font-weight:700;font-size:16px;text-decoration:none;color:var(--ink);background:linear-gradient(180deg,#FFFFFF,var(--rosa));border:1px solid rgba(255,255,255,.6);box-shadow:0 0 0 4px rgba(255,207,253,.12),0 14px 34px rgba(255,207,253,.25);transition:transform .15s}",
    ".fcdv .go:active{transform:scale(.98)}",
    ".fcdv .wa .fine{font-size:12px;color:var(--mu);margin-top:10px}",
    ".fcdv .wa.open{animation:fcdv-pop .7s ease;border-color:rgba(255,207,253,.45)}",
    "@keyframes fcdv-pop{0%{transform:scale(.97);opacity:.6}60%{transform:scale(1.01)}100%{transform:none;opacity:1}}",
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
    ".fcdv a:focus-visible,.fcdv select:focus-visible{outline:2px solid var(--rosa);outline-offset:3px}",
    "@media (min-width:720px){.fcdv .wrap{padding-top:34px}.fcdv .chip{font-size:13px}}",
    "@media (prefers-reduced-motion:reduce){.fcdv *{animation:none!important;transition:none!important}}"
  ].join("\n");

  function estilos() {
    if (document.getElementById("fcdv-css")) return;
    var st = document.createElement("style"); st.id = "fcdv-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  var LOCK_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFCFFD" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var WA_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/><path fill="#fff" d="M17.3 14.4c-.3-.1-1.7-.8-1.9-.9-.3-.1-.4-.1-.6.1l-.9 1.1c-.2.2-.3.2-.6.1a7.6 7.6 0 0 1-3.8-3.3c-.3-.5.3-.5.8-1.6.1-.2 0-.3 0-.5l-.9-2.1c-.2-.5-.5-.5-.6-.5h-.5c-.2 0-.5.1-.7.3-.8.8-1.1 1.8-.8 2.9.4 1.4 1.3 2.7 2.4 3.7 1.5 1.4 3.3 2.2 5.3 2.5 1 .1 2-.4 2.4-1.3.1-.3.1-.6 0-.7-.1-.1-.3-.2-.6-.3z"/></svg>';

  function montar(root) {
    var v = VARIANTES[root.getAttribute("data-variante")] || VARIANTES.a;
    var abierto = visto();
    root.classList.add("fcdv");
    if (root.getAttribute("data-variante") === "b") root.classList.add("largo");

    root.innerHTML =
      '<div class="wrap">' +
      '<p class="logo" aria-label="Método RHS"><span class="t">método</span><span class="b">RHS<i>.</i></span></p><br>' +
      '<p class="chip">Para mujeres con trabajos exigentes y horarios irregulares <b aria-hidden="true">→</b></p>' +
      "<h1>" + v.h1 + "</h1>" +
      '<p class="sub">' + v.sub + "</p>" +
      '<div class="vid"><iframe src="' + VIMEO_SRC + '" title="Vídeo Método RHS" allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>' +
      '<div class="pr" aria-live="polite"><div class="tt"><span><b class="pct">0 %</b> visto</span><span class="rest">Mira el vídeo completo para hablar conmigo</span></div><div class="bar"><i></i></div></div>' +
      '<section class="wa" id="whatsapp" aria-labelledby="fcdv-wa"><h2 id="fcdv-wa">Hablemos por WhatsApp</h2><p class="nt">Dime a qué hora te viene bien y te llamo yo · gratis y sin compromiso</p><div class="slot"></div></section>' +
      '<div class="proof"><span class="av" aria-hidden="true"><img src="' + BASE + '/avatar-1.jpg?v=2" alt=""><img src="' + BASE + '/avatar-2.jpg?v=2" alt=""><img src="' + BASE + '/avatar-3.jpg?v=2" alt=""></span>' +
      '<span class="tx"><span class="st" aria-label="5 estrellas">★★★★★</span><b>+1.000 mujeres</b> ya lo han conseguido</span></div>' +
      "</div>" +
      '<footer class="foot">© ' + new Date().getFullYear() + ' Fit con Damián · <a href="' + BASE + '/privacidad">Privacidad</a> · <a href="' + BASE + '/politica-cookies">Cookies</a> · <a href="' + BASE + '/aviso-legal">Aviso Legal</a></footer>';

    var q = function (s) { return root.querySelector(s); };
    var wa = q(".wa"), slot = q(".slot");
    var pctMax = 0;

    function pintarProgreso(pct, restante) {
      pctMax = Math.max(pctMax, pct || 0);
      var p = abierto ? 100 : Math.round(pctMax * 100);
      q(".pct").textContent = p + " %";
      q(".pr .bar i").style.width = p + "%";
      if (!abierto && restante != null) q(".rest").textContent = "Te quedan " + mmss(restante) + " para desbloquear WhatsApp";
    }

    function pintarEstado() {
      if (abierto) {
        q(".rest").textContent = "¡Listo! Ya puedes escribirme";
        if (!slot.querySelector(".go")) {
          var opts = '<option value="">Elige hora</option>' + HORAS.map(function (h) { return '<option value="' + h + '">' + h + "</option>"; }).join("");
          slot.innerHTML =
            '<div class="hrs"><div><label for="fcdv-de">Desde</label><select id="fcdv-de">' + opts + '</select></div>' +
            '<div><label for="fcdv-a">Hasta</label><select id="fcdv-a">' + opts + "</select></div></div>" +
            '<p class="pv"><small>Tu mensaje</small><span class="txt"></span></p>' +
            '<a class="go" target="_blank" rel="noopener">' + WA_SVG + "Escríbeme por WhatsApp</a>" +
            '<p class="fine">Se abre WhatsApp con el mensaje ya escrito: solo tienes que enviarlo.</p>';
          var de = slot.querySelector("#fcdv-de"), a = slot.querySelector("#fcdv-a"), go = slot.querySelector(".go"), txt = slot.querySelector(".txt");
          var act = function () {
            if (de.value && a.value && a.value <= de.value) { var i = HORAS.indexOf(de.value); a.value = HORAS[Math.min(i + 2, HORAS.length - 1)]; }
            var m = mensajeWA(de.value, a.value);
            txt.textContent = m;
            go.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(m);
          };
          de.addEventListener("change", act); a.addEventListener("change", act); act();
          go.addEventListener("click", function () { track("vsl_whatsapp_click", { franja: (de.value || "-") + "-" + (a.value || "-") }); });
        }
        wa.classList.add("open");
      } else {
        slot.innerHTML = '<div class="lock"><span class="ic">' + LOCK_SVG + '</span><p><b>Se desbloquea al terminar el vídeo</b>Mira el vídeo completo y aquí aparecerá el botón para escribirme.</p></div>';
      }
      pintarProgreso(abierto ? 1 : pctMax, null);
    }

    function desbloquear(motivo) {
      if (abierto) return;
      abierto = true;
      marcarVisto();
      track("vsl_completado", { motivo: motivo });
      pintarEstado();
      setTimeout(function () { wa.scrollIntoView({ behavior: "smooth", block: "center" }); }, 600);
    }

    pintarEstado();

    cargarScript("https://player.vimeo.com/api/player.js").then(function () {
      var pl = new window.Vimeo.Player(q(".vid iframe"));
      var hitos = {};
      pl.on("timeupdate", function (d) {
        if (!d) return;
        pintarProgreso(d.percent || 0, (d.duration || 0) - (d.seconds || 0));
        [25, 50, 75].forEach(function (h) { if (!hitos[h] && d.percent * 100 >= h) { hitos[h] = 1; track("vsl_progreso", { pct: h }); } });
        if (d.percent >= UMBRAL) desbloquear("97");
      });
      pl.on("play", function () { if (!hitos.play) { hitos.play = 1; track("vsl_play"); } });
      pl.on("ended", function () { desbloquear("fin"); });
      pl.getDuration().then(function (t) { if (!abierto && t && pctMax === 0) q(".rest").textContent = "Dura " + mmss(t) + " · al terminar se desbloquea WhatsApp"; }).catch(function () {});
    }).catch(function () { desbloquear("sin_api"); });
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
