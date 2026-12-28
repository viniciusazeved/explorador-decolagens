// Previsão da Open-Meteo: vento da região inteira (ECMWF IFS, 9 km) e térmica no ponto (GFS).
const API = "https://api.open-meteo.com/v1/forecast";
const FUSO = "America/Sao_Paulo";
export const HORAS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
export const PERFIS = {
  iniciante: { nome: "Iniciante", vento: 19, rajada: 24 },
  intermediario: { nome: "Intermediário", vento: 24, rajada: 29 },
  experiente: { nome: "Experiente", vento: 30, rajada: 35 },
};
/** Treino no morrote: vento bom até 15 km/h, das escolas brasileiras, sem rajada acima de 19; no limite, até 19 com rajada de 24, da USHPA. */
export const TREINO = { nome: "Treino", vento: 19, rajada: 24, ventoBom: 15, rajadaBoa: 19 };
const bom = (perfil) => [Math.min(perfil.ventoBom ?? 19, perfil.vento), Math.min(perfil.rajadaBoa ?? 24, perfil.rajada)];
export const CLASSES = {
  boa: { nome: "Vento bom", legenda: "ponto novo com vento bom" },
  aceitavel: { nome: "Atenção", legenda: "atenção, de lado ou no limite", texto: "vento meio de lado ou perto do limite" },
  fraca: { nome: "Fraco", legenda: "vento fraco, menos de 5 km/h", texto: "menos de 5 km/h, depende da brisa da encosta" },
  ruim: { nome: "Não", legenda: "não dá, vento errado ou chuva", texto: "vento de lado, de costas, forte ou com chuva" },
};
const RAD = Math.PI / 180, VALIDADE = 90 * 60000;

/** Dia e hora em Brasília, qualquer que seja o relógio do computador. */
const PARTES = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export function agoraAqui(quando = Date.now()) {
  const p = Object.fromEntries(PARTES.formatToParts(quando).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), texto: `${p.day}/${p.month} às ${Number(p.hour)}h${p.minute}` };
}

/** Classe da hora para as frentes da rampa. Limites: USHPA e HPAC; ver a aba Método. */
export function classifica(v, frentes, perfil) {
  // escrito assim para dado que falta (NaN) cair em "ruim" e nunca em "boa"
  if (!(v.rajada <= perfil.rajada && v.vel <= perfil.vento) || v.chuva >= 0.2) return "ruim";
  if (v.vel < 5) return "fraca";
  const desvio = Math.min(...frentes.map((f) => Math.abs(((v.dir - f + 540) % 360) - 180)));
  const [vento, rajada] = bom(perfil);
  if (desvio <= 25 && v.vel <= vento && v.rajada <= rajada) return "boa";
  return desvio <= 45 ? "aceitavel" : "ruim";
}

/** O que a classe quer dizer, com os limites do perfil. */
export const explica = (classe, perfil) => (classe === "boa" ? `vento de frente, 5 a ${bom(perfil)[0]} km/h, rajada até ${bom(perfil)[1]}` : CLASSES[classe].texto);

/** Por que a hora ficou ruim, em palavras. */
export function motivo(v, frentes, perfil) {
  if (v.chuva >= 0.2) return "chuva";
  if (!Number.isFinite(v.rajada + v.vel)) return "sem previsão";
  if (v.rajada > perfil.rajada) return `rajada de ${Math.round(v.rajada)} km/h`;
  if (v.vel > perfil.vento) return `vento de ${Math.round(v.vel)} km/h`;
  const desvio = Math.min(...frentes.map((f) => Math.abs(((v.dir - f + 540) % 360) - 180)));
  return desvio > 120 ? "vento de costas" : desvio > 45 ? "vento de lado" : desvio > 25 ? "vento meio de lado" : v.vel > bom(perfil)[0] ? `vento de ${Math.round(v.vel)} km/h` : v.rajada > bom(perfil)[1] ? `rajada de ${Math.round(v.rajada)} km/h` : "";
}

