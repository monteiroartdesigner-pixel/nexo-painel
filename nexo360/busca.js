/* Abertura "A busca": a rolagem comanda tudo (sem tempo próprio).
   Cada peça com data-t="de,ate" recebe --t (0 a 1) conforme o progresso da seção. */
(() => {
  const cine = document.querySelector(".cine--busca");
  if (!cine) return;
  const busca = cine.querySelector(".busca");
  const cam = cine.querySelector(".b-cam");
  const fone = cine.querySelector(".fone");
  const res = cine.querySelector(".res");
  const tela = cine.querySelector(".tela");
  const txt = cine.querySelector("[data-digita]");
  const aneis = cine.querySelector(".b-aneis .gira");
  const pesqIr = cine.querySelector(".pesq-ir");
  const momentos = [...cine.querySelectorAll(".momento")];
  const alvos = [...cine.querySelectorAll("[data-t]")].map((el) => {
    const [a, b] = el.dataset.t.split(",").map(Number);
    return { el, a, b };
  });
  const sats = [...cine.querySelectorAll("[data-sat]")];
  const fios = Object.fromEntries([...cine.querySelectorAll("[data-fio]")].map((e) => [e.dataset.fio, e]));
  const pontos = Object.fromEntries([...cine.querySelectorAll("[data-ponto]")].map((e) => [e.dataset.ponto, e]));
  const estreito = matchMedia("(max-width: 860px), (max-aspect-ratio: 4/5)");
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const FRASE = "Casa Aurora";
  const faixa = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const suave = (t) => t * t * (3 - 2 * t);
  const mola = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.3 * Math.pow(t - 1, 2));

  // teclado de desenho (só para dar vida à tela)
  const teclado = cine.querySelector("[data-teclado]");
  if (teclado) {
    const linhas = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
    teclado.innerHTML = linhas.map((l) => `<div class="tecl-l">${[...l].map((c) => `<span>${c}</span>`).join("")}</div>`).join("") +
      '<div class="tecl-l"><span class="larga"></span></div>';
  }

  let alvoP = 0, atual = -1;
  const progresso = () => {
    const r = cine.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / ((cine.offsetHeight - innerHeight) || 1)));
  };

  const ligar = (p) => {
    for (const o of alvos) o.el.style.setProperty("--t", suave(faixa(p, o.a, o.b)).toFixed(4));
    // no celular o aparelho começa no meio e só vai para o lado quando os cartões chegam
    cine.style.setProperty("--meio", (1 - suave(faixa(p, 0.38, 0.5))).toFixed(4));
    for (const s of sats) {
      const [a, b] = s.dataset.t.split(",").map(Number);
      s.style.setProperty("--t", mola(faixa(p, a, b)).toFixed(4));
    }

    // digitação da busca (0 a 0.12) e botão de enviar
    const n = Math.round(faixa(p, 0.02, 0.12) * FRASE.length);
    if (txt) txt.textContent = FRASE.slice(0, n);
    cine.style.setProperty("--press", p > 0.125 && p < 0.16 ? "1" : "0");

    // luz do palco e anéis
    busca.style.setProperty("--luz", suave(faixa(p, 0.3, 0.7)).toFixed(3));
    if (aneis) {
      aneis.style.setProperty("--giro", `${(p * 140).toFixed(1)}deg`);
      aneis.style.setProperty("--esc", (0.82 + 0.3 * suave(p)).toFixed(3));
    }

    // câmera: o celular gira devagar, chega perto no meio e recua no fim
    const entra = suave(faixa(p, 0, 0.1));
    const perto = suave(faixa(p, 0.1, 0.5)) - suave(faixa(p, 0.78, 1));
    const ry = (estreito.matches ? -8 : -22) * (1 - entra) + 6 * perto - 4 * suave(faixa(p, 0.5, 1));
    const rx = 10 * (1 - entra) - 2 * perto;
    const esc = (estreito.matches ? 0.94 : 0.92) + 0.08 * entra + 0.07 * perto;
    cam.style.transform = `translate3d(0, ${((1 - entra) * 38).toFixed(1)}px, 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${esc.toFixed(3)})`;
    fone.style.setProperty("--brilho", `${(-30 + 160 * faixa(p, 0.1, 0.95)).toFixed(1)}%`);

    // a ficha rola por dentro da tela, para mostrar as avaliações no fim
    if (res) res.style.top = `calc(${(-1 * suave(faixa(p, 0.72, 0.9))).toFixed(3)} * 11.5em)`;

    // textos
    const c = estreito.matches;
    for (const m of momentos) {
      const de = parseFloat((c && m.dataset.deCelular) || m.dataset.de || 0);
      const ate = parseFloat((c && m.dataset.ateCelular) || m.dataset.ate || 1);
      m.classList.toggle("ativo", p >= de && (p < ate || (ate >= 1 && p >= 1)));
    }
    cine.classList.toggle("andou", p > 0.02);
  };

  // fios: do celular até cada cartão, seguindo o flutuar deles
  const fiar = () => {
    if (estreito.matches) return;
    const base = busca.getBoundingClientRect();
    const f = fone.getBoundingClientRect();
    const cx = f.left + f.width / 2 - base.left, cy = f.top + f.height / 2 - base.top;
    for (const s of sats) {
      const k = s.dataset.sat;
      const fio = fios[k], ponto = pontos[k];
      if (!fio || !ponto) continue;
      const t = parseFloat(s.style.getPropertyValue("--t")) || 0;
      const r = s.getBoundingClientRect();
      const sx = r.left + r.width / 2 - base.left, sy = r.top + r.height / 2 - base.top;
      const esq = sx < cx;
      const x0 = esq ? f.left - base.left + 6 : f.right - base.left - 6;
      const y0 = cy + (sy - cy) * 0.35;
      const x1 = esq ? r.right - base.left : r.left - base.left;
      const y1 = sy;
      const mx = (x0 + x1) / 2;
      fio.setAttribute("d", `M${x0.toFixed(1)} ${y0.toFixed(1)} C${mx.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`);
      const q = Math.min(1, Math.max(0, t));
      fio.style.strokeDasharray = "1";
      fio.style.strokeDashoffset = (1 - q).toFixed(3);
      fio.style.opacity = q > 0.02 ? "1" : "0";
      ponto.setAttribute("cx", x1.toFixed(1));
      ponto.setAttribute("cy", y1.toFixed(1));
      ponto.style.opacity = q > 0.85 ? "1" : "0";
    }
  };

  // celular: os cartões formam uma coluna à direita, empilhada pela altura real de cada um (nada fica por cima de nada)
  const empilhar = () => {
    const ordem = ["google", "aval", "whats", "insta"].map((k) => cine.querySelector(`[data-sat="${k}"]`)).filter(Boolean);
    if (!estreito.matches) {
      for (const s of sats) { s.style.removeProperty("--x"); s.style.removeProperty("--y"); s.style.removeProperty("max-width"); }
      return;
    }
    const base = busca.getBoundingClientRect();
    const f = fone.getBoundingClientRect();
    const direita = base.width * 0.33 + f.width / 2; // onde a borda do aparelho fica quando os cartões entram
    const larg = Math.min(172, base.width - direita + 16);
    ordem.forEach((s) => (s.style.maxWidth = larg + "px"));
    const alturas = ordem.map((s) => s.offsetHeight);
    const total = alturas.reduce((x, y) => x + y, 0);
    const topo = f.top - base.top + 4, livre = f.height - 8;
    const gap = Math.max(6, Math.min(16, (livre - total) / Math.max(1, ordem.length - 1)));
    let y = topo;
    ordem.forEach((s, i) => {
      const w = Math.min(s.offsetWidth, larg);
      s.style.setProperty("--x", `${(base.width - 12 - w / 2).toFixed(1)}px`);
      s.style.setProperty("--y", `${(y + alturas[i] / 2).toFixed(1)}px`);
      y += alturas[i] + gap;
    });
  };
  addEventListener("resize", empilhar);
  addEventListener("load", empilhar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(empilhar);
  empilhar();

  const quadro = () => {
    alvoP = progresso();
    const antes = atual;
    atual = reduzir || atual < 0 ? alvoP : atual + (alvoP - atual) * 0.14;
    if (Math.abs(alvoP - atual) < 0.0004) atual = alvoP;
    if (atual !== antes) ligar(atual);
    fiar();
    requestAnimationFrame(quadro);
  };
  requestAnimationFrame(quadro);
})();
