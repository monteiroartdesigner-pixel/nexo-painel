/* Raio-X 360: na ficha de quem pediu pelo site Nexo 360, tudo o que precisa ser olhado antes de atender
   (Google, site, redes sociais, atendimento e anúncios), ligado às entregas do pacote.
   Cada item é "Tem", "Falta" ou fica sem marcar. Disso saem o plano e a mensagem para o WhatsApp.
   Nada é enviado sozinho. Usa os globais do painel: esc, ic, hrefSeguro, rpc, toast, msgErro. */
(function () {
  const q = (t) => encodeURIComponent(t);
  const AREAS = [
    { id: "google", nome: "Google", entrega: "Perfil do Google e avaliações",
      links: (e) => [["Ver no Google Maps", `https://www.google.com/maps/search/?api=1&query=${q(`${e.nome} ${e.cidade || ""}`)}`]],
      itens: [
        ["g_aparece", "Aparece no Google", "A empresa aparece no Google"],
        ["g_dados", "Endereço, horário e telefone certos", "Endereço, horário e telefone no perfil"],
        ["g_fotos", "Fotos do lugar e do trabalho", "Fotos no perfil"],
        ["g_avaliacoes", "20 avaliações ou mais, nota boa", "Boas avaliações de clientes"],
      ] },
    { id: "site", nome: "Site", entrega: "Site de uma página",
      links: (e) => [["Procurar o site", `https://www.google.com/search?q=${q(`${e.nome} ${e.cidade || ""} site`)}`]],
      itens: [
        ["s_tem", "Tem site no ar", "Site no ar"],
        ["s_whats", "Abre bem no celular e tem botão de WhatsApp", "Site com botão de WhatsApp"],
      ] },
    { id: "redes", nome: "Redes sociais", entrega: "Instagram (3 posts por semana e stories)",
      links: (e) => [
        ["Procurar no Instagram", `https://www.google.com/search?q=${q(`${e.nome} ${e.cidade || ""} instagram`)}`],
        ["Procurar no Facebook", `https://www.facebook.com/search/pages?q=${q(e.nome)}`],
      ],
      itens: [
        ["r_perfil", "Tem Instagram da empresa", "Instagram da empresa"],
        ["r_posta", "Posta toda semana", "Instagram com posts toda semana"],
        ["r_bio", "Bio diz o que faz e leva ao WhatsApp", "Bio que leva o cliente ao WhatsApp"],
      ] },
    { id: "atendimento", nome: "Atendimento e vendas", entrega: "NEXO Prospect (funil, orçamento em PDF e lembretes)",
      links: () => [],
      itens: [
        ["a_whats", "WhatsApp Business da empresa", "WhatsApp da empresa organizado"],
        ["a_controle", "Anota os contatos e retorna os orçamentos", "Controle dos contatos e orçamentos"],
        ["a_prospec", "Busca clientes além da indicação", "Busca ativa de novos clientes"],
      ] },
    { id: "anuncios", nome: "Tráfego pago", entrega: "Anúncios no Google e no Instagram (a partir do dia 31)",
      links: (e) => [
        ["Anúncios no Instagram e Facebook", `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=${q(e.nome)}`],
        ["Anúncios no Google", "https://adstransparency.google.com/?region=BR"],
      ],
      itens: [
        ["t_meta", "Anúncio no Instagram ou Facebook", "Anúncios no Instagram e Facebook"],
        ["t_google", "Anúncio no Google", "Anúncios no Google"],
      ] },
  ];

  const rascunho = {};   // o que foi marcado e ainda não foi salvo, por cliente (a ficha se redesenha ao trocar de aba)

  // O que o raio-x automático do Google (quando há a chave) já sabe entra marcado.
  function doGoogle(r) {
    if (!r || r.estado !== "pronto") return {};
    if (!r.achou) return { g_aparece: "falta" };
    if (!r.confere) return {};
    const ok = Object.fromEntries((r.itens || []).map((i) => [i.item, i.ok ? "tem" : "falta"]));
    const m = { g_aparece: "tem", g_fotos: ok["Fotos"], g_avaliacoes: ok["Avaliações"], s_tem: ok["Site"] };
    if (ok["Horário"] && ok["Telefone"]) m.g_dados = ok["Horário"] === "tem" && ok["Telefone"] === "tem" ? "tem" : "falta";
    return Object.fromEntries(Object.entries(m).filter(([, v]) => v));
  }

  function estado(e) {
    if (!rascunho[e.id]) {
      const salvo = e.dados?.diagnostico360 || {};
      rascunho[e.id] = { marcas: { ...doGoogle(e.dados?.raio_x), ...(salvo.marcas || {}) }, notas: { ...(salvo.notas || {}) }, salvoEm: salvo.em || null };
    }
    return rascunho[e.id];
  }

  function resumo(e, st) {
    const areas = AREAS.map((a) => ({
      ...a,
      faltam: a.itens.filter(([k]) => st.marcas[k] === "falta"),
      tem: a.itens.filter(([k]) => st.marcas[k] === "tem"),
    }));
    const vistos = areas.reduce((n, a) => n + a.faltam.length + a.tem.length, 0);
    const total = AREAS.reduce((n, a) => n + a.itens.length, 0);
    return { areas, vistos, total, precisa: areas.filter((a) => a.faltam.length) };
  }

  function mensagem(e, st) {
    const r = resumo(e, st);
    if (!r.vistos) return "";
    const contato = String(e.dados?.nexo360?.contato || "").trim().split(/\s+/)[0];
    const linhas = [`Oi${contato ? `, ${contato}` : ""}! Aqui é o Ricardo, da NEXO. Fiz o raio-x da ${e.nome}.`];
    const bons = r.areas.flatMap((a) => a.tem.map(([, , frase]) => frase));
    if (bons.length) linhas.push("", "*O que você já tem:*", ...bons.map((f) => `✅ ${f}`));
    if (r.precisa.length) {
      linhas.push("", "*O que está faltando:*");
      r.precisa.forEach((a) => a.faltam.forEach(([, , frase]) => linhas.push(`⚠️ ${frase}`)));
      linhas.push("", "*Como o Nexo 360 resolve:*", ...r.precisa.map((a) => `• ${a.entrega}`));
    }
    linhas.push("", "Posso te explicar numa conversa rápida?");
    return linhas.join("\n");
  }

  function momento(caixa) {
    if (/apertado/i.test(caixa || "")) return "Caixa apertado: comece pelo que traz cliente sem gastar em anúncio.";
    if (/gira/i.test(caixa || "")) return "Vende, mas sobra pouco: vale chamar o Rogério (CWK) para olhar o caixa.";
    if (/tem caixa/i.test(caixa || "")) return "Tem caixa e falta direção: pode apresentar o pacote completo.";
    return "";
  }

  function plano(e, st) {
    const r = resumo(e, st);
    if (!r.vistos) return `<div class="peq muted">Marque os itens acima para ver o plano e a mensagem prontos.</div>`;
    const reputacaoFraca = ["g_aparece", "g_avaliacoes"].some((k) => st.marcas[k] === "falta");
    return `<div class="peq"><b>${r.precisa.length ? "O que oferecer" : "Nada faltando no que foi visto"}</b>
        ${r.precisa.map((a) => `<div>• ${esc(a.entrega)}</div>`).join("")}</div>
      ${reputacaoFraca ? `<div class="alert warn">${ic("alert")}<div>Reputação fraca no Google: arrume isso antes de ligar anúncio.</div></div>` : ""}
      <div class="peq" style="white-space:pre-wrap;border-left:2px solid var(--primary);padding-left:10px">${esc(mensagem(e, st))}</div>`;
  }

  function rodape(e, st) {
    const msg = mensagem(e, st);
    return `${msg && e.whatsapp ? `<a class="btn sm pri" target="_blank" rel="noopener" href="https://wa.me/${esc(e.whatsapp)}?text=${q(msg)}">${ic("wa")}Enviar raio-x</a>` : ""}
      <button type="button" class="btn sm" data-rx-salvar>Salvar raio-x</button>`;
  }

  window.rx360 = function (e, pode = true) {
    if ((e.origem || e.dados?.origem) !== "Nexo 360") return "";
    const st = estado(e), p = e.dados?.nexo360 || {}, r = resumo(e, st);
    const respostas = [["Contato", p.contato], ["Decide", p.decide], ["Aparece no Google", p.google], ["Caixa", p.caixa], ["Quando quer começar", p.quando], ["Origem", p.campanha || "Direto"]].filter((x) => x[1]);
    return `<section class="card" data-rx="${esc(e.id)}" style="display:grid;gap:12px;padding:14px">
      <div class="row between"><b style="font-size:15px">Raio-X 360</b><span class="peq muted" data-rx-conta>${r.vistos} de ${r.total} vistos</span></div>
      <div class="peq t2">${respostas.map(([n, v]) => `<div><span class="muted">${n}:</span> ${esc(v)}</div>`).join("")}
        ${momento(p.caixa) ? `<div style="margin-top:6px"><b>${esc(momento(p.caixa))}</b></div>` : ""}</div>
      ${AREAS.map((a) => `<fieldset style="border:0;border-top:1px solid rgb(127 140 170 / .25);margin:0;padding:10px 0 0;display:grid;gap:8px;min-width:0">
        <legend style="float:left;width:100%;padding:0;font-weight:700">${a.nome}</legend>
        ${a.links(e).length ? `<div class="row" style="gap:6px;clear:both">${a.links(e).map(([n, u]) => `<a class="btn sm" target="_blank" rel="noopener" href="${hrefSeguro(u)}">${ic("web")}${n}</a>`).join("")}</div>` : ""}
        ${a.itens.map(([k, n]) => `<div class="row between" style="gap:8px;flex-wrap:nowrap;clear:both">
          <span class="peq">${n}</span>
          <span class="row" style="gap:4px;flex-wrap:nowrap">${[["tem", "Tem"], ["falta", "Falta"]].map(([v, t]) => `<button type="button" class="chip" data-rx-k="${k}" data-rx-v="${v}" aria-pressed="${st.marcas[k] === v}" aria-label="${esc(n)}: ${t}" ${pode ? "" : "disabled"}>${t}</button>`).join("")}</span>
        </div>`).join("")}
        <input class="input" data-rx-nota="${a.id}" maxlength="300" placeholder="O que você viu (opcional)" aria-label="Anotação sobre ${a.nome}" value="${esc(st.notas[a.id] || "")}" ${pode ? "" : "disabled"}>
      </fieldset>`).join("")}
      <div data-rx-plano style="display:grid;gap:8px">${plano(e, st)}</div>
      ${pode ? `<div class="row" data-rx-pe>${rodape(e, st)}</div>` : ""}
    </section>`;
  };

  window.rx360Ligar = function (raiz, e) {
    const cx = raiz.querySelector("[data-rx]");
    if (!cx) return;
    const st = estado(e);
    const atualizar = () => {
      const r = resumo(e, st);
      cx.querySelector("[data-rx-conta]").textContent = `${r.vistos} de ${r.total} vistos`;
      cx.querySelector("[data-rx-plano]").innerHTML = plano(e, st);
      const pe = cx.querySelector("[data-rx-pe]");
      if (pe) { pe.innerHTML = rodape(e, st); ligarSalvar(); }
    };
    const ligarSalvar = () => {
      const b = cx.querySelector("[data-rx-salvar]");
      if (!b) return;
      b.onclick = async () => {
        b.disabled = true;
        const diag = { marcas: st.marcas, notas: st.notas, mensagem: mensagem(e, st) };
        try {
          await rpc("nexo_360_salvar_diagnostico", { p_empresa: e.id, p_diag: diag });
          e.dados = { ...(e.dados || {}), diagnostico360: diag };
          toast("Raio-X salvo.");
        } catch (err) { toast(msgErro(err), true); }
        b.disabled = false;
      };
    };
    cx.querySelectorAll("[data-rx-k]").forEach((b) => b.onclick = () => {
      const k = b.dataset.rxK, v = b.dataset.rxV;
      if (st.marcas[k] === v) delete st.marcas[k]; else st.marcas[k] = v;   // tocar de novo desmarca
      cx.querySelectorAll(`[data-rx-k="${k}"]`).forEach((x) => x.setAttribute("aria-pressed", st.marcas[k] === x.dataset.rxV));
      atualizar();
    });
    cx.querySelectorAll("[data-rx-nota]").forEach((c) => c.oninput = () => { st.notas[c.dataset.rxNota] = c.value; });
    ligarSalvar();
  };
})();
