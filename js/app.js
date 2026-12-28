// Junta tudo: dados, mapa, lista, previsão e páginas.
import { h, poe, dentro, marca, setorDe, SIGLAS, NOME_USO, num, nomeDo, criaTrabalho, km } from "./util.js";
import { CORES } from "./camadas.js";
import { Mapa } from "./mapa.js";
import { filtros, filtra, lista, recalcula, faixaNota, CIDADES } from "./lista.js";
import { HORAS, PERFIS, TREINO, CLASSES, PrevisaoRegional, agoraAqui, classifica, motivo } from "./previsao.js";
import { painelDoPonto, rotuloDia, gpx, endereco } from "./ponto.js";
import { centroDe, faixaTreino, filtraMorrotes, filtrosDeMorrote, filtrosDeTreino, listaMorrotes, painelDoMorrote } from "./morrote.js";
import { paginaRampas, paginaMetodo } from "./paginas.js";
import { criaFolha } from "./folha.js";

const $ = (id) => document.getElementById(id);
const json = async (n) => {
  const r = await fetch(`dados/${n.includes(".") ? n : `${n}.json`}`);
  if (!r.ok) throw new Error(`não achei ${n}`);
  return r.json();
};
const base = new URL("dados/", location.href).href;

const meta = await json("meta");
const [candidatos, rampas, morrotes, protegidas, aereo] = await Promise.all([json("candidatos"), json("rampas"), json("morrotes"), json("protegidas.geojson"), json("espaco_aereo.geojson")]);
rampas.forEach((r) => { r.tipo = "rampa"; r.frente = r.frentes[0]; });
morrotes.forEach((m) => { m.tipo = "morrote"; });

const estado = {
  pesos: { ...meta.pesos }, perfil: "intermediario", modo: "nota", ordem: "nota", dia: null, hora: 12, previsao: null, erroPrevisao: null, aba: "explorar",
  mundo: "explorar", treino: { ordem: "nota", filtros: filtrosDeTreino() }, // mundo: qual das duas listas está no mapa, a de encostas ou a de morrotes
  filtros: { setores: new Set(Array(8).keys()), estrada: 1000, desnivel: 150, planeio: 5, novos: true, parque: true, aereo: false, cidade: null, raio: 60 },
};
const trabalho = criaTrabalho();
await trabalho("inicia", { meta, base, cores: CORES });
// no celular em pé a região inteira vira uma tira no meio da tela: abre com 60% da largura, em volta de onde há mais pontos
const [oeste, sul, leste, norte] = meta.limites, meio = candidatos.map((c) => c.lon).sort((a, b) => a - b)[candidatos.length >> 1], metade = 0.3 * (leste - oeste);
const mapa = new Mapa("mapa", meta, trabalho, { protegidas, aereo, temRampas: rampas.length > 0, vista: matchMedia("(max-width: 820px)").matches ? [meio - metade, sul, meio + metade, norte] : meta.limites });
window.explorador = { estado, mapa, trabalho, candidatos, rampas, morrotes, meta }; // para depurar e testar pelo console

let visiveis = [], aberto = null, vista = null, voou = false; // vista: onde o mapa estava antes de abrir um ponto
let antes = "baixa"; // no celular, a altura da folha antes de abrir um ponto
const folha = criaFolha($("painel"), $("puxador"), { cabecalho: () => (estado.aba === "ponto" && document.querySelector("#aba-ponto .nota-grande")) || $("conta"), aoParar: ajeita });
folha.olha($("conta").parentElement);
const detalhes = json("detalhes");
const LISTAS = ["explorar", "treino"], treino = () => estado.mundo === "treino";
let detalhesDeMorrote = null; // só quem abre um morrote baixa
const bytes = (t) => Uint8Array.from(atob(t), (x) => x.charCodeAt(0));
const clima = json("clima_grade").then((c) => ({ ...c, voa: bytes(c.voa), firme: bytes(c.firme) }));
/** Áreas protegidas e espaços aéreos em cima de um lugar. */
const zonas = (lat, lon) => ({ uc: contem(protegidas, lat, lon), ar: contem(aereo, lat, lon) });
const contem = (g, lat, lon) => g.features.filter((f) => dentro(f.geometry, lon, lat)).map((f) => f.properties);
// restrito: espaço aéreo que já pega a decolagem, e não só o teto da térmica; conhecida: a versão pública traz só o sim ou não
candidatos.forEach((c) => { c.tipo = "candidato"; c.conhecida ??= c.rampa_perto_dist <= 500; c.restrito = contem(aereo, c.lat, c.lon).some((a) => a.piso_m < c.altitude + 300); });

