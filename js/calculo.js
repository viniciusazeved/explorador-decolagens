// Contas de terreno e de planeio, sem acesso a rede nem a tela (dá para testar no Node).
const RAD = Math.PI / 180;

/** Planeio sobre o solo no rumo dado. Vento em km/h, vindo de `ventoDe` graus. */
export function planeioNoRumo(rumo, { velAr = 38, planeioAr = 8, desce = 0.3, vento = 0, ventoDe = 0, fixo } = {}) {
  if (fixo) return fixo;
  const v = velAr / 3.6, w = vento / 3.6, t = (rumo - ventoDe - 180) * RAD;
  const lado = w * Math.sin(t), cauda = w * Math.cos(t);
  if (Math.abs(lado) >= v) return 0;
  return Math.max(0, (Math.sqrt(v * v - lado * lado) + cauda) / (v / planeioAr + desce));
}

const DI = [-1, -1, 0, 1, 1, 1, 0, -1, -2, -1, 1, 2, 2, 1, -1, -2];
const DJ = [0, 1, 1, 1, 0, -1, -1, -1, 1, 2, 2, 1, -1, -2, -2, -1];

/**
 * Altitude com que a vela passa em cada célula saindo de (i, j), sem térmica.
 * piso = superfície com árvore; a folga cresce 10% da distância até 300 m e depois vale inteira.
 * Nesses 300 m a vela só sai dentro de `abertura` graus de uma das frentes. Igual a planeio.alcance_direto no Python.
 */
export function alcance({ piso, h, w, cel, i, j, z0, folga = 60, vela = {}, frentes = null, abertura = 75 }) {
  const n = h * w, alt = new Float32Array(n).fill(-Infinity), dist = new Float32Array(n), veio = new Int8Array(n).fill(-1);
  const perda = new Float32Array(16), passo = new Float32Array(16);
  for (let k = 0; k < 16; k++) {
    passo[k] = Math.hypot(DI[k], DJ[k]) * cel;
    const g = planeioNoRumo(Math.atan2(DJ[k], -DI[k]) / RAD, vela);
    perda[k] = g > 0.2 ? passo[k] / g : Infinity;
  }
  // fila de prioridade: sai primeiro a célula com a vela mais alta
  let tam = 0, cap = 1 << 16, fila = new Int32Array(cap), chave = new Float32Array(cap);
  const entra = (c, v) => {
    if (tam === cap) {
      cap *= 2;
      const a = new Int32Array(cap), b = new Float32Array(cap);
      a.set(fila); b.set(chave); fila = a; chave = b;
    }
    let p = tam++;
    while (p > 0) {
      const q = (p - 1) >> 1;
      if (chave[q] >= v) break;
      fila[p] = fila[q]; chave[p] = chave[q]; p = q;
    }
    fila[p] = c; chave[p] = v;
  };
  const sai = () => {
    const topo = fila[0], v = chave[--tam], c = fila[tam];
    let p = 0;
    for (;;) {
      let q = 2 * p + 1;
      if (q >= tam) break;
      if (q + 1 < tam && chave[q + 1] > chave[q]) q++;
      if (chave[q] <= v) break;
      fila[p] = fila[q]; chave[p] = chave[q]; p = q;
    }
    fila[p] = c; chave[p] = v;
    return topo;
  };
  const pronta = new Uint8Array(n), ini = i * w + j;
  alt[ini] = z0;
  entra(ini, z0);
  while (tam) {
    const c = sai();
    if (pronta[c]) continue;
    pronta[c] = 1;
    const ci = (c / w) | 0, cj = c - ci * w;
    for (let k = 0; k < 16; k++) {
      const vi = ci + DI[k], vj = cj + DJ[k];
      if (vi < 0 || vj < 0 || vi >= h || vj >= w) continue;
      const v = vi * w + vj;
      if (pronta[v]) continue;
      const z = alt[c] - perda[k], d = dist[c] + passo[k];
      if (z <= alt[v]) continue;
      if (d > 1.5 * cel && z < piso[v] + Math.min(folga, 0.1 * d)) continue;
      if (k >= 8) { // passo de cavalo: confere as duas células por onde passa
        const a = DI[k], b = DJ[k], reto = Math.abs(a) === 2, dm = dist[c] + passo[k] / 2;
        const m1 = reto ? (a / 2) * w : b / 2, m2 = reto ? (a / 2) * w + b : a * w + b / 2;
        if (dm > 1.5 * cel && alt[c] - perda[k] / 2 < Math.max(piso[c + m1], piso[c + m2]) + Math.min(folga, 0.1 * dm)) continue;
      }
      if (frentes && d < 300) {
        const az = Math.atan2(vj - j, i - vi) / RAD;
        if (!frentes.some((f) => Math.abs(((az - f + 540) % 360) - 180) <= abertura)) continue;
      }
      alt[v] = z; dist[v] = d; veio[v] = k;
      entra(v, z);
    }
  }
  return { alt, dist, veio };
}

