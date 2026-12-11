/* ─────────────────────────────────────────────────────────────────────────
   Fit con Damián · Landing VSL del Método RHS, en dos pasos

   Un solo script para la web (/vsl, /vsl-2) y para GoHighLevel:
     <div data-fcd="vsl" data-variante="a" data-testimonios="1"></div>
     <script src="https://fitcondamian.com/fcd-vsl.js"></script>

   data-variante:    "a" (titular principal) o "b" (titular del test A/B)
   data-testimonios: "1" muestra vídeos y mensajes de clientas, "0" no

   Paso 1: el VSL. Paso 2: botón de WhatsApp (695 417 089) con el mensaje ya
   escrito y la franja horaria que elija para que la llamemos. El paso 2 está
   BLOQUEADO hasta que termina el vídeo (evento «ended» de Vimeo o el 97 %
   visto). Si vuelve a la página, sigue desbloqueado. Si la API de Vimeo no
   carga, se desbloquea para no perder el contacto.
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
  var CASOS = ["wnaKW0mFnHw", "hrVa6H6ankg", "E8AU7yjUHGA"];
  var MENSAJES = [1, 2, 3, 4, 5];

  var U = '<svg viewBox="0 0 120 10" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M2 6 C 30 2, 90 2, 118 6" stroke="#343337" stroke-width="3.5" stroke-linecap="round"/></svg>';
  var VARIANTES = {
    a: {
      h1: 'Consigue el <em>físico que deseas</em> sin tener que <span class="u">cambiar tu vida' + U + '</span>, aunque trabajes a turnos, tengas <span class="u">jornadas interminables' + U + '</span> y apenas encuentres tiempo para ti.',
      sub: "Así volverás a tener energía y recuperar tu esencia, para disfrutar de tus días libres sin sentir que vives en batería baja constantemente.",
      largo: false
    },
    b: {
      h1: 'Cómo volver a sentirte <em>atractiva</em>, ponerte de nuevo esa <span class="u">ropa que tanto te gustaba' + U + '</span> y verte en el espejo <span class="u">como hace 10 años' + U + '</span>, con una metodología adaptada a los cambios hormonales de tu cuerpo',
      sub: "Elimina la flacidez, el cansancio desde que te levantas y los dolores físicos del trabajo.",
      largo: true
    }
  };

  function track(name, data) { try { if (typeof window.va === "function") window.va("event", { name: name, data: data }); } catch (e) {} }
  function visto() { try { return localStorage.getItem(CLAVE) === "1"; } catch (e) { return false; } }
  function marcarVisto() { try { localStorage.setItem(CLAVE, "1"); } catch (e) {} }
  function cargarScript(src) {
    return new Promise(function (ok, ko) {
      var ya = document.querySelector('script[src="' + src + '"]');
      if (ya) { if (window.Vimeo || !/vimeo/.test(src)) ok(); else ya.addEventListener("load", ok); return; }
      var s = document.createElement("script"); s.src = src; s.async = true; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }

  var SERIF = "var(--font-instrument,'Instrument Serif'),Georgia,serif";
  var SANS = "var(--font-inter,Inter),-apple-system,BlinkMacSystemFont,sans-serif";
  var MONT = "var(--font-montserrat,Montserrat),var(--font-inter,Inter),sans-serif";
  var CSS = [
    /* Paleta Método RHS: rosa #FFCFFD · beige #FFF7D2 · negro ceniza #343337 */
    ".fcdv{--rosa:#FFCFFD;--beige:#FFF7D2;--ink:#343337;--card:#FFFCEB;--mu:#5c5b60;--ln:rgba(52,51,55,.12);background:var(--beige);color:var(--ink);font-family:" + SANS + ";line-height:1.5;-webkit-font-smoothing:antialiased;min-height:100vh;padding-bottom:84px}",
    ".fcdv *,.fcdv *::before,.fcdv *::after{box-sizing:border-box}",
    ".fcdv :where(h1,h2,h3,p){margin:0}",
    ".fcdv a{color:inherit}",
    ".fcdv .band{background:var(--ink);color:var(--beige);text-align:center;font-family:" + MONT + ";font-weight:800;font-size:clamp(10px,2.9vw,12.5px);letter-spacing:.6px;text-transform:uppercase;line-height:1.35;padding:11px 14px;text-wrap:balance}",
    ".fcdv .wrap{max-width:720px;margin:0 auto;padding:0 18px}",
    ".fcdv .logo{text-align:center;padding:22px 0 0}",
    ".fcdv .logo p{display:inline-block;text-align:left;font-family:var(--font-sora,Sora),sans-serif;font-size:21px;line-height:1;letter-spacing:-.05em}",
    ".fcdv .logo span{display:block}.fcdv .logo .t{font-weight:300}.fcdv .logo .b{font-weight:800;margin-top:.04em}",
    /* indicador de pasos */
    ".fcdv .steps{display:flex;align-items:center;gap:10px;max-width:420px;margin:22px auto 0;padding:8px;border-radius:99px;background:var(--card);border:1px solid var(--ln);box-shadow:0 10px 30px rgba(52,51,55,.06)}",
    ".fcdv .sp{display:flex;align-items:center;gap:8px;flex:0 0 auto;font-size:13px;font-weight:800;white-space:nowrap;padding:6px 10px 6px 6px;border-radius:99px;transition:all .4s}",
    ".fcdv .sp i{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12px;font-weight:900;background:rgba(52,51,55,.08);color:var(--mu);transition:all .4s}",
    ".fcdv .sp.on{background:var(--rosa)}.fcdv .sp.on i{background:var(--ink);color:var(--rosa)}",
    ".fcdv .sp.ok i{background:var(--ink);color:var(--rosa)}",
    ".fcdv .sp.off{color:#8d8b90}",
    ".fcdv .sline{flex:1;height:4px;border-radius:4px;background:rgba(52,51,55,.1);overflow:hidden}",
    ".fcdv .sline b{display:block;height:100%;width:0;background:var(--ink);border-radius:4px;transition:width .6s ease}",
    /* titular */
    ".fcdv .hd{text-align:center;margin-top:26px;container-type:inline-size}",
    ".fcdv h1{font-family:" + SERIF + ";font-weight:400;font-size:clamp(27px,7.6vw,44px);line-height:1.14;letter-spacing:-.2px;text-wrap:balance;max-width:640px;margin:0 auto}",
    ".fcdv.largo h1{font-size:clamp(20px,5.6vw,32px);line-height:1.25}",
    ".fcdv h1 em{display:inline-block;font-style:italic;background:var(--rosa);padding:0 .26em .05em;border-radius:.3em;line-height:1.1;box-shadow:0 4px 0 var(--ink)}",
    ".fcdv h1 .u{position:relative;white-space:nowrap}",
    ".fcdv h1 .u svg{position:absolute;left:-3%;bottom:-.24em;width:106%;height:.3em}",
    ".fcdv .sub{color:var(--mu);font-size:clamp(14.5px,4vw,17px);line-height:1.55;max-width:480px;margin:16px auto 0;text-wrap:balance}",
    /* tarjetas de paso */
    ".fcdv .card{position:relative;margin-top:26px;border-radius:26px;background:var(--card);border:1px solid var(--ln);padding:16px;box-shadow:0 22px 60px rgba(52,51,55,.10)}",
    ".fcdv .ch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 2px 14px}",
    ".fcdv .tag{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:900;letter-spacing:1.8px;text-transform:uppercase}",
    ".fcdv .tag i{font-style:normal;width:28px;height:28px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:var(--ink);color:var(--rosa);font-size:13px;letter-spacing:0}",
    ".fcdv .pillst{font-size:12px;font-weight:800;padding:5px 10px;border-radius:99px;background:var(--rosa);white-space:nowrap}",
    ".fcdv .pillst.mute{background:rgba(52,51,55,.08);color:var(--mu)}",
    ".fcdv .pillst.done{background:var(--ink);color:var(--rosa)}",
    ".fcdv .vid{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:var(--ink);border:2px solid var(--ink);box-shadow:0 8px 0 var(--rosa)}",
    ".fcdv .vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}",
    ".fcdv .pr{margin:20px 2px 2px}",
    ".fcdv .pr .tt{display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:700;color:var(--mu);margin-bottom:8px}",
    ".fcdv .pr .tt b{color:var(--ink)}",
    ".fcdv .pr .tt>span:first-child{white-space:nowrap}",
    ".fcdv .pr .tt>span.rest{text-align:right}",
    ".fcdv .pr .bar{height:10px;border-radius:99px;background:rgba(52,51,55,.1);overflow:hidden}",
    ".fcdv .pr .bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,var(--ink),#4a494e);box-shadow:inset -6px 0 0 var(--rosa);transition:width .5s ease}",
    ".fcdv .hint{font-size:13.5px;color:var(--mu);text-align:center;margin-top:12px}",
    /* paso 2 bloqueado / desbloqueado */
    ".fcdv .p2 h2{font-family:" + SERIF + ";font-weight:400;font-size:clamp(25px,6.8vw,34px);line-height:1.12;text-align:center;margin:4px 0 4px;text-wrap:balance}",
    ".fcdv .p2 .nt{text-align:center;color:var(--mu);font-size:13.5px;margin-bottom:16px}",
    ".fcdv .lockbox{position:relative;border-radius:18px;overflow:hidden;border:1.5px dashed rgba(52,51,55,.28);background:#fff}",
    ".fcdv .fake{padding:18px;filter:blur(5px);opacity:.65;pointer-events:none;user-select:none}",
    ".fcdv .fake .m{height:14px;width:46%;border-radius:6px;background:rgba(52,51,55,.18);margin:0 auto 16px}",
    ".fcdv .fake .g{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}",
    ".fcdv .fake .g span{aspect-ratio:1;border-radius:50%;background:rgba(52,51,55,.08)}",
    ".fcdv .fake .g span:nth-child(5n+2){background:var(--rosa)}",
    ".fcdv .fake .h{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}",
    ".fcdv .fake .h span{flex:1 0 28%;height:36px;border-radius:10px;border:1.5px solid rgba(52,51,55,.2)}",
    ".fcdv .lk{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;padding:18px;background:linear-gradient(180deg,rgba(255,252,235,.55),rgba(255,252,235,.9))}",
    ".fcdv .lk .ic{width:58px;height:58px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--ink);box-shadow:0 0 0 8px rgba(255,207,253,.7)}",
    ".fcdv .lk b{font-size:16.5px;margin-top:6px}",
    ".fcdv .lk span{font-size:14px;color:var(--mu);max-width:300px}",
    ".fcdv .wa{border-radius:18px;background:#fff;border:1px solid var(--ln);padding:18px 16px 20px}",
    ".fcdv .wa .q{font-weight:800;font-size:15.5px;text-align:center}",
    ".fcdv .wa .hrs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}",
    ".fcdv .wa label{display:block;font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:var(--mu);margin-bottom:6px}",
    ".fcdv .wa select{width:100%;font:inherit;font-size:16px;font-weight:700;color:var(--ink);padding:13px 12px;border-radius:14px;border:1.5px solid var(--ln);background-color:var(--beige);-webkit-appearance:none;appearance:none;background-image:linear-gradient(45deg,transparent 50%,#343337 50%),linear-gradient(135deg,#343337 50%,transparent 50%);background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%;background-size:5px 5px;background-repeat:no-repeat}",
    ".fcdv .wa select:focus{outline:none;border-color:var(--ink)}",
    ".fcdv .wa .pv{margin-top:14px;border-radius:14px 14px 14px 4px;background:#E7F8EE;border:1px solid #c6ecd5;padding:12px 14px;font-size:14.5px;line-height:1.5;color:#1f3b2b}",
    ".fcdv .wa .pv small{display:block;font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#3b8a5c;margin-bottom:4px}",
    ".fcdv .wa .go{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:16px;width:100%;border-radius:99px;padding:18px 16px;font-weight:900;font-size:17px;text-decoration:none;background:var(--ink);color:var(--beige);box-shadow:0 6px 0 var(--rosa),0 16px 34px rgba(52,51,55,.2)}",
    ".fcdv .wa .go svg{flex:0 0 auto}",
    ".fcdv .wa .fine{text-align:center;font-size:12.5px;color:var(--mu);margin-top:12px}",
    ".fcdv .p2.open{border:2px solid var(--ink);box-shadow:0 10px 0 var(--rosa),0 22px 60px rgba(52,51,55,.12);animation:fcdv-pop .7s ease}",
    "@keyframes fcdv-pop{0%{transform:scale(.97)}60%{transform:scale(1.015)}100%{transform:none}}",
    /* testimonios */
    ".fcdv .sec{margin-top:56px}",
    ".fcdv .sh{text-align:center;margin-bottom:18px}",
    ".fcdv .sh .k{font-size:11.5px;font-weight:900;letter-spacing:2px;text-transform:uppercase}",
    ".fcdv .sh h3{font-family:" + SERIF + ";font-weight:400;font-size:clamp(26px,7vw,36px);line-height:1.12;margin-top:6px;text-wrap:balance}",
    ".fcdv .sh .pl{display:inline-block;font-style:italic;background:var(--rosa);padding:0 .24em .04em;border-radius:.3em;box-shadow:0 4px 0 var(--ink)}",
    ".fcdv .sh p{color:var(--mu);font-size:13.5px;margin-top:6px}",
    ".fcdv .casos{display:grid;gap:14px}",
    ".fcdv .caso{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:var(--ink);border:1px solid var(--ln)}",
    ".fcdv .caso iframe{position:absolute;inset:0;width:100%;height:100%;border:0}",
    ".fcdv .msgs{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding:4px 18px 14px;margin:0 -18px;scrollbar-width:none}",
    ".fcdv .msgs::-webkit-scrollbar{display:none}",
    ".fcdv .msg{flex:0 0 auto;width:min(78%,290px);scroll-snap-align:center;border-radius:18px;overflow:hidden;border:1px solid var(--ln);background:#fff;box-shadow:0 12px 30px rgba(52,51,55,.10)}",
    ".fcdv .msg img{width:100%;height:auto;display:block}",
    /* barra fija inferior */
    ".fcdv .dock{position:fixed;left:50%;bottom:14px;transform:translate(-50%,140%);z-index:50;width:calc(100% - 28px);max-width:460px;transition:transform .45s ease}",
    ".fcdv .dock.show{transform:translate(-50%,0)}",
    ".fcdv .dock button{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;border:0;border-radius:99px;padding:16px 18px;font:inherit;font-weight:900;font-size:15.5px;cursor:pointer;background:var(--ink);color:var(--beige);box-shadow:0 6px 0 var(--rosa),0 18px 40px rgba(52,51,55,.3)}",
    ".fcdv .dock button.lock{background:#fff;color:var(--ink);border:1.5px solid var(--ln);box-shadow:0 14px 34px rgba(52,51,55,.18);cursor:default}",
    ".fcdv .dock .mini{flex:0 0 64px;height:6px;border-radius:99px;background:rgba(52,51,55,.12);overflow:hidden}",
    ".fcdv .dock .mini i{display:block;height:100%;width:0;background:var(--ink);transition:width .5s}",
    ".fcdv .foot{margin-top:56px;border-top:1px solid var(--ln);padding:24px 18px;text-align:center;font-size:12px;color:var(--mu)}",
    ".fcdv .foot a{color:var(--mu);text-decoration:none}",
    ".fcdv button:focus-visible,.fcdv a:focus-visible{outline:3px solid var(--ink);outline-offset:3px}",
    "@media (min-width:720px){.fcdv .card{padding:22px}.fcdv .casos{grid-template-columns:1fr 1fr}.fcdv .casos .caso:first-child{grid-column:1/-1}}",
    "@media (prefers-reduced-motion:reduce){.fcdv *{animation:none!important;transition:none!important}}"
  ].join("\n");

  function estilos() {
    if (document.getElementById("fcdv-css")) return;
    var st = document.createElement("style"); st.id = "fcdv-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  var LOCK_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFCFFD" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60); return m >= 1 ? "unos " + (m + (s % 60 >= 30 ? 1 : 0)) + " min" : s + " s"; }

  function montar(root) {
    var v = VARIANTES[root.getAttribute("data-variante")] || VARIANTES.a;
    var conTestimonios = root.getAttribute("data-testimonios") !== "0";
    var abierto = visto();
    root.classList.add("fcdv");
    if (v.largo) root.classList.add("largo");

    root.innerHTML =
      '<div class="band">Para mujeres con trabajos exigentes y horarios irregulares</div>' +
      '<div class="wrap">' +
      '<header class="logo"><p aria-label="Método RHS"><span class="t">método</span><span class="b">RHS.</span></p></header>' +
      '<div class="steps" aria-hidden="true"><span class="sp s1"><i>1</i>Mira el vídeo</span><span class="sline"><b></b></span><span class="sp s2"><i>2</i>WhatsApp</span></div>' +
      '<div class="hd"><h1>' + v.h1 + '</h1><p class="sub">' + v.sub + "</p></div>" +
      '<section class="card p1" aria-labelledby="fcdv-p1">' +
      '<div class="ch"><span class="tag" id="fcdv-p1"><i>1</i>Paso 1 · Mira el vídeo</span><span class="pillst st1">Empieza aquí</span></div>' +
      '<div class="vid"><iframe src="' + VIMEO_SRC + '" title="Vídeo Método RHS" allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>' +
      '<div class="pr" aria-live="polite"><div class="tt"><span><b class="pct">0 %</b> visto</span><span class="rest">El paso 2 se desbloquea al terminar</span></div><div class="bar"><i></i></div></div>' +
      "</section>" +
      '<section class="card p2" id="agendar" aria-labelledby="fcdv-p2">' +
      '<div class="ch"><span class="tag" id="fcdv-p2"><i>2</i>Paso 2 · Escríbeme</span><span class="pillst st2 mute">Bloqueado</span></div>' +
      '<h2>Hablemos por WhatsApp</h2><p class="nt">Dime a qué hora te viene bien y te llamo yo · gratis y sin compromiso</p>' +
      '<div class="slot"></div>' +
      "</section>" +
      (conTestimonios
        ? '<section class="sec"><div class="sh"><p class="k">Resultados reales</p><h3>Mujeres que <span class="pl">ya lo han conseguido</span></h3></div><div class="casos">' +
          CASOS.map(function (id, i) { return '<div class="caso"><iframe src="https://www.youtube-nocookie.com/embed/' + id + '?rel=0" title="Caso de éxito ' + (i + 1) + '" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>'; }).join("") +
          "</div></section>" +
          '<section class="sec"><div class="sh"><p class="k">💬 Mensajes reales</p><h3>Lo que me dicen mis clientas</h3><p>Desliza para ver más →</p></div><div class="msgs">' +
          MENSAJES.map(function (n) { return '<div class="msg"><img src="' + BASE + "/mensaje-" + n + '.jpg" alt="Mensaje de una clienta" loading="lazy"></div>'; }).join("") +
          "</div></section>"
        : "") +
      "</div>" +
      '<footer class="foot">© ' + new Date().getFullYear() + ' Fit con Damián · fitcondamian.com · <a href="' + BASE + '/privacidad">Privacidad</a> · <a href="' + BASE + '/politica-cookies">Cookies</a> · <a href="' + BASE + '/aviso-legal">Aviso Legal</a></footer>' +
      '<div class="dock"><button type="button" class="lock"><span class="dt">🔒 Termina el vídeo para escribirme</span><span class="mini"><i></i></span></button></div>';

    var q = function (s) { return root.querySelector(s); };
    var p2 = q(".p2"), slot = q(".slot"), dock = q(".dock"), dbtn = q(".dock button");
    var pctMax = 0;

    function pintarProgreso(pct, restante) {
      pctMax = Math.max(pctMax, pct);
      var p = Math.round(pctMax * 100);
      q(".pct").textContent = (abierto ? 100 : p) + " %";
      q(".pr .bar i").style.width = (abierto ? 100 : p) + "%";
      q(".sline b").style.width = (abierto ? 100 : p) + "%";
      q(".dock .mini i").style.width = (abierto ? 100 : p) + "%";
      if (!abierto && restante != null) q(".rest").textContent = "Te quedan " + mmss(restante) + " para desbloquear el paso 2";
      if (!abierto && p > 0) { q(".st1").textContent = "Viendo…"; }
    }

    function pintarEstado() {
      q(".s1").className = "sp s1 " + (abierto ? "ok" : "on");
      q(".s2").className = "sp s2 " + (abierto ? "on" : "off");
      q(".st1").className = "pillst st1" + (abierto ? " done" : "");
      if (abierto) q(".st1").textContent = "✓ Visto";
      q(".st2").className = "pillst st2" + (abierto ? "" : " mute");
      q(".st2").textContent = abierto ? "Desbloqueado" : "🔒 Bloqueado";
      if (abierto) {
        q(".rest").textContent = "¡Listo! Ya puedes escribirme por WhatsApp";
        if (!slot.querySelector(".wa")) {
          var opts = function (ph) { return '<option value="">' + ph + "</option>" + HORAS.map(function (h) { return '<option value="' + h + '">' + h + "</option>"; }).join(""); };
          slot.innerHTML = '<div class="wa"><p class="q">¿Cuándo te viene bien que te llame?</p>' +
            '<div class="hrs"><div><label for="fcdv-de">Desde</label><select id="fcdv-de">' + opts("Elige hora") + '</select></div>' +
            '<div><label for="fcdv-a">Hasta</label><select id="fcdv-a">' + opts("Elige hora") + "</select></div></div>" +
            '<p class="pv"><small>Tu mensaje</small><span class="txt"></span></p>' +
            '<a class="go" target="_blank" rel="noopener"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/><path fill="#fff" d="M17.3 14.4c-.3-.1-1.7-.8-1.9-.9-.3-.1-.4-.1-.6.1l-.9 1.1c-.2.2-.3.2-.6.1a7.6 7.6 0 0 1-3.8-3.3c-.3-.5.3-.5.8-1.6.1-.2 0-.3 0-.5l-.9-2.1c-.2-.5-.5-.5-.6-.5h-.5c-.2 0-.5.1-.7.3-.8.8-1.1 1.8-.8 2.9.4 1.4 1.3 2.7 2.4 3.7 1.5 1.4 3.3 2.2 5.3 2.5 1 .1 2-.4 2.4-1.3.1-.3.1-.6 0-.7-.1-.1-.3-.2-.6-.3z"/></svg>Escríbeme por WhatsApp</a>' +
            '<p class="fine">Se abre WhatsApp con el mensaje ya escrito: solo tienes que enviarlo.</p></div>';
          var de = slot.querySelector("#fcdv-de"), a = slot.querySelector("#fcdv-a"), go = slot.querySelector(".go"), txt = slot.querySelector(".txt");
          var act = function () {
            if (de.value && a.value && a.value <= de.value) {
              var i = HORAS.indexOf(de.value); a.value = HORAS[Math.min(i + 2, HORAS.length - 1)];
            }
            var m = mensajeWA(de.value, a.value);
            txt.textContent = m;
            go.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(m);
          };
          de.addEventListener("change", act); a.addEventListener("change", act); act();
          go.addEventListener("click", function () { track("vsl_whatsapp_click", { franja: (de.value || "-") + "-" + (a.value || "-") }); });
        }
        p2.classList.add("open");
        dbtn.className = "";
        dbtn.querySelector(".dt").textContent = "💬 Escríbeme por WhatsApp";
      } else {
        slot.innerHTML = '<div class="lockbox"><div class="fake" aria-hidden="true"><div class="m"></div><div class="g">' + new Array(22).join("<span></span>") + '</div><div class="h"><span></span><span></span><span></span><span></span><span></span><span></span></div></div>' +
          '<div class="lk"><div class="ic">' + LOCK_SVG + '</div><b>Se desbloquea al terminar el vídeo</b><span>Mira el vídeo completo del paso 1 y aquí aparecerá el botón para escribirme por WhatsApp.</span></div></div>';
      }
      pintarProgreso(abierto ? 1 : pctMax, null);
    }

    function desbloquear(motivo) {
      if (abierto) return;
      abierto = true;
      marcarVisto();
      track("vsl_completado", { motivo: motivo });
      pintarEstado();
      setTimeout(function () { p2.scrollIntoView({ behavior: "smooth", block: "start" }); }, 600);
    }

    dbtn.addEventListener("click", function () {
      if (!abierto) return;
      track("vsl_dock_click");
      p2.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // Barra fija: aparece cuando el vídeo ya no se ve y el calendario aún no está en pantalla.
    if ("IntersectionObserver" in window) {
      var vidVisible = true, calVisible = false;
      var actualizar = function () { dock.classList.toggle("show", !vidVisible && !calVisible); };
      new IntersectionObserver(function (es) { vidVisible = es[0].isIntersecting; actualizar(); }, { threshold: 0.15 }).observe(q(".vid"));
      new IntersectionObserver(function (es) { calVisible = es[0].isIntersecting; actualizar(); }, { threshold: 0.05 }).observe(p2);
    }

    pintarEstado();

    // Progreso del vídeo con la API de Vimeo.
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
      pl.getDuration().then(function (t) { if (!abierto && t) q(".rest").textContent = "Dura " + mmss(t) + " · el paso 2 se desbloquea al terminar"; }).catch(function () {});
    }).catch(function () {
      // Sin la API de Vimeo no se puede saber si lo ha visto: se abre para no perder la reserva.
      desbloquear("sin_api");
    });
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
