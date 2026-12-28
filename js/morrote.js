// Morrote: morro baixo com campo no pé e estrada na porta, para inflar, treinar vela nova e dar aula. Filtros, lista e painel.
import { h, poe, marca, disco, raio, SIGLAS, NOMES, setorDe, num, metros, distancia, graus, nomeDo, km } from "./util.js";
import { CIDADES, pecas, rol, rosaDeLados, ventoNaHora } from "./lista.js";
import { CLASSES, HORAS, TREINO, agoraAqui, termica } from "./previsao.js";
import { ano, avaliacao, baixaGpx, fato, fora, openMeteo, rosa, rotuloDia, secao, semana } from "./ponto.js";
import * as G from "./graficos.js";

const ALTURAS = { todas: ["qualquer altura", 0, 999], baixo: ["até 35 m, para inflar e aula", 0, 35], alto: ["mais de 35 m, para voo curto", 36, 999] };
const PISO = { unpaved: "de terra", ground: "de terra", dirt: "de terra", earth: "de terra", gravel: "de terra", compacted: "de terra", paved: "asfaltada", asphalt: "asfaltada" };
const VIA = { track: "caminho de fazenda", service: "via de serviço", residential: "rua", trunk: "rodovia", primary: "rodovia", secondary: "rodovia" };

export const filtrosDeTreino = () => ({ setores: new Set(Array(8).keys()), estrada: 100, altura: "todas", limpo: false, cidade: "Barra Mansa", aqui: null, raio: 50 });
export const faixaTreino = (n) => (n >= 86 ? "n4" : n >= 82 ? "n3" : n >= 79 ? "n2" : "n1");
/** Nome do centro da busca, para as frases. */
export const centroDe = (f) => (f.aqui ? "você" : f.cidade);

/** Lados de vento que servem, em ordem, começando depois do maior vão: "NO, N e NE", e não "N, NE e NO". */
export function ventosQueServem(p, nomes = SIGLAS) {
  const tem = new Set(p.frentes.map(setorDe));
  if (tem.size === 8) return "qualquer lado";
  let inicio = 0, maior = 0;
  for (const k of tem) { let vao = 0; while (!tem.has((k + 7 - vao) % 8)) vao++; if (vao > maior) { maior = vao; inicio = k; } }
  const l = [...Array(8).keys()].map((k) => (inicio + k) % 8).filter((k) => tem.has(k)).map((k) => nomes[k]);
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0];
}
const via = (p) => (p.estrada_tipo === "track" ? VIA.track : `${VIA[p.estrada_tipo] ?? "estrada"}${PISO[p.estrada_piso] ? ` ${PISO[p.estrada_piso]}` : ""}`);
/** A que distância fica a estrada, e de que ponta do morro. */
const estradaA = (p) => { const onde = p.estrada_onde === "alto" ? "alto" : "pé"; return p.estrada < 45 ? `no ${onde}` : `a ${distancia(p.estrada)} do ${onde}`; };

export function filtraMorrotes(lista, f) {
  const centro = f.aqui ?? (f.cidade && { lat: CIDADES[f.cidade][0], lon: CIDADES[f.cidade][1] }), [, baixo, alto] = ALTURAS[f.altura];
  return lista.filter((m) => {
    m.longe = centro ? km(centro, m) : null;
    return m.frentes.some((a) => f.setores.has(setorDe(a))) && m.estrada <= f.estrada && m.desnivel >= baixo && m.desnivel <= alto && (!f.limpo || m.parecer === "serve") && (!centro || m.longe <= f.raio);
  });
}