const indiceHora = () => (estado.previsao ? estado.previsao.indice(estado.dia, estado.hora) : -1);
const ventoDe = (p, t = indiceHora()) => {
  if (t < 0) return null;
  const v = estado.previsao.em(p.lat, p.lon, t), frentes = p.frentes ?? [p.frente], perfil = p.tipo === "morrote" ? TREINO : PERFIS[estado.perfil];
  return { ...v, classe: classifica(v, frentes, perfil), porque: motivo(v, frentes, perfil) };
};

function pontosNoMapa() {
  const previsao = estado.modo === "previsao" && estado.previsao;
  const ordemClasse = { boa: 0, aceitavel: 1, fraca: 2, ruim: 3 };
  mapa.pontos("morrotes", !treino() ? [] : visiveis.map((m) => {
    const classe = previsao ? ventoDe(m).classe : faixaTreino(m.nota);
    return { lat: m.lat, lon: m.lon, props: { id: m.id, icone: `m|${classe}|${m.frentes.join(",")}`, giro: 0, classe, ordem: (previsao ? 1000 * ordemClasse[classe] : 0) - m.nota } };
  }));
  mapa.pontos("candidatos", treino() ? [] : visiveis.map((c) => {
    const classe = previsao ? ventoDe(c).classe : faixaNota(c.nota);
    return { lat: c.lat, lon: c.lon, props: { id: c.id, icone: `d|${classe}|0`, giro: c.frente, classe, ordem: (previsao ? 1000 * ordemClasse[classe] : 0) - c.nota } };
  }));
  mapa.pontos("rampas", treino() ? [] : rampas.map((r) => {
    const classe = previsao ? ventoDe(r).classe : "rampa";
    return { lat: r.lat, lon: r.lon, props: { id: r.id, nome: r.nome, icone: `r|${classe}|${r.frentes.join(",")}`, giro: 0, classe, ordem: (previsao ? 1000 * ordemClasse[classe] : 0) - r.voos } };
  }));
  mapa.mostra("vento", Boolean(previsao));
  mapa.simbolos(Boolean(previsao), treino());
  if (previsao) {
    const p = estado.previsao, t = indiceHora(), setas = [];
    for (let i = 0; i < p.nl; i += 1) for (let j = 0; j < p.nc; j += 1) {
      const lat = p.lat0 - (i + 0.02) * p.passo, lon = p.lon0 + (j + 0.02) * p.passo, v = p.em(lat, lon, t);
      setas.push({ lat, lon, props: { giro: v.dir + 180, tamanho: 0.32 + Math.min(0.55, v.vel / 40) } });
    }
    mapa.pontos("vento", setas);
  }
}

const ORDENS = { nota: (a, b) => b.nota - a.nota, estrada: (a, b) => a.estrada - b.estrada, desnivel: (a, b) => b.desnivel - a.desnivel, perto: (a, b) => a.longe - b.longe };
function desenhaLista() {
  const itens = [...visiveis], lado = treino() ? estado.treino : estado, previsao = estado.modo === "previsao" && estado.previsao;
  if (lado.ordem === "vento" && estado.previsao) {
    const q = { boa: 0, aceitavel: 1, fraca: 2, ruim: 3 }, cl = new Map(itens.map((c) => [c, q[ventoDe(c).classe]]));
    itens.sort((a, b) => cl.get(a) - cl.get(b) || b.nota - a.nota);
  } else itens.sort(ORDENS[lado.ordem] ?? ORDENS.nota);
  const comum = {
    ordem: lado.ordem, modo: previsao ? "previsao" : "nota", vento: ventoDe, temVento: Boolean(estado.previsao), aoEscolher: abre, aoPassar: (c) => { if (!aberto) mapa.destaca(c); },
    aoOrdenar: (o) => { lado.ordem = o; if (o === "vento") modo("previsao"); desenhaLista(); },
  };
  if (treino()) {
    const f = estado.treino.filtros, centro = centroDe(f);
    listaMorrotes($("lista-treino"), itens, { ...comum, total: morrotes.length, centro });
    $("conta").textContent = itens.length ? `${itens.length === 1 ? "1 morrote" : `${num(itens.length)} morrotes`}${centro ? ` até ${num(f.raio)} km de ${centro}` : " na região"}` : "Nenhum morrote passa nesses filtros";
    return;
  }
  lista($("lista"), itens, { ...comum, total: candidatos.length, cidade: estado.filtros.cidade });
  // a linha que fica à vista com a folha do celular baixa
  $("conta").textContent = estado.modo === "previsao" ? "A trovoada só aparece ao abrir o ponto" : itens.length ? `${itens.length === 1 ? "1 ponto" : `${num(itens.length)} pontos`} para visitar antes de voar` : "Nenhum ponto passa nesses filtros";
}

