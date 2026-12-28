// Painel de um ponto: candidato, rampa conhecida ou lugar clicado no mapa.
import { h, poe, marca, svg, fatia, disco, seta, raio, deslizante, SIGLAS, NOMES, NOME_USO, setorDe, num, metros, distancia, graus, nomeDo, paredao } from "./util.js";
import { CLASSES, HORAS, PERFIS, agoraAqui, classifica, explica, motivo, termica, ventoEm } from "./previsao.js";
import { notaAcesso, notaPouso } from "./calculo.js";
import * as G from "./graficos.js";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const HORAS_ANO = [9, 10, 11, 12, 13, 14, 15, 16, 17];
export const rotuloDia = (d) => { const x = new Date(`${d}T12:00:00`); return `${DIAS[x.getDay()]} ${x.getDate()}`; };

export const secao = (titulo, ...filhos) => h("section", { className: "bloco" }, h("h3", {}, titulo), ...filhos);
export const fato = (rotulo, valor) => h("div", { className: "fato" }, h("dt", {}, rotulo), h("dd", {}, valor));
const dentroDe = ([o, s, l, n], p) => p.lat >= s && p.lat <= n && p.lon >= o && p.lon <= l;
export const fora = (href, t) => h("a", { href, target: "_blank", rel: "noopener" }, t);
export const openMeteo = (...resto) => h("p", { className: "rotulo fonte" }, fora("https://open-meteo.com/", "Weather data by Open-Meteo.com"), ...resto);
const estradaA = (m) => (m < 45 ? "encostada" : m >= 5000 ? "mais de 5 km" : distancia(m));

/** Quadro dos próximos sete dias, hora a hora. Clicar leva o mapa inteiro para aquela hora. Com risco alto de trovoada a hora perde a cor de vento bom. */
export function semana(p, estado, aoHora, ceu, perfil = PERFIS[estado.perfil]) {
  const prev = estado.previsao, frentes = p.frentes ?? [p.frente], risco = new Set(ceu?.horas.filter((s) => s.trovoada === 2).map((s) => s.tempo));
  return h("div", { className: "quadro-rolagem" }, h("table", { className: "semana" },
    h("thead", {}, h("tr", {}, h("td", {}), prev.dias.map((d) => h("th", { scope: "col" }, rotuloDia(d))))),
    h("tbody", {}, HORAS.map((hora) => h("tr", {}, h("th", { scope: "row" }, `${hora}h`), prev.dias.map((dia) => {
      const v = prev.em(p.lat, p.lon, prev.indice(dia, hora)), c = classifica(v, frentes, perfil), porque = motivo(v, frentes, perfil) && c !== "fraca" ? motivo(v, frentes, perfil) : explica(c, perfil);
      const troveja = risco.has(`${dia}T${String(hora).padStart(2, "0")}:00`), cor = p.semFrente ? "" : troveja ? "ruim" : c;
      const texto = `${rotuloDia(dia)}, ${hora}h: ${troveja ? "risco alto de trovoada. " : p.semFrente ? "" : `${CLASSES[c].nome.toLowerCase()}, ${porque}. `}Vento ${num(v.vel)} km/h de ${SIGLAS[setorDe(v.dir)]}, rajada ${num(v.rajada)}${v.chuva >= 0.1 ? `, chuva ${num(v.chuva, 1)} mm` : ""}`;
      return h("td", {}, h("button", { className: `hora ${cor}`, title: texto, "aria-label": texto, "aria-pressed": dia === estado.dia && hora === estado.hora, onclick: () => aoHora(dia, hora) }, [troveja ? raio() : null, v.chuva >= 0.2 ? h("span", { className: "chuva" }, "chuva") : [seta(v.dir), num(v.vel)]]));
    }))))));
}

/** Percentual de horas com vento de frente por mês e hora, com a melhor janela de três meses e três horas. */
export function ano({ firme, voa }, tem = "vento de frente de 5 a 24 km/h, rajada até 29 e sem chuva", fraco = "em que a decolagem depende da brisa da encosta") {
  let m0 = 0, h0 = 0, melhor = -1;
  const media = (t, m, k) => { let s = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += t[(m + a) % 12][k + b]; return s / 9; };
  for (let m = 0; m < 12; m++) for (let k = 0; k <= HORAS_ANO.length - 3; k++) if (media(firme, m, k) > melhor) { melhor = media(firme, m, k); m0 = m; h0 = k; }
  const maximo = Math.max(30, ...firme.flat());
  return [
    h("p", {}, `Mais vento de frente: de ${MES[m0]} a ${MES[(m0 + 2) % 12]}, das ${HORAS_ANO[h0]}h às ${HORAS_ANO[h0 + 2] + 1}h. Nessa janela, ${num(melhor)}% das horas têm ${tem}. Outros ${num(media(voa, m0, h0) - melhor)}% têm vento fraco, ${fraco}.`),
    h("div", { className: "quadro-rolagem" }, h("table", { className: "ano" },
      h("thead", {}, h("tr", {}, h("td", {}), MESES.map((m) => h("th", { scope: "col" }, m)))),
      h("tbody", {}, HORAS_ANO.map((hora, k) => h("tr", {}, h("th", { scope: "row" }, `${hora}h`), firme.map((l, m) => h("td", { title: `${MES[m]}, ${hora}h: ${l[k]}% das horas com vento de frente e ${voa[m][k] - l[k]}% com vento fraco`, style: { "--v": (l[k] / maximo).toFixed(2) }, className: l[k] / maximo > 0.6 ? "forte" : "" }, l[k]))))))),
  ];
}