export const interp = (x, xs, ys) => {
  if (x <= xs[0]) return ys[0];
  for (let k = 1; k < xs.length; k++) if (x <= xs[k]) return ys[k - 1] + (ys[k] - ys[k - 1]) * (x - xs[k - 1]) / (xs[k] - xs[k - 1]);
  return ys.at(-1);
};

/** Notas de pouso e de acesso, de 0 a 100, iguais às de candidatos.py. */
export const notaPouso = (exigido, raio) => interp(exigido, [3, 4, 4.8, 5.5, 6.5, 8], [100, 88, 70, 50, 25, 0]) * interp(raio, [45, 60, 90, 130], [0.75, 0.85, 0.95, 1]);
export const notaAcesso = (dist) => interp(dist, [45, 100, 200, 400, 800, 1600], [100, 92, 80, 60, 30, 0]);
/** Preferência entre os pousos alcançáveis: a nota de pouso manda, a estrada ajusta e o planeio direto desempata. */
export const notaDoCampo = (exigido, bruto, raio, estrada) => notaPouso(exigido, raio) / 100 * interp(estrada, [60, 300, 1000], [1, 0.92, 0.75]) - 0.01 * bruto;

/**
 * Menor planeio da lista com que a vela chega em cada célula de pouso (99 onde não chega).
 * `serve(alt, k)` diz se a célula k vale como chegada. Se um planeio não chega em nenhuma, os menores também não.
 */
export function planeioExigido(base, planeios, serve) {
  const exige = new Float32Array(base.h * base.w).fill(99);
  for (const g of [...planeios].sort((a, b) => b - a)) {
    const { alt } = alcance({ ...base, vela: { fixo: g } });
    let alguma = false;
    for (let k = 0; k < exige.length; k++) if (alt[k] > -1e6 && serve(alt, k)) { exige[k] = g; alguma = true; }
    if (!alguma) break;
  }
  return exige;
}

/** Relevo mais alto que a decolagem até 5 km e 30 graus para cada lado da frente: tangente do maior ângulo, distância e frente. Igual a candidatos.morro_na_frente. */
export function morroNaFrente(mdt, h, w, i, j, frentes, cel, abertura = 30, longe = 5000) {
  const z0 = mdt[i * w + j], pior = { sobe: 0, dist: 0, frente: frentes[0] };
  for (const f of frentes) for (let a = f - abertura; a <= f + abertura; a += 10) {
    const s = Math.sin(a * RAD), c = Math.cos(a * RAD);
    for (let p = 5; p < longe / cel; p++) {
      const y = Math.round(i - p * c), x = Math.round(j + p * s);
      if (y < 0 || x < 0 || y >= h || x >= w) break;
      const t = (mdt[y * w + x] - z0) / (p * cel);
      if (t > pior.sobe) { pior.sobe = t; pior.dist = p * cel; pior.frente = f; }
    }
  }
  return pior;
}

/** Caminho da decolagem até a célula c, em índices de célula. */
export function caminho(veio, w, c) {
  const pts = [c];
  while (veio[c] >= 0) {
    const k = veio[c];
    c -= DI[k] * w + DJ[k];
    pts.push(c);
  }
  return pts.reverse();
}

