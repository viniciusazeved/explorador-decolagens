// Definição das camadas do mapa: nome, explicação e legenda. A cor vale para o desenho e para a legenda.
const hex = (c, a = 190) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), a];

export const CAMADAS = {
  nada: { nome: "Só o mapa" },
  nota: {
    nome: "Parecido com rampa", texto: "Quanto o terreno se parece com as rampas brasileiras em uso.",
    legenda: [["#f7c9a8", "20 a 40"], ["#f29a63", "40 a 60"], ["#e4571b", "60 a 80"], ["#a8330a", "80 a 100"]],
  },
  exigido: {
    nome: "Chega no pouso sem térmica", texto: "Planeio que a vela precisa fazer da encosta até um pouso, já com 100 m de sobra na chegada.",
    legenda: [["#0b4f4a", "até 4:1, folgado"], ["#1f8a80", "até 4,8:1, com 10 km/h contra"], ["#62b8ad", "até 5,5:1"], ["#a9dcd3", "até 6,5:1, só em dia calmo"], ["#d9d9d9", "até 8:1, justo demais"]],
  },
  declividade: {
    nome: "Declividade", texto: "A faixa boa para decolar vai de 15 a 25 graus. Acima disso, abortar fica difícil.",
    legenda: [["#8fb8d8", "até 5°, serve para pouso"], ["#f5d9a0", "12 a 15°, fraca"], ["#ee8f3d", "15 a 25°, boa para decolar"], ["#b5432a", "25 a 40°, técnica"], ["#5a1f3d", "mais de 40°, íngreme demais"]],
  },
  frente: {
    nome: "Para onde a encosta olha", texto: "Decola-se contra o vento: encosta virada para o leste pede vento leste.",
    legenda: [["#4a6fd0", "N"], ["#2f9fc4", "NE"], ["#2ea58a", "L"], ["#7fb03a", "SE"], ["#d9b429", "S"], ["#e27d35", "SO"], ["#d1507a", "O"], ["#8f5bc0", "NO"]],
  },
  uso: {
    nome: "Uso do solo", texto: "MapBiomas Coleção 11, ano 2025.",
    legenda: [["#e6cf86", "Pasto, campo e lavoura", "aberto"], ["#2f7d4f", "Mata e plantio de árvore", "mata"], ["#c2415d", "Cidade", "urbano"], ["#3b82c4", "Água", "agua"], ["#7d7d7d", "Mineração", "mineracao"], ["#f2ead2", "Areia", "areia"]],
  },
};
export const COR_POUSO = "#39d98a";

export const CORES = {
  ...Object.fromEntries(Object.entries(CAMADAS).filter(([, c]) => c.legenda).map(([k, c]) => [k, c.legenda.map((l) => hex(l[0]))])),
  uso: Object.fromEntries(CAMADAS.uso.legenda.map((l) => [l[2], hex(l[0], 170)])),
  pousos: [hex(COR_POUSO, 190)],
  alcance: [hex("#bfe6fb", 50), hex("#4aa3df", 85), hex(COR_POUSO, 215)],
};