/** Quanto do pé do mapa está tampado: pela barra de tempo ou, no celular, pela folha e pela barra que flutua acima dela. Os créditos e a escala ficam logo acima, e o pouso aberto não pode ficar embaixo. */
function ajeita() {
  const barra = $("tempo").offsetHeight;
  mapa.coberto = folha.ativa ? Math.max(folha.tampa, folha.baixa + barra + 8) : barra;
  document.documentElement.style.setProperty("--tempo", `${Math.round(mapa.coberto)}px`);
  if (mapa.alvo) mapa.garante(mapa.alvo);
}

/** Refaz filtro, nota, mapa, lista e barra de tempo. Agrupa chamadas seguidas dos controles. */
let agendado = 0;
function atualiza() {
  cancelAnimationFrame(agendado);
  agendado = requestAnimationFrame(() => {
    if (treino()) {
      if (!centroDe(estado.treino.filtros) && estado.treino.ordem === "perto") estado.treino.ordem = "nota";
      visiveis = filtraMorrotes(morrotes, estado.treino.filtros);
    } else {
      recalcula(candidatos, estado.pesos);
      if (!estado.filtros.cidade && estado.ordem === "perto") estado.ordem = "nota";
      visiveis = filtra(candidatos, estado.filtros);
    }
    pontosNoMapa(); desenhaLista(); barraDeTempo();
  });
}

function modo(m) { estado.modo = m; pontosNoMapa(); desenhaLista(); barraDeTempo(); }
function vaiPara(dia, hora) {
  estado.dia = dia; estado.hora = hora;
  if (estado.modo !== "previsao") estado.modo = "previsao";
  pontosNoMapa(); desenhaLista(); barraDeTempo(); aberto?.tempo();
}

