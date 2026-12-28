// Filtros, notas e lista de candidatos, com as peças que a lista de morrotes também usa.
import { h, poe, svg, fatia, disco, deslizante, SIGLAS, NOMES, setorDe, num, metros, distancia, nomeDo, paredao, km } from "./util.js";
import { CLASSES } from "./previsao.js";

export const CIDADES = {
  "Barra Mansa": [-22.5443, -44.1714], "Volta Redonda": [-22.5231, -44.1042], Resende: [-22.4687, -44.4469], Itatiaia: [-22.4961, -44.5633], "Visconde de Mauá": [-22.3297, -44.5386],
  "Barra do Piraí": [-22.4706, -43.8256], Valença: [-22.2456, -43.7003], "Miguel Pereira": [-22.4539, -43.4689], "Angra dos Reis": [-23.0067, -44.3181],
};
const PARTES = [["terreno", "Terreno parecido com rampa"], ["pouso", "Pouso fácil sem térmica"], ["acesso", "Estrada perto"], ["vento", "Vento de frente ao longo do ano"]];

/** Média geométrica ponderada: um ponto péssimo em um quesito não se salva pelos outros. */
export function recalcula(lista, pesos) {
  const soma = Object.values(pesos).reduce((a, b) => a + b, 0) || 1;
  for (const c of lista) c.nota = Math.exp(PARTES.reduce((s, [k]) => s + pesos[k] * Math.log(Math.max(1, c[`nota_${k}`])), 0) / soma);
}

export const faixaNota = (n) => (n >= 70 ? "n4" : n >= 60 ? "n3" : n >= 50 ? "n2" : "n1");

export function filtra(lista, f) {
  const centro = f.cidade && { lat: CIDADES[f.cidade][0], lon: CIDADES[f.cidade][1] };
  return lista.filter((c) => {
    c.longe = centro ? km(centro, c) : null;
    return f.setores.has(setorDe(c.frente)) && c.estrada <= f.estrada && c.desnivel >= f.desnivel && c.planeio_exigido <= f.planeio
      && (!f.novos || !c.conhecida) && (!f.parque || !c.uc_integral) && (!f.aereo || !c.restrito) && (!centro || c.longe <= f.raio);
  });
}

/** Rosa em que se escolhem os lados. Chama ao() sempre que algo muda. */
export function rosaDeLados(f, ao, rotulo) {
  const rosa = svg("svg", { viewBox: "0 0 132 132", width: 132, height: 132, class: "rosa", role: "group", "aria-label": rotulo });
  const pinta = () => [...rosa.querySelectorAll("path")].forEach((p, k) => p.setAttribute("aria-pressed", f.setores.has(k)));
  SIGLAS.forEach((s, k) => {
    const troca = () => {
      // com tudo ligado, o primeiro clique escolhe só aquele lado; depois soma ou tira
      if (f.setores.size === 8) f.setores = new Set([k]);
      else f.setores.has(k) ? f.setores.delete(k) : f.setores.add(k);
      if (!f.setores.size) f.setores = new Set(SIGLAS.keys());
      pinta(); ao();
    };
    const a = k * Math.PI / 4;
    rosa.append(
      svg("path", { d: fatia(66, 66, 62, 45 * k, 21.5, 16), role: "button", tabindex: 0, "aria-label": NOMES[k], onclick: troca, onkeydown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), troca()) }),
      svg("text", { x: 66 + 44 * Math.sin(a), y: 66 - 44 * Math.cos(a), "text-anchor": "middle", "dominant-baseline": "central" }, s));
  });
  pinta();
  return rosa;
}

/** Régua e caixa de marcar presas a um campo dos filtros. */
export const pecas = (f, ao) => ({
  regua: (rotulo, chave, min, max, passo, texto, alvo = f) => {
    const saida = h("output", {}, texto(alvo[chave]));
    return h("label", { className: "regua" }, h("span", {}, rotulo, saida),
      deslizante({ min, max, step: passo, value: alvo[chave], oninput: (e) => { alvo[chave] = Number(e.target.value); saida.textContent = texto(alvo[chave]); ao(); } }));
  },
  caixa: (rotulo, chave) => h("label", { className: "caixa" }, h("input", { type: "checkbox", checked: f[chave], onchange: (e) => { f[chave] = e.target.checked; ao(); } }), rotulo),
});

