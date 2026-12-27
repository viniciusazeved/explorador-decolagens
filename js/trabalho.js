// Worker: guarda a grade em memória, pinta as camadas sob demanda e analisa pontos.
import { paraUtm, paraLatLon } from "./utm.js";
import { alcance, caminho, encosta, medidas, morroNaFrente, notaDoCampo, notaTerreno, planeioExigido } from "./calculo.js";

let meta, base, abertas, ultimo = null;
const guardados = new Map(); // bloco -> promessa; os mais antigos saem quando passa do limite
const LIMITE = 160;

async function bloco(nivel, bi, bj) {
  const chave = `${nivel}/${bi}_${bj}`;
  if (guardados.has(chave)) {
    const p = guardados.get(chave);
    guardados.delete(chave); guardados.set(chave, p);
    return p;
  }
  const larg = Math.floor(meta.largura / nivel), alt = Math.floor(meta.altura / nivel);
  if (bi < 0 || bj < 0 || bi * meta.lado >= alt || bj * meta.lado >= larg) return null;
  const p = (async () => {
    const r = await fetch(`${base}blocos/${chave}.bin?v=${encodeURIComponent(meta.gerado)}`);
    if (!r.ok) throw new Error(`relevo: resposta ${r.status}`); // fora da região já saiu na linha de cima, então aqui é falha
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const n = meta.lado * meta.lado;
    const u8 = (k) => new Uint8Array(buf, 4 * n + k * n, n);
    return { mdt: new Int16Array(buf, 0, n), pouso: new Uint16Array(buf, 2 * n, n), copa: u8(0), uso: u8(1), estrada: u8(2), nota: u8(3), exigido: u8(4), raio: u8(5), fio: u8(6), recente: u8(7) };
  })();
  guardados.set(chave, p);
  p.catch(() => guardados.delete(chave)); // sem isto, uma falha de rede ficaria guardada até recarregar a página
  if (guardados.size > LIMITE) guardados.delete(guardados.keys().next().value);
  return p;
}

/** Recorte da grade, juntando os blocos que ele toca. Fora da região fica vazio. */
async function janela(nivel, i0, j0, h, w) {
  const L = meta.lado, s = {
    mdt: new Float32Array(h * w).fill(NaN), copa: new Float32Array(h * w), pouso: new Uint16Array(h * w), uso: new Uint8Array(h * w),
    estrada: new Uint8Array(h * w).fill(255), nota: new Uint8Array(h * w), exigido: new Uint8Array(h * w).fill(255), raio: new Uint8Array(h * w),
    fio: new Uint8Array(h * w).fill(255), recente: new Uint8Array(h * w),
  };
  const pedidos = [];
  for (let bi = Math.floor(i0 / L); bi * L < i0 + h; bi++) for (let bj = Math.floor(j0 / L); bj * L < j0 + w; bj++) {
    pedidos.push(bloco(nivel, bi, bj).then((b) => {
      if (!b) return;
      for (let i = Math.max(i0, bi * L); i < Math.min(i0 + h, (bi + 1) * L); i++) for (let j = Math.max(j0, bj * L); j < Math.min(j0 + w, (bj + 1) * L); j++) {
        const o = (i - bi * L) * L + j - bj * L, d = (i - i0) * w + j - j0;
        if (b.mdt[o] === -32768) continue;
        s.mdt[d] = b.mdt[o] / 10; s.copa[d] = b.copa[o] / 4; s.pouso[d] = b.pouso[o]; s.uso[d] = b.uso[o];
        s.estrada[d] = b.estrada[o]; s.nota[d] = b.nota[o]; s.exigido[d] = b.exigido[o]; s.raio[d] = b.raio[o]; s.fio[d] = b.fio[o]; s.recente[d] = b.recente[o];
      }
    }));
  }
  await Promise.all(pedidos);
  return s;
}

const celulaDe = (lat, lon, cel) => {
  const [x, y] = paraUtm(lat, lon);
  return [Math.floor((meta.y1 - y) / cel), Math.floor((x - meta.x0) / cel)];
};
const lugarDe = (i, j, cel) => paraLatLon(meta.x0 + (j + 0.5) * cel, meta.y1 - (i + 0.5) * cel);

// Cores das camadas (r, g, b, opacidade). As mesmas aparecem na legenda, em camadas.js.
let cores;