/** Rosa dos ventos do lugar, das 9h às 17h, com os lados da encosta marcados. */
export function rosa(clima, frentes) {
  const L = 190, c = L / 2, R = c - 18, max = Math.max(...clima.rosa.map((f) => f.reduce((a, b) => a + b, 0))), cores = ["#a9cfe6", "#5b9fc9", "#1f6391"], nomes = ["5 a 12 km/h", "12 a 19 km/h", "mais de 19 km/h"];
  const s = svg("svg", { width: L, height: L, viewBox: `0 0 ${L} ${L}`, role: "img", "aria-label": `Rosa dos ventos: calmo em ${clima.calmo}% das horas` },
    frentes.map((f) => svg("path", { d: fatia(c, c, R, f, 45), fill: "var(--biruta-fraco)" })), svg("circle", { cx: c, cy: c, r: R, fill: "none", stroke: "var(--linha)" }), svg("circle", { cx: c, cy: c, r: R / 2, fill: "none", stroke: "var(--linha)" }));
  clima.rosa.forEach((faixas, k) => {
    let r0 = 0;
    faixas.forEach((v, f) => {
      if (!v) return;
      const r1 = r0 + R * v / max;
      s.append(svg("path", { d: fatia(c, c, r1, 22.5 * k, 9, Math.max(r0, 0.01)), fill: cores[f] }, svg("title", {}, `${num(v / 10, 1)}% das horas, ${nomes[f]}`)));
      r0 = r1;
    });
  });
  for (const [k, t] of [[0, "N"], [2, "L"], [4, "S"], [6, "O"]]) s.append(svg("text", { x: c + (R + 9) * Math.sin(k * Math.PI / 4), y: c - (R + 9) * Math.cos(k * Math.PI / 4), "text-anchor": "middle", "dominant-baseline": "central", class: "letra-rosa" }, t));
  return h("div", { className: "rosa-bloco" }, s, h("div", { className: "legenda-rosa" }, nomes.map((t, k) => marca(cores[k], t)), marca("var(--biruta-fraco)", "lado que serve"), h("p", {}, `De onde vem o vento, das 9h às 17h. Fraco, abaixo de 5 km/h, em ${clima.calmo}% das horas.`)));
}