/** Suavização gaussiana (desvio de 1 célula), igual à do processamento em Python. */
export function suaviza(z, h, w) {
  const nucleo = [];
  let soma = 0;
  for (let k = -4; k <= 4; k++) { const v = Math.exp(-k * k / 2); nucleo.push(v); soma += v; }
  const a = new Float32Array(z.length), b = new Float32Array(z.length);
  const lim = (v, m) => (v < 0 ? -v - 1 : v >= m ? 2 * m - v - 1 : v);
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
    let s = 0;
    for (let k = -4; k <= 4; k++) s += nucleo[k + 4] * z[lim(i + k, h) * w + j];
    a[i * w + j] = s / soma;
  }
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
    let s = 0;
    for (let k = -4; k <= 4; k++) s += nucleo[k + 4] * a[i * w + lim(j + k, w)];
    b[i * w + j] = s / soma;
  }
  return b;
}

/** Declividade (m/m) e azimute para onde a encosta olha, na célula (i, j). */
export function encosta(z, w, i, j, cel) {
  const p = (a, b) => z[(i + a) * w + j + b];
  const dx = (p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1)) / (8 * cel);
  const dn = (p(-1, -1) + 2 * p(-1, 0) + p(-1, 1) - p(1, -1) - 2 * p(1, 0) - p(1, 1)) / (8 * cel);
  return { decl: Math.hypot(dx, dn), frente: (Math.atan2(-dx, -dn) / RAD + 360) % 360 };
}

/** As mesmas medidas do modelo, para uma célula com pelo menos 1,2 km de janela em volta. */
export function medidas(mdt, uso, h, w, i, j, cel, abertas) {
  const z = suaviza(mdt, h, w), c = i * w + j, { decl, frente } = encosta(z, w, i, j, cel);
  const queda = (d) => {
    const y = i - Math.cos(frente * RAD) * d / cel, x = j + Math.sin(frente * RAD) * d / cel;
    const i0 = Math.floor(y), j0 = Math.floor(x), fy = y - i0, fx = x - j0, q = i0 * w + j0;
    const zf = (z[q] * (1 - fx) + z[q + 1] * fx) * (1 - fy) + (z[q + w] * (1 - fx) + z[q + w + 1] * fx) * fy;
    return 100 * (z[c] - zf) / d;
  };
  let min = Infinity, max = -Infinity, soma = 0, viz = 0, aberto = 0;
  const r = Math.round(1000 / cel); // janela quadrada, como em terreno.py
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
    const v = z[(i + a) * w + j + b];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) { soma += z[(i + a) * w + j + b]; viz++; }
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) aberto += abertas.has(uso[(i + a) * w + j + b]) ? 1 : 0;
  return {
    altitude: mdt[c], declividade: 100 * decl, frente, queda_200m: queda(200), queda_500m: queda(500), desnivel_1km: z[c] - min,
    posicao: 100 * (z[c] - min) / Math.max(max - min, 1), saliencia: z[c] - soma / viz, aberto: 4 * aberto,
  };
}

/** Quanto cada medida somou ou tirou da nota do terreno (em logit) e a nota de 0 a 100. */
export function notaTerreno(m, modelo) {
  const partes = {};
  let total = 0;
  for (const [nome, d] of Object.entries(modelo.medidas)) {
    let k = 0;
    while (k < d.peso.length - 1 && m[nome] >= d.cortes[k + 1]) k++;
    partes[nome] = d.peso[k] * modelo.mistura[nome];
    total += partes[nome];
  }
  const q = modelo.notas_rampas;
  let a = 0;
  while (a < q.length - 1 && q[a + 1] <= total) a++;
  const nota = total <= q[0] ? 0 : a >= q.length - 1 ? 100 : 100 * (a + (total - q[a]) / Math.max(q[a + 1] - q[a], 1e-6)) / (q.length - 1);
  return { nota, partes, total };
}