function corDaCelula(camada, s, c, w, i, j, h, cel) {
  if (camada === "nota") { const v = s.nota[c]; return v < 20 ? null : cores.nota[v >= 80 ? 3 : v >= 60 ? 2 : v >= 40 ? 1 : 0]; }
  if (camada === "exigido") { const v = s.exigido[c]; return v > 80 ? null : cores.exigido[v <= 40 ? 0 : v <= 48 ? 1 : v <= 55 ? 2 : v <= 65 ? 3 : 4]; }
  if (camada === "pousos") return s.pouso[c] ? cores.pousos[0] : null;
  if (camada === "uso") { const g = meta.grupo[s.uso[c]]; return g === undefined ? null : cores.uso[g]; }
  if (i < 1 || j < 1 || i >= h - 1 || j >= w - 1) return null;
  const { decl, frente } = encosta(s.mdt, w, i, j, cel);
  if (Number.isNaN(decl)) return null;
  if (camada === "declividade") return decl < 0.09 ? cores.declividade[0] : decl < 0.21 ? null : cores.declividade[decl < 0.27 ? 1 : decl < 0.47 ? 2 : decl < 0.84 ? 3 : 4];
  if (camada === "frente") return decl < 0.15 ? null : cores.frente[Math.round(frente / 45) % 8];
  return null;
}

/** Pinta um quadro do mapa (256 px, projeção web) a partir da grade em UTM. */
async function quadro(camada, z, x, y) {
  const N = 256, escala = 2 ** z, img = new ImageData(N, N);
  const lonDe = (px) => (x + px / N) / escala * 360 - 180;
  const latDe = (py) => Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + py / N) / escala))) * 180 / Math.PI;
  const [o, s, l, n] = meta.limites;
  if (lonDe(N) < o || lonDe(0) > l || latDe(0) < s || latDe(N) > n) return null;
  const nivel = z >= 12 ? 1 : z === 11 ? 2 : 4, cel = meta.celula * nivel;
  // malha de 9 x 9 pontos exatos e interpolação no meio
  const M = 8, gx = new Float64Array(81), gy = new Float64Array(81);
  for (let a = 0; a <= M; a++) for (let b = 0; b <= M; b++) {
    const [u, v] = paraUtm(latDe(a * N / M), lonDe(b * N / M));
    gx[a * 9 + b] = (u - meta.x0) / cel; gy[a * 9 + b] = (meta.y1 - v) / cel;
  }
  const i0 = Math.floor(Math.min(...gy)) - 2, j0 = Math.floor(Math.min(...gx)) - 2;
  const h = Math.ceil(Math.max(...gy)) + 3 - i0, w = Math.ceil(Math.max(...gx)) + 3 - j0;
  let dados, area = null;
  if (camada === "alcance") {
    if (!ultimo) return null;
    area = ultimo;
  } else dados = await janela(nivel, i0, j0, h, w);
  const memo = area ? null : new Array(h * w);
  for (let py = 0; py < N; py++) {
    const fa = (py + 0.5) * M / N, a = Math.min(M - 1, fa | 0), ta = fa - a;
    for (let px = 0; px < N; px++) {
      const fb = (px + 0.5) * M / N, b = Math.min(M - 1, fb | 0), tb = fb - b, q = a * 9 + b;
      const p = (g) => (g[q] * (1 - tb) + g[q + 1] * tb) * (1 - ta) + (g[q + 9] * (1 - tb) + g[q + 10] * tb) * ta;
      let cor = null;
      if (area) {
        const i = Math.floor(p(gy) * cel / area.cel) - area.i0, j = Math.floor(p(gx) * cel / area.cel) - area.j0;
        if (i >= 0 && j >= 0 && i < area.h && j < area.w) {
          const v = area.sobra[i * area.w + j];
          if (v > -1e6) cor = area.pouso[i * area.w + j] && v >= meta.parametros.chegada_pouso_m ? cores.alcance[2] : v >= 300 ? cores.alcance[1] : cores.alcance[0];
        }
      } else {
        const i = Math.floor(p(gy)) - i0, j = Math.floor(p(gx)) - j0, c = i * w + j;
        if (memo[c] === undefined) memo[c] = Number.isNaN(dados.mdt[c]) ? null : corDaCelula(camada, dados, c, w, i, j, h, cel);
        cor = memo[c];
      }
      if (!cor) continue;
      const d = 4 * (py * N + px);
      img.data[d] = cor[0]; img.data[d + 1] = cor[1]; img.data[d + 2] = cor[2]; img.data[d + 3] = cor[3];
    }
  }
  return createImageBitmap(img, { premultiplyAlpha: "premultiply" });
}