/** Busca na Open-Meteo, com cópia guardada por 90 minutos no mesmo dia. Sem rede, devolve a cópia velha e avisa. */
async function pede(parametros, chave) {
  const url = `${API}?${new URLSearchParams(parametros)}`;
  const agora = Date.now(), guarda = await caches?.open?.("previsao").catch(() => null);
  const antigo = await guarda?.match(chave), feito = Number(antigo?.headers.get("x-quando"));
  if (antigo && agora - feito < VALIDADE && agoraAqui(feito).dia === agoraAqui(agora).dia) return { dados: await antigo.json(), quando: feito };
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).reason ?? `resposta ${r.status}`);
    const texto = await r.text();
    await guarda?.put(chave, new Response(texto, { headers: { "content-type": "application/json", "x-quando": String(agora) } })).catch(() => {}); // sem espaço para guardar, segue com o que chegou
    return { dados: JSON.parse(texto), quando: agora };
  } catch (erro) {
    if (antigo) return { dados: await antigo.json(), quando: feito, velho: true };
    throw erro;
  }
}

/** Vento previsto na região: grade de 0,1 grau, 7 dias. */
export class PrevisaoRegional {
  constructor([oeste, sul, leste, norte]) {
    this.passo = 0.1;
    this.lat0 = norte; this.lon0 = oeste;
    this.nl = Math.round((norte - sul) / this.passo) + 1;
    this.nc = Math.round((leste - oeste) / this.passo) + 1;
  }

  async carrega() {
    const la = [], lo = [];
    for (let i = 0; i < this.nl; i++) for (let j = 0; j < this.nc; j++) { la.push((this.lat0 - i * this.passo).toFixed(2)); lo.push((this.lon0 + j * this.passo).toFixed(2)); }
    const { dados, quando, velho } = await pede({
      latitude: la.join(","), longitude: lo.join(","), elevation: la.map(() => "nan").join(","), hourly: "wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation",
      models: "ecmwf_ifs", timezone: FUSO, forecast_days: 7,
    }, "/previsao/regional_1");
    this.quando = quando; this.velho = velho;
    this.tempos = dados[0].hourly.time;
    const nt = this.tempos.length, np = la.length;
    this.u = new Float32Array(nt * np); this.v = new Float32Array(nt * np); this.raj = new Float32Array(nt * np); this.chu = new Float32Array(nt * np);
    dados.forEach(({ hourly: h }, p) => {
      for (let t = 0; t < nt; t++) {
        const s = h.wind_speed_10m[t] ?? NaN, a = (h.wind_direction_10m[t] ?? 0) * RAD, k = t * np + p;
        this.u[k] = -s * Math.sin(a); this.v[k] = -s * Math.cos(a); this.raj[k] = h.wind_gusts_10m[t] ?? NaN; this.chu[k] = h.precipitation[t] ?? 0;
      }
    });
    this.np = np;
    this.dias = [...new Set(this.tempos.map((t) => t.slice(0, 10)))].filter((d) => d >= agoraAqui().dia);
    if (!this.dias.length) throw new Error("sem conexão, e a previsão guardada já venceu");
    return this;
  }

  /** O dia virou ou já passou da validade: está na hora de buscar outra. */
  vencida() { return this.dias[0] !== agoraAqui().dia || Date.now() - this.quando > VALIDADE; }

  indice(dia, hora) { return this.tempos.indexOf(`${dia}T${String(hora).padStart(2, "0")}:00`); }

  /** Vento interpolado entre os quatro pontos vizinhos da grade. */
  em(lat, lon, t) {
    const fi = Math.min(Math.max((this.lat0 - lat) / this.passo, 0), this.nl - 1.001), fj = Math.min(Math.max((lon - this.lon0) / this.passo, 0), this.nc - 1.001);
    const i = fi | 0, j = fj | 0, a = fi - i, b = fj - j, k = t * this.np + i * this.nc + j;
    const m = (c) => (1 - a) * ((1 - b) * c[k] + b * c[k + 1]) + a * ((1 - b) * c[k + this.nc] + b * c[k + this.nc + 1]);
    const u = m(this.u), v = m(this.v);
    return { vel: Math.hypot(u, v), dir: (Math.atan2(-u, -v) / RAD + 360) % 360, rajada: m(this.raj), chuva: m(this.chu) };
  }
}

