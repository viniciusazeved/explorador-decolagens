// Páginas de explicação: o que as rampas têm em comum e como o cálculo foi feito.
import { h, poe, marca, num, SIGLAS } from "./util.js";
import { curva } from "./graficos.js";

/** Texto de cada medida, com os números das rampas e do terreno em volta. */
const leitura = (f) => ({
  saliencia: ["Em ponto saliente", `Crista, ombro ou bico que se destaca da vizinhança pega o vento de frente. É assim em ${f.saliente[0]}% das rampas e em ${f.saliente[1]}% do terreno em volta.`],
  posicao: ["No alto da encosta", `${f.terco_de_cima[0]}% das rampas ficam no terço de cima do morro, onde o vento chega limpo e a térmica passa. Do terreno em volta, só ${f.terco_de_cima[1]}%.`],
  queda_200m: ["Com queda logo na frente", `A cada 100 m para a frente, o chão da rampa típica desce ${f.queda_200m[0]} m nos primeiros 200 m. Em volta, desce ${f.queda_200m[1]} m. É o que separa a vela do chão nos primeiros segundos.`],
  queda_500m: ["Que continua caindo", `Meio quilômetro à frente a descida ainda é de ${f.queda_500m[0]} m a cada 100, contra ${f.queda_500m[1]} m em volta. Encosta curta que vira platô raramente vira rampa.`],
  desnivel_1km: ["Com altura para usar", `${f.desnivel_200[0]}% das rampas têm mais de 200 m de desnível a até 1 km, contra ${f.desnivel_200[1]}% do terreno em volta. Sem altura não há tempo para achar térmica nem para escolher o pouso.`],
  aberto: ["De preferência com chão aberto", `Pasto e campo ajudam, mas pesam menos: ${f.mata[0]}% das rampas estão em célula que o mapa de 30 m classifica como mata, provavelmente clareiras.`],
});

export function paginaRampas(alvo, meta) {
  if (alvo.childElementCount) return;
  const v = meta.modelo.validacao, f = meta.fatos, r = meta.reencontro, texto = leitura(f), graficos = [];
  const bloco = (d, [titulo, explica]) => {
    const g = h("div", { className: "grafico" });
    graficos.push([g, d]);
    return h("section", { className: "bloco" }, h("h3", {}, titulo), h("p", {}, explica), h("p", { className: "rotulo" }, d.rotulo), g);
  };
  const lados = { rotulo: "Lado para onde olham (%)", nomes: SIGLAS, rampas_pct: f.lados.rampas_pct, fundo_pct: f.lados.fundo_pct }, soma = (l) => num(l[0] + l[1] + l[2] + l[3]);
  poe(alvo,
    h("h2", {}, "O que faz uma rampa"),
    h("p", {}, `Comparei ${num(v.n_rampas)} rampas brasileiras com ${num(v.n_fundo)} pontos sorteados em volta delas, no mesmo relevo e no mesmo clima. O que muda entre os dois é o que faz uma rampa.`),
    h("p", { className: "legenda-alcance" }, marca("var(--biruta)", "rampas"), marca("#b9c7cc", "terreno em volta")),
    ["saliencia", "posicao", "queda_200m", "queda_500m", "desnivel_1km", "aberto"].map((k) => bloco(meta.modelo.medidas[k], texto[k])),
    bloco(lados, ["Olhando de norte a sudeste", `${soma(f.lados.rampas_pct)}% das rampas olham para esses quatro lados, contra ${soma(f.lados.fundo_pct)}% das encostas em volta. Combina com o vento de leste e nordeste, que domina em boa parte do país. Esta medida não entra na nota, porque aqui a nota usa o vento de cada lugar.`]),
    bloco(meta.modelo.acesso, ["E com estrada na porta", `${f.estrada_45[0]}% das rampas têm estrada a menos de 45 m e ${f.estrada_200[0]}% a menos de 200 m. Lugar bom sem acesso não vira rampa.`]),
    h("section", { className: "bloco" }, h("h3", {}, "O quanto isso acerta"),
      h("p", {}, `Sorteando uma rampa e um ponto qualquer da vizinhança, o modelo dá nota maior para a rampa em ${num(100 * v.auc_geral)}% das vezes. Contra pontos que já são encosta íngreme e aberta, em ${num(100 * v.auc_encosta_aberta)}%. As contas usam regiões que ficaram fora do ajuste.`),
      h("p", {}, `Nas ${v.n_rampas_regiao_piloto} rampas daqui, que também ficaram fora do ajuste, o modelo acerta ${num(100 * v.auc_regiao_piloto)}% contra a vizinhança e ${num(100 * v.auc_regiao_encosta_aberta)}% contra encosta íngreme e aberta. São poucas rampas, e ${v.n_regiao_altitude_ruim} têm altitude que não bate com o relevo, então a margem é larga.`),
      h("p", {}, `Outra prova é ver se o mapa reencontra as rampas daqui com ${r.voos_min} voos ou mais, que são ${r.n}. Entre os ${num(meta.candidatos)} pontos calculados, sem filtro nenhum, há um a menos de 500 m de ${r.a_500m} delas e a menos de 1 km de ${r.a_1km}. Sorteando encostas com estrada, seriam ${num(r.n * r.acaso_500m_pct / 100)} e ${num(r.n * r.acaso_1km_pct / 100)}.`),
      h("p", {}, `Das ${r.escapam} que escapam, em ${r.escapam_sem_pouso} a conta não chega a nenhum campo em dia calmo com as folgas usadas, de ${num(meta.parametros.folga_relevo_m)} m no caminho e ${num(meta.parametros.chegada_pouso_m)} m na chegada. Rampa baixa cai nessa regra mesmo com pouso perto, então lugar bom também fica de fora.`)));
  requestAnimationFrame(() => graficos.forEach(([g, d]) => curva(g, d)));
}