/** Valores da célula sob o cursor. */
async function leitura(lat, lon) {
  const [i, j] = celulaDe(lat, lon, meta.celula);
  if (i < 0 || j < 0 || i >= meta.altura || j >= meta.largura) return null;
  const s = await janela(1, i - 5, j - 5, 11, 11), c = 5 * 11 + 5;
  if (Number.isNaN(s.mdt[c])) return null;
  const { decl, frente } = encosta(s.mdt, 11, 5, 5, meta.celula);
  return { altitude: s.mdt[c], declividade: 100 * decl, frente, uso: s.uso[c], nota: s.nota[c], exigido: s.exigido[c] / 10, estrada: s.estrada[c] * 20, pouso: s.pouso[c] };
}

/** Planeio exigido em cada célula de pouso em volta do lugar. Não depende do vento escolhido na régua, então vale para o ponto aberto inteiro. */
let exigidos = null;
function exigidoDoLugar(chave, base, s, i0, j0) {
  if (exigidos?.chave !== chave) {
    const { chegada_pouso_m: chegada, planeios, planeio_calmo: calmo } = meta.parametros;
    exigidos = { chave, i0, j0, h: base.h, w: base.w, mapa: planeioExigido(base, planeios.filter((g) => g <= calmo), (alt, k) => s.pouso[k] && alt[k] - s.mdt[k] >= chegada) };
  }
  const e = exigidos;
  return (i, j) => (i < e.i0 || j < e.j0 || i >= e.i0 + e.h || j >= e.j0 + e.w ? 99 : e.mapa[(i - e.i0) * e.w + j - e.j0]);
}

