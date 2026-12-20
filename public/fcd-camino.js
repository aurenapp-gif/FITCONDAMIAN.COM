/* ─────────────────────────────────────────────────────────────────────────
   Fit con Damián · Landing «Antes de tu llamada» con camino de vídeos

   Un solo script para la web y para GoHighLevel:
     <div data-fcd="camino"></div>
     <script src="https://fitcondamian.com/fcd-camino.js"></script>

   Dos vídeos numerados (1: VSL en Vimeo, 2: caso de Gema en YouTube),
   los dos abiertos desde el principio, unidos por un camino iluminado.
   Cada vídeo se desbloquea al terminar el anterior (o al llegar al 85 %),
   y el tramo del camino que los une se ilumina. El avance se guarda en el
   navegador para que, si vuelve, siga donde lo dejó.
   ───────────────────────────────────────────────────────────────────────── */
(function () {
  "use strict";
  if (window.FCDCamino) { window.FCDCamino.mountAll(); return; }

  var VIDEOS = [
    { tipo: "vimeo", id: "1251069815", titulo: "Cómo funciona el Método RTV", desc: "Empieza por aquí: te explico qué vamos a ver en la llamada y cómo trabajo con mis clientas." },
    { tipo: "youtube", id: "wnaKW0mFnHw", titulo: "El caso de Gema", desc: "Cómo pasó de estar cansada, sin sentirse atractiva y con dolores a su mejor versión." }
  ];
  var UMBRAL = 0.85;           // % visto para dar el vídeo por terminado
  var CLAVE = "fcd_camino_v2";

  function track(name, data) { try { if (typeof window.va === "function") window.va("event", { name: name, data: data }); } catch (e) {} }
  function cargarScript(src) {
    return new Promise(function (ok, ko) {
      if (document.querySelector('script[src="' + src + '"]')) { ok(); return; }
      var s = document.createElement("script"); s.src = src; s.async = true; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }

  var SERIF = "var(--font-instrument,'Instrument Serif'),Georgia,serif";
  var SANS = "var(--font-inter,Inter),-apple-system,BlinkMacSystemFont,sans-serif";
  var CSS = [
    /* Paleta Método RTV: rosa #FFCFFD · beige #FFF7D2 · negro ceniza #343337 */
    ".fcdc{--rosa:#FFCFFD;--beige:#FFF7D2;--ink:#343337;--card:#FFFCEB;--mu:#5c5b60;--ln:rgba(52,51,55,.14);color:var(--ink);font-family:" + SANS + ";line-height:1.5;max-width:620px;margin:0 auto;padding:22px 18px 40px;-webkit-font-smoothing:antialiased}",
    ".fcdc *,.fcdc *::before,.fcdc *::after{box-sizing:border-box}",
    ".fcdc :where(h1,h2,h3,p){margin:0}",
    ".fcdc .hd{text-align:center}",
    ".fcdc .must{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;background:var(--rosa);border:1.5px solid var(--ink);font-size:12.5px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase}",
    ".fcdc .must i{width:8px;height:8px;border-radius:50%;background:var(--ink);animation:fcdc-pulse 1.6s infinite}",
    "@keyframes fcdc-pulse{0%{box-shadow:0 0 0 0 rgba(52,51,55,.5)}70%{box-shadow:0 0 0 8px rgba(52,51,55,0)}100%{box-shadow:0 0 0 0 rgba(52,51,55,0)}}",
    ".fcdc h1{font-family:" + SERIF + ";font-weight:400;font-size:clamp(32px,8.8vw,46px);line-height:1.1;margin-top:16px;text-wrap:balance}",
    ".fcdc .pill{display:inline-block;font-style:italic;background:var(--rosa);padding:0 .26em .05em;border-radius:.3em;box-shadow:0 4px 0 var(--ink)}",
    ".fcdc .sub{color:var(--mu);font-size:16px;line-height:1.55;margin:14px auto 0;max-width:430px;text-wrap:balance}",
    /* progreso */
    /* camino */
    ".fcdc .path{margin-top:34px}",
    ".fcdc .st{position:relative;display:grid;grid-template-columns:40px 1fr;gap:14px;padding-bottom:34px}",
    ".fcdc .st:last-child{padding-bottom:0}",
    ".fcdc .rail{position:relative;display:flex;justify-content:center}",
    ".fcdc .node{position:relative;z-index:1;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;background:#ECE5C3;color:#8d8b90;border:2px solid transparent;transition:all .5s}",
    ".fcdc .ln{position:absolute;top:44px;bottom:-30px;left:50%;width:4px;margin-left:-2px;border-radius:4px;background:rgba(52,51,55,.12);overflow:hidden}",
    ".fcdc .st:last-child .ln{display:none}",
    ".fcdc .ln i{display:block;width:100%;height:0;background:var(--ink);border-radius:4px;transition:height 1.4s ease;box-shadow:0 0 12px var(--rosa)}",
    ".fcdc .st.done .ln i{height:100%}",
    ".fcdc .st.open .ln i{height:100%}",
    ".fcdc .st .body .fr{margin-top:0}",
    ".fcdc .st.open .node{background:var(--rosa);color:var(--ink);border-color:var(--ink);box-shadow:0 0 0 6px rgba(255,207,253,.6);animation:fcdc-glow 1.8s ease-in-out infinite}",
    "@keyframes fcdc-glow{50%{box-shadow:0 0 0 11px rgba(255,207,253,.35)}}",
    ".fcdc .st.done .node{background:var(--ink);color:var(--rosa);border-color:var(--ink);animation:none;box-shadow:0 0 0 4px var(--rosa)}",
    ".fcdc .body{min-width:0;transition:opacity .5s}",
    ".fcdc .st.lock .body{opacity:.55}",
    ".fcdc .eb{display:inline-block;font-size:11.5px;font-weight:900;letter-spacing:2px;text-transform:uppercase;padding:3px 8px;border-radius:6px;background:rgba(52,51,55,.08);margin-top:8px}",
    ".fcdc .st.open .eb{background:var(--rosa)}",
    ".fcdc .st.done .eb{background:var(--ink);color:var(--beige)}",
    ".fcdc h2{font-family:" + SERIF + ";font-weight:400;font-size:clamp(23px,6.2vw,28px);line-height:1.15;margin-top:8px;text-wrap:balance}",
    ".fcdc .desc{color:var(--mu);font-size:14.5px;line-height:1.5;margin-top:4px}",
    ".fcdc .fr{position:relative;aspect-ratio:16/9;margin-top:12px;border-radius:14px;overflow:hidden;background:var(--ink);border:2px solid var(--ink);box-shadow:0 6px 0 var(--rosa)}",
    ".fcdc .st.lock .fr{box-shadow:none;border-color:rgba(52,51,55,.3)}",
    ".fcdc .fr iframe,.fcdc .fr .yt{position:absolute;inset:0;width:100%;height:100%;border:0}",
    ".fcdc .lk{position:absolute;inset:0;z-index:2;display:none;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;padding:14px;background:rgba(52,51,55,.82);color:var(--beige);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}",
    ".fcdc .st.lock .lk{display:flex}",
    ".fcdc .lk b{font-size:15px}",
    ".fcdc .lk span{font-size:13px;opacity:.85}",
    ".fcdc .lk button{margin-top:4px;background:none;border:0;color:var(--rosa);font:inherit;font-size:13px;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:6px}",
    /* final */
    ".fcdc button:focus-visible{outline:3px solid var(--rosa);outline-offset:3px}",
    "@media (prefers-reduced-motion:reduce){.fcdc *{animation:none!important;transition:none!important}}"
  ].join("\n");

  function estilos() {
    if (document.getElementById("fcdc-css")) return;
    var st = document.createElement("style"); st.id = "fcdc-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  function montar(root) {
    var n = VIDEOS.length;
    root.classList.add("fcdc");
    root.innerHTML =
      '<header class="hd"><span class="must"><i aria-hidden="true"></i>Importante ver</span>' +
      '<h1>Mira estos vídeos <span class="pill">antes de la llamada</span></h1></header>' +
      '<div class="path">' + VIDEOS.map(function (v, i) {
        var fr = v.tipo === "vimeo"
          ? '<iframe src="https://player.vimeo.com/video/' + v.id + '?autopause=0&title=0&byline=0&portrait=0&badge=0&color=FFCFFD" allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share" referrerpolicy="strict-origin-when-cross-origin" title="Vídeo ' + (i + 1) + '"></iframe>'
          : '<div class="yt" id="fcdc-yt-' + i + '"></div>';
        return '<section class="st open" data-i="' + i + '" aria-label="Vídeo ' + (i + 1) + '">' +
          '<div class="rail"><span class="node" aria-hidden="true">' + (i + 1) + '</span><span class="ln" aria-hidden="true"><i></i></span></div>' +
          '<div class="body"><div class="fr">' + fr + "</div></div></section>";
      }).join("") + "</div>";

    var steps = root.querySelectorAll(".st");
    var vistos = {};
    // Solo medición: los dos vídeos están siempre abiertos.
    function completar(i) {
      if (vistos[i]) return;
      vistos[i] = 1;
      track("camino_video_visto", { video: i + 1, de: n });
    }

    // Vimeo: progreso con su API.
    VIDEOS.forEach(function (v, i) {
      if (v.tipo !== "vimeo") return;
      cargarScript("https://player.vimeo.com/api/player.js").then(function () {
        var p = new window.Vimeo.Player(steps[i].querySelector("iframe"));
        p.on("timeupdate", function (d) { if (d && d.percent >= UMBRAL) completar(i); });
        p.on("ended", function () { completar(i); });
      }).catch(function () {});
    });

    // YouTube: progreso con su API (dominio sin cookies).
    var yts = [];
    VIDEOS.forEach(function (v, i) { if (v.tipo === "youtube") yts.push(i); });
    if (yts.length) {
      var crear = function () {
        yts.forEach(function (i) {
          var timer = null;
          var pl = new window.YT.Player("fcdc-yt-" + i, {
            host: "https://www.youtube-nocookie.com",
            videoId: VIDEOS[i].id,
            playerVars: { rel: 0, playsinline: 1, modestbranding: 1 },
            events: {
              onStateChange: function (ev) {
                if (ev.data === 0) { completar(i); clearInterval(timer); timer = null; }
                else if (ev.data === 1 && !timer) timer = setInterval(function () {
                  try { var d = pl.getDuration(), t = pl.getCurrentTime(); if (d > 0 && t / d >= UMBRAL) { completar(i); clearInterval(timer); timer = null; } } catch (e) {}
                }, 1000);
                else if (ev.data !== 1 && timer) { clearInterval(timer); timer = null; }
              }
            }
          });
        });
      };
      if (window.YT && window.YT.Player) crear();
      else {
        var prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = function () { if (typeof prev === "function") prev(); crear(); };
        cargarScript("https://www.youtube.com/iframe_api").catch(function () {
          // Sin la API, se ve el vídeo igualmente (sin seguimiento).
          yts.forEach(function (i) { var el = document.getElementById("fcdc-yt-" + i); if (el) el.outerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + VIDEOS[i].id + '?rel=0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen title="' + VIDEOS[i].titulo + '"></iframe>'; });
        });
      }
    }
  }

  function mountAll() {
    estilos();
    document.querySelectorAll('[data-fcd="camino"]').forEach(function (el) {
      if (el.getAttribute("data-fcd-on")) return;
      el.setAttribute("data-fcd-on", "1");
      montar(el);
    });
  }
  window.FCDCamino = { mountAll: mountAll };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll);
  else mountAll();
})();