export function paginaMetodo(alvo, meta, candidatos, rampas, morrotes) {
  if (alvo.childElementCount) return;
  const p = meta.parametros, t = meta.morrotes, linha = (a, b, c) => h("tr", {}, h("th", { scope: "row" }, a), h("td", {}, b), h("td", {}, c));
  const fora = (href, t) => h("a", { href, target: "_blank", rel: "noopener" }, t), ccby = () => fora("https://creativecommons.org/licenses/by/4.0/deed.pt-br", "CC BY 4.0");
  poe(alvo,
    h("h2", {}, "Método e limites"),
    h("p", { className: "aviso" }, "Cada ponto daqui é um lugar para visitar, não uma rampa liberada. O relevo tem células de 30 m: cerca, fio, buraco e árvore isolada só aparecem no local."),
    h("section", { className: "bloco" }, h("h3", {}, "Como um ponto entra na lista"),
      h("ol", { className: "passos" },
        h("li", {}, "Procuro os pousos: campo aberto e seco, com até 6 graus de inclinação, sem árvore nem mato alto nas imagens de 2026, longe de casa e de fio, com espaço para um círculo de 90 m de diâmetro sem estrada no meio e com acesso a menos de 1 km."),
        h("li", {}, `De cada pouso, calculo para trás a altitude necessária em todo o relevo em volta. A vela contorna os morros, passa ${num(p.folga_relevo_m)} m acima do chão ou da copa e chega com ${num(p.chegada_pouso_m)} m de altura sobre o pouso. Linha de transmissão mapeada conta como um muro de ${num(p.altura_transmissao_m)} m.`),
        h("li", {}, "Fico com as encostas abertas de onde a vela chega em algum pouso, com queda à frente e estrada a menos de 1 km. Ponto em área de voo proibido sai da lista."),
        h("li", {}, "Dou a nota juntando quatro coisas: terreno parecido com rampa, facilidade do pouso, acesso e vento de frente ao longo do ano. Os pesos mudam na aba Explorar."))),
    h("section", { className: "bloco" }, h("h3", {}, "O planeio sem térmica"),
      h("p", {}, `A conta parte de uma vela EN B a ${num(p.velocidade_ar_kmh)} km/h, com planeio de ${num(p.planeio_ar_calmo)}:1 em ar parado e o ar descendo a ${num(p.ar_descendente_ms, 1)} m/s. Isso dá ${num(p.planeio_calmo, 1)}:1 em dia calmo e ${num(p.planeio_vento_contra, 1)}:1 com 10 km/h de vento contra. Como se decola contra o vento e o pouso costuma ficar na frente, o vento quase sempre atrapalha. A descida de ${num(p.ar_descendente_ms, 1)} m/s é uma premissa minha, sem medição na região.`)),
    h("section", { className: "bloco" }, h("h3", {}, "Os morrotes de treino"),
      h("p", {}, "Morrote é o morro baixo em que dá para inflar, decolar e pousar várias vezes no mesmo dia. A norma alemã de formação usa de 30 a 100 m de altura, e as escolas brasileiras que li vão de 20 a 80 m."),
      h("ol", { className: "passos" },
        h("li", {}, `Procuro encosta de pasto com ${num(t.altura_m[0])} a ${num(t.altura_m[1])} m de altura e descida média de ${num(t.inclina_graus[0])} a ${num(t.inclina_graus[1])} graus, que acabe em terreno plano e tenha estrada a até ${num(t.estrada_m)} m. Na lista final, a mais longe ficou a ${num(Math.max(...morrotes.map((m) => m.estrada)))} m.`),
        h("li", {}, `Em cada encosta, testo 16 lados. A linha do voo e o campo não podem ter árvore, casa, água nem estrada, e ficam a ${num(t.fio_m)} m ou mais de fio mapeado.`),
        h("li", {}, "A nota junta a descida (30%), o campo (25%), o acesso (25%) e os ventos que servem (20%)."),
        h("li", {}, `Os melhores foram olhados um a um na imagem de satélite, por leitura automática com inteligência artificial. Dos ${num(t.vistos)} olhados, ${num(t.reprovados)} saíram, quase sempre por árvore no campo, córrego, erosão, mato ou brejo. Ficaram ${num(morrotes.length)}, com pelo menos 1 km entre um e outro. O que apareceu de ruim nos que ficaram está escrito no painel de cada um.`)),
      h("p", {}, "O corte é apertado: os três morrotes de treino que já estavam cadastrados na região ficaram abaixo dele. Então lugar bom também fica de fora.")),
    h("section", { className: "bloco" }, h("h3", {}, "Vento e térmica"),
      h("table", { className: "tabela" }, h("tbody", {},
        linha("Vento bom", "até 25 graus da frente, 5 a 19 km/h, rajada até 24", "USHPA, P2"),
        linha("Atenção", "até 45 graus, ou até o limite do piloto", "critério meu"),
        linha("Treino no morrote", "bom de 5 a 15 km/h com rajada até 19; no limite, até 19 com rajada de 24", "escolas do Brasil e USHPA, P1 e P2"),
        linha("Limites", "19 e 24, 24 e 29, 30 e 35 km/h de vento e rajada", "USHPA e HPAC"),
        linha("Trovoada", "ar muito instável no GFS (CAPE, índice de levantamento e inibição), só no painel do ponto. No verão marca muitas tardes", "cortes do NWS, dos EUA"),
        linha("Térmica", "velocidade convectiva do GFS, menos 1,2 m/s da vela", "RASP e NASA"),
        linha("Teto", "menor entre a camada de mistura e a base da nuvem, em dois modelos", "GFS e ECMWF"))),
      h("p", {}, `A previsão é do modelo europeu de 9 km. Ela não enxerga a rampa: brisa de encosta, rotor e canalização entre morros ficam de fora. O histórico de vento cobre de ${meta.periodo_vento.map((d) => d.split("-").reverse().join("/")).join(" a ")}, das 9h às 17h.`)),
    h("section", { className: "bloco" }, h("h3", {}, "De onde vêm os dados"),
      h("table", { className: "tabela" }, h("tbody", {},
        linha("Relevo", "ANADEM (chão) e Copernicus GLO-30 (copa)", "30 m"), linha("Uso do solo", "MapBiomas, Coleção 11 e coleção Sentinel-2 (beta)", "30 e 10 m"), linha("Árvores", "Meta e WRI, altura da copa", "1 m, lido a 10 m"), linha("Mato que cresceu depois", "Dynamic World, de abril a dezembro de 2026", "10 m"), linha("Casas", "GHSL, área construída", "10 m"),
        linha("Estradas, rede elétrica e nomes de lugar", "OpenStreetMap", "rede rural incompleta"), linha("Rampas", "XC Brasil e Guia 4 Ventos", rampas.length ? `${num(rampas.length)} na região` : "só para ajustar e conferir a conta"), linha("Vento histórico", "ECMWF IFS pela Open-Meteo", "9 km"), linha("Chuva histórica", "ERA5", "25 km"),
        linha("Parques e reservas", "CNUC, Ministério do Meio Ambiente", "julho de 2026"), linha("Espaço aéreo", "DECEA", "confira a versão em vigor")))),
    h("section", { className: "bloco" }, h("h3", {}, "O que fica de fora"),
      h("ul", { className: "conferir" }, h("li", {}, "Quem é o dono da terra e se a estrada é particular."), h("li", {}, "Fio de rede rural, que quase nunca está no mapa."), h("li", {}, "Se o espaço aéreo está liberado. Segundo a ANAC, só se voa nos espaços definidos pelo DECEA."), h("li", {}, "Rampa artificial ou clareira que ainda não existe: só entra encosta que já está aberta."), h("li", {}, "Rotor e sombra de vento, que dependem da direção do dia. O painel avisa quando há morro mais alto na frente."), h("li", {}, "Pouso escolhido por quem conhece o lugar. O modelo só vê o tamanho, a inclinação e o que está mapeado."))),
    h("details", { className: "bloco" }, h("summary", {}, "Créditos e licenças"),
      h("p", {}, "Os dados de terceiros foram recortados, reamostrados e combinados. O uso aqui é sem fins comerciais."),
      h("ul", { className: "conferir" },
        h("li", {}, fora("https://hge-iph.github.io/anadem/", "ANADEM"), ', da UFRGS e da ANA, e Copernicus GLO-30: "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved". As organizações responsáveis pelo programa Copernicus, por lei ou por delegação, não assumem nenhuma responsabilidade pelo uso do Copernicus WorldDEM-30.'),
        h("li", {}, fora("https://brasil.mapbiomas.org/", "Projeto MapBiomas"), ", Coleção 11 e coleção Sentinel-2 (beta) do mapa de uso e cobertura da terra, ", ccby(), "."),
        h("li", {}, fora("https://dynamicworld.app/", "Dynamic World"), ", produzido pelo Google com a National Geographic Society e o World Resources Institute, ", ccby(), ". Contém dados Copernicus Sentinel modificados (2026)."),
        h("li", {}, "High Resolution Canopy Height Maps, de WRI e Meta, ", ccby(), ". Imagens de origem © 2016 Maxar."),
        h("li", {}, "GHSL, Comissão Europeia, Joint Research Centre (JRC)."),
        h("li", {}, fora("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors"), ", licença ", fora("https://opendatacommons.org/licenses/odbl/1-0/", "ODbL"), ". As distâncias até estrada e rede elétrica e os nomes de lugar publicados aqui ficam disponíveis pela mesma licença."),
        h("li", {}, fora("https://dados.mma.gov.br/dataset/unidadesdeconservacao", "Cadastro Nacional de Unidades de Conservação"), ", Ministério do Meio Ambiente e Mudança do Clima, licença Creative Commons Atribuição."),
        h("li", {}, fora("https://geoaisweb.decea.mil.br/", "GeoAISWEB"), ", do DECEA. O portal AISWEB, do mesmo órgão, traz o selo ", ccby(), ". Município e estado de cada ponto: IBGE."),
        h("li", {}, "ERA5, Copernicus Climate Change Service, ", ccby(), ". Previsão e histórico de vento do ECMWF e da NOAA, pela Open-Meteo."),
        meta.chave_esri ? h("li", {}, "Imagem de satélite: World Imagery, da Esri. Quem usa este mapa concorda com os ", fora("https://www.esri.com/content/dam/esrisites/en-us/media/legal/platform/platform-legal.pdf", "termos da Esri"), ". A imagem pode ter anos e não substitui a vistoria no local.") : null,
        h("li", {}, "O crédito das imagens e dos mapas de fundo fica no canto do mapa."))),
    h("p", { className: "rotulo" }, `${num(candidatos.length)} pontos e ${num(morrotes.length)} morrotes calculados em ${new Date(meta.gerado).toLocaleDateString("pt-BR")}. Os critérios vêm de DHV, FFVL, USHPA e HPAC. `, fora("https://open-meteo.com/", "Weather data by Open-Meteo.com"), ", licença ", fora("https://creativecommons.org/licenses/by/4.0/deed.pt-br", "CC BY 4.0"), ", com interpolação e contas minhas."));
}
