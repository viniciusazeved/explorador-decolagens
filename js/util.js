// Peças pequenas usadas em toda a interface.
export const NOMES = ["norte", "nordeste", "leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste"];
export const SIGLAS = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
export const NOME_USO = { aberto: "pasto ou campo", mata: "mata", urbano: "cidade", agua: "água", mineracao: "mineração", areia: "areia" };
export const setorDe = (az) => Math.round((((az % 360) + 360) % 360) / 45) % 8;
export const num = (v, casas = 0) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const metros = (v) => `${num(v)}\u00a0m`;
export const distancia = (m) => (m < 995 ? `${num(Math.round(m / 10) * 10)}\u00a0m` : `${num(m / 1000, 1)}\u00a0km`);
export const graus = (pct) => Math.round(Math.atan(pct / 100) * 180 / Math.PI);

/** Cria um elemento. Texto entra sempre como texto, nunca como HTML. */
export function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null) continue;
    if (k.startsWith("aria-")) { el.setAttribute(k, String(v)); continue; }
    if (v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && k !== "list" && k !== "form") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...limpa(filhos));
  return el;
}
const limpa = (filhos) => filhos.flat(4).filter((f) => f !== null && f !== undefined && f !== false);
/** Troca o conteúdo de um elemento, ignorando o que vier vazio. */
export const poe = (alvo, ...filhos) => alvo.replaceChildren(...limpa(filhos));

const SVG = "http://www.w3.org/2000/svg";
export function svg(tag, attrs = {}, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) k.startsWith("on") ? el.addEventListener(k.slice(2), v) : el.setAttribute(k, v);
  el.append(...limpa(filhos));
  return el;
}

/** Fatia de círculo voltada para o azimute dado. */
export function fatia(cx, cy, r, az, meia = 32, r0 = 0) {
  const p = (a, q) => [cx + q * Math.sin(a * Math.PI / 180), cy - q * Math.cos(a * Math.PI / 180)].map((v) => v.toFixed(2)).join(" ");
  return r0 ? `M${p(az - meia, r0)} L${p(az - meia, r)} A${r} ${r} 0 0 1 ${p(az + meia, r)} L${p(az + meia, r0)} A${r0} ${r0} 0 0 0 ${p(az - meia, r0)}Z` : `M${cx} ${cy} L${p(az - meia, r)} A${r} ${r} 0 0 1 ${p(az + meia, r)}Z`;
}

/** Disco com o setor de vento da rampa: a fatia aponta de onde o vento tem de vir. */
export function disco(frentes, { lado = 28, cor = "var(--biruta)", fundo = "#fff", letras = false } = {}) {
  const c = lado / 2, r = c - 1.5, itens = [svg("circle", { cx: c, cy: c, r, fill: fundo, stroke: "var(--tinta)", "stroke-width": lado > 40 ? 2 : 1.5 })];
  for (const f of frentes) itens.push(svg("path", { d: fatia(c, c, r - 1.5, f, frentes.length > 1 ? 22.5 : 32), fill: cor }));
  itens.push(svg("circle", { cx: c, cy: c, r: lado / 14, fill: fundo === "var(--tinta)" ? cor : "var(--tinta)" }));
  if (letras) for (const [k, s] of [[0, "N"], [2, "L"], [4, "S"], [6, "O"]]) {
    const a = k * Math.PI / 4;
    itens.push(svg("text", { x: c + (r - 9) * Math.sin(a), y: c - (r - 9) * Math.cos(a), "text-anchor": "middle", "dominant-baseline": "central", class: "letra-rosa" }, s));
  }
  return svg("svg", { width: lado, height: lado, viewBox: `0 0 ${lado} ${lado}`, "aria-hidden": "true", class: "disco" }, itens);
}

/** Seta que mostra para onde o vento vai. */
export const seta = (dir) => svg("svg", { width: 10, height: 10, viewBox: "0 0 10 10", "aria-hidden": "true" }, svg("path", { d: "M5 0 L8.4 9 L5 7.2 L1.6 9Z", fill: "currentColor", transform: `rotate(${dir + 180} 5 5)` }));

/** Raio que marca a hora com risco alto de trovoada. */
export const raio = () => svg("svg", { width: 8, height: 12, viewBox: "0 0 8 12", class: "raio", "aria-hidden": "true" }, svg("path", { d: "M5 0 L0 7 H3.2 L2.4 12 L8 4.6 H4.6Z", fill: "currentColor" }));

/** Régua. Se o dedo só estava rolando a página, o navegador cancela o toque e o valor volta ao que era. */
export function deslizante(attrs) {
  const r = h("input", { type: "range", ...attrs });
  let antes = r.value;
  r.addEventListener("pointerdown", () => { antes = r.value; });
  r.addEventListener("pointercancel", () => { if (r.value !== antes) { r.value = antes; r.dispatchEvent(new Event("input")); } });
  return r;
}

/** Queda de mais de 35 graus nos primeiros 200 m: 10% das rampas em uso são assim, mas pedem mais do piloto. */
export const paredao = (p) => p.queda_200m > 70;
export const nomeDo = (p) => p.nome ?? p.lugar ?? (p.semFrente ? "Lugar escolhido no mapa" : null) ?? `Encosta ${NOMES[setorDe(p.frente)]} a ${metros(p.altitude)}`;
export const km = (a, b) => {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371;
};

/** O ponto está dentro do polígono? Conta quantas bordas ficam à direita dele. */
export function dentro(geo, x, y) {
  let sim = false;
  for (const partes of geo.type === "Polygon" ? [geo.coordinates] : geo.coordinates) for (const anel of partes)
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, yi] = anel[i], [xj, yj] = anel[j];
      if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) sim = !sim;
    }
  return sim;
}

/** Quadradinho de cor com o nome ao lado, para legendas. */
export const marca = (cor, t) => h("span", { className: "marca" }, h("i", { style: { background: cor } }), t);

/** Conversa com o worker: cada pedido vira uma promessa. */
export function criaTrabalho() {
  const w = new Worker(new URL("./trabalho.js", import.meta.url), { type: "module" }), espera = new Map();
  let id = 0;
  w.onmessage = ({ data }) => {
    const [ok, falha] = espera.get(data.id) ?? [];
    espera.delete(data.id);
    data.erro ? falha?.(new Error(data.erro)) : ok?.(data.r);
  };
  w.onerror = () => { for (const [, falha] of espera.values()) falha(new Error("o cálculo não carregou")); espera.clear(); };
  return (acao, dados) => new Promise((ok, falha) => { espera.set(++id, [ok, falha]); w.postMessage({ id, acao, dados }); });
}