const xml = (t) => String(t).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);
/** Baixa os pontos e seus pousos em GPX, para celular, GPS de voo ou Google Earth. */
export function gpx(pontos) {
  const wpt = (la, lo, z, nome, d = "") => `<wpt lat="${la}" lon="${lo}"><ele>${Math.round(z)}</ele><name>${xml(nome)}</name><desc>${xml(d)}</desc></wpt>`;
  const corpo = pontos.map((p) => wpt(p.lat, p.lon, p.altitude, nomeDo(p), `${p.semFrente ? "" : `Encosta para ${NOMES[setorDe(p.frente)]}. `}${p.tipo === "rampa" ? "Rampa conhecida, confirme se está em uso." : p.tipo === "morrote" ? `Morrote de ${metros(p.desnivel)} para treino. Conferir no local dono, cerca e fio.` : "Candidato a vistoria, não é rampa liberada."}`)
    + (p.pouso_lat && p.tipo !== "morrote" ? wpt(p.pouso_lat, p.pouso_lon, p.pouso_altitude, `Pouso de ${nomeDo(p)}`, "Pouso calculado, conferir no local antes de voar.") : "")).join("");
  const texto = `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Explorador de decolagens" xmlns="http://www.topografix.com/GPX/1/1">${corpo}</gpx>`;
  const a = h("a", { href: URL.createObjectURL(new Blob([texto], { type: "application/gpx+xml" })), download: `${pontos[0]?.tipo === "morrote" ? (pontos.length === 1 ? "morrote" : "morrotes") : pontos.length === 1 ? "decolagem" : "decolagens"}.gpx` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** Botão do GPX de um ponto. No celular fica só a sigla, para as ligações caberem em uma linha. */
export const baixaGpx = (p) => h("button", { className: "ligacao", "aria-label": "Baixar GPX", onclick: () => gpx([p]) }, h("span", { className: "so-largo" }, "Baixar "), "GPX");

/** Mensagem pronta para o grupo, com o endereço que abre o mapa já neste ponto. */
export const avaliacao = (p, site) => `https://wa.me/?text=${encodeURIComponent([
  p.tipo === "livre" ? "Lugar para avaliar no explorador de decolagens" : `Avaliação do ${p.tipo === "morrote" ? "morrote" : "ponto"} ${nomeDo(p)}${p.municipio ? ` (${p.municipio} ${p.uf})` : ""}`,
  `${site}${endereco(p)}`, "", ...(p.tipo === "morrote" ? ["Descida e campo:", "Fio, cerca e chão:", "Acesso e dono:", "Já conheço ou já treinei:"] : ["Decolagem:", "Pouso:", "Acesso e dono:", "Já conheço ou já voei:"])].join("\n"))}`;
/** O fim do endereço que abre o mapa já neste lugar. */
export const endereco = (p) => `#${p.tipo === "morrote" ? "morrote" : "ponto"}=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;

/** Monta o painel e devolve funções para atualizar quando a hora ou o perfil do piloto mudam. */
export function painelDoPonto(alvo, p, { estado, meta, trabalho, mapa, detalhes, climaGrade, zonas, voltar, aoHora, aoAnalisar }) {
  const P = meta.parametros, tipo = p.tipo, candidato = tipo === "candidato", pessoa = { rampa: "rampa", livre: "ponto" }[tipo] ?? "ponto";
  const grupoDe = (uso) => Object.entries(meta.classes).find(([, l]) => l.includes(uso))?.[0];
  const vela = { velAr: P.velocidade_ar_kmh, planeioAr: P.planeio_ar_calmo, desce: P.ar_descendente_ms, vento: 0, ventoDe: p.frente };
  const lat = p.lat.toFixed(6), lon = p.lon.toFixed(6);
  let vivo = true, ceu = null, primeira = true, falhou = false, foraDaRegiao = !dentroDe(meta.limites, p);
  const E = Object.fromEntries(["glifo", "nota", "lista", "alternativas", "partes", "semana", "vento", "teto", "nuvens", "perfil", "ano", "cuidados", "criterios", "atalho", "links"].map((k) => [k, h("div", { className: { vento: "grafico", teto: "grafico", perfil: "grafico", nota: "nota-grande", links: "ligacoes" }[k] ?? k })]));
  const sub = h("p", { className: "sub" }), resumo = h("p", { className: "resumo" }), encosta = h("dl", { className: "fatos" }), voo = h("dl", { className: "fatos" }), textoTeto = h("p", {}), alerta = h("p", { className: "alerta" }), curto = h("span", { className: "curto alerta" }); // curto: o que se lê com a folha do celular baixa
  const tituloVento = h("h4", {}), tituloTeto = h("h4", {}), cenario = h("p", { className: "legenda-voo" });

  const topo = () => {
    const calculando = tipo === "livre" && primeira;
    poe(E.glifo, disco(calculando ? [] : p.frentes ?? [p.frente], { lado: 84, letras: true }));
    poe(E.nota, h("span", {}, candidato ? [h("b", {}, num(p.nota)), " de 100"] : tipo === "rampa" ? [h("b", {}, num(p.voos)), p.voos === 1 ? " voo registrado" : " voos registrados"] : p.nota_terreno === undefined ? "" : [h("b", {}, num(p.nota_terreno)), " de 100 em terreno"]), curto);
    sub.textContent = candidato ? `${p.municipio} ${p.uf}. ${!p.rampa_perto ? (p.conhecida ? "Há rampa conhecida a menos de 500 m, então provavelmente é ela." : "") : p.conhecida ? `A ${distancia(p.rampa_perto_dist)} de ${p.rampa_perto}, então provavelmente é ela.` : `Rampa conhecida mais próxima a ${distancia(p.rampa_perto_dist)}: ${p.rampa_perto}.`}`
      : tipo === "rampa" ? `Rampa conhecida, ${p.fonte}${p.informada ? "" : ". A frente foi tirada do relevo"}.` : `${num(p.lat, 5)}, ${num(p.lon, 5)}`;
    poe(E.links, fora(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`, "Como chegar"),
      fora(`https://earth.google.com/web/@${lat},${lon},${Math.round(p.altitude || 800)}a,1800d,35y,${Math.round(((p.frente ?? 0) + 180) % 360)}h,65t,0r`, "Google Earth"), fora(`https://www.windy.com/${lat}/${lon}?${lat},${lon},12`, "Windy"),
      p.link ? fora(p.link, "Página da rampa") : null, baixaGpx(p));
    if (foraDaRegiao) { resumo.textContent = "Este lugar fica fora da região calculada. Aqui não há relevo, pouso nem previsão."; return; }
    if (calculando) { resumo.textContent = falhou ? "Sem o relevo não dá para saber para onde a encosta olha nem onde pousar." : "Calculando o relevo, o planeio e o pouso deste lugar."; return; }
    const lados = [...new Set((p.frentes ?? [p.frente]).map((f) => NOMES[setorDe(f)]))], lado = lados.length > 1 ? `${lados.slice(0, -1).join(", ")} e ${lados.at(-1)}` : lados[0];
    const f = [`Encosta virada para ${lado}, então pede vento de ${lado}.`];
    if (p.pouso_lat) f.push(`O pouso fica ${metros(p.desnivel)} abaixo, a ${distancia(p.distancia_pouso)}${p.n_pousos > 1 ? `, e há ${p.n_pousos === 2 ? "outro campo" : `outros ${num(p.n_pousos - 1)} campos`} ao alcance em dia calmo` : ""}.`);
    else if (!primeira) f.push(`Sem térmica, a vela não chega em nenhum pouso com ${metros(P.chegada_pouso_m)} de altura.`);
    if (tipo === "rampa" && p.pouso_lat) f.push("O pouso mostrado é calculado, o oficial pode ser outro.");
    resumo.textContent = f.join(" ");
    if (p.declividade !== undefined) poe(encosta, fato("Altitude", metros(p.altitude)), fato("Inclinação", `${graus(p.declividade)} graus`), fato("Queda à frente", `${num(p.queda_200m)} m em 100`),
      fato("Chão", NOME_USO[grupoDe(p.uso)] ?? "outro uso"), fato("Estrada", estradaA(p.estrada)), fato("Frente", p.frentes?.length > 1 ? p.frentes.map((f) => SIGLAS[setorDe(f)]).join(", ") : `${num(p.frente)} graus`));
    if (!p.pouso_lat) return poe(voo);
    const altura = (v) => (v === null || v < 0 ? "não chega" : `com ${metros(v)}`);
    poe(voo, fato("Distância", distancia(p.distancia_pouso)), fato("Desnível", metros(p.desnivel)), fato("Planeio direto", `${num(p.distancia_pouso / p.desnivel, 1)}:1`),
      fato("Chega, dia calmo", altura(p.chegada_calmo)), fato("Chega, 10 km/h contra", altura(p.chegada_vento)), fato("Estrada no pouso", estradaA(p.pouso_estrada)));
  };

  const desenhaPerfil = (perfil) => {
    if (!perfil) { poe(cenario); return poe(E.perfil); }
    const nome = [vela.vento ? `${vela.vento} km/h de frente` : "dia calmo", vela.desce !== P.ar_descendente_ms ? `ar descendo ${num(vela.desce, 1)} m/s` : "", vela.planeioAr !== P.planeio_ar_calmo ? `vela de ${num(vela.planeioAr, 1)}:1` : ""].filter(Boolean).join(", "), z0 = perfil.z[0], calmo = { nome, y: perfil.voo ?? perfil.d.map((d) => z0 - d / P.planeio_calmo) };
    const contra = { nome: "10 km/h contra o tempo todo", y: perfil.d.map((d) => z0 - d / P.planeio_vento_contra), cor: "#12303b", traco: "dash" };
    poe(cenario, h("span", { className: "traco" }), nome, h("span", { className: "traco tracejado" }), contra.nome);
    G.perfilDoVoo(E.perfil, perfil, [calmo, contra]);
  };

  /** O que incomoda ou impede, do mais grave para o mais leve. */
  const cuidados = (perfil) => {
    const c = [], z = zonas(p.lat, p.lon), zp = p.pouso_lat ? zonas(p.pouso_lat, p.pouso_lon) : { uc: [], ar: [] }, nomes = (l) => [...new Set(l.map((u) => u.nome))].join(", ");
    const integral = z.uc.filter((u) => u.integral), outras = z.uc.filter((u) => !u.integral), pousoIntegral = zp.uc.filter((u) => u.integral);
    // na borda, o contorno do mapa é simplificado e pode deixar o ponto de fora: vale o que a lista já sabe dele
    if (integral.length || p.uc_integral) c.push(["Dentro de parque ou reserva", `${integral.length ? nomes(integral) : p.uc.join(", ")}. Precisa de autorização da unidade.`]);
    if (pousoIntegral.length && !integral.length) c.push(["Pouso dentro de parque ou reserva", `${nomes(pousoIntegral)}.`]);
    // área que começa no chão vale sempre; as outras, separadas entre as que pegam a decolagem e as que a térmica alcança
    const ar = [...z.ar, ...zp.ar].filter((a, k, l) => (!a.piso_m || a.teto_m > (p.pouso_altitude ?? 0)) && l.findIndex((b) => b.nome === a.nome && b.tipo === a.tipo) === k);
    const baixas = ar.filter((a) => a.piso_m < p.altitude + 300), altas = ar.filter((a) => a.piso_m >= p.altitude + 300);
    if (baixas.length) c.push([baixas.some((a) => a.tipo === "Proibida") ? "Voo proibido" : "Espaço aéreo restrito", `${baixas.map((a) => `${a.tipo} ${a.nome}, ${a.piso_m ? `de ${num(a.piso_m)} a ${metros(a.teto_m)} de altitude` : `do chão até ${num(Math.round(a.teto_m / 30.48) * 100)} pés (${metros(a.teto_m)})`}`).join("; ")}. Confira no DECEA e com o clube local antes de voar.`]);
    if (p.pouso_lat && !p.n_pousos_vento) {
      // onde a vela passaria mais perto do chão com vento contra
      let raspa = null;
      perfil?.d.forEach((d, k) => { const f = perfil.z[0] - d / P.planeio_vento_contra - perfil.z[k] - perfil.copa[k]; if (d >= 300 && d < perfil.d.at(-1) - 300 && (!raspa || f < raspa.f)) raspa = { d, f }; });
      const porque = raspa && raspa.f < P.folga_relevo_m ? `a vela ${raspa.f < 0 ? "bate no morro" : `passa a só ${metros(raspa.f)} do chão`} a ${distancia(raspa.d)} da decolagem` : p.chegada_vento > 0 ? `a vela chega neste pouso com só ${metros(p.chegada_vento)} de altura` : "a vela não chega em nenhum pouso com altura";
      c.push(["Só chega em dia calmo", `Com 10 km/h de vento contra, ${porque}.`]);
    }
    if (perfil?.fio) c.push(["Linha de energia embaixo da rota", `A rota cruza uma linha mapeada a ${distancia(perfil.fio.d)} da decolagem, com a vela a uns ${metros(perfil.fio.altura)} do chão. A conta supõe torre de ${metros(P.altura_transmissao_m)}: confira a altura no local.`]);
    if (outras.length) c.push(["Dentro de área de proteção", `${nomes(outras)}. Confira se há regra para voo livre.`]);
    if (altas.length) c.push(["Limite para subir", `${altas.map((a) => `A ${metros(a.piso_m)} de altitude começa a ${a.tipo} ${a.nome}, que vai até ${metros(a.teto_m)}`).join(". ")}. Confira no DECEA se está ativa.`]);
    if (p.pouso_lat && p.distancia_pouso / p.desnivel > 5) c.push(["Pouso longe", `São ${num(p.distancia_pouso / p.desnivel, 1)} m para frente a cada metro que desce. O manual francês de sítios de voo põe acima de 5:1 na pior classe.`]);
    if (paredao(p)) c.push(["Paredão à frente", `Desce ${num(p.queda_200m)} m a cada 100 nos primeiros 200 m, uns ${graus(p.queda_200m)} graus. Passada a borda não dá mais para abortar, e com vento forte pode ter rotor em cima dela.`]);
    if (p.declividade > 47) c.push(["Decolagem inclinada", `Cerca de ${graus(p.declividade)} graus. Acima de 25 graus fica difícil abortar.`]);
    if (p.declividade < 21 && p.queda_200m >= P.queda_min) c.push(["Topo quase plano", `A inclinação média em volta é de ${graus(p.declividade)} graus e a encosta quebra logo à frente. Sem vento, a corrida pede 12 graus ou mais.`]);
    if (tipo !== "rampa" && grupoDe(p.uso) === "aberto" && p.recente > 45) c.push(["Mato alto em volta", `Nas imagens de 2026, parte da área da decolagem já parece árvore ou mato alto${p.recente > P.recente_decol_max ? "" : ", mas ainda há campo aberto"}. Confira se dá para correr e inflar.`]);
    if (p.pouso_raio < 60) c.push(["Pouso apertado", `O maior círculo livre tem uns ${metros(p.pouso_raio * 2)} de diâmetro.`]);
    if (p.morro_frente > 0.07) c.push(["Morro mais alto na frente", `A ${distancia(p.morro_frente_dist)}${p.frentes?.length > 1 ? `, para ${NOMES[setorDe(p.morro_frente_lado)]}` : ""}. Pode fazer sombra de vento e rotor.`]);
    if (p.fio < 200) c.push(["Rede elétrica perto", `Linha mapeada a ${distancia(p.fio)}.`]);
    poe(E.atalho, c.length ? h("button", { className: "ligacao", onclick: () => E.cuidados.scrollIntoView({ behavior: "smooth", block: "start" }) }, c.length === 1 ? `1 cuidado: ${c[0][0].toLowerCase()}` : `${c.length} cuidados: ${c[0][0].toLowerCase()} e mais ${c.length - 1}`) : null);
    poe(E.cuidados, c.length ? secao(`Cuidados neste ${pessoa === "rampa" ? "lugar" : "ponto"}`, h("dl", {}, c.map(([t, d]) => [h("dt", {}, t), h("dd", {}, d)]))) : null);
  };

  /** Para lugar clicado e rampa conhecida: em que critério da lista ele cai. */
  const criterios = (a) => {
    const m = a.medidas, g = grupoDe(a.uso), l = [];
    if (g !== "aberto") l.push(`O mapa de uso do solo marca ${NOME_USO[g] ?? "outro uso"}, e a lista só tem campo aberto.`);
    else if (m.aberto < 50) l.push("Tem mais mata do que campo em volta.");
    if (m.queda_200m < P.queda_min) l.push(`Nos primeiros 200 m a encosta ${m.queda_200m < 0 ? "não desce" : `desce ${num(m.queda_200m)} m a cada 100 m`}. A lista pede ${P.queda_min}.`);
    if (m.declividade > P.decl_decol_max) l.push("Passa de 40 graus de inclinação.");
    if (g === "aberto" && a.recente > P.recente_decol_max) l.push("As imagens de 2026 mostram árvore ou mato alto, mesmo com o mapa de uso marcando campo.");
    if (a.fio < P.fio_decol_min_m) l.push("Tem linha de energia mapeada a menos de 60 m.");
    if (a.estrada > P.estrada_decol_max_m) l.push("Não tem estrada mapeada a menos de 1 km.");
    if (!a.totalPousos) l.push("Sem térmica, a vela não chega em nenhum pouso.");
    if (a.terreno.nota < P.nota_min) l.push("O relevo se parece pouco com o das rampas em uso.");
    poe(E.criterios, secao(tipo === "rampa" ? "Como o modelo vê esta rampa" : "Entraria na lista?", l.length ? [h("p", {}, tipo === "rampa" ? "Pelos critérios da lista ela ficaria de fora:" : "Não, por isto:"), h("ul", { className: "conferir" }, l.map((t) => h("li", {}, t)))]
      : h("p", {}, tipo === "rampa" ? "Passa em todos os critérios da lista." : "Passa nos critérios de relevo, pouso e acesso. Se não aparece na lista, há um ponto melhor a menos de 500 m ou casa perto demais.")));
  };

  const partes = (a) => {
    const barras = [["Terreno", p.nota_terreno], ["Pouso", p.nota_pouso], ["Acesso", p.nota_acesso], ["Vento", p.nota_vento]].filter(([, v]) => v !== undefined);
    if (!barras.length) return;
    const unidade = { queda_200m: "%", queda_500m: "%", desnivel_1km: " m", posicao: "%", saliencia: " m", aberto: "%" };
    const med = a ? Object.entries(meta.modelo.medidas).map(([k, d]) => ({ texto: `${d.rotulo.replace(/ \(.*\)$/, "")}: ${num(a.medidas[k])}${unidade[k] ?? ""}`, peso: a.terreno.partes[k] })).filter((m) => Math.abs(m.peso) >= 0.1).sort((x, y) => Math.abs(y.peso) - Math.abs(x.peso)) : [];
    poe(E.partes, secao(candidato ? "De onde vem a nota" : "Notas deste lugar", h("dl", { className: "barras" }, barras.map(([n, v]) => [h("dt", {}, n), h("dd", {}, h("i", { style: { width: `${Math.max(1, v)}%` } }), h("b", {}, num(v)))])),
      med.length ? h("details", {}, h("summary", {}, "O que fez a nota do terreno"), h("ul", { className: "medidas" }, med.map((m) => h("li", { className: m.peso > 0 ? "soma" : "tira" }, m.texto, h("span", {}, m.peso > 0 ? "a favor" : "contra"))))) : null));
  };

  const analisa = async () => {
    if (foraDaRegiao) return;
    let a;
    try { a = await trabalho("analisa", { lat: p.lat, lon: p.lon, vela, folga: P.folga_relevo_m, chegada: P.chegada_pouso_m, contra: P.planeio_vento_contra, frentes: p.frentes ?? (candidato ? [p.frente] : null), destino: p.pouso_lat ? [p.pouso_lat, p.pouso_lon] : null }); }
    catch (erro) {
      console.error(erro);
      if (!vivo) return;
      // sem os blocos do relevo não dá para manter na tela a conta anterior: ela valeria para outro vento
      poe(E.perfil); poe(cenario); mapa.alcance(false);
      falhou = true; topo();
      if (primeira && tipo === "livre") aoAnalisar();
      return poe(E.alternativas, h("p", { className: "alerta" }, `Não consegui calcular. ${meta.publico ? "Confira a conexão" : "Confira se a janela do explorador continua aberta"} e tente de novo.`), h("button", { className: "secundario", onclick: analisa }, "Calcular de novo"));
    }
    if (!vivo) return;
    if (a.fora) { foraDaRegiao = true; topo(); tempo(); return; }
    if (primeira && !candidato) {
      if (tipo === "livre") { p.frente = vela.ventoDe = Math.round(a.medidas.frente); delete p.semFrente; }
      Object.assign(p, { altitude: Math.round(a.medidas.altitude), declividade: a.medidas.declividade, queda_200m: a.medidas.queda_200m, estrada: a.estrada, uso: a.uso, nota_terreno: a.terreno.nota, nota_acesso: notaAcesso(a.estrada), n_pousos: a.totalPousos, n_pousos_vento: a.resistem, nota_pouso: a.alvo ? notaPouso(a.exigido, a.alvo.raio) : 0,
        fio: a.fio, recente: a.recente, morro_frente: a.morro.sobe, morro_frente_dist: a.morro.dist, morro_frente_lado: a.morro.frente });
      if (a.alvo) Object.assign(p, { pouso_lat: a.alvo.lat, pouso_lon: a.alvo.lon, pouso_altitude: Math.round(a.alvo.altitude), pouso_estrada: a.alvo.estrada, pouso_raio: a.alvo.raio, desnivel: p.altitude - a.alvo.altitude, distancia_pouso: a.alvo.dist, chegada_calmo: a.alvo.sobra, chegada_vento: a.alvo.sobraVento });
      criterios(a);
      if (!p.id && a.alcanceKm2 >= 0.05) climaDoPonto(); // sem sair do chão, o vento do ano não interessa
      aoAnalisar();
    }
    primeira = false;
    topo(); cuidados(a.perfil); partes(a); tempo();
    desenhaPerfil(a.perfil);
    mapa.destaca({ ...p, pouso: p.pouso_lat && [p.pouso_lon, p.pouso_lat], rota: a.perfil?.rota });
    mapa.alcance(true);
    const km2 = `Neste cenário a vela cobre ${num(a.alcanceKm2, a.alcanceKm2 < 10 ? 1 : 0)} km² e `;
    poe(E.alternativas,
      h("p", {}, a.alcanceKm2 < 0.05 ? "Daqui a vela não sai do chão: o terreno não cai o bastante à frente." : a.totalPousos ? `${km2}chega com altura em ${a.totalPousos === 1 ? "um campo de pouso" : `${num(a.totalPousos)} campos de pouso`}${a.perfil || !p.pouso_lat ? "" : ", mas não no escolhido"}.` : `${km2}não chega em nenhum pouso com ${metros(P.chegada_pouso_m)} de altura.`),
      a.pousos.length > 1 ? h("ul", {}, a.pousos.slice(0, 5).map((q) => h("li", {}, h("button", { className: "ligacao", title: "Ver no mapa", onclick: () => mapa.gl.flyTo({ center: [q.lon, q.lat], zoom: 15 }) }, `Campo a ${distancia(q.dist)}`), `, chega com ${metros(q.sobra)}, ${q.estrada < 45 ? "na beira da estrada" : `estrada a ${distancia(q.estrada)}`}`))) : null);
  };

  const tempo = () => {
    const limpaCeu = (aviso = "") => { tituloTeto.textContent = ""; poe(E.teto); poe(E.nuvens); alerta.textContent = curto.textContent = ""; textoTeto.textContent = aviso; };
    if (foraDaRegiao) { E.previsao.hidden = true; return; }
    if (!estado.previsao) { tituloVento.textContent = ""; poe(E.vento); limpaCeu(); return poe(E.semana, h("p", { className: "vazio" }, estado.erroPrevisao ? "A previsão não carregou agora. O mapa tenta de novo a cada 10 minutos." : "Carregando a previsão.")); }
    const prev = estado.previsao, dia = rotuloDia(estado.dia), velho = prev.velho ? prev : ceu?.velho ? ceu : null;
    poe(E.semana, velho ? h("p", { className: "velha" }, `Sem conexão. Previsão de ${agoraAqui(velho.quando).texto}.`) : null, semana(p, estado, aoHora, ceu),
      p.semFrente ? null : h("p", { className: "legenda-alcance" }, marca("var(--boa-clara)", "vento bom"), marca("var(--aceitavel-clara)", "atenção"), marca("var(--fraca-clara)", "vento fraco"), marca("var(--ruim-clara)", "não dá"), h("span", { className: "marca" }, raio(), "risco alto de trovoada")));
    tituloVento.textContent = `Vento em ${dia}`;
    G.ventoDoDia(E.vento, HORAS, HORAS.map((x) => prev.em(p.lat, p.lon, prev.indice(estado.dia, x))), PERFIS[estado.perfil], estado.hora);
    if (!ceu) return;
    const daHora = (x) => ceu.horas.find((s) => s.tempo === `${estado.dia}T${String(x).padStart(2, "0")}:00`), t = daHora(estado.hora), z = p.altitude ?? 1000, dez = (v) => metros(Math.round(v / 50) * 50);
    if (!t) return limpaCeu("Sem teto e térmica para este dia.");
    tituloTeto.textContent = `Até onde dá para subir em ${dia}`;
    G.tetoDoDia(E.teto, HORAS, HORAS.map(daHora), z, estado.hora);
    poe(E.nuvens, HORAS.map((x) => { const n = Math.round(daHora(x).nuvem); return h("i", { title: `${x}h: ${n}% do céu com nuvem`, className: x === estado.hora ? "escolhida" : "", style: { "--n": `${n}%` } }, num(n)); }), h("span", {}, "% de nuvem"));
    const discorda = t.teto[1] - t.teto[0] > 700, alto = ventoEm(t.altura, z);
    textoTeto.textContent = [`Às ${estado.hora}h, teto ${discorda ? "incerto, " : ""}entre ${dez(t.teto[0])} e ${dez(t.teto[1])}${discorda ? ", porque os dois modelos discordam" : ""}.`, `Céu com ${num(t.nuvem)}% de nuvem, base perto de ${dez(t.base)}.`,
      t.subida[1] < 0.2 ? "Térmica fraca demais para subir." : `Térmica com subida média de ${num(t.subida[0], 1)} a ${num(t.subida[1], 1)} m/s.`,
      alto ? `Vento livre ${Math.abs(alto.z - z) > 100 ? `a ${dez(alto.z)}, o nível mais perto da decolagem no modelo` : "na altitude da decolagem"}: ${num(alto.vel)} km/h de ${SIGLAS[setorDe(alto.dir)]}.` : ""].join(" ");
    alerta.textContent = t.trovoada ? `${t.trovoada === 2 ? "Risco alto de trovoada" : "Ar instável, atenção a trovoada"} em ${dia} às ${estado.hora}h.` : "";
    curto.textContent = t.trovoada ? `${t.trovoada === 2 ? "Risco alto de trovoada" : "Ar instável"} às ${estado.hora}h` : "";
  };

  const climaDoPonto = async () => {
    const c = (await detalhes)[p.id]?.clima ?? await climaGrade(p.lat, p.lon, p.frente);
    if (vivo) poe(E.ano, secao("Vento de frente no ano", ano(c), c.rosa ? rosa(c, p.frentes ?? [p.frente]) : null, openMeteo(". A conta olha só vento e chuva.")));
  };

  const regua = (rotulo, chave, min, max, passo, fmt) => {
    const o = h("output", {}, fmt(vela[chave]));
    let espera;
    return h("label", { className: "regua" }, h("span", {}, rotulo, o), deslizante({ min, max, step: passo, value: vela[chave], oninput: (e) => { vela[chave] = Number(e.target.value); o.textContent = fmt(vela[chave]); clearTimeout(espera); espera = setTimeout(analisa, 160); } }));
  };
  E.previsao = secao("Próximos dias", E.semana, tituloVento, E.vento, tituloTeto, E.teto, E.nuvens, textoTeto, openMeteo(", dos modelos ECMWF e GFS."));
  E.voo = secao("Voo até o pouso, sem térmica", cenario, E.perfil, voo,
    h("div", { className: "cenario" }, regua("Vento de frente", "vento", 0, 25, 1, (v) => `${v} km/h`), regua("Planeio da vela", "planeioAr", 6, 11, 0.5, (v) => `${num(v, 1)}:1`), regua("Ar descendo no caminho", "desce", 0, 1.5, 0.1, (v) => `${num(v, 1)} m/s`)), E.alternativas,
    h("p", { className: "legenda-alcance" }, marca("rgba(74,163,223,.75)", "passa a mais de 300 m do chão"), marca("rgba(191,230,251,.9)", "passa mais baixo"), marca("#39d98a", "campo com altura para chegar")));
  E.voo.hidden = foraDaRegiao;
  topo(); if (!foraDaRegiao) cuidados(); partes(null);
  poe(alvo,
    h("button", { className: "voltar", onclick: voltar }, h("span", { className: "so-largo" }, "Voltar para a lista"), h("span", { className: "so-cel" }, "Fechar")),
    h("div", { className: "cabeca" }, E.glifo, h("div", {}, h("h2", {}, tipo === "livre" ? "Lugar escolhido no mapa" : nomeDo(p)), E.nota, sub)),
    tipo === "rampa" ? null : h("p", { className: "aviso ressalva" }, "Lugar para visitar antes de voar, não é rampa liberada. Ninguém conferiu o dono, os fios, a cerca nem o pouso."),
    alerta, matchMedia("(max-width: 820px)").matches ? [E.atalho, resumo] : [resumo, E.atalho], encosta, E.links, meta.publico ? h("p", {}, h("a", { className: "secundario avaliar", href: avaliacao(p, meta.endereco), target: "_blank", rel: "noopener" }, "Avaliar este ponto no WhatsApp")) : null, E.voo, E.criterios, E.cuidados, E.previsao, E.ano, E.partes,
    secao("Conferir no local", h("ul", { className: "conferir" }, ["Se o campo do pouso e a decolagem continuam abertos: a imagem do mapa não é de hoje", "Autorização do dono, na decolagem e no pouso", "Corrida livre de 40 a 50 m, sem cerca, buraco ou cupinzeiro", "Lugar para abortar antes de a encosta ficar íngreme", "Fio de rede rural, que quase nunca está no mapa", "Pouso visto do chão, com fio, árvore e animal", "Vento medido na rampa e turbulência atrás de mata ou morro", "Espaço aéreo liberado para voo livre, com o DECEA ou o clube da região"].map((t) => h("li", {}, t)))));
  if (p.id) climaDoPonto();
  if (candidato) detalhes.then((d) => { if (vivo && primeira) desenhaPerfil(d[p.id].perfil); });
  tempo(); // só depois de o painel estar na tela, para os gráficos saberem a largura
  mapa.destaca({ ...p, pouso: p.pouso_lat && [p.pouso_lon, p.pouso_lat] });
  analisa();
  if (!foraDaRegiao) termica(p.lat, p.lon).then((c) => { if (vivo) { ceu = c; tempo(); } }).catch((e) => { console.warn(e); if (vivo) textoTeto.textContent = "Teto, térmica e trovoada não carregaram agora."; });
  return { tempo, fecha() { vivo = false; mapa.destaca(null); mapa.alcance(false); } };
}