/** Painel de filtros. Chama ao() sempre que algo muda. */
export function filtros(estado, ao) {
  const f = estado.filtros, { regua, caixa } = pecas(f, ao);
  const raio = regua("Até", "raio", 10, 120, 5, (v) => `${v} km`);
  raio.hidden = !f.cidade;
  return h("section", { className: "filtros" },
    h("div", { className: "filtro-duplo" },
      h("div", {}, h("p", { className: "rotulo" }, "Encosta virada para"), rosaDeLados(f, ao, "Lados para onde a encosta olha")),
      h("div", {},
        regua("Planeio exigido", "planeio", 3, 6.5, 0.5, (v) => `até ${num(v, v % 1 ? 1 : 0)}:1`),
        regua("Desnível até o pouso", "desnivel", 150, 1000, 50, (v) => `${num(v)} m ou mais`),
        regua("Da estrada à decolagem", "estrada", 50, 1000, 50, (v) => `até ${num(v)} m`))),
    h("div", { className: "filtro-linha" },
      h("label", { className: "campo" }, "Perto de ", h("select", { onchange: (e) => { f.cidade = e.target.value || null; raio.hidden = !f.cidade; ao(); } }, h("option", { value: "" }, "qualquer lugar"), Object.keys(CIDADES).map((c) => h("option", { value: c, selected: f.cidade === c }, c)))),
      raio),
    h("div", { className: "filtro-linha" }, caixa("Só lugar novo, a mais de 500 m de rampa conhecida", "novos"), caixa("Esconder dentro de parque ou reserva", "parque"), caixa("Esconder em espaço aéreo restrito", "aereo")),
    h("details", { className: "pesos" }, h("summary", {}, "O que pesa mais na nota"),
      PARTES.map(([k, nome]) => regua(nome, k, 0, 0.6, 0.05, (v) => (v === 0 ? "não conta" : `${Math.round(100 * v)}`), estado.pesos))));
}

/** Lista ordenada, 40 por vez. `ordens` são os pares de valor e nome do seletor; `vazio`, o que dizer sem nenhum item. */
export function rol(alvo, itens, { titulo, ordem, ordens, temVento, aoOrdenar, linha, vazio }) {
  let quantos = 40;
  const ul = h("ol", { className: "lista" }), mais = h("button", { className: "secundario", onclick: () => { quantos += 40; desenha(); } }, "Mostrar mais");
  const desenha = () => { poe(ul, itens.slice(0, quantos).map(linha)); mais.hidden = quantos >= itens.length; };
  desenha();
  poe(alvo,
    h("div", { className: "lista-topo" }, h("h2", {}, titulo),
      h("label", { className: "campo" }, "Ordenar por ", h("select", { onchange: (e) => aoOrdenar(e.target.value) }, ordens.map(([v, t]) => h("option", { value: v, selected: v === ordem, disabled: v === "vento" && !temVento }, t))))),
    itens.length > quantos ? h("p", { className: "rotulo so-largo" }, "No mapa, aproxime para ver os que ficam juntos.") : null,
    itens.length ? null : h("p", { className: "vazio" }, vazio), ul, mais);
}

/** O vento da hora em uma linha, com o motivo quando a cor sozinha não explica. */
export const ventoNaHora = (v) => `${num(v.vel)} km/h de ${SIGLAS[setorDe(v.dir)]}, rajada ${num(v.rajada)}${/^(chuva|vento meio|vento de [lc])/.test(v.porque) ? `, ${v.porque}` : ""}`;

export function lista(alvo, itens, { ordem, modo, total, vento, temVento, aoEscolher, aoOrdenar, aoPassar, cidade }) {
  const avisos = (c) => `${paredao(c) ? ", paredão à frente" : ""}${c.recente > 45 ? ", mato alto em volta" : ""}${c.restrito ? ", espaço aéreo restrito" : ""}`;
  const fatos = (c) => `desce ${metros(c.desnivel)}, planeio ${num(c.planeio_exigido, c.planeio_exigido % 1 ? 1 : 0)}:1, estrada a ${distancia(Math.max(10, c.estrada))}${cidade ? `, a ${num(c.longe)} km de ${cidade}` : ""}`;
  const linha = (c) => {
    const v = modo === "previsao" ? vento(c) : null;
    return h("li", {}, h("button", { className: "item", onclick: () => aoEscolher(c), onmouseenter: () => aoPassar(c), onmouseleave: () => aoPassar(null) },
      // igual ao mapa: pela previsão o disco inteiro tem a cor, pela nota só a fatia
      disco([c.frente], v ? { lado: 34, fundo: `var(--${v.classe})`, cor: "#fff" } : { lado: 34, cor: `var(--${faixaNota(c.nota)})` }),
      h("span", { className: "nome" }, nomeDo(c)), h("span", { className: "valor" }, v ? CLASSES[v.classe].nome : num(c.nota)),
      h("span", { className: "sub" }, `${c.municipio} ${c.uf}, virada para ${NOMES[setorDe(c.frente)]}, ${metros(c.altitude)}`, h("br"), v ? ventoNaHora(v) : fatos(c), avisos(c))));
  };
  rol(alvo, itens, {
    titulo: itens.length === 1 ? "1 ponto" : `${num(itens.length)} pontos`, ordem, temVento, aoOrdenar, linha,
    ordens: [["nota", "nota"], ["vento", "vento na hora"], ...(cidade ? [["perto", "distância"]] : []), ["estrada", "estrada mais perto"], ["desnivel", "maior desnível"]],
    vazio: `Nenhum dos ${num(total)} pontos passa nesses filtros. Afrouxe o planeio, o desnível ou a distância da estrada.`,
  });
}
