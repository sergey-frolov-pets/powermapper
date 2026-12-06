import type { PresentationTrack } from "@/core/present/types";
import { PRESENTATION_DEFAULT_TRANSITION_MS } from "@/core/present/constants";

export interface PresentationHtmlSource {
  title: string;
  svg: string;
  track: PresentationTrack;
  imageWidth: number;
  imageHeight: number;
  theme: { background: string; text: string; accent: string; surface: string };
}

const UNSAFE_FILE_CHARS = /[\\/:*?"<>|]/g;

export function presentationHtmlFileName(trackName: string): string {
  const cleaned = trackName.replace(UNSAFE_FILE_CHARS, " ").replace(/\s+/g, " ").trim();
  const base = cleaned || "presentation";
  return base.toLowerCase().endsWith(".html") ? base : `${base}.html`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Автономный HTML: SVG + JSON сцен + плеер (play/seek/fullscreen) и правки заметок.
 * Заметки правятся contenteditable и пишутся обратно в `#pm-track` при blur.
 */
export function renderPresentationHtml(source: PresentationHtmlSource): string {
  const trackJson = JSON.stringify(source.track).replace(/</g, "\\u003c");
  const title = escapeHtml(source.title || source.track.name || "Презентация");
  const bg = escapeHtml(source.theme.background);
  const text = escapeHtml(source.theme.text);
  const accent = escapeHtml(source.theme.accent);
  const surface = escapeHtml(source.theme.surface);
  const defaultTransition = PRESENTATION_DEFAULT_TRANSITION_MS;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${title}</title>
<style>
  :root { color-scheme: light dark; --bg:${bg}; --text:${text}; --accent:${accent}; --surface:${surface}; }
  * { box-sizing: border-box; }
  html, body { margin:0; height:100%; background:var(--bg); color:var(--text); font: 15px/1.4 system-ui, sans-serif; }
  #stage { position:relative; width:100%; height:calc(100% - 64px); overflow:hidden; background:var(--surface); }
  #viewport { position:absolute; inset:0; transform-origin: 0 0; }
  #viewport svg { display:block; width:${Math.max(1, source.imageWidth)}px; height:${Math.max(1, source.imageHeight)}px; }
  #note { position:absolute; left:50%; bottom:80px; transform:translateX(-50%); max-width:min(92%, 36rem);
    margin:0; padding:.55rem .9rem; border-radius:10px; background:color-mix(in srgb, var(--surface) 92%, transparent);
    border:1px solid color-mix(in srgb, var(--text) 18%, transparent); white-space:pre-line; text-align:center; min-width:8rem; }
  #note:empty { display:none; }
  #bar { position:fixed; left:50%; bottom:14px; transform:translateX(-50%); display:flex; gap:8px; align-items:center;
    padding:8px 12px; border-radius:10px; background:var(--surface); border:1px solid color-mix(in srgb, var(--text) 18%, transparent); }
  button { font:inherit; border:1px solid color-mix(in srgb, var(--text) 22%, transparent); background:transparent; color:inherit; border-radius:8px; padding:.35rem .7rem; cursor:pointer; }
  button.primary { background:var(--accent); border-color:transparent; color:#fff; }
  #pos { min-width:4.5rem; text-align:center; opacity:.75; font-size:.9rem; }
</style>
</head>
<body>
  <div id="stage">
    <div id="viewport">${source.svg}</div>
    <p id="note" contenteditable="true" spellcheck="false"></p>
  </div>
  <div id="bar" role="toolbar" aria-label="Презентация">
    <button type="button" id="prev" aria-label="Назад">←</button>
    <button type="button" id="play" class="primary">Play</button>
    <button type="button" id="next" aria-label="Вперёд">→</button>
    <span id="pos">0 / 0</span>
    <button type="button" id="full">На весь экран</button>
  </div>
  <script type="application/json" id="pm-track">${trackJson}</script>
  <script>
  (() => {
    const track = JSON.parse(document.getElementById("pm-track").textContent || "{}");
    const stage = document.getElementById("stage");
    const viewport = document.getElementById("viewport");
    const noteEl = document.getElementById("note");
    const playBtn = document.getElementById("play");
    const posEl = document.getElementById("pos");
    const imgW = ${Math.max(1, source.imageWidth)};
    const imgH = ${Math.max(1, source.imageHeight)};
    const defaultTransition = ${defaultTransition};
    let index = 0, playing = false, phase = "dwell", travelOrigin = 0, reverse = false;
    let phaseStarted = 0, raf = 0, travelAmount = 0;

    function ease(t){ return t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t+2,2)/2; }
    function lerp(a,b,t){ return a + (b-a)*t; }
    function sample(from,to,tr,t){
      if (!tr || tr.path === "line" || !tr.controls?.length) {
        return { x: lerp(from.x,to.x,t), y: lerp(from.y,to.y,t) };
      }
      if (tr.path === "quadratic" && tr.controls[0]) {
        const c = tr.controls[0]; const u = 1-t;
        return { x: u*u*from.x + 2*u*t*c.x + t*t*to.x, y: u*u*from.y + 2*u*t*c.y + t*t*to.y };
      }
      if (tr.path === "cubic" && tr.controls.length >= 2) {
        const c1 = tr.controls[0], c2 = tr.controls[1], u = 1-t;
        return {
          x: u*u*u*from.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*to.x,
          y: u*u*u*from.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*to.y
        };
      }
      return { x: lerp(from.x,to.x,t), y: lerp(from.y,to.y,t) };
    }
    function setFrame(frame){
      const vw = stage.clientWidth, vh = stage.clientHeight;
      const s = frame.scale || 1;
      const tx = vw/2 - frame.anchorX * imgW * s;
      const ty = vh/2 - frame.anchorY * imgH * s;
      viewport.style.transform = "translate("+tx+"px,"+ty+"px) scale("+s+")";
    }
    function noteOf(vp){
      if (!vp) return "";
      return (track.overlays||[]).filter(o => o.owner?.kind==="viewpoint" && o.owner.id===vp.id && o.shape==="text" && o.text)
        .map(o => o.text).join("\\n");
    }
    function show(i){
      const vp = track.viewpoints?.[i];
      if (!vp) return;
      index = i;
      setFrame({ anchorX: vp.anchor.x, anchorY: vp.anchor.y, scale: vp.scale });
      noteEl.textContent = noteOf(vp);
      posEl.textContent = (i+1) + " / " + (track.viewpoints?.length||0);
      playBtn.textContent = playing ? "Пауза" : "Play";
    }
    function persistNote(){
      const vp = track.viewpoints?.[index];
      if (!vp) return;
      let ov = (track.overlays||[]).find(o => o.owner?.kind==="viewpoint" && o.owner.id===vp.id && o.shape==="text");
      if (!ov) {
        ov = { id: "ov-"+Date.now(), owner:{kind:"viewpoint",id:vp.id}, shape:"text", x:0.36,y:0.06,width:0.28,height:0.1,
          text:"", backing:"bubble", bubbleShape:"rectangle", cornerRadius:0.35, tailX:0.08, tailY:1.15,
          arrowKind:"straight", arrowForm:"line", arrowDirection:"down", rotation:0, mark:"warning", arrowHead:"end",
          stroke:"", fill:"", textColor:"", font:"sans", line:"solid" };
        track.overlays = (track.overlays||[]).concat([ov]);
      }
      ov.text = noteEl.innerText.replace(/\\r/g,"");
      document.getElementById("pm-track").textContent = JSON.stringify(track);
    }
    function tick(now){
      const vps = track.viewpoints||[];
      if (!vps.length){ playing=false; return; }
      if (phase === "dwell" || vps.length < 2) {
        show(index);
        const dwell = vps[index]?.dwellMs || 0;
        if (playing && now - phaseStarted >= dwell) {
          if (!document.getElementById("repeat") && index >= vps.length - 1) { playing=false; playBtn.textContent="Play"; return; }
          phase = "travel"; reverse=false; travelOrigin=index; phaseStarted=now; travelAmount=0;
        }
      } else {
        const from = vps[travelOrigin];
        const dest = (travelOrigin + 1) % vps.length;
        const to = vps[dest];
        const tr = (track.transitions||[])[travelOrigin];
        const duration = tr?.durationMs || defaultTransition;
        const raw = Math.min(1, (now - phaseStarted) / Math.max(duration,1));
        const directed = reverse ? 1 - raw : raw;
        travelAmount = directed;
        const e = ease(directed);
        const p = sample(from.anchor, to.anchor, tr, e);
        setFrame({ anchorX:p.x, anchorY:p.y, scale: lerp(from.scale, to.scale, e) });
        if (raw >= 1) {
          index = reverse ? travelOrigin : dest;
          phase = "dwell"; reverse=false; phaseStarted=now; show(index);
          if (!playing) return;
        }
      }
      if (playing) raf = requestAnimationFrame(tick);
    }
    function ensure(){ cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    playBtn.onclick = () => {
      if (!track.viewpoints?.length) return;
      playing = !playing;
      playBtn.textContent = playing ? "Пауза" : "Play";
      if (playing) { phaseStarted = performance.now(); ensure(); }
      else cancelAnimationFrame(raf);
    };
    document.getElementById("next").onclick = () => {
      if ((track.viewpoints||[]).length < 2) return;
      reverse=false; travelOrigin=index; phase="travel"; travelAmount=0; phaseStarted=performance.now(); ensure();
    };
    document.getElementById("prev").onclick = () => {
      if ((track.viewpoints||[]).length < 2) return;
      reverse=true; travelOrigin=(index-1+track.viewpoints.length)%track.viewpoints.length; phase="travel"; travelAmount=1; phaseStarted=performance.now(); ensure();
    };
    document.getElementById("full").onclick = () => {
      if (!document.fullscreenElement) stage.requestFullscreen?.();
      else document.exitFullscreen?.();
    };
    noteEl.addEventListener("blur", persistNote);
    window.addEventListener("keydown", (e) => {
      if (e.key === " ") { e.preventDefault(); playBtn.click(); }
      if (e.key === "ArrowRight") document.getElementById("next").click();
      if (e.key === "ArrowLeft") document.getElementById("prev").click();
      if (e.key === "f" || e.key === "F") document.getElementById("full").click();
    });
    window.addEventListener("resize", () => show(index));
    show(0);
  })();
  </script>
</body>
</html>`;
}
