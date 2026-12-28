// Folha do celular: o painel fica preso embaixo, por cima do mapa, e o dedo o arrasta entre três alturas. No computador ele é uma coluna fixa e nada daqui age.
const ORDEM = ["baixa", "meia", "alta"];
const DIZ = { baixa: "Abrir o painel", meia: "Abrir o painel inteiro", alta: "Recolher o painel" };

/** `cabecalho` devolve o último elemento que tem de aparecer com a folha baixa; `aoParar` roda a cada parada. */
export function criaFolha(painel, puxador, { cabecalho, aoParar }) {
  const estreita = matchMedia("(max-width: 820px)");
  let pos = "baixa", gesto = null, arrastou = 0, viva = false, altura = { baixa: 78, meia: 190, alta: 190 }; // 190: a de abertura, no estilo

  const mostra = (px) => { painel.style.transform = `translateY(${altura.alta - px}px)`; };
  /** Quanto da folha aparece em cada parada, em pontos da tela. */
  const mede = () => {
    const fim = cabecalho(), rolado = fim.closest(".corpo")?.scrollTop ?? 0;
    const baixa = Math.round(fim.getBoundingClientRect().bottom - painel.getBoundingClientRect().top + rolado);
    altura = { baixa, meia: Math.max(baixa, Math.round(innerHeight * 0.46)), alta: painel.offsetHeight };
  };
  const vai = (nova = pos) => {
    pos = nova; viva = true;
    if (estreita.matches) {
      document.body.dataset.folha = pos;
      mede(); mostra(altura[pos]);
      const texto = cabecalho().closest(".corpo");
      if (texto && pos === "baixa") texto.scrollTop = 0; // o nome do ponto está no começo do texto
      painel.style.setProperty("--sobra", `${altura.alta - altura[pos]}px`); // o fim do texto continua ao alcance com a folha pela metade
      document.documentElement.style.setProperty("--baixa", `${altura.baixa}px`);
      puxador.setAttribute("aria-expanded", pos !== "baixa"); puxador.setAttribute("aria-label", DIZ[pos]);
    } else { painel.style.transform = ""; delete document.body.dataset.folha; }
    aoParar();
  };

  const comeca = (e, x, y) => {
    const corpo = e.target.closest(".voltar") ? null : e.target.closest(".corpo");
    mede();
    gesto = { x, y, corpo, base: innerHeight - painel.getBoundingClientRect().top, rastro: [[e.timeStamp, y]], anda: false };
  };
  /** Diz se o movimento é da folha. Dentro do texto, só quando ele está no começo; de lado, quem rola é a tabela. */
  const move = (e, x, y) => {
    const g = gesto, dx = x - g.x, dy = y - g.y;
    if (!g.anda) {
      if (!dx && !dy) return false;
      if (Math.abs(dx) > Math.abs(dy) || (g.corpo && (g.corpo.scrollTop > 2 || (dy < 0 && pos === "alta")))) { gesto = null; return false; }
      g.anda = true; painel.classList.add("solta");
    }
    g.agora = Math.min(altura.alta, Math.max(altura.baixa, g.base - dy));
    mostra(g.agora);
    g.rastro = [...g.rastro.filter(([t]) => e.timeStamp - t < 90), [e.timeStamp, y]];
    return true;
  };
  /** Solta e assenta na parada mais perto que respeite o sentido do dedo: o do lance ou, sem lance, o do caminho andado. */
  const solta = (e) => {
    const g = gesto; gesto = null;
    if (!g?.anda) return;
    painel.classList.remove("solta"); arrastou = e.timeStamp;
    const [t0, y0] = g.rastro[0], [t1, y1] = g.rastro.at(-1), pressa = e.timeStamp - t1 > 90 ? 0 : (y0 - y1) / Math.max(1, t1 - t0); // pontos por ms, para cima
    const andou = g.agora - g.base, falta = (p) => Math.abs(altura[p] - g.agora);
    const servem = ORDEM.filter((p) => (Math.abs(pressa) > 0.2 ? (altura[p] - g.agora) * pressa > 0 : Math.abs(andou) < 60 || (altura[p] - g.base) * andou > 0));
    vai((servem.length ? servem : ORDEM).reduce((m, p) => (falta(p) < falta(m) ? p : m)));
  };

  /** Segundo dedo na tela, ligação chegando ou gesto do sistema: volta para a parada em que estava. */
  const desiste = () => { const andava = gesto?.anda; gesto = null; if (andava) { painel.classList.remove("solta"); vai(); } };

  painel.addEventListener("touchstart", (e) => { desiste(); if (viva && estreita.matches && e.touches.length === 1 && !e.target.closest("input[type=range]")) comeca(e, e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  painel.addEventListener("touchmove", (e) => { if (gesto && move(e, e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
  painel.addEventListener("touchend", solta); painel.addEventListener("touchcancel", desiste);
  // janela estreita no computador: o mouse puxa pelo cabeçalho
  painel.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && !e.button && estreita.matches && !e.target.closest(".corpo")) comeca(e, e.clientX, e.clientY); });
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && gesto) move(e, e.clientX, e.clientY); });
  addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") solta(e); });
  painel.addEventListener("click", (e) => { if (arrastou && e.timeStamp - arrastou < 60) { e.stopPropagation(); e.preventDefault(); } }, true);

  puxador.addEventListener("click", () => vai(ORDEM[(ORDEM.indexOf(pos) + 1) % 3]));
  puxador.addEventListener("keydown", (e) => {
    const passo = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (passo) { e.preventDefault(); vai(ORDEM[Math.min(2, Math.max(0, ORDEM.indexOf(pos) + passo))]); }
  });
  // com a folha baixa, tocar no título ou chegar pelo teclado no que está escondido abre
  painel.addEventListener("click", (e) => { if (pos === "baixa" && !e.target.closest("button, a")) vai("meia"); });
  painel.addEventListener("focusin", (e) => { if (pos === "baixa" && !e.target.closest("#puxador, .voltar")) vai("meia"); });

  // tela girada, janela mudada, título ou nome do ponto que muda de tamanho
  const olho = new ResizeObserver(() => { if (viva && !gesto) vai(); });
  olho.observe(painel);
  estreita.addEventListener("change", () => { if (viva) vai(); });
  return {
    vai,
    olha: (el) => olho.observe(el),
    get pos() { return pos; },
    get ativa() { return estreita.matches; },
    /** Quanto da tela a folha tampa, sem contar além da metade: inteira, ela já não deixa mapa para enquadrar. */
    get tampa() { return Math.min(altura[pos], altura.meia); },
    get baixa() { return altura.baixa; },
  };
}
