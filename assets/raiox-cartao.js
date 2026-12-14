/* Raio-x curto (Ricardo, 12/12/2026): uma tela de celular (1080 x 1920) com a nota do Google, o que dá para melhorar e o
   que já está bom. O robô grava em dados.raiox (cada ponto com o link de onde viu); aqui a imagem é desenhada no navegador
   para o Ricardo baixar, copiar ou compartilhar no WhatsApp. Nada é enviado sozinho. Só o administrador da NEXO, na empresa da casa:
   a imagem leva o nome e o WhatsApp do Ricardo. Usa os globais do painel: esc, ic, urlSegura, hrefSeguro, sb, SUPABASE_URL, SUPABASE_KEY, rpc, msgErro, recarregarFicha, toast, abrirModal, $, $$, S. */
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

  // "Montar raio-x" (14/12/2026): o robô na nuvem não abre o Google Maps nem o Instagram, então o raio-x é montado aqui,
  // com a mesma busca no Google que o raio-x da Central usa (função nexo360-raiox-auto, só administrador).
  // As frases são fixas e só saem do que a busca viu: nada inventado. Cada ponto leva o link de onde foi visto.
  const notaNum = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
  window.rxMontarDoGoogle = function (e, res) {
    if (res?.google?.estado !== "achou") return { erro: "Não achei a empresa no Google. Confira o nome e a cidade da ficha." };
    const m = res.marcas || {}, n = notaNum(res.nota), q = parseInt(res.avaliacoes, 10) || 0;
    const mapa = urlSegura(res.google.mapa) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${e.nome} ${e.cidade || ""}`)}`;
    const site = urlSegura(res.siteVisto?.url || res.site) || mapa;
    const busca = `https://www.google.com/search?q=${encodeURIComponent(`${e.nome} ${e.cidade || ""} instagram`)}`;
    const nf = n.toFixed(1).replace(".", ",");
    const melhorar = [], bom = [];
    if (n && n < 4) melhorar.push({ t: `Nota ${nf} no Google`, d: "Quem compara escolhe outra empresa", onde: mapa });
    else if (q < 20) melhorar.push({ t: q ? `Só ${q} avaliações no Google` : "Nenhuma avaliação no Google", d: "Quem compara escolhe quem tem mais", onde: mapa });
    if (m.s_tem === "falta") melhorar.push(res.siteVisto?.estado === "so_rede"
      ? { t: "O site do Google leva para rede social", d: "Quem procura não acha uma página própria", onde: site }
      : { t: "Sem site no Google", d: "Quem procura não tem onde ver mais", onde: mapa });
    if (m.g_dados === "falta") melhorar.push({ t: "Endereço, horário ou telefone faltando", d: "O cliente fica em dúvida se vai abrir", onde: mapa });
    if (m.g_fotos === "falta") melhorar.push({ t: "Poucas fotos no perfil do Google", d: "Quem não conhece não vê como é o lugar", onde: mapa });
    if (m.r_perfil !== "tem" && !e.instagram) melhorar.push({ t: "Instagram não aparece no Google", d: "Quem procura pelo nome não acha o perfil", onde: busca });
    if (n >= 4.5 && q >= 5) bom.push({ t: `Nota ${nf} no Google`, onde: mapa });
    if (q >= 50) bom.push({ t: `${numero(q)} avaliações no Google`, onde: mapa });
    if (m.g_dados === "tem") bom.push({ t: "Endereço, horário e telefone no Google", onde: mapa });
    if (m.s_tem === "tem") bom.push({ t: "Site próprio no ar", onde: site });
    if (m.g_fotos === "tem") bom.push({ t: "Perfil do Google com fotos", onde: mapa });
    if (m.r_perfil === "tem" || e.instagram) bom.push({ t: "Tem Instagram da empresa", onde: e.instagram ? `https://www.instagram.com/${String(e.instagram).replace(/^@/, "")}/` : busca });
    bom.push({ t: "A empresa aparece no Google", onde: mapa });
    if (!melhorar.length) return { erro: "No Google está tudo em dia. Confira o Instagram à mão antes de montar o raio-x." };
    const google = n && q ? { nota: n, avaliacoes: q, frase: n >= 4.5 ? "Seus clientes aprovam" : n >= 4 ? "Boa nota, dá para crescer" : "Dá para subir essa nota", onde: mapa } : null;
    return { raiox: { google, melhorar: melhorar.slice(0, 3), bom: bom.slice(0, 2), em: new Date().toISOString().slice(0, 10) } };
  };
  async function montar(e, b) {
    const sessao = (await sb.auth.getSession()).data.session;
    if (!sessao) { toast("Entre de novo no painel.", true); return; }
    b.textContent = "Procurando no Google…";
    let res;
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/nexo360-raiox-auto`, { method: "POST",
        headers: { Authorization: "Bearer " + sessao.access_token, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ nome: e.nome, cidade: [e.cidade, e.estado].filter(Boolean).join(" "), site: e.site || "", instagram: e.instagram || "" }) });
      res = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(res.erro === "sem_acesso" ? "Só o administrador da NEXO pode montar o raio-x." : "A busca no Google não respondeu. Tente de novo em instantes.");
    } catch (err) { toast(err.message || "A busca no Google não respondeu.", true); return; }
    if (res.google?.estado === "sem_chave") { toast("A busca no Google está sem chave configurada.", true); return; }
    const feito = rxMontarDoGoogle(e, res);
    if (feito.erro) { toast(feito.erro, true); return; }
    try {
      await rpc("nexo_prospect_salvar_raiox", { p_empresa: e.id, p_raiox: feito.raiox });
      toast("Raio-x montado. Confira e envie.");
      await recarregarFicha(e.id);
    } catch (err) {
      // sem a função do banco ainda: mostra o raio-x mesmo assim, só não guarda
      toast("Raio-x montado, mas não foi guardado: " + msgErro(err), true);
      await ver({ ...e, dados: { ...(e.dados || {}), raiox: feito.raiox } }, feito.raiox);
    }
  }

  // Bloco na ficha do lead
  window.rxCartao = function (e) {
    if (!(S.master && S.casa)) return "";
    const r = raioxDe(e);
    if (!r) return `<section class="card" data-rx-cartao style="padding:14px 16px;display:grid;gap:8px">
      <div><b>Raio-x para abrir a conversa</b><div class="peq muted">Ainda não tem. O painel procura a empresa no Google (nota, avaliações, site, fotos e horário) e monta a imagem de uma tela de celular. Nada é enviado sozinho.</div></div>
      <div class="row"><button class="btn sm pri" data-rxc-montar>Montar raio-x</button></div>
    </section>`;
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
    const bm = $("[data-rxc-montar]", d);
    if (bm) bm.onclick = async () => { bm.disabled = true; try { await montar(e, bm); } finally { if (bm.isConnected) { bm.disabled = false; bm.textContent = "Montar raio-x"; } } };
  };
  window.rxCartaoDesenhar = desenhar; // para o teste automático
})();
