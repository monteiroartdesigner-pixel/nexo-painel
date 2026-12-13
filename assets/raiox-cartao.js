/* Raio-x curto (Ricardo, 12/12/2026): uma tela de celular (1080 x 1920) com a nota do Google, o que dá para melhorar e o
   que já está bom. O robô grava em dados.raiox (cada ponto com o link de onde viu); aqui a imagem é desenhada no navegador
   para o Ricardo baixar, copiar ou compartilhar no WhatsApp. Nada é enviado sozinho. Só o administrador da NEXO, na empresa da casa:
   a imagem leva o nome e o WhatsApp do Ricardo. Usa os globais do painel: esc, ic, urlSegura, hrefSeguro, toast, abrirModal, $, $$, S. */
(function () {
  const W = 1080, H = 1920, M = 80, LARG = W - 2 * M;
  const COR = { marinho: "#0B1537", azul: "#1D46C4", tinta: "#0E1A3C", suave: "#4A5679", prata: "#C9D2EA",
    verde: "#0A7A4B", vermelho: "#C22B35", fundoNota: "#F1F4FC", fundoRuim: "#FDF1F2", estrela: "#E8A100", cinza: "#8E9BC2" };
  const FONTE = "Archivo, system-ui, sans-serif";
  let logo = null;

  const raioxDe = e => {
    const r = e?.dados?.raiox;
    return r && Array.isArray(r.melhorar) && r.melhorar.length && Array.isArray(r.bom) && r.bom.length ? r : null;
  };
  const dataBRx = iso => /^\d{4}-\d{2}-\d{2}/.test(iso || "") ? iso.slice(0, 10).split("-").reverse().join("/") : "";
  const cidadeDe = e => [e.cidade, e.estado].filter(Boolean).join(", ");
  const numero = n => Number(n).toLocaleString("pt-BR");

  function fonte(ctx, peso, px) { ctx.font = `${peso} ${px}px ${FONTE}`; }
  function linhas(ctx, texto, largura) {
    const saida = []; let atual = "";
    for (const p of String(texto).split(/\s+/).filter(Boolean)) {
      const tenta = atual ? atual + " " + p : p;
      if (ctx.measureText(tenta).width <= largura || !atual) atual = tenta; else { saida.push(atual); atual = p; }
    }
    if (atual) saida.push(atual);
    return saida;
  }
  function caixa(ctx, x, y, w, h, r, cor) {
    ctx.fillStyle = cor; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
  }
  // Escreve as linhas a partir de y (topo) e devolve o novo topo. Sem "pinta", só mede.
  function texto(ctx, pinta, ls, x, y, altura, cor, alinha = "left") {
    if (pinta) { ctx.fillStyle = cor; ctx.textAlign = alinha; ctx.textBaseline = "top"; ls.forEach((l, i) => ctx.fillText(l, x, y + i * altura)); }
    return y + ls.length * altura;
  }

  // Desenha o miolo (da nota ao fim da lista boa) na escala k e devolve onde terminou.
  function miolo(ctx, r, y, k, pinta) {
    const g = r.google;
    if (g && g.nota) {
      const notaTxt = Number(g.nota).toFixed(1).replace(".", ",");
      fonte(ctx, 850, 104 * k); const wNota = ctx.measureText(notaTxt).width;
      const xTexto = M + 40 + 70 * k + wNota + 32, wTexto = M + LARG - 40 - xTexto;
      fonte(ctx, 600, 34 * k); const lf = g.frase ? linhas(ctx, g.frase, wTexto) : [];
      const hTexto = lf.length * 44 * k + 40 * k, hCaixa = Math.max(104 * k, hTexto) + 68 * k;
      if (pinta) {
        caixa(ctx, M, y, LARG, hCaixa, 28, COR.fundoNota);
        fonte(ctx, 850, 64 * k); ctx.fillStyle = COR.estrela; ctx.textBaseline = "middle"; ctx.textAlign = "left";
        ctx.fillText("★", M + 40, y + hCaixa / 2 + 4 * k);
        fonte(ctx, 850, 104 * k); ctx.fillStyle = COR.tinta; ctx.fillText(notaTxt, M + 40 + 70 * k, y + hCaixa / 2 + 6 * k);
      }
      let ty = y + (hCaixa - hTexto) / 2;
      fonte(ctx, 600, 34 * k); ty = texto(ctx, pinta, lf, xTexto, ty, 44 * k, COR.tinta);
      fonte(ctx, 500, 30 * k);
      texto(ctx, pinta, [`Nota no Google · ${numero(g.avaliacoes)} avaliações`], xTexto, ty + 4 * k, 36 * k, COR.suave);
      y += hCaixa;
    }
    const titulo = (rotulo, sinal, cor, yy) => {
      yy += 48 * k;
      if (pinta) {
        ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(M + 26 * k, yy + 26 * k, 26 * k, 0, Math.PI * 2); ctx.fill();
        fonte(ctx, 850, 32 * k); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(sinal, M + 26 * k, yy + 28 * k);
        fonte(ctx, 850, 42 * k); ctx.fillStyle = COR.tinta; ctx.textAlign = "left"; ctx.fillText(rotulo, M + 70 * k, yy + 28 * k);
      }
      return yy + 52 * k + 20 * k;
    };
    y = titulo("O que dá para melhorar", "!", COR.vermelho, y);
    r.melhorar.slice(0, 3).forEach((p, i) => {
      const xi = M + 44, wi = LARG - 44 - 32;
      fonte(ctx, 800, 40 * k); const lt = linhas(ctx, p.t, wi);
      fonte(ctx, 500, 32 * k); const ld = p.d ? linhas(ctx, p.d, wi) : [];
      const h = 26 * k * 2 + lt.length * 48 * k + (ld.length ? 6 * k + ld.length * 40 * k : 0);
      if (i) y += 20 * k;
      if (pinta) { caixa(ctx, M, y, LARG, h, 24, COR.fundoRuim); caixa(ctx, M, y, 10, h, [24, 0, 0, 24], COR.vermelho); }
      let yy = y + 26 * k;
      fonte(ctx, 800, 40 * k); yy = texto(ctx, pinta, lt, xi, yy, 48 * k, COR.tinta);
      fonte(ctx, 500, 32 * k); texto(ctx, pinta, ld, xi, yy + 6 * k, 40 * k, COR.suave);
      y += h;
    });
    y = titulo("O que já está bom", "✓", COR.verde, y);
    r.bom.slice(0, 2).forEach((p, i) => {
      fonte(ctx, 600, 38 * k); const lb = linhas(ctx, p.t, LARG - 70 * k);
      if (i) y += 20 * k;
      if (pinta) { fonte(ctx, 850, 38 * k); ctx.fillStyle = COR.verde; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText("✓", M + 10, y); }
      fonte(ctx, 600, 38 * k); y = texto(ctx, pinta, lb, M + 70 * k, y, 48 * k, COR.tinta);
    });
    return y;
  }

  async function desenhar(e, r) {
    await Promise.all(["850 84px", "800 40px", "600 34px", "500 32px"].map(f => document.fonts.load(`${f} Archivo`).catch(() => null)));
    if (!logo) logo = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = "assets/nexo-r.webp"; });
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);

    // cabeçalho
    fonte(ctx, 850, 84); if ("letterSpacing" in ctx) ctx.letterSpacing = "-1.6px";
    let nomePx = 84, ln = linhas(ctx, e.nome, LARG);
    while (ln.length > 2 && nomePx > 56) { nomePx -= 4; fonte(ctx, 850, nomePx); ln = linhas(ctx, e.nome, LARG); }
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    const hCab = 64 + 88 + 44 + 42 + ln.length * nomePx * 1.04 + 14 + 42 + 56;
    ctx.fillStyle = COR.marinho; ctx.fillRect(0, 0, W, hCab);
    if (logo) { const hl = 88 * logo.naturalHeight / logo.naturalWidth; ctx.filter = "brightness(1.35)"; ctx.drawImage(logo, M, 64 + (88 - hl) / 2, 88, hl); ctx.filter = "none"; }
    fonte(ctx, 850, 38); ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillText("Nexo 360", M + 106, 64 + 44);
    let y = 64 + 88 + 44;
    fonte(ctx, 600, 34); y = texto(ctx, true, ["Raio-x da sua empresa"], M, y, 42, COR.prata);
    fonte(ctx, 850, nomePx); if ("letterSpacing" in ctx) ctx.letterSpacing = "-1.6px";
    y = texto(ctx, true, ln, M, y, nomePx * 1.04, "#fff");
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    fonte(ctx, 500, 34); texto(ctx, true, [cidadeDe(e)], M, y + 14, 42, COR.prata);

    // rodapé e convite (fixos embaixo)
    const hRod = 156, yRod = H - hRod;
    ctx.fillStyle = COR.marinho; ctx.fillRect(0, yRod, W, hRod);
    fonte(ctx, 850, 38); texto(ctx, true, ["Ricardo · NEXO"], M, yRod + 36, 46, "#fff");
    fonte(ctx, 500, 32); texto(ctx, true, ["WhatsApp (45) 98805-7280"], M, yRod + 84, 40, COR.prata);
    fonte(ctx, 500, 24);
    const visto = linhas(ctx, `Visto em ${dataBRx(r.em) || dataBRx(new Date().toISOString())} no Google e no Instagram`, 380);
    texto(ctx, true, visto, W - M, yRod + hRod - 40 - visto.length * 32, 32, COR.cinza, "right");
    const hConv = 172, yConv = yRod - 48 - hConv;
    caixa(ctx, M, yConv, LARG, hConv, 28, COR.azul);
    fonte(ctx, 850, 44); texto(ctx, true, ["Posso te mostrar como resolver?"], M + 42, yConv + 38, 52, "#fff");
    fonte(ctx, 500, 32); texto(ctx, true, ["Sem compromisso. É só responder esta mensagem."], M + 42, yConv + 100, 40, "#DCE4FF");

    // miolo: diminui a letra até caber com folga antes do convite
    const topo = hCab + 56, limite = yConv - 32;
    let k = 1;
    while (k > 0.72 && miolo(ctx, r, topo, k, false) > limite) k -= 0.04;
    miolo(ctx, r, topo, k, true);
    return cv;
  }

  const blobDe = cv => new Promise(ok => cv.toBlob(ok, "image/png"));
  const nomeArquivo = e => `raio-x-${String(e.nome || "empresa").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;

  async function baixar(e, r) {
    const blob = await blobDe(await desenhar(e, r)), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = nomeArquivo(e); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Imagem baixada. É só anexar no WhatsApp.");
  }
  async function copiar(e, r) {
    try {
      const cv = await desenhar(e, r);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobDe(cv) })]);
      toast("Imagem copiada. No WhatsApp, é só colar (Ctrl+V).");
    } catch { toast("Este navegador não deixou copiar a imagem. Use Baixar.", true); }
  }
  async function compartilhar(e, r) {
    try {
      const arq = new File([await blobDe(await desenhar(e, r))], nomeArquivo(e), { type: "image/png" });
      await navigator.share({ files: [arq] });
    } catch (err) { if (err?.name !== "AbortError") toast("Não deu para compartilhar daqui. Use Baixar.", true); }
  }
  const textoDe = e => `Oi, tudo bem? Aqui é o Ricardo, da NEXO. Fiz um raio-x rápido da ${e.nome} no Google e no Instagram: o que já está bom e o que dá para melhorar. Segue aqui, sem compromisso.`;
  // Enviar no WhatsApp: no celular abre o compartilhar (imagem + texto, escolhe o WhatsApp); no computador copia a imagem
  // e abre a conversa com o texto pronto: lá é só colar a imagem (Ctrl+V) e enviar. Quem aperta enviar é sempre o Ricardo.
  async function enviarWhats(e, r) {
    // no Windows o navegador também compartilha, mas abre a janela do sistema: o compartilhar fica só para tela de toque
    if (matchMedia("(pointer: coarse)").matches && podeCompartilhar()) {
      try {
        const arq = new File([await blobDe(await desenhar(e, r))], nomeArquivo(e), { type: "image/png" });
        await navigator.share({ files: [arq], text: textoDe(e) });
      } catch (err) { if (err?.name !== "AbortError") toast("Não deu para compartilhar daqui. Use Baixar.", true); }
      return;
    }
    let copiou = false;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": desenhar(e, r).then(blobDe) })]); copiou = true; } catch { /* segue: abre a conversa mesmo assim */ }
    const url = `https://wa.me/${String(e.whatsapp).replace(/\D/g, "")}?text=${encodeURIComponent(textoDe(e))}`;
    const janela = window.open(url, "_blank");
    if (janela) janela.opener = null;
    toast(copiou ? "Imagem copiada. Na conversa, cole a imagem (Ctrl+V) e envie." : "Abri a conversa. Baixe a imagem e anexe no WhatsApp.", !copiou);
    if (!janela) toast("O navegador bloqueou a nova aba. Libere pop-ups para o nexoprospect.com.", true);
  }
  const podeCompartilhar = () => { try { return !!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] }); } catch { return false; } };

  function botoes(comVer = true, e = {}) {
    return `${e.whatsapp ? `<button class="btn sm pri" data-rxc="whats">${ic("wa")}Enviar no WhatsApp</button>` : ""}
      ${comVer ? `<button class="btn sm${e.whatsapp ? "" : " pri"}" data-rxc="ver">Ver raio-x</button>` : ""}
      <button class="btn sm" data-rxc="baixar">Baixar imagem</button>
      ${navigator.clipboard?.write && window.ClipboardItem ? `<button class="btn sm" data-rxc="copiar">${ic("copy")}Copiar imagem</button>` : ""}
      ${podeCompartilhar() && !e.whatsapp ? `<button class="btn sm" data-rxc="compartilhar">${ic("wa")}Compartilhar</button>` : ""}`;
  }
  function fontes(r) {
    const item = (rot, p) => `<li><span class="t2">${esc(rot)}:</span> ${esc(p.t)}${urlSegura(p.onde) ? ` · <a href="${hrefSeguro(p.onde)}" target="_blank" rel="noopener">onde vimos</a>` : ""}</li>`;
    return `<ul class="peq" style="margin:6px 0 0;padding-left:18px;display:grid;gap:4px">
      ${r.google && urlSegura(r.google.onde) ? `<li><span class="t2">Google:</span> nota ${esc(String(r.google.nota).replace(".", ","))}, ${esc(numero(r.google.avaliacoes))} avaliações · <a href="${hrefSeguro(r.google.onde)}" target="_blank" rel="noopener">onde vimos</a></li>` : ""}
      ${r.melhorar.map(p => item("Melhorar", p)).join("")}${r.bom.map(p => item("Bom", p)).join("")}</ul>`;
  }

  // Bloco na ficha do lead
  window.rxCartao = function (e) {
    const r = S.master && S.casa ? raioxDe(e) : null;
    if (!r) return "";
    return `<section class="card" data-rx-cartao style="padding:14px 16px;display:grid;gap:8px">
      <div><b>Raio-x para abrir a conversa</b><div class="peq muted">Uma tela de celular com o que está bom e o que dá para melhorar. Confira as fontes e envie você mesmo: nada vai sozinho.</div></div>
      <div class="row">${botoes(true, e)}</div>
      <details><summary class="peq">Conferir as fontes (${r.melhorar.length + r.bom.length + (r.google ? 1 : 0)})</summary>${fontes(r)}</details>
    </section>`;
  };

  function ligar(raiz, e, r) {
    $$("[data-rxc]", raiz).forEach(b => b.onclick = async () => {
      const acao = b.dataset.rxc; b.disabled = true;
      try {
        if (acao === "whats") await enviarWhats(e, r);
        else if (acao === "ver") await ver(e, r);
        else if (acao === "baixar") await baixar(e, r);
        else if (acao === "copiar") await copiar(e, r);
        else await compartilhar(e, r);
      } finally { b.disabled = false; }
    });
  }
  async function ver(e, r) {
    const cv = await desenhar(e, r), url = URL.createObjectURL(await blobDe(cv));
    abrirModal(`<div class="modal-h"><h2>Raio-x · ${esc(e.nome)}</h2><p class="muted" style="margin:6px 0 0">Assim o cliente vê no celular.</p></div>
      <div class="modal-b" style="display:grid;justify-items:center"><img src="${url}" alt="Raio-x de ${esc(e.nome)}" style="width:min(100%,340px);height:auto;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.35)"></div>
      <div class="modal-f" style="flex-wrap:wrap">${botoes(false, e)}<button class="btn ghost" data-fechar>Fechar</button></div>`,
      m => ligar(m, e, r));
  }
  window.rxCartaoLigar = function (d, e) {
    const r = S.master && S.casa ? raioxDe(e) : null, bloco = $("[data-rx-cartao]", d);
    if (r && bloco) ligar(bloco, e, r);
  };
  window.rxCartaoDesenhar = desenhar; // para o teste automático
})();