const ondeEstou = () => new Promise((ok, falha) => {
  if (!navigator.geolocation) return falha(new Error("sem localização"));
  navigator.geolocation.getCurrentPosition(({ coords: c }) => ok({ lat: c.latitude, lon: c.longitude }), falha, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});

/** Painel de filtros. Chama ao() sempre que algo muda. */
export function filtrosDeMorrote(treino, ao) {
  const f = treino.filtros, { regua, caixa } = pecas(f, ao), aviso = h("p", { className: "rotulo", role: "status" });
  const raioDe = regua("Até", "raio", 5, 120, 5, (v) => `${v} km`);
  const escolhe = async (e) => {
    const valor = e.target.value;
    aviso.textContent = "";
    if (valor === "aqui") {
      aviso.textContent = "Procurando onde você está.";
      try { f.aqui = await ondeEstou(); aviso.textContent = ""; }
      catch { aviso.textContent = "Não consegui a sua posição. Libere a localização no navegador e escolha de novo."; e.target.value = f.cidade ?? ""; return; }
    } else { f.aqui = null; f.cidade = valor || null; }
    raioDe.hidden = !centroDe(f);
    ao();
  };
  return h("section", { className: "filtros" },
    h("div", { className: "filtro-duplo" },
      h("div", {}, h("p", { className: "rotulo" }, "Serve com vento de"), rosaDeLados(f, ao, "Lados de onde vem o vento")),
      h("div", {},
        h("label", { className: "campo" }, "Perto de ", h("select", { onchange: escolhe }, h("option", { value: "aqui" }, "onde estou agora"), Object.keys(CIDADES).map((c) => h("option", { value: c, selected: f.cidade === c }, c)), h("option", { value: "" }, "qualquer lugar"))),
        raioDe, regua("Estrada", "estrada", 30, 180, 10, (v) => `até ${num(v)} m`),
        h("label", { className: "campo" }, "Altura ", h("select", { onchange: (e) => { f.altura = e.target.value; ao(); } }, Object.entries(ALTURAS).map(([k, [nome]]) => h("option", { value: k, selected: f.altura === k }, nome)))))),
    aviso, h("div", { className: "filtro-linha" }, caixa("Só os que aparecem limpos na imagem de satélite", "limpo")));
}

export function listaMorrotes(alvo, itens, { ordem, modo, total, vento, temVento, aoEscolher, aoOrdenar, aoPassar, centro }) {
  const linha = (m) => {
    const v = modo === "previsao" ? vento(m) : null;
    return h("li", {}, h("button", { className: "item", onclick: () => aoEscolher(m), onmouseenter: () => aoPassar(m), onmouseleave: () => aoPassar(null) },
      disco(m.frentes, { lado: 34, cor: `var(--${v ? v.classe : faixaTreino(m.nota)})` }),
      h("span", { className: "nome" }, nomeDo(m)), h("span", { className: "valor" }, v ? CLASSES[v.classe].nome : num(m.nota)),
      h("span", { className: "sub" }, `${m.municipio} ${m.uf}${centro ? `, a ${num(m.longe)} km de ${centro}` : ""}`, h("br"),
        v ? ventoNaHora(v) : `${metros(m.desnivel)} de altura, ${via(m)} ${estradaA(m)}`, h("br"), `Serve com vento de ${ventosQueServem(m)}`)));
  };
  rol(alvo, itens, {
    titulo: itens.length === 1 ? "1 morrote" : `${num(itens.length)} morrotes`, ordem, temVento, aoOrdenar, linha,
    ordens: [["nota", "nota"], ["vento", "vento na hora"], ...(centro ? [["perto", "distância"]] : []), ["estrada", "estrada mais perto"], ["desnivel", "mais alto"]],
    vazio: `Nenhum dos ${num(total)} morrotes passa nesses filtros. Aumente o raio ou a distância da estrada.`,
  });
}

/** Monta o painel e devolve funções para atualizar quando a hora muda. */
export function painelDoMorrote(alvo, p, { estado, meta, mapa, detalhes, zonas, voltar, aoHora }) {
  const lat = p.lat.toFixed(6), lon = p.lon.toFixed(6), noAlto = p.estrada_onde === "alto", centro = centroDe(estado.treino.filtros);
  const E = Object.fromEntries(["semana", "vento", "perfil", "ano", "cuidados"].map((k) => [k, h("div", { className: { vento: "grafico", perfil: "grafico" }[k] ?? k })]));
  const tituloVento = h("h4", {}), alerta = h("p", { className: "alerta" }), curto = h("span", { className: "curto alerta" }), voo = h("p", {});
  let vivo = true, ceu = null;

  const cuidados = () => {
    const c = [], z = zonas(p.lat, p.lon), nomes = (l) => [...new Set(l.map((u) => u.nome))].join(", ");
    const baixas = z.ar.filter((a) => a.piso_m < p.altitude + 100);
    if (baixas.length) c.push([baixas.some((a) => a.tipo === "Proibida") ? "Voo proibido" : "Espaço aéreo restrito", `${baixas.map((a) => `${a.tipo} ${a.nome}, ${a.piso_m ? `a partir de ${metros(a.piso_m)} de altitude` : "a partir do chão"}`).join("; ")}. Confira no DECEA e com o clube local.`]);
    if (p.fio < 200) c.push(["Rede elétrica perto", `Linha mapeada a ${distancia(p.fio)} da faixa de voo.`]);
    if (p.casa < 100) c.push(["Casa perto", `Há construção a uns ${distancia(p.casa)} da faixa de voo.`]);
    if (VIA[p.estrada_tipo] === "rodovia") c.push(["Estrada movimentada", "O acesso é por rodovia. Veja onde dá para parar fora do acostamento."]);
    if (p.pista < 5000) c.push(["Pista de avião perto", `Há pista mapeada a ${distancia(p.pista)}. Confira se está em uso antes de treinar.`]);
    if (p.morro_frente > 0.07) c.push(["Morro mais alto na frente", `A ${distancia(p.morro_frente_dist)}. Pode fazer sombra de vento e turbulência.`]);
    if (z.uc.length || p.uc.length) c.push(["Dentro de área de proteção", `${z.uc.length ? nomes(z.uc) : p.uc.join(", ")}. Confira se há regra para voo livre.`]);
    poe(E.cuidados, c.length ? secao("Cuidados neste morrote", h("dl", {}, c.map(([t, d]) => [h("dt", {}, t), h("dd", {}, d)]))) : null);
  };

  const tempo = () => {
    const prev = estado.previsao;
    alerta.textContent = curto.textContent = "";
    if (!prev) { tituloVento.textContent = ""; poe(E.vento); return poe(E.semana, h("p", { className: "vazio" }, estado.erroPrevisao ? "A previsão não carregou agora. O mapa tenta de novo a cada 10 minutos." : "Carregando a previsão.")); }
    poe(E.semana, prev.velho ? h("p", { className: "velha" }, `Sem conexão. Previsão de ${agoraAqui(prev.quando).texto}.`) : null, semana(p, estado, aoHora, ceu, TREINO),
      h("p", { className: "legenda-alcance" }, marca("var(--boa-clara)", "vento bom"), marca("var(--aceitavel-clara)", "atenção"), marca("var(--fraca-clara)", "fraco, para inflar"), marca("var(--ruim-clara)", "não dá"), h("span", { className: "marca" }, raio(), "risco alto de trovoada")));
    tituloVento.textContent = `Vento em ${rotuloDia(estado.dia)}`;
    G.ventoDoDia(E.vento, HORAS, HORAS.map((x) => prev.em(p.lat, p.lon, prev.indice(estado.dia, x))), TREINO, estado.hora);
    const t = ceu?.horas.find((s) => s.tempo === `${estado.dia}T${String(estado.hora).padStart(2, "0")}:00`);
    alerta.textContent = t?.trovoada ? `${t.trovoada === 2 ? "Risco alto de trovoada" : "Ar instável, atenção a trovoada"} em ${rotuloDia(estado.dia)} às ${estado.hora}h.` : "";
    curto.textContent = t?.trovoada ? `${t.trovoada === 2 ? "Risco alto de trovoada" : "Ar instável"} às ${estado.hora}h` : "";
  };

  const lados = ventosQueServem(p, NOMES), acesso = `${via(p)} ${estradaA(p)}${p.estrada_nome ? ` (${p.estrada_nome})` : ""}`;
  const E_previsao = secao("Próximos dias", h("p", {}, `Para treino, bom é de 5 a ${TREINO.ventoBom} km/h com rajada até ${TREINO.rajadaBoa}. Acima de ${TREINO.vento} km/h, ou de ${TREINO.rajada} na rajada, não dá.`), E.semana, tituloVento, E.vento, openMeteo(", do modelo ECMWF."));
  E.semana.style.marginTop = "8px";
  cuidados();
  poe(alvo,
    h("button", { className: "voltar", onclick: voltar }, h("span", { className: "so-largo" }, "Voltar para a lista"), h("span", { className: "so-cel" }, "Fechar")),
    h("div", { className: "cabeca" }, h("div", { className: "glifo" }, disco(p.frentes, { lado: 84, letras: true })), h("div", {}, h("h2", {}, nomeDo(p).replace(/, (\S+) km (ao?) (\S+)$/, ", $1\u00a0km\u00a0$2\u00a0$3")),
      h("div", { className: "nota-grande" }, h("span", {}, h("b", {}, num(p.nota)), " de 100"), curto), h("p", { className: "sub" }, `${p.municipio} ${p.uf}${centro && p.longe !== null && p.longe !== undefined ? `, a ${num(p.longe)} km de ${centro} em linha reta` : ""}.`))),
    h("p", { className: "aviso ressalva" }, "Lugar para visitar, não é morrote liberado. Falta falar com o dono e ver de perto o fio, a cerca e o chão."),
    alerta,
    h("p", { className: "resumo" }, `Morro de ${metros(p.desnivel)} com campo no pé. ${lados === "qualquer lado" ? "Tem descida para qualquer lado do vento." : `Serve com vento de ${lados}.`} ${acesso[0].toUpperCase()}${acesso.slice(1)}.`),
    p.parecer ? h("p", { className: "resumo" }, p.visto ? `Na imagem de satélite: ${p.visto}.` : "Na imagem de satélite, a descida e o campo aparecem limpos.") : null,
    h("dl", { className: "fatos" }, fato("Altura", metros(p.desnivel)), fato("Descida", metros(p.comprimento)), fato("Inclinação", `${graus(100 * p.media)}°, até ${graus(100 * p.maior)}°`),
      fato("Campo no pé", `${metros(2 * p.raio_chegada)} livres`), fato("Largura livre", `${metros(p.largura)}${p.largura >= 179 ? " ou mais" : ""}`), fato("Estrada", p.estrada < 45 ? "na porta" : distancia(p.estrada))),
    h("div", { className: "ligacoes" }, fora(`https://www.google.com/maps/dir/?api=1&destination=${noAlto || !p.pouso_lat ? `${lat},${lon}` : `${p.pouso_lat.toFixed(6)},${p.pouso_lon.toFixed(6)}`}`, "Como chegar"),
      fora(`https://earth.google.com/web/@${lat},${lon},${p.altitude}a,700d,35y,${Math.round((p.frente + 180) % 360)}h,60t,0r`, "Google Earth"), fora(`https://www.windy.com/${lat}/${lon}?${lat},${lon},12`, "Windy"), baixaGpx(p)),
    meta.publico ? h("p", {}, h("a", { className: "secundario avaliar", href: avaliacao(p, meta.endereco), target: "_blank", rel: "noopener" }, "Avaliar este morrote no WhatsApp")) : null,
    // na ordem de quem está na estrada: o que cuidar, o vento de hoje, a descida e o que olhar ao chegar
    E.cuidados, E_previsao,
    secao("Do alto até o campo", h("p", { className: "legenda-voo" }, h("span", { className: "traco" }), "vela de 8:1, sem vento"), E.perfil, voo),
    secao("Conferir no local", h("ul", { className: "conferir" }, ["Autorização do dono, para a descida, o campo e o lugar de parar", "Fio na beira da estrada e rede rural, que quase nunca estão no mapa", "Cerca, cupinzeiro, buraco, pedra e toco, na descida e no campo", "Gado solto e altura do capim", "Se o campo está seco: vale pisar antes", "Vento no alto e no pé, e turbulência atrás de mata ou de outro morro", "Espaço aéreo liberado para voo livre, com o DECEA ou o clube da região"].map((t) => h("li", {}, t)))),
    E.ano,
    secao("De onde vem a nota", h("dl", { className: "barras" }, [["Descida", p.nota_encosta], ["Campo", p.nota_chegada], ["Acesso", p.nota_acesso], ["Ventos", p.nota_ventos]].map(([n, v]) => [h("dt", {}, n), h("dd", {}, h("i", { style: { width: `${Math.max(1, v)}%` } }), h("b", {}, num(v)))])),
      h("p", { className: "rotulo" }, "Ventos: quanto mais lados servem, e quanto mais o vento daqui vem deles, maior a nota.", p.parecer === "cuidado" ? " Desconta 5% de quem tem algo a contornar na imagem." : "")));
  detalhes.then((d) => {
    if (!vivo) return;
    const { perfil, clima } = d[p.id], [toque] = G.perfilDoMorrote(E.perfil, perfil, [{ nome: "sem vento", planeio: 8 }]), dez = (x) => metros(Math.round(x / 10) * 10), passa = toque > p.alcance;
    voo.textContent = `Sem vento e sem freio, uma vela de 8:1 toca o chão a ${toque >= perfil.d.at(-1) ? "mais de" : "uns"} ${dez(toque)} do alto. O chão aparece livre até ${dez(p.alcance)}${passa ? ", então é preciso frear ou decolar de mais baixo" : ""}.`;
    poe(E.ano, secao("Vento de treino no ano", ano(clima, `vento de frente de 5 a ${TREINO.vento} km/h, rajada até ${TREINO.rajada} e sem chuva`, "bom para correr e inflar"), rosa(clima, p.frentes), openMeteo(". A conta olha só vento e chuva.")));
  }).catch((e) => { console.warn(e); if (vivo) voo.textContent = "O perfil e o vento do ano não carregaram agora."; });
  tempo(); // só depois de o painel estar na tela, para os gráficos saberem a largura
  const pouso = [p.pouso_lon, p.pouso_lat];
  mapa.destaca({ ...p, pouso, rota: [[p.lon, p.lat], pouso] }, faixaTreino(p.nota));
  termica(p.lat, p.lon).then((c) => { if (vivo) { ceu = c; tempo(); } }).catch((e) => console.warn(e));
  return { tempo, fecha() { vivo = false; mapa.destaca(null); } };
}