let diaNaBarra = null; // dia escolhido no último desenho da barra
/** Barra dos sete dias: cada coluna é uma hora, a altura é a parte dos pontos com vento de frente. */
function barraDeTempo() {
  const alvo = $("tempo"), prev = estado.previsao;
  alvo.dataset.modo = estado.modo;
  const opcao = (v, t) => h("button", { "aria-pressed": estado.modo === v, disabled: v === "previsao" && !prev, onclick: () => modo(v) }, t);
  const topo = h("div", { className: "tempo-topo" },
    h("div", { className: "campo" }, h("span", { className: "so-largo" }, "Colorir por "), h("div", { className: "segmento", role: "group", "aria-label": "Cor dos pontos no mapa" }, opcao("nota", "nota"), opcao("previsao", "vento previsto"))),
    h("p", { className: "estado" }, prev?.velho ? h("b", { className: "velha" }, `Sem conexão. Previsão de ${agoraAqui(prev.quando).texto}. `) : null, frase(),
      prev ? [" ", h("a", { href: "https://open-meteo.com/", target: "_blank", rel: "noopener", title: "Weather data by Open-Meteo.com" }, "Open-Meteo.com")] : null),
    treino() ? h("label", { className: "campo" }, `Treino, até ${TREINO.vento} km/h`) : h("label", { className: "campo" }, h("span", { className: "so-largo" }, "Piloto "), h("select", { "aria-label": "Limite de vento do piloto", onchange: (e) => { estado.perfil = e.target.value; pontosNoMapa(); desenhaLista(); barraDeTempo(); aberto?.tempo(); } }, Object.entries(PERFIS).map(([k, p]) => h("option", { value: k, selected: k === estado.perfil }, `${p.nome.toLowerCase()}, ${p.vento} km/h`)))));
  if (!prev) return poe(alvo, topo);
  const todos = treino() ? visiveis : [...visiveis, ...rampas], quem = treino() ? "morrotes" : "pontos", agora = agoraAqui(), horas = [];
  prev.dias.forEach((dia) => HORAS.forEach((hora) => {
    let boas = 0, meias = 0;
    const t = prev.indice(dia, hora);
    for (const p of todos) { const c = ventoDe(p, t).classe; if (c === "boa") boas++; else if (c === "aceitavel") meias++; }
    horas.push({ dia, hora, n: [boas, meias], boas: 100 * boas / (todos.length || 1), meias: 100 * meias / (todos.length || 1) });
  }));
  // a barra cheia vale a melhor hora da semana, para dar para comparar mesmo em semana ruim
  const cheia = Math.max(20, ...horas.map((x) => x.boas + x.meias));
  const coluna = (x) => {
    const texto = `${rotuloDia(x.dia)}, ${x.hora}h: ${num(x.boas)}% dos ${quem} com vento bom e ${num(x.meias)}% com vento meio de lado ou no limite`;
    return h("button", { className: `coluna${x.dia === agora.dia && x.hora < agora.hora ? " passou" : ""}${x.dia === agora.dia && x.hora === agora.hora ? " agora" : ""}`, title: texto, "aria-label": texto, "aria-pressed": estado.modo === "previsao" && x.dia === estado.dia && x.hora === estado.hora, onclick: () => vaiPara(x.dia, x.hora) },
      h("i", { className: "meia", style: { height: `${100 * x.meias / cheia}%` } }), h("i", { className: "boa", style: { height: `${100 * x.boas / cheia}%` } }));
  };
  const nomeDia = (dia) => `${dia === agora.dia ? "hoje, " : dia === agoraAqui(Date.now() + 864e5).dia ? "amanhã, " : ""}${rotuloDia(dia)}${estado.modo === "previsao" && dia === estado.dia ? `, ${estado.hora}h` : ""}`;
  // no celular a frase some e a legenda vai na linha do dia, com a conta da hora escolhida
  const legendaDia = (dia) => {
    const n = dia === estado.dia ? horas.find((x) => x.dia === dia && x.hora === estado.hora)?.n : null;
    return h("span", { className: "dia-legenda so-cel" }, marca("var(--boa)", n ? `${num(n[0])} ${n[0] === 1 ? "bom" : "bons"}` : "bom"), marca("var(--aceitavel)", n ? `${num(n[1])} no limite` : "no limite"));
  };
  const rolado = alvo.querySelector(".dias")?.scrollLeft;
  const dias = h("div", { className: "dias" }, prev.dias.map((dia) => h("div", { className: "dia" }, h("span", { className: "dia-nome" }, nomeDia(dia)), legendaDia(dia),
    h("div", { className: "horas" }, horas.filter((x) => x.dia === dia).map(coluna)), h("div", { className: "horas marcas", "aria-hidden": "true" }, HORAS.map((x) => h("span", {}, [8, 12, 18].includes(x) ? `${x}h` : ""))))));
  poe(alvo, topo, dias);
  // no celular a barra rola de lado: fica onde estava, a não ser que o dia escolhido tenha mudado e esteja fora da vista
  const quadro = dias.children[prev.dias.indexOf(estado.dia)], x = quadro ? quadro.offsetLeft - dias.offsetLeft : 0;
  const aVista = rolado !== undefined && x >= rolado - 2 && x + (quadro?.offsetWidth ?? 0) <= rolado + dias.clientWidth + 2;
  dias.scrollLeft = rolado === undefined || (estado.dia !== diaNaBarra && !aVista) ? x : rolado;
  diaNaBarra = estado.dia;
}

function frase() {
  if (estado.erroPrevisao) return h("b", { className: "velha" }, "A previsão de vento não carregou. O mapa tenta de novo a cada 10 minutos.");
  if (!estado.previsao) return "Carregando a previsão de vento.";
  if (estado.modo !== "previsao") return [treino() ? "Morrotes com vento " : "Pontos com vento ", marca("var(--boa)", "bom"), " e ", marca("var(--aceitavel)", "no limite"), h("span", { className: "so-largo" }, ", hora a hora. Clique em uma hora"), "."];
  const c = { boa: 0 }, r = { boa: 0 };
  for (const p of visiveis) if (ventoDe(p).classe === "boa") c.boa++;
  if (treino()) return `${rotuloDia(estado.dia)}, ${estado.hora}h: vento bom em ${num(c.boa)} ${c.boa === 1 ? "morrote" : "morrotes"}. A trovoada só aparece ao abrir o morrote.`;
  for (const p of rampas) if (ventoDe(p).classe === "boa") r.boa++;
  return `${rotuloDia(estado.dia)}, ${estado.hora}h: vento bom em ${num(c.boa)} pontos novos${rampas.length ? ` e ${num(r.boa)} rampas conhecidas` : ""}. A trovoada só aparece ao abrir o ponto.`;
}

