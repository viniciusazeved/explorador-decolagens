// Gráficos em Plotly, todos com o mesmo jeito: linha fina, grade discreta e texto na cor da tinta.
const TINTA = "#12303b", SUAVE = "#5a727b", GRADE = "#e3eaec", BIRUTA = "#e4571b", CEU = "#2a78a8", TERRA = "#cdbf9f", MATA = "#7fae8c";
const FONTE = { family: "B612, sans-serif", size: 12, color: SUAVE };
const eixo = (extra = {}) => ({ gridcolor: GRADE, zeroline: false, linecolor: GRADE, tickfont: FONTE, fixedrange: true, ...extra });
const quadro = (extra = {}) => ({
  margin: { l: 56, r: 10, t: 8, b: 32 }, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)", font: FONTE, showlegend: false, hovermode: "x unified", dragmode: false, // sem isto o gráfico prende o dedo e o painel não rola
  hoverlabel: { bgcolor: "#fff", bordercolor: GRADE, font: { ...FONTE, color: TINTA } }, separators: ",.", ...extra,
});
const OPCOES = { displayModeBar: false, responsive: true };

/** Corte do terreno da decolagem ao pouso, com a linha da vela em cada cenário. A legenda fica no HTML. */
export function perfilDoVoo(div, { d, z, copa }, planeios) {
  const km = d.map((v) => v / 1000), z0 = z[0], fim = d.at(-1), chao = Math.min(...z), topo = z0 + (z0 - chao) * 0.08;
  const series = [
    { x: km, y: z, mode: "lines", fill: "tozeroy", fillcolor: TERRA, line: { color: "#9b8a63", width: 1 }, name: "chão", hovertemplate: "%{y:.0f} m<extra>chão</extra>" },
    { x: km, y: z.map((v, k) => v + copa[k]), mode: "lines", line: { color: MATA, width: 1 }, name: "copa", hoverinfo: "skip" },
    ...planeios.map((p) => ({ x: km, y: p.y.map((v) => Math.max(v, chao - 40)), mode: "lines", line: { color: p.cor ?? BIRUTA, width: 2, dash: p.traco ?? "solid" }, name: p.nome, hovertemplate: `%{y:.0f} m<extra>${p.nome}</extra>` })),
  ];
  return window.Plotly?.react(div, series, quadro({
    height: 200, xaxis: eixo({ ticksuffix: " km", range: [0, fim / 1000], showgrid: false }), yaxis: eixo({ range: [chao - 40, topo], ticksuffix: " m", nticks: 5, separatethousands: true }),
  }), OPCOES);
}

/** Corte do morrote em metros acima do campo, com a linha da vela sem vento e com vento, cada uma até onde os pés tocam o chão. */
export function perfilDoMorrote(div, { d, z }, planeios) {
  const base = Math.min(...z), topo = z[0] - base, ate = (x) => { const k = Math.min(d.length - 2, Math.floor(x / 15)); return z[k] + (z[k + 1] - z[k]) * (x - d[k]) / 15 - base; };
  const voo = (g) => {
    let x0 = 0;
    while (x0 < 90 && ate(x0 + 5) > ate(x0) - 5 / g) x0 += 5; // no topo arredondado a corrida vai até a encosta cair mais do que a vela
    const p = [[0, topo], [x0, ate(x0)]];
    for (let x = x0 + 5; x <= d.at(-1); x += 5) { const y = ate(x0) - (x - x0) / g; if (x > x0 + 15 && y <= ate(x)) { p.push([x, ate(x)]); break; } p.push([x, y]); }
    return p;
  };
  const linhas = planeios.map((p) => ({ ...p, voo: voo(p.planeio) }));
  window.Plotly?.react(div, [
    { x: d, y: z.map((v) => v - base), mode: "lines", fill: "tozeroy", fillcolor: TERRA, line: { color: "#9b8a63", width: 1 }, hovertemplate: "%{y:.0f} m<extra>chão</extra>" },
    ...linhas.map((p) => ({ x: p.voo.map((q) => q[0]), y: p.voo.map((q) => q[1]), mode: "lines", line: { color: p.cor ?? BIRUTA, width: 2, dash: p.traco ?? "solid" }, hovertemplate: `%{y:.0f} m<extra>${p.nome}</extra>` })),
    { x: linhas.map((p) => p.voo.at(-1)[0]), y: linhas.map((p) => p.voo.at(-1)[1]), mode: "markers", marker: { size: 8, color: linhas.map((p) => p.cor ?? BIRUTA) }, hoverinfo: "skip" },
  ], quadro({ height: 170, margin: { l: 46, r: 12, t: 8, b: 30 }, xaxis: eixo({ ticksuffix: " m", range: [0, d.at(-1)], showgrid: false, nticks: 6 }), yaxis: eixo({ range: [0, topo * 1.12 + 2], ticksuffix: " m", nticks: 4 }) }), OPCOES);
  return linhas.map((p) => p.voo.at(-1)[0]);
}