/** Medidas do ponto, nota explicada, alcance sem térmica e os melhores pousos com a rota até o escolhido. */
async function analisa({ lat, lon, vela, folga, chegada, frentes, destino, contra }) {
  const cel = meta.celula, [ci, cj] = celulaDe(lat, lon, cel);
  if (ci < 0 || cj < 0 || ci >= meta.altura || cj >= meta.largura) return { fora: true };
  const V = 45, viz = await janela(1, ci - V, cj - V, 2 * V + 1, 2 * V + 1), centro = V * (2 * V + 1) + V;
  if (Number.isNaN(viz.mdt[centro])) return { fora: true };
  const cheio = Float32Array.from(viz.mdt, (v) => (Number.isNaN(v) ? viz.mdt[centro] : v));
  const m = medidas(cheio, viz.uso, 2 * V + 1, 2 * V + 1, V, V, cel, abertas);
  const z0 = viz.mdt[centro], lados = frentes ?? [m.frente];
  // raio: até onde a vela iria no melhor planeio com o chão no nível do mar
  const melhor = (vela.planeioAr ?? 8) * (1 + (vela.vento ?? 0) / (vela.velAr ?? 38));
  const R = Math.ceil(Math.min(14000, Math.max(5000, z0 * Math.max(melhor, meta.parametros.planeio_calmo))) / cel), h = 2 * R + 1, w = h, i0 = ci - R, j0 = cj - R;
  const s = await janela(1, i0, j0, h, w);
  const piso = new Float32Array(h * w);
  for (let k = 0; k < piso.length; k++) piso[k] = Number.isNaN(s.mdt[k]) ? 1e9 : s.mdt[k] + s.copa[k];
  const base = { piso, h, w, cel, i: R, j: R, z0, folga, frentes: lados, abertura: meta.parametros.abertura_saida };
  const { alt, dist, veio } = alcance({ ...base, vela }), exige = exigidoDoLugar(`${ci},${cj},${lados}`, base, s, i0, j0);
  const comVento = contra ? alcance({ ...base, vela: { fixo: contra } }).alt : null;
  const sobra = new Float32Array(h * w), pousos = new Map();
  let area = 0;
  for (let k = 0; k < sobra.length; k++) {
    sobra[k] = alt[k] > -1e6 ? alt[k] - s.mdt[k] : -1e9;
    if (sobra[k] < -1e6) continue;
    area++;
    const r = s.pouso[k];
    if (!r || sobra[k] < chegada) continue;
    // o que serve também com vento contra vem antes, como no processamento em Python
    const resiste = comVento ? comVento[k] - s.mdt[k] >= chegada : false;
    const linha = (k / w) | 0, valor = notaDoCampo(exige(linha + i0, k - linha * w + j0), dist[k] / Math.max(z0 - s.mdt[k], 1), s.raio[k] * 4, s.estrada[k] * 20) + (resiste ? 1 : 0);
    const p = pousos.get(r) ?? { rotulo: r, celulas: 0, valor: -1, resiste: false };
    p.celulas++;
    p.resiste ||= resiste;
    if (valor > p.valor) { p.valor = valor; p.c = k; }
    pousos.set(r, p);
  }
  ultimo = { cel, i0, j0, h, w, sobra, pouso: s.pouso };
  const lugar = (k) => { const a = (k / w) | 0; return lugarDe(a + i0, k - a * w + j0, cel); };
  const descreve = (k) => {
    const [plat, plon] = lugar(k), v = comVento?.[k];
    return { lat: plat, lon: plon, dist: dist[k], sobra: sobra[k], sobraVento: v > -1e6 ? v - s.mdt[k] : null, estrada: s.estrada[k] * 20, altitude: s.mdt[k], raio: s.raio[k] * 4 };
  };
  const lista = [...pousos.values()].sort((p, q) => q.valor - p.valor).map((p) => ({ ...descreve(p.c), c: p.c, resiste: p.resiste, hectares: p.celulas * cel * cel / 1e4 }));
  let alvo = lista[0]?.c;
  if (destino) {
    const [a, b] = celulaDe(destino[0], destino[1], cel), k = (a - i0) * w + b - j0;
    if (k >= 0 && k < alt.length) alvo = alt[k] > -1e6 ? k : undefined;
  }
  let perfil = null;
  if (alvo !== undefined) {
    perfil = { d: [], z: [], copa: [], voo: [], rota: [], fio: null }; // fio: primeira linha de energia que a rota cruza
    for (const k of caminho(veio, w, alvo)) {
      const [la, lo] = lugar(k);
      perfil.d.push(Math.round(dist[k])); perfil.z.push(Math.round(s.mdt[k])); perfil.copa.push(Math.round(s.copa[k])); perfil.voo.push(Math.round(alt[k])); perfil.rota.push([lo, la]);
      if (!s.fio[k] && !perfil.fio) perfil.fio = { d: dist[k], altura: alt[k] - s.mdt[k] };
    }
  }
  const morro = morroNaFrente(s.mdt, h, w, R, R, lados, cel), L = 2 * V + 1;
  let recente = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) recente += viz.recente[centro + a * L + b] / 9;
  return {
    fio: viz.fio[centro] * 10, recente, morro,
    medidas: m, terreno: notaTerreno(m, meta.modelo), uso: viz.uso[centro], estrada: viz.estrada[centro] * 20, exigido: alvo === undefined ? 99 : Math.min(exige(((alvo / w) | 0) + i0, alvo % w + j0), meta.parametros.planeio_calmo),
    alcanceKm2: area * cel * cel / 1e6, pousos: lista.slice(0, 12), totalPousos: lista.length, resistem: comVento ? lista.filter((p) => p.resiste).length : null,
    alvo: alvo === undefined ? null : descreve(alvo), perfil,
  };
}

const acoes = {
  async inicia(d) {
    ({ meta, base, cores } = d);
    abertas = new Set(meta.classes.aberto);
    meta.grupo = {};
    for (const [g, l] of Object.entries(meta.classes)) for (const k of l) meta.grupo[k] = g;
    return true;
  },
  quadro: (d) => quadro(d.camada, d.z, d.x, d.y),
  leitura: (d) => leitura(d.lat, d.lon),
  analisa,
};

onmessage = async ({ data: { id, acao, dados } }) => {
  try {
    const r = await acoes[acao](dados);
    postMessage({ id, r }, r instanceof ImageBitmap ? [r] : []);
  } catch (erro) {
    postMessage({ id, erro: String(erro?.stack ?? erro) });
  }
};
