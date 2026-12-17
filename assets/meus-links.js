"use strict";
// ============================================================================
// MEUS LINKS · portfólio, site de um produto... de cada cliente do NEXO Prospect (30/11/2026, pedido do Ricardo).
// O link do produto vai junto com a mensagem que fala dele. A IA só ESCOLHE um item da lista (pelo nome e pelo "quando usar");
// o endereço é sempre o cadastrado aqui. Na ficha do contato, a escolha de uma pessoa vale mais que a da IA.
// Usa S, rpc, esc, hrefSeguro, ic, toast, msgErro, confirmar, abrirModal, fecharModal, rotaAtual e cadMensagem do Prospect.
// Banco: nexo_meus_links, nexo_meu_link_salvar, nexo_meu_link_excluir, nexo_prospect_link_do_lead.
// (Não confundir com assets/links.js, a caixa "Mandar link ou contato" do Início.)
// ============================================================================

const ML_EXEMPLO = "Olá, tudo bem? Pesquisei a Loja Exemplo na internet e quis falar com vocês. Posso mostrar, sem compromisso?";
const mlPode = () => ["plataforma", "dono", "admin", "editor"].includes(S.papel);
const mlTxt = v => String(v ?? "").trim();
const mlDe = id => (S.links || []).find(l => l.id === id) || null;
const mlCompleta = url => { const u = mlTxt(url); return !u || /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : "https://" + u; };
const mlUrlOk = url => /^https:\/\/[^\s<>"'@]+\.[^\s<>"']+$/i.test(url) && !url.slice(8).split("/")[0].includes("@") && url.length <= 300;
const mlRotuloUrl = url => String(url).replace(/^https:\/\//i, "").replace(/\/$/, "");

// Junta o link escolhido ao fim da mensagem. Sem link escolhido, ou se o endereço já está no texto, não muda nada.
function mlJuntar(texto, link, chamada, idioma) {
  const t = String(texto || "");
  if (!t || !link || t.includes(link.url) || t.includes(mlRotuloUrl(link.url))) return t;
  return `${t.trimEnd()}\n\n${mlTxt(chamada) || (idioma === "en" ? "Take a look here:" : "Veja aqui:")}\n${link.url}`;
}
const mlAplicar = (texto, k) => mlJuntar(texto, k?.link_id ? mlDe(k.link_id) : null, k?.link_chamada, k?.idioma);

async function mlCarregar() {
  try { const r = await rpc("nexo_meus_links", { p_agente: S.agente }); S.links = Array.isArray(r) ? r : null; }
  catch { S.links = null; }   // banco sem a função: o painel fica como antes
}

// Mensagem para o pré-save: uma pronta da própria conta, ou um modelo marcado como exemplo.
function mlModelo() {
  for (const e of S.empresas || []) for (const k of e.campanhas || [])
    if (k.mensagem_pt && k.idioma !== "en") return { texto: cadMensagem(k.mensagem_pt, k.idioma), rotulo: `Exemplo com uma mensagem pronta sua, para ${e.nome}` };
  return { texto: cadMensagem(ML_EXEMPLO, "pt"), rotulo: "Exemplo" };
}

// ---------------------------------------------------------------- aba Meus links
async function mlTela(el) {
  const topo = botao => `<div class="page-h"><div><h1>Meus links</h1><p>Portfólio, site de um produto ou serviço. O link vai junto com a mensagem que fala daquele assunto.</p></div>${botao || ""}</div>`;
  el.innerHTML = `${topo()}<div class="sk" style="height:200px"></div>`;
  await mlCarregar();
  if (rotaAtual() !== "links") return;
  if (!S.links) { el.innerHTML = `${topo()}<div class="alert warn">${ic("alert")}<div>Não deu para abrir os links agora. Atualize a página em instantes.</div></div>`; return; }
  const pode = mlPode();
  el.innerHTML = `<div class="ml">${topo(pode ? `<button class="btn pri" type="button" id="mlNovo">${ic("plus")}Adicionar link</button>` : "")}
    <div class="alert">${ic("info")}<div>A IA escolhe, entre estes links, o que combina com cada contato, pelo <b>nome</b> e pelo <b>quando usar</b>. Ela nunca cria endereço. Se nenhum combinar, a mensagem vai sem link. Na ficha do contato você pode trocar.
      <div class="peq muted">O link vai no 2º contato, não na primeira mensagem: link para quem ainda não conhece você parece spam e derruba a resposta.</div></div></div>
    ${S.links.length ? `<ul class="ml-lista">${S.links.map(l => `<li class="card ml-item" data-ml="${esc(l.id)}">
        <div class="grow"><h2>${esc(l.nome)}</h2><a class="ml-url" href="${hrefSeguro(mlUrlOk(l.url) ? l.url : "")}" target="_blank" rel="noopener">${esc(mlRotuloUrl(l.url))}</a>
          ${l.quando ? `<p class="muted peq">Quando usar: ${esc(l.quando)}</p>` : `<p class="muted peq">Sem "quando usar": a IA decide pelo nome.</p>`}</div>
        ${pode ? `<div class="row"><button type="button" class="btn sm" data-ml-editar aria-label="Editar o link ${esc(l.nome)}">${ic("edit")}Editar</button><button type="button" class="btn sm danger" data-ml-excluir aria-label="Excluir o link ${esc(l.nome)}">${ic("trash")}Excluir</button></div>` : ""}</li>`).join("")}</ul>`
      : `<div class="card"><div class="empty"><h2>Nenhum link ainda</h2><p class="muted" style="margin:0;max-width:440px">Cadastre o link e o nome do que você oferece. Ex.: "Portfólio de sites", "Agenda online", "Catálogo de uniformes".</p></div></div>`}</div>`;
  const novo = el.querySelector("#mlNovo"); if (novo) novo.onclick = () => mlFormulario(el, null);
  el.querySelectorAll("[data-ml]").forEach(item => {
    const l = mlDe(item.dataset.ml);
    const ed = item.querySelector("[data-ml-editar]"); if (ed) ed.onclick = () => mlFormulario(el, l);
    const ex = item.querySelector("[data-ml-excluir]"); if (ex) ex.onclick = () => {
      confirmar("Excluir link?", `<b>${esc(l.nome)}</b> sai da lista. As mensagens que usavam este link voltam a ir sem link, e a IA pode escolher outro. Os contatos e as mensagens não são apagados.`, async () => {
        await rpc("nexo_meu_link_excluir", { p_agente: S.agente, p_id: l.id });
        toast("Link excluído."); await carregarTudo(); if (rotaAtual() === "links") await mlTela(el);
      }, "Excluir link", true);
      document.querySelector("#modal [data-fechar]")?.focus();
    };
  });
}

// Adicionar ou editar em dois passos: preencher e CONFERIR como a mensagem vai sair (pré-save) antes de gravar.
function mlFormulario(el, atual) {
  const d = { nome: atual?.nome || "", url: atual ? mlRotuloUrl(atual.url) : "", quando: atual?.quando || "" };
  const erros = () => {
    const url = mlCompleta(d.url), outro = (S.links || []).some(l => l.id !== atual?.id && l.nome.toLowerCase() === mlTxt(d.nome).replace(/\s+/g, " ").toLowerCase());
    return { nome: mlTxt(d.nome).length < 2 ? "Escreva o nome do produto ou serviço." : outro ? "Já existe um link com esse nome." : "",
             url: !mlTxt(d.url) ? "Cole o link." : !mlUrlOk(url) ? "Confira o link: um endereço sem espaços, como exemplo.com.br/portfolio." : "" };
  };
  const campo = (k, rotulo, dica, extra) => `<div class="field"><label for="ml_${k}">${rotulo}</label>${extra}<small>${dica}</small><small class="cn-err" data-ml-erro="${k}" role="alert"></small></div>`;
  const preencher = () => abrirModal(`<form id="mlForm" novalidate><div class="modal-h"><h2>${atual ? "Editar link" : "Novo link"}</h2></div><div class="modal-b">
      ${campo("nome", "Produto ou serviço", "É por este nome que a IA liga o link à mensagem.", `<input class="input" id="ml_nome" maxlength="80" value="${esc(d.nome)}" placeholder="Ex.: Portfólio de sites" autocomplete="off">`)}
      ${campo("url", "Link", "Pode colar com ou sem https://", `<input class="input" id="ml_url" type="url" inputmode="url" maxlength="300" value="${esc(d.url)}" placeholder="exemplo.com.br/portfolio" autocomplete="off" spellcheck="false">`)}
      ${campo("quando", "Quando usar (opcional)", "Uma frase que ajuda a IA. Ex.: quem quer ver sites já feitos.", `<textarea class="textarea" id="ml_quando" rows="2" maxlength="300">${esc(d.quando)}</textarea>`)}
    </div><div class="modal-f"><button class="btn ghost" type="button" data-fechar>Cancelar</button><button class="btn pri" type="submit">Conferir</button></div></form>`, m => {
    ["nome", "url", "quando"].forEach(k => { m.querySelector("#ml_" + k).oninput = ev => { d[k] = ev.target.value; const x = m.querySelector(`[data-ml-erro="${k}"]`); if (x) x.textContent = ""; }; });
    m.querySelector("#mlForm").onsubmit = ev => {
      ev.preventDefault();
      const e = erros();
      Object.entries(e).forEach(([k, t]) => { m.querySelector(`[data-ml-erro="${k}"]`).textContent = t; m.querySelector("#ml_" + k).setAttribute("aria-invalid", t ? "true" : "false"); });
      const primeiro = Object.keys(e).find(k => e[k]);
      if (primeiro) { m.querySelector("#ml_" + primeiro).focus(); return; }
      conferir();
    };
    m.querySelector("#ml_nome").focus();
  });
  const conferir = () => {
    const url = mlCompleta(d.url), modelo = mlModelo(), nome = mlTxt(d.nome).replace(/\s+/g, " ");
    abrirModal(`<div class="modal-h"><h2>Confira antes de salvar</h2></div><div class="modal-b">
        <p style="margin:0"><b>${esc(nome)}</b><br><a class="ml-url" href="${hrefSeguro(url)}" target="_blank" rel="noopener">${esc(url)}</a></p>
        <p class="peq muted" style="margin:0">Abra o link acima para ver se é a página certa.</p>
        <div><div class="peq muted">${esc(modelo.rotulo)}</div><div class="msg ml-previa" id="mlPrevia">${esc(mlJuntar(modelo.texto, { url }, "", "pt"))}</div></div>
        <p class="peq muted" style="margin:0">Isto mostra onde o link entra. Ele só vai nas mensagens que falarem de ${esc(nome)}, e a IA pode ajustar a frase antes do endereço.</p>
      </div><div class="modal-f"><button class="btn ghost" type="button" id="mlVoltar">Voltar e ajustar</button><button class="btn pri" type="button" id="mlGravar">Confirmar e salvar</button></div>`, m => {
      m.querySelector("#mlVoltar").onclick = preencher;
      m.querySelector("#mlGravar").onclick = async () => {
        const b = m.querySelector("#mlGravar"); b.disabled = true;
        try {
          await rpc("nexo_meu_link_salvar", { p_agente: S.agente, p_id: atual?.id || null, p_nome: nome, p_url: url, p_quando: mlTxt(d.quando) || null });
          fecharModal(); toast("Link salvo."); if (rotaAtual() === "links") await mlTela(el);
        } catch (err) { b.disabled = false; toast(msgErro(err), true); }
      };
    });
  };
  preencher();
}

// ---------------------------------------------------------------- ficha do contato: "Link que vai junto"
function mlSeletor(k, i) {
  if (!S.links || !(k.mensagem_pt || k.mensagem_en)) return "";
  if (!S.links.length) return `<p class="peq muted ml-dica">Quer mandar um link junto? <a href="#/links" data-ml-ir>Cadastre em Meus links</a>.</p>`;
  const atual = k.link_id && mlDe(k.link_id) ? k.link_id : "";
  const estado = k.link_origem === "pessoa" ? "Escolhido por você." : k.link_origem === "ia" ? (atual ? "Escolhido pela IA." : "A IA não viu link que combine com este contato.")
    : "A IA ainda vai escolher, numa próxima rodada. Se quiser, escolha agora.";
  return `<div class="field ml-sel"><label for="mlSel${i}">Link que vai junto</label><select class="select" id="mlSel${i}" data-ml-sel="${i}" ${mlPode() ? "" : "disabled"}>
      ${!atual && !k.link_origem ? `<option value="__" selected disabled>Ainda sem escolha</option>` : ""}<option value="" ${!atual && k.link_origem ? "selected" : ""}>Sem link</option>
      ${S.links.map(l => `<option value="${esc(l.id)}" ${l.id === atual ? "selected" : ""}>${esc(l.nome)}</option>`).join("")}</select><small>${esc(estado)}</small></div>`;
}
function mlLigarSeletores(raiz, empresaId, camps) {
  raiz.querySelectorAll("[data-ml-sel]").forEach(sel => sel.onchange = async () => {
    const k = camps[+sel.dataset.mlSel], link = sel.value || null;
    sel.disabled = true;
    try {
      await rpc("nexo_prospect_link_do_lead", { p_empresa: empresaId, p_campanha: k.id, p_link: link });
      for (const c of S.empresas.find(e => e.id === empresaId)?.campanhas || []) if (c.id === k.id) Object.assign(c, { link_id: link, link_origem: "pessoa", link_chamada: null });
      toast(link ? "Link escolhido. Ele já vai junto com a mensagem." : "Esta mensagem vai sem link.");
      await recarregarFicha(empresaId);
    } catch (err) { sel.disabled = false; toast(msgErro(err), true); }
  });
  raiz.querySelectorAll("[data-ml-ir]").forEach(a => a.addEventListener("click", () => fecharGaveta()));
}