/** Troca a lista que está no mapa: encostas de decolagem ou morrotes de treino. */
function mundo(qual) {
  if (estado.mundo === qual) return;
  estado.mundo = qual;
  atualiza();
}

function aba(qual) {
  estado.aba = qual;
  if (LISTAS.includes(qual)) mundo(qual);
  for (const k of ["explorar", "treino", "ponto", "rampas", "metodo"]) $(`aba-${k}`).hidden = k !== qual;
  document.querySelectorAll(".abas button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.aba === (qual === "ponto" ? estado.mundo : qual)));
  if (qual === "rampas") paginaRampas($("aba-rampas"), meta);
  if (qual === "metodo") paginaMetodo($("aba-metodo"), meta, candidatos, rampas, morrotes);
  document.body.dataset.aba = qual;
}

/** Horas do ano sem impedimento e com vento firme de frente, no ponto da grade e na frente mais próximos. */
async function climaGrade(lat, lon, frente) {
  const { forma: [nl, nc, ns, nm, nh], lat0, lon0, passo, voa, firme } = await clima;
  const i = Math.min(nl - 1, Math.max(0, Math.round((lat0 - lat) / passo))), j = Math.min(nc - 1, Math.max(0, Math.round((lon - lon0) / passo))), s = Math.round(frente / 22.5) % 16;
  const tira = (dados) => Array.from({ length: nm }, (_, m) => Array.from({ length: nh }, (_, k) => dados[(((i * nc + j) * ns + s) * nm + m) * nh + k]));
  return { voa: tira(voa), firme: tira(firme) };
}

/** Fecha o ponto. De volta à lista, o mapa retoma a vista de antes. */
function fecha(destino) {
  const altura = !LISTAS.includes(destino) ? "alta" : aberto ? antes : "meia";
  aberto?.fecha(); aberto = null; mapa.alvo = null;
  aba(destino); folha.vai(altura);
  if (LISTAS.includes(destino) && voou && vista) mapa.gl.easeTo({ ...vista, duration: 700 });
  vista = null;
}
/** Sai do ponto por um botão da página. Aberto pela lista, ele tem um passo próprio no histórico, que se desfaz aqui. */
function sai(destino) {
  if (aberto) history.state?.ponto ? history.back() : history.replaceState(null, "", location.pathname);
  fecha(destino);
}

function abre(p, voa = true, novo = true) {
  // um passo novo no histórico: assim o Voltar do celular fecha o ponto em vez de sair da página
  const passo = novo && !aberto ? "pushState" : "replaceState";
  if (!aberto) vista = { center: mapa.gl.getCenter(), zoom: mapa.gl.getZoom(), pitch: mapa.gl.getPitch(), bearing: mapa.gl.getBearing() };
  if (!aberto) antes = folha.pos;
  aberto?.fecha();
  const morrote = p.tipo === "morrote";
  mundo(morrote ? "treino" : "explorar"); mapa.aproxima(morrote);
  aba("ponto");
  $("aba-ponto").scrollTop = 0;
  history[passo](passo === "pushState" ? { ponto: true } : history.state, "", endereco(p));
  voou = voa;
  // com pouso já conhecido, enquadra na hora; senão espera a análise achar um
  const mostra = () => {
    const pouso = p.pouso_lat ? [[p.pouso_lon, p.pouso_lat]] : null, aqui = [p.lon, p.lat];
    if (voa) mapa.enquadra([aqui, ...(pouso ?? [[p.lon + 0.015, p.lat + 0.012], [p.lon - 0.015, p.lat - 0.012]])]);
    else mapa.garante([aqui, ...(pouso ?? [])]);
  };
  const comum = { estado, meta, trabalho, mapa, zonas, aoHora: vaiPara, voltar: () => sai(estado.mundo) };
  aberto = morrote ? painelDoMorrote($("aba-ponto"), p, { ...comum, detalhes: detalhesDeMorrote ??= json("morrotes_detalhes") })
    : painelDoPonto($("aba-ponto"), p, { ...comum, detalhes, climaGrade, aoAnalisar: mostra });
  folha.olha(document.querySelector("#aba-ponto .cabeca")); folha.vai("meia"); // antes de enquadrar: a folha diz quanto do mapa sobra
  if (p.pouso_lat) mostra();
}

// abas, filtros e primeira lista
document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => sai(b.dataset.aba)));
// no celular os filtros começam fechados, para a lista aparecer sem rolar
const largo = matchMedia("(min-width: 821px)"), caixa = (titulo, dentro) => h("details", { className: "caixa-filtros", open: largo.matches }, h("summary", {}, titulo), dentro);
const caixaFiltros = caixa("Filtros e pesos", filtros(estado, atualiza)), caixaTreino = caixa("Filtros", filtrosDeMorrote(estado.treino, atualiza));
largo.addEventListener("change", () => { caixaFiltros.open = caixaTreino.open = largo.matches; });
$("aba-explorar").replaceChildren(
  h("p", { className: "abre so-cel" }, "Encostas com pouso ao alcance sem térmica e estrada perto. Toque no mapa para testar outra."),
  h("p", { className: "abre so-largo" }, "Encostas parecidas com as rampas que já funcionam, com pouso alcançável sem térmica e estrada perto. São lugares para visitar antes de voar: ninguém conferiu ainda o dono, os fios, a cerca nem o pouso."),
  h("p", { className: "so-largo" }, "Clique em qualquer lugar do mapa para testar uma encosta sua.", meta.publico ? " Se você conhece um dos pontos, abra e mande sua avaliação." : ""),
  caixaFiltros, h("div", { id: "lista" }), h("p", { className: "ligacoes" }, h("button", { className: "ligacao", onclick: () => gpx(visiveis) }, "Baixar estes pontos em GPX")));