const NIVEIS = [1000, 950, 925, 900, 850, 800, 750, 700];

/** Térmica, teto e risco de trovoada no ponto, hora a hora. */
export async function termica(lat, lon) {
  const p = { latitude: lat.toFixed(3), longitude: lon.toFixed(3), elevation: "nan", timezone: FUSO, forecast_days: 7 }, chave = `/previsao/1_${p.latitude}_${p.longitude}`;
  const niveis = NIVEIS.flatMap((n) => [`wind_speed_${n}hPa`, `wind_direction_${n}hPa`, `geopotential_height_${n}hPa`]);
  const [g, e] = await Promise.all([
    pede({ ...p, models: "gfs_global", hourly: ["sensible_heat_flux", "boundary_layer_height", "temperature_2m", "dew_point_2m", "cape", "convective_inhibition", "lifted_index", ...niveis].join(",") }, `${chave}/gfs`),
    pede({ ...p, models: "ecmwf_ifs", hourly: "boundary_layer_height,temperature_2m,dew_point_2m,cloud_cover,cloud_cover_low" }, `${chave}/ifs`),
  ]);
  const G = g.dados.hourly, E = e.dados.hourly, zg = g.dados.elevation, ze = e.dados.elevation;
  const horas = G.time.map((t, k) => {
    const T = G.temperature_2m[k] + 273.15, p0 = 101325 * (1 - 2.25577e-5 * zg) ** 5.25588, rho = p0 / (287.05 * T);
    // no GFS o fluxo de calor é positivo para cima; de noite fica negativo e não há térmica
    const H = Math.max(0, G.sensible_heat_flux[k] ?? 0), w = Math.cbrt(9.81 / T * (H / (rho * 1005)) * (G.boundary_layer_height[k] ?? 0));
    const base = [zg + 125 * (G.temperature_2m[k] - G.dew_point_2m[k]), ze + 125 * (E.temperature_2m[k] - E.dew_point_2m[k])];
    const teto = [Math.min(zg + G.boundary_layer_height[k], base[0]), Math.min(ze + E.boundary_layer_height[k], base[1])];
    const cape = G.cape[k] ?? 0, li = G.lifted_index[k] ?? 9, cin = Math.abs(G.convective_inhibition[k] ?? 99);
    return {
      tempo: t, w, subida: [Math.max(0, 0.45 * w - 1.2), Math.max(0, w - 1.2)], teto: [Math.min(...teto), Math.max(...teto)], base: Math.min(...base),
      nuvem: E.cloud_cover[k], nuvemBaixa: E.cloud_cover_low[k], cape, trovoada: cape >= 2500 || li <= -6 || (cape >= 1000 && li <= -3 && cin < 15) ? 2 : cape >= 1000 || li <= -3 ? 1 : 0,
      // nível abaixo do chão do modelo é número extrapolado para dentro do morro, então sai
      altura: NIVEIS.map((n) => ({ z: G[`geopotential_height_${n}hPa`][k], vel: G[`wind_speed_${n}hPa`][k], dir: G[`wind_direction_${n}hPa`][k] })).filter((n) => n.z > zg),
    };
  });
  return { horas, velho: g.velho || e.velho, quando: Math.min(g.quando, e.quando) };
}

/** Vento livre na altitude pedida, entre os níveis do GFS. Devolve também a altitude do dado, que muda quando a pedida fica fora da faixa. */
export function ventoEm(niveis, z) {
  if (niveis.length < 2) return null;
  let k = niveis.findIndex((n) => n.z >= z);
  if (k <= 0) k = k === 0 ? 1 : niveis.length - 1;
  const a = niveis[k - 1], b = niveis[k], f = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
  const c = (n) => [-n.vel * Math.sin(n.dir * RAD), -n.vel * Math.cos(n.dir * RAD)], [ua, va] = c(a), [ub, vb] = c(b);
  const u = ua + f * (ub - ua), v = va + f * (vb - va);
  return { vel: Math.hypot(u, v), dir: (Math.atan2(-u, -v) / RAD + 360) % 360, z: a.z + f * (b.z - a.z) };
}