const aoLado = (y, text) => ({ xref: "paper", x: 1, y, text, showarrow: false, xanchor: "left", xshift: 5, font: { ...FONTE, color: TINTA } });
/** Afasta rótulos da margem que cairiam um em cima do outro. */
const separa = (itens, minimo) => {
  const o = [...itens].sort((a, b) => a.y - b.y);
  for (let k = 1; k < o.length; k++) if (o[k].y - o[k - 1].y < minimo) o[k].y = o[k - 1].y + minimo;
  return o;
};

const validos = (l) => l.filter(Number.isFinite);
/** Risco vertical na hora escolhida, para o gráfico conversar com a tabela e com a barra de tempo. */
const naHora = (x) => ({ type: "line", yref: "paper", x0: x, x1: x, y0: 0, y1: 1, layer: "below", line: { color: TINTA, width: 1.5, dash: "dot" } });

/** Vento médio e rajada do dia, com o limite de rajada do perfil escolhido. */
export function ventoDoDia(div, horas, serie, perfil, hora) {
  const maximo = Math.max(perfil.rajada + 6, ...validos(serie.map((v) => v.rajada + 3)));
  return window.Plotly?.react(div, [
    { x: horas, y: serie.map((v) => v.rajada), mode: "lines", line: { color: CEU, width: 2, dash: "dot" }, name: "rajada", hovertemplate: "%{y:.0f} km/h<extra>rajada</extra>" },
    { x: horas, y: serie.map((v) => v.vel), mode: "lines", line: { color: CEU, width: 2 }, name: "vento", hovertemplate: "%{y:.0f} km/h<extra>vento médio</extra>" },
  ], quadro({
    height: 164, margin: { l: 56, r: 74, t: 22, b: 28 }, shapes: [naHora(hora), { type: "line", xref: "paper", x0: 0, x1: 1, y0: perfil.rajada, y1: perfil.rajada, line: { color: BIRUTA, width: 1.5 } }],
    annotations: separa([aoLado(serie.at(-1).vel, "vento"), aoLado(serie.at(-1).rajada, "rajada"), aoLado(perfil.rajada, "limite de rajada".replace(" de ", "<br>de "))].filter((a) => Number.isFinite(a.y)), maximo / 5),
    xaxis: eixo({ ticksuffix: "h", dtick: 2, showgrid: false }), yaxis: eixo({ range: [0, maximo], ticksuffix: " km/h", nticks: 4 }),
  }), OPCOES);
}

/** Teto previsto: faixa entre os dois modelos, com a altitude da decolagem de referência. */
export function tetoDoDia(div, horas, serie, altitude, hora) {
  const baixo = serie.map((s) => s.teto[0]), cima = serie.map((s) => s.teto[1]);
  const min = Math.min(altitude - 150, ...validos(baixo)), max = Math.max(altitude + 400, ...validos(cima));
  return window.Plotly?.react(div, [
    { x: horas, y: baixo, mode: "lines", line: { color: CEU, width: 1 }, hovertemplate: "%{y:.0f} m<extra>teto, modelo mais baixo</extra>" },
    { x: horas, y: cima, mode: "lines", line: { color: CEU, width: 1 }, fill: "tonexty", fillcolor: "rgba(42,120,168,.22)", hovertemplate: "%{y:.0f} m<extra>teto, modelo mais alto</extra>" },
  ], quadro({
    height: 160, margin: { l: 56, r: 74, t: 8, b: 28 }, shapes: [naHora(hora), { type: "line", xref: "paper", x0: 0, x1: 1, y0: altitude, y1: altitude, line: { color: BIRUTA, width: 2 } }],
    annotations: separa([aoLado(altitude, "decolagem"), aoLado((baixo.at(-1) + cima.at(-1)) / 2, "teto")].filter((a) => Number.isFinite(a.y)), (max - min) / 8),
    xaxis: eixo({ ticksuffix: "h", dtick: 2, showgrid: false }), yaxis: eixo({ range: [min, max], ticksuffix: " m", nticks: 5, separatethousands: true }),
  }), OPCOES);
}

/** Uma medida do modelo: em que faixa ficam as rampas e em que faixa fica o terreno em volta. */
export function curva(div, m) {
  const rot = m.nomes ?? m.cortes.slice(0, -1).map((c, k) => (k === 0 ? `até ${m.cortes[1]}` : k === m.cortes.length - 2 ? `${c} ou mais` : `${c} a ${Math.round(m.cortes[k + 1])}`));
  const letra = { ...FONTE, size: 12.5 };
  const barra = (y, cor, nome) => ({ type: "bar", x: rot, y, name: nome, marker: { color: cor, line: { color: "#fff", width: 1 } }, hovertemplate: `%{y:.0f}%<extra>${nome}</extra>` });
  return window.Plotly?.react(div, [barra(m.fundo_pct, "#b9c7cc", "terreno em volta"), barra(m.rampas_pct, BIRUTA, "rampas")], quadro({
    height: 200, bargap: 0.25, bargroupgap: 0.05, margin: { l: 42, r: 6, t: 6, b: m.nomes ? 28 : 60 }, xaxis: eixo({ showgrid: false, tickangle: m.nomes ? 0 : -35, tickfont: letra }), yaxis: eixo({ ticksuffix: "%", nticks: 4, tickfont: letra }),
  }), OPCOES);
}