$("aba-treino").replaceChildren(
  h("p", { className: "abre so-cel" }, "Morro baixo de pasto, com campo no pé e estrada perto, para inflar, treinar e dar aula."),
  h("p", { className: "abre so-largo" }, "Morro baixo de pasto, com campo no pé e estrada na porta, para inflar, treinar vela nova e dar aula. São lugares para visitar: falta falar com o dono e ver de perto o fio, a cerca e o chão."),
  caixaTreino, h("div", { id: "lista-treino" }), h("p", { className: "ligacoes" }, h("button", { className: "ligacao", onclick: () => gpx(visiveis) }, "Baixar estes morrotes em GPX")));

// a altura da barra de tempo muda com a largura da tela, quando a previsão chega e, no celular, com o modo
new ResizeObserver(ajeita).observe($("tempo"));
await mapa.pronto;
mapa.controles($("camadas"));
atualiza();
folha.vai(); // o mapa abriu: no celular, a folha desce e deixa a tela para ele

/** Abre o lugar do endereço: a rampa ou o candidato mais perto, até 50 m, ou o lugar exato; no morrote, o mais perto até 300 m. "#morrotes" abre a lista deles. Sem lugar no endereço, volta para a lista. */
function abreEndereco() {
  const pedido = /(ponto|morrote)=(-?[\d.]+),(-?[\d.]+)/.exec(location.hash);
  const alvo = pedido && { lat: Number(pedido[2]), lon: Number(pedido[3]) };
  const abreMorrotes = () => { history.replaceState(history.state, "", location.pathname); fecha("treino"); };
  if (location.hash === "#morrotes") return abreMorrotes();
  if (!alvo || !Number.isFinite(alvo.lat + alvo.lon)) { if (aberto) fecha(estado.mundo); return; }
  const perto = (pontos, ate) => pontos.map((p) => [km(p, alvo), p]).filter(([d]) => d < ate).sort((a, b) => a[0] - b[0])[0]?.[1];
  if (pedido[1] === "morrote") { const m = perto(morrotes, 0.3); return m ? abre(m, true, false) : abreMorrotes(); }
  abre(perto([...rampas, ...candidatos], 0.05) ?? { tipo: "livre", ...alvo, frente: 0, altitude: 0, semFrente: true }, true, false);
}
window.addEventListener("hashchange", abreEndereco);
abreEndereco();

