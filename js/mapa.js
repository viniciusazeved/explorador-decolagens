// Mapa: fundo, camadas calculadas, pontos com o setor de vento e o ponto escolhido.
import { CAMADAS, COR_POUSO } from "./camadas.js";
import { CLASSES } from "./previsao.js";
import { h, poe, marca, fatia, disco } from "./util.js";

const M = window.maplibregl;
const COR_CLASSE = { boa: "#0b8f3c", aceitavel: "#f0a90b", fraca: "#7fb6d6", ruim: "#b8c4c8", n4: "#a8330a", n3: "#e4571b", n2: "#f29a63", n1: "#f7c9a8", rampa: "#ffffff" };
const vazio = () => ({ type: "FeatureCollection", features: [] });
const link = (href, texto) => `<a href="${href}" target="_blank" rel="noopener">${texto}</a>`;
const OSM = link("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors");
// Imagem nítida da Esri. Na versão local vem do serviço aberto; no site público, do endereço que pede chave.
const CREDITO_ESRI = `${link("https://www.esri.com", "Powered by Esri")}. Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community`;
const ESRI = { nome: "Satélite", maxzoom: 18, fino: true, attribution: CREDITO_ESRI, paint: { "raster-saturation": -0.15, "raster-brightness-max": 0.95 } };
const esri = (chave) => ({ ...ESRI, tiles: [chave ? `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${chave}` : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"] });
// Reserva do site: Sentinel-2, com 10 m por ponto, sem chave. Entra quando não há chave, ou quando ela vence ou acaba a cota.
const SENTINEL = {
  nome: "Satélite", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg"], maxzoom: 14,
  attribution: `${link("https://cloudless.eox.at", "EOxCloudless https://cloudless.eox.at")} by ${link("https://eox.at", "EOX IT Services GmbH")} (Contains modified Copernicus Sentinel data 2025), ${link("https://creativecommons.org/licenses/by-nc-sa/4.0/", "CC BY-NC-SA 4.0")}`,
  paint: { "raster-saturation": -0.05, "raster-brightness-min": 0.15, "raster-contrast": 0.25 },
};
const FUNDOS = {
  satelite: esri(),
  relevo: { nome: "Topográfico", tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png", "https://b.tile.opentopomap.org/{z}/{x}/{y}.png"], maxzoom: 17, attribution: `Mapa: ${OSM}, SRTM, ${link("https://opentopomap.org/", "© OpenTopoMap")} (${link("https://creativecommons.org/licenses/by-sa/3.0/", "CC-BY-SA")})` },
  ruas: { nome: "Ruas", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], maxzoom: 19, attribution: `Mapa: ${OSM}` },
};
// Em tela de muitos pontos por centímetro, pedir quadros menores enche a tela com a imagem no detalhe certo.
const QUADRO_FINO = Math.round(256 / Math.min(2, Math.max(1, window.devicePixelRatio || 1)));
const fonte = (f) => ({ type: "raster", tiles: f.tiles, tileSize: f.fino ? QUADRO_FINO : 256, maxzoom: f.maxzoom, attribution: f.attribution });

/** Tela de celular, em pé ou deitado: nela os créditos podem recolher. */
const pequena = matchMedia("(max-width: 820px), (max-height: 500px)").matches;
/** Aproximação para um voo inteiro na tela. O morrote é bem menor e chega mais perto, até onde a imagem de fundo aguenta. */
const LONGE = 14.2;
/** No celular o botão de camadas tampa o canto de cima do mapa. */
const comFolha = matchMedia("(max-width: 820px)");

export class Mapa {
  constructor(alvo, meta, trabalho, { protegidas, aereo, temRampas, vista }) {
    this.meta = meta; this.trabalho = trabalho; this.versao = 0; this.camada = "nada"; this.temRampas = temRampas;
    if (meta.publico) FUNDOS.satelite = meta.chave_esri ? esri(meta.chave_esri) : SENTINEL;
    this.alvo = null; // o que tem de continuar visível se a barra de tempo crescer
    this.coberto = 104; // quanto do pé do mapa está tampado pela barra de tempo ou, no celular, pela folha
    this.perto = LONGE; // até onde o mapa aproxima ao enquadrar
    this.quadroSimbolos = h("div", { className: "simbolos" });
    const [o, s, l, n] = vista;
    M.addProtocol("grade", async ({ url }) => {
      const [, camada, z, x, y] = url.match(/grade:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
      const img = await this.trabalho("quadro", { camada, z: +z, x: +x, y: +y });
      return { data: img ?? await this.transparente() };
    });
    const grade = (camada) => ({ type: "raster", tiles: [`grade://${camada}/{z}/{x}/{y}?0`], tileSize: 256, minzoom: 7, maxzoom: 14, bounds: meta.limites });
    this.gl = new M.Map({
      container: alvo, bounds: [[o, s], [l, n]], fitBoundsOptions: { padding: { top: 24, left: 24, right: 24, bottom: 130 } }, // 130: a barra de tempo cobre o pé do mapa
      maxPitch: 75, attributionControl: false, hash: false,
      style: {
        version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
        sources: {
          ...Object.fromEntries(Object.entries(FUNDOS).map(([k, f]) => [k, fonte(f)])),
          nomes: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: `${link("https://openfreemap.org", "OpenFreeMap")} ${link("https://www.openmaptiles.org/", "© OpenMapTiles")} Data from ${link("https://www.openstreetmap.org/copyright", "OpenStreetMap")}` },
          relevo3d: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: `Relevo 3D: ${link("https://github.com/tilezen/joerd/blob/master/docs/attribution.md", "Tilezen, com SRTM e GMTED2010 do USGS")}` },
          tema: grade("nota"), pousos: grade("pousos"), alcance: grade("alcance"),
          protegidas: { type: "geojson", data: protegidas }, aereo: { type: "geojson", data: aereo },
          kk7: { type: "raster", tiles: [`https://thermal.kk7.ch/tiles/skyways_all_all/{z}/{x}/{y}.png?src=${location.hostname}`], scheme: "tms", tileSize: 256, maxzoom: 13, attribution: `Rotas de voo: ${link("https://thermal.kk7.ch", "thermal.kk7.ch")} ${link("https://creativecommons.org/licenses/by-nc-sa/4.0/", "CC-BY-NC-SA")}` },
          candidatos: { type: "geojson", data: vazio() }, rampas: { type: "geojson", data: vazio() }, morrotes: { type: "geojson", data: vazio() }, rota: { type: "geojson", data: vazio() }, foco: { type: "geojson", data: vazio() }, vento: { type: "geojson", data: vazio() },
        },
        layers: this.camadas(),
      },
    });
    this.gl.addControl(new M.AttributionControl({ compact: pequena, customAttribution: 'Previsão: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a>' }), "bottom-left");
    this.gl.addControl(new M.NavigationControl({ visualizePitch: true }), "top-right");
    this.gl.addControl(new M.GeolocateControl({ trackUserLocation: true }), "top-right");
    this.gl.addControl(new M.ScaleControl({ maxWidth: 120 }), "bottom-right");
    this.gl.on("styleimagemissing", (e) => this.icone(e.id));
    // chave vencida ou sem cota: o mapa segue com a imagem de reserva
    if (meta.chave_esri) {
      let vendo = false;
      this.gl.on("error", async (e) => { if (e.sourceId !== "satelite" || vendo) return; vendo = true; await this.confereChave(); setTimeout(() => { vendo = false; }, 30000); });
    }
    this.pronto = new Promise((ok) => this.gl.once("style.load", ok)); // basta o estilo: a lista não espera as imagens nem cai com elas
    // quem mexeu no mapa com a mão escolheu a vista: não puxar de volta
    for (const e of ["dragstart", "zoomstart", "rotatestart"]) this.gl.on(e, (x) => { if (x.originalEvent) this.alvo = null; });
    // no celular os créditos aparecem por 5 segundos e recolhem no botão de informação, como a política do OpenStreetMap permite
    const imagens = new Promise((ok) => { this.gl.once("load", ok); setTimeout(ok, 10000); });
    if (pequena) imagens.then(() => setTimeout(() => document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"), 5000));
  }

  camadas() {
    const fundo = (k) => ({ id: k, type: "raster", source: k, layout: { visibility: k === "satelite" ? "visible" : "none" }, paint: FUNDOS[k].paint ?? {} });
    const tema = (id, fonte, opacidade, visivel) => ({ id, type: "raster", source: fonte, layout: { visibility: visivel ? "visible" : "none" }, paint: { "raster-opacity": opacidade, "raster-resampling": "nearest", "raster-fade-duration": 0 } });
    const icone = (id, fonte, escala, extra = {}) => ({
      id, type: "symbol", source: fonte,
      layout: {
        "icon-image": ["get", "icone"], "icon-rotate": ["get", "giro"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport", "symbol-sort-key": ["get", "ordem"], "icon-padding": 1,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 8, 0.52 * escala, 9.5, 0.68 * escala, 11, 0.85 * escala, 14, escala], "icon-overlap": ["step", ["zoom"], "never", 11.5, "always"], ...extra,
      },
      paint: { "icon-opacity": ["case", ["==", ["get", "classe"], "ruim"], 0.7, 1] },
    });
    return [
      { id: "papel", type: "background", paint: { "background-color": "#dfe7e8" } }, fundo("satelite"), fundo("relevo"), fundo("ruas"),
      tema("tema", "tema", 0.85, false), tema("pousos", "pousos", 0.8, false), tema("kk7", "kk7", 0.8, false), tema("alcance", "alcance", 1, false),
      { id: "vias", type: "line", source: "nomes", "source-layer": "transportation", minzoom: 9, filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "track", "service"]]],
        paint: { "line-color": ["match", ["get", "class"], ["motorway", "trunk", "primary"], "#ffd98a", "#ffffff"], "line-opacity": 0.75, "line-width": ["interpolate", ["linear"], ["zoom"], 9, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 1, 0.2], 14, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 3, 1.6]] } },
      { id: "protegidas", type: "line", source: "protegidas", filter: ["==", ["get", "integral"], true], layout: { visibility: "visible" }, paint: { "line-color": "#9be37a", "line-width": 1.6, "line-dasharray": [3, 2] } },
      { id: "aereo-area", type: "fill", source: "aereo", layout: { visibility: "none" }, paint: { "fill-color": "#c0328a", "fill-opacity": ["case", ["==", ["get", "tipo"], "Proibida"], 0.32, 0.1] } },
      { id: "aereo", type: "line", source: "aereo", layout: { visibility: "none" }, paint: { "line-color": "#c0328a", "line-width": 1.5 } },
      { id: "rota-borda", type: "line", source: "rota", layout: { "line-cap": "round" }, paint: { "line-color": "#12303b", "line-width": 6, "line-opacity": 0.9 } },
      { id: "rota", type: "line", source: "rota", paint: { "line-color": "#ffffff", "line-width": 3, "line-dasharray": [3, 2] } },
      { id: "cidades", type: "symbol", source: "nomes", "source-layer": "place", maxzoom: 14, filter: ["in", ["get", "class"], ["literal", ["city", "town", "village"]]],
        layout: { "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]], "text-font": ["Noto Sans Regular"], "text-size": ["match", ["get", "class"], "city", 14, "town", 12.5, 11], "symbol-sort-key": ["get", "rank"], "text-padding": 6 },
        paint: { "text-color": "#ffffff", "text-halo-color": "rgba(12,30,38,.85)", "text-halo-width": 1.4 } },
      { id: "vento", type: "symbol", source: "vento", minzoom: 7, layout: { visibility: "none", "icon-image": "vento", "icon-rotate": ["get", "giro"], "icon-rotation-alignment": "map", "icon-size": ["get", "tamanho"], "icon-overlap": "never", "icon-padding": ["interpolate", ["linear"], ["zoom"], 7.5, 1, 9, 8] }, paint: { "icon-opacity": 0.9 } }, // some onde encosta em ponto ou em outra seta
      icone("rampas", "rampas", 0.8), icone("candidatos", "candidatos", 1), icone("morrotes", "morrotes", 1),
      { id: "rampas-nome", type: "symbol", source: "rampas", minzoom: 11, layout: { "text-field": ["get", "nome"], "text-font": ["Noto Sans Regular"], "text-size": 11.5, "text-offset": [0, 1.5], "text-anchor": "top", "text-max-width": 12, "text-optional": true }, paint: { "text-color": "#fff", "text-halo-color": "rgba(12,30,38,.9)", "text-halo-width": 1.4 } },
      { id: "foco-pouso", type: "circle", source: "foco", filter: ["==", ["get", "tipo"], "pouso"], paint: { "circle-radius": 9, "circle-color": "#ffffff", "circle-stroke-color": "#0b8f3c", "circle-stroke-width": 5 } },
      { id: "foco", type: "symbol", source: "foco", filter: ["==", ["get", "tipo"], "decolagem"], layout: { "icon-image": ["get", "icone"], "icon-rotate": ["get", "giro"], "icon-rotation-alignment": "map", "icon-size": 1.35, "icon-overlap": "always" } },
      { id: "foco-nome", type: "symbol", source: "foco", filter: ["has", "nome"], layout: { "text-field": ["get", "nome"], "text-font": ["Noto Sans Regular"], "text-size": 13, "text-offset": [0, 1.7], "text-anchor": "top", "text-overlap": "always" }, paint: { "text-color": "#fff", "text-halo-color": "rgba(12,30,38,.95)", "text-halo-width": 1.8 } },
    ];
  }

  /** Quando a chave não vale, a Esri responde 200 com um aviso em texto: só conta como boa a resposta que é imagem. Sem rede, não conclui nada. */
  async confereChave() {
    const r = await fetch(FUNDOS.satelite.tiles[0].replace("{z}/{y}/{x}", "0/0/0"), { cache: "no-store" }).catch(() => null);
    if (r && !(r.ok && r.headers.get("content-type")?.startsWith("image/"))) this.reserva();
  }

  /** Troca a imagem nítida pela de reserva, sem mexer no resto do mapa. */
  reserva() {
    if (FUNDOS.satelite === SENTINEL) return;
    console.warn("A imagem da Esri não respondeu com esta chave; usando o Sentinel-2.");
    FUNDOS.satelite = SENTINEL;
    const visibility = this.gl.getLayoutProperty("satelite", "visibility");
    this.gl.removeLayer("satelite"); this.gl.removeSource("satelite");
    this.gl.addSource("satelite", fonte(SENTINEL));
    this.gl.addLayer({ id: "satelite", type: "raster", source: "satelite", layout: { visibility }, paint: SENTINEL.paint }, "relevo");
  }

  async transparente() { return (this._nada ??= await createImageBitmap(new ImageData(1, 1))); }

  /** Desenha o disco na hora em que o mapa pede: "d|classe|frentes" para ponto, "r|..." para rampa conhecida, "m|..." para morrote, "f|..." para o escolhido. */
  icone(id) {
    const L = 64, c = L / 2, tela = document.createElement("canvas");
    tela.width = tela.height = L;
    const g = tela.getContext("2d");
    if (id === "vento") {
      g.fillStyle = "#fff"; g.strokeStyle = "#12303b"; g.lineWidth = 3; g.lineJoin = "round";
      const p = new Path2D("M32 6 L45 54 L32 45 L19 54Z"); g.stroke(p); g.fill(p);
    } else {
      const [tipo, classe, frentes] = id.split("|");
      if (!frentes) return;
      // no ponto novo, a previsão pinta o disco inteiro e a fatia fica branca; pela nota, só a fatia tem cor
      const f = frentes.split(",").map(Number).filter(Number.isFinite), conhecida = tipo === "r", escolhido = tipo === "f", previsao = tipo === "d" && !classe.startsWith("n");
      g.beginPath(); g.arc(c, c, 27, 0, 7); g.fillStyle = conhecida ? "#12303b" : previsao ? COR_CLASSE[classe] : "#fff"; g.fill();
      g.lineWidth = escolhido ? 6 : 3; g.strokeStyle = conhecida ? "#fff" : escolhido ? "#e4571b" : "#12303b"; g.stroke();
      g.fillStyle = previsao ? "#fff" : COR_CLASSE[classe] ?? "#e4571b";
      for (const a of f) g.fill(new Path2D(fatia(c, c, 24, a, f.length > 1 ? 22.5 : 34)));
      g.beginPath(); g.arc(c, c, 3.6, 0, 7); g.fillStyle = conhecida ? "#fff" : "#12303b"; g.fill();
    }
    if (!this.gl.hasImage(id)) this.gl.addImage(id, g.getImageData(0, 0, L, L), { pixelRatio: 2 });
  }

  pontos(fonte, lista) {
    this.gl.getSource(fonte)?.setData({ type: "FeatureCollection", features: lista.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] }, properties: p.props })) });
  }

  mostra(id, visivel) { this.gl.setLayoutProperty(id, "visibility", visivel ? "visible" : "none"); }

  tema(camada) {
    this.camada = camada;
    if (camada === "nada") return this.mostra("tema", false);
    this.gl.getSource("tema").setTiles([`grade://${camada}/{z}/{x}/{y}?${++this.versao}`]);
    this.mostra("tema", true);
  }

  fundo(qual) { for (const k of Object.keys(FUNDOS)) this.mostra(k, k === qual); }

  relevo(ligado) {
    this.gl.setTerrain(ligado ? { source: "relevo3d", exaggeration: 1.2 } : null);
    this.gl.easeTo({ pitch: ligado ? 62 : 0, duration: 800 });
  }

  /** Enquadramento do próximo lugar aberto. */
  aproxima(morrote) { this.perto = !morrote ? LONGE : FUNDOS.satelite === SENTINEL ? 15.2 : 16.2; }

  /** Marca o ponto escolhido, a rota até o pouso e a área alcançada. */
  destaca(p, classe) {
    const f = [], [alto, baixo] = p?.tipo === "morrote" ? ["alto", "campo"] : ["decolagem", "pouso"];
    if (p) f.push({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] }, properties: { tipo: "decolagem", ...(p.pouso ? { nome: alto } : {}), icone: `f|${classe ?? "n3"}|${(p.semFrente ? ["sem"] : p.frentes ?? [0]).join(",")}`, giro: p.frentes ? 0 : p.frente } });
    if (p?.pouso) f.push({ type: "Feature", geometry: { type: "Point", coordinates: p.pouso }, properties: { tipo: "pouso", nome: baixo } });
    this.gl.getSource("foco").setData({ type: "FeatureCollection", features: f });
    this.gl.getSource("rota").setData(p?.rota?.length > 1 ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: p.rota } } : vazio());
  }

  alcance(ligado) {
    if (ligado) this.gl.getSource("alcance").setTiles([`grade://alcance/{z}/{x}/{y}?${++this.versao}`]);
    this.mostra("alcance", ligado);
  }

  /** Enquadra só se algum dos pontos estiver fora da parte livre da tela. */
  garante(coords) {
    this.alvo = coords;
    if (this.gl.isMoving()) { // no meio do voo a posição na tela ainda não vale: confere quando parar
      if (!this.espera) { this.espera = true; this.gl.once("moveend", () => { this.espera = false; if (this.alvo) this.garante(this.alvo); }); }
      return;
    }
    const { clientWidth: w, clientHeight: a } = this.gl.getContainer(), baixo = a - this.coberto - 45, alto = comFolha.matches ? 62 : 30; // 45: o nome do ponto fica embaixo dele
    if (coords.some((c) => { const p = this.gl.project(c); return p.x < 30 || p.x > w - 30 || p.y < alto || p.y > baixo; })) this.enquadra(coords);
  }

  enquadra(coords) {
    this.alvo = coords;
    const b = coords.reduce((a, c) => a.extend(c), new M.LngLatBounds(coords[0], coords[0]));
    // folga para o quadro de camadas, a barra de tempo e os nomes dos pontos
    const camadas = document.querySelector("#camadas details")?.open ? document.querySelector("#camadas").offsetWidth : 0;
    const { clientWidth: w, clientHeight: a } = this.gl.getContainer(), largo = w > 700, embaixo = Math.min(this.coberto + 80, a - 160); // sobra sempre um pedaço de mapa
    this.gl.fitBounds(b, { padding: { top: comFolha.matches ? 76 : 60, right: largo ? 90 : 50, bottom: embaixo, left: (largo ? camadas : 0) + 60 }, maxZoom: this.perto, duration: 900, pitch: this.gl.getPitch() });
  }

  /** A legenda dos símbolos acompanha o modo: pela previsão o disco inteiro tem a cor do vento, pela nota só a fatia. No morrote a cor fica sempre nas fatias, que são muitas. */
  simbolos(previsao, morrotes) {
    if (morrotes) return poe(this.quadroSimbolos, previsao ? Object.entries(CLASSES).map(([k, c]) => [disco([0, 45], { lado: 22, cor: `var(--${k})` }), c.legenda.replace("ponto novo", "morrote")]) : [disco([0, 45], { lado: 22 }), "morrote, com os lados de vento que servem"]);
    const rampa = [disco([0], { lado: 22, fundo: "var(--tinta)", cor: previsao ? "var(--boa)" : "#fff" }), previsao ? "rampa conhecida, com a cor na fatia" : "rampa conhecida"];
    poe(this.quadroSimbolos, previsao ? Object.entries(CLASSES).map(([k, c]) => [disco([0], { lado: 22, fundo: `var(--${k})`, cor: "#fff" }), c.legenda]) : [disco([0], { lado: 22 }), "ponto novo, com a frente da encosta"], this.temRampas ? rampa : null);
  }

  controles(alvo, aoTrocar) {
    const legenda = h("div", { className: "legenda" });
    const pinta = (k) => {
      const c = CAMADAS[k];
      poe(legenda, c.legenda ? [h("p", {}, c.texto), c.legenda.map(([cor, texto]) => marca(cor, texto))] : null);
      legenda.classList.toggle("em-linha", k === "frente");
    };
    const radio = (grupo, valor, nome, marcado, ao) => h("label", {}, h("input", { type: "radio", name: grupo, value: valor, checked: marcado, onchange: () => ao(valor) }), nome);
    const caixa = (nome, marcado, ao, cor, dica) => h("label", { title: dica }, h("input", { type: "checkbox", checked: marcado, onchange: (e) => ao(e.target.checked) }), nome, cor ? h("i", { className: "amostra", style: { background: cor } }) : null);
    poe(alvo, h("details", { open: window.innerWidth > 900 },
      h("summary", {}, "Camadas"),
      this.quadroSimbolos,
      h("fieldset", {}, h("legend", {}, "Relevo e terreno"), Object.entries(CAMADAS).map(([k, c]) => radio("tema", k, c.nome, k === "nada", (v) => { this.tema(v); pinta(v); aoTrocar?.(v); }))),
      legenda,
      h("fieldset", {}, h("legend", {}, "Mostrar também"),
        caixa("Áreas onde dá para pousar", false, (v) => this.mostra("pousos", v), COR_POUSO),
        caixa("Parques e reservas", true, (v) => this.mostra("protegidas", v), "repeating-linear-gradient(90deg, #6fbf4b 0 5px, transparent 5px 8px)"),
        caixa("Espaço aéreo restrito", false, (v) => { this.mostra("aereo", v); this.mostra("aereo-area", v); }, "#c0328a"),
        caixa("Rotas de voo registradas", false, (v) => this.mostra("kk7", v), "linear-gradient(90deg, #1c2ad0, #37b6e8, #f2d234, #e0451f)", "Trechos voados por outros pilotos, do thermal.kk7.ch. Lugar vazio quer dizer pouco voo registrado, não falta de térmica."),
        caixa("Relevo em 3D", false, (v) => this.relevo(v))),
      h("fieldset", { className: "linha" }, h("legend", {}, "Fundo"), Object.entries(FUNDOS).map(([k, f]) => radio("fundo", k, f.nome, k === "satelite", (v) => this.fundo(v))))));
    pinta("nada");
    this.simbolos(false);
  }
}