// cliques: primeiro ponto ou rampa; no vazio, testa o lugar
const gl = mapa.gl, POR_CAMADA = { candidatos, rampas, morrotes }, CLICAVEIS = Object.keys(POR_CAMADA);
const lugarDe = (f) => POR_CAMADA[f.layer.id].find((p) => p.id === f.properties.id);
const acha = (e, folga = 4) => gl.queryRenderedFeatures([[e.point.x - folga, e.point.y - folga], [e.point.x + folga, e.point.y + folga]], { layers: CLICAVEIS })[0];
let toque = 0;
for (const e of ["dblclick", "zoomstart", "dragstart"]) gl.on(e, () => clearTimeout(toque)); // toque duplo aproxima o mapa, não escolhe lugar
gl.on("click", (e) => {
  clearTimeout(toque);
  if (folha.ativa && folha.pos === "alta") return folha.vai("meia"); // com a folha inteira, tocar na faixa de mapa que sobra é querer ver o mapa
  const f = acha(e, 6);
  if (f) return abre(lugarDe(f));
  if (treino()) return; // no mapa de morrotes o clique no vazio não testa encosta
  toque = setTimeout(() => abre({ tipo: "livre", lat: e.lngLat.lat, lon: e.lngLat.lng, frente: 0, altitude: 0, semFrente: true }, gl.getZoom() < 11), 300);
});

// leitura do terreno sob o cursor e nome do ponto
const grupo = Object.fromEntries(Object.entries(meta.classes).flatMap(([g, l]) => l.map((k) => [k, g])));
let ultimoCursor = 0;
gl.on("mousemove", async (e) => {
  const f = acha(e);
  gl.getCanvas().style.cursor = f ? "pointer" : treino() ? "" : "crosshair";
  const vez = ++ultimoCursor;
  await new Promise((ok) => setTimeout(ok, 40));
  if (vez !== ultimoCursor) return;
  if (f) {
    const p = lugarDe(f), v = estado.modo === "previsao" ? ventoDe(p) : null;
    $("leitura").hidden = false;
    $("leitura").textContent = `${nomeDo(p)}: ${v ? `${CLASSES[v.classe].nome.toLowerCase()}, ${num(v.vel)} km/h de ${SIGLAS[setorDe(v.dir)]}, rajada ${num(v.rajada)}` : p.tipo === "rampa" ? `rampa conhecida, ${num(p.voos)} voos` : `nota ${num(p.nota)}${p.tipo === "morrote" ? `, ${num(p.desnivel)} m de altura` : ""}`}`;
    return;
  }
  const l = await trabalho("leitura", { lat: e.lngLat.lat, lon: e.lngLat.lng });
  if (vez !== ultimoCursor) return;
  $("leitura").hidden = !l;
  if (l) $("leitura").textContent = `${num(l.altitude)} m, ${Math.round(Math.atan(l.declividade / 100) * 180 / Math.PI)} graus para ${SIGLAS[setorDe(l.frente)]}, ${NOME_USO[grupo[l.uso]] ?? "outro uso"}${l.exigido < 9 ? `, pouso a ${num(l.exigido, 1)}:1` : ""}`;
});
gl.getCanvas().addEventListener("mouseleave", () => { ultimoCursor++; $("leitura").hidden = true; });

/** Busca a previsão da região e escolhe a próxima janela de voo quando ainda não há dia escolhido ou ele já passou. */
async function carregaPrevisao() {
  try {
    const p = await new PrevisaoRegional(meta.limites).carrega(), { hora } = agoraAqui();
    estado.previsao = p; estado.erroPrevisao = null;
    if (!p.dias.includes(estado.dia)) {
      const amanha = hora >= 16 && p.dias.length > 1;
      estado.dia = p.dias[amanha ? 1 : 0];
      estado.hora = amanha || hora < 10 ? 12 : Math.min(17, hora + 1);
    }
  } catch (e) { console.warn(e); estado.previsao = null; estado.erroPrevisao = true; estado.modo = "nota"; }
  pontosNoMapa(); desenhaLista(); barraDeTempo(); aberto?.tempo();
}
await carregaPrevisao();
// página que fica aberta: troca a previsão quando ela vence ou o dia vira
const renova = () => { if (document.visibilityState === "visible" && (!estado.previsao || estado.previsao.vencida())) carregaPrevisao(); };
document.addEventListener("visibilitychange", renova);
setInterval(renova, 10 * 60000);
