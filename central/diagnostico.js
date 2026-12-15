/* Central Nexo 360 · Implantação, Fase 4 (15/12/2026): abas Diagnóstico e Questionário da ficha do cliente.
   Diagnóstico: cada informação com área, origem (verificado, informado pelo cliente ou sugestão), fonte, data e se falta validar.
   O que o raio-x já conferiu entra com um toque. Questionário: link que o cliente responde sem login (questionario.html);
   as respostas completam o Cadastro só onde ele está vazio. Nada é enviado ao cliente sozinho: o link sai pelo WhatsApp que a pessoa abre.
   Banco: nexo360_salvar_diagnostico, nexo360_excluir_diagnostico, nexo360_diagnostico_lote, nexo360_questionario_link,
   nexo360_questionario_revisado. Usa implantacao.js, raiox.js (RX_AREAS), perguntas.js e central.js. */
"use strict";
const DIAG_AREA = { google: "Google", site: "Site", redes: "Redes sociais", atendimento: "Atendimento e vendas", anuncios: "Anúncios",
  concorrencia: "Concorrência", publico: "Público", outro: "Outro" };
const DIAG_ORIGEM = { verificado: ["Verificado pela equipe", "ok"], cliente: ["Informado pelo cliente", "azul"], sugestao: ["Sugestão, a confirmar", "warn"] };
const DIAG_CONF = { alta: "Confiança alta", media: "Confiança média", baixa: "Confiança baixa" };
const FONTE_RAIOX = "Raio-x da Central";
Object.assign(ERROS_IMP, { escreva_a_informacao: "Escreva a informação.", escolha_area_e_origem: "Escolha a área e a origem.",
  item_nao_encontrado: "Essa informação já tinha sido retirada.", nada_para_incluir: "O raio-x não tem nada novo para trazer.",
  itens_demais: "Itens demais de uma vez." });

/* ---------------------------------------------------------------- Diagnóstico */
// O que o raio-x marcou (tem / falta) e ainda não está no diagnóstico.
function diagDoRaiox(c, diag) {
  const rx = c.entrada?.raiox, marcas = rx?.marcas || {};
  if (typeof RX_AREAS === "undefined") return [];
  const ja = new Set(diag.filter(g => g.fonte === FONTE_RAIOX).map(g => g.informacao));
  const l = [];
  for (const a of RX_AREAS) for (const [k, , tem, falta] of a.itens) {
    if (!marcas[k]) continue;
    const informacao = marcas[k] === "tem" ? tem : falta;
    if (!ja.has(informacao)) l.push({ area: a.id, informacao, origem: "verificado", fonte: FONTE_RAIOX, data: rx.em || "", confiabilidade: "media", precisa_validar: false });
  }
  return l;
}
function linhaDiag(g) {
  const o = DIAG_ORIGEM[g.origem] || [g.origem, ""], id = esc(g.id);
  const fonte = g.fonte_url ? `<a href="${esc(g.fonte_url)}" target="_blank" rel="noopener">${esc(g.fonte || "Abrir a fonte")}</a>` : esc(g.fonte || "");
  const de = [fonte ? "Fonte: " + fonte : "", g.data ? "em " + g.data.split("-").reverse().join("/") : "", esc(g.autor)].filter(Boolean).join(" · ");
  return `<li><div class="texto"><p>${esc(g.informacao)}</p>
    <div class="fila selos">${selo(o[0], o[1])}${selo(DIAG_CONF[g.confiabilidade] || "", "")}${g.precisa_validar ? selo("Falta validar", "warn") : ""}</div>
    <div class="peq">${de}</div></div>
    <div class="fila">${g.precisa_validar ? `<button class="btn" data-diag-validar="${id}">Validado</button>` : ""}<button class="btn" data-diag="${id}">Editar</button><button class="leve" data-diag-tirar="${id}">Retirar</button></div></li>`;
}
function abaDiagnostico(c) {
  const espera = impEsperar(c);
  if (espera) return espera;
  const { implantacao: i, diagnostico = [] } = IMP[c.id];
  const novos = diagDoRaiox(c, diagnostico), validar = diagnostico.filter(g => g.precisa_validar).length;
  const areas = Object.keys(DIAG_AREA).filter(a => diagnostico.some(g => g.area === a));
  return `${impFaixa(c, i)}
  ${novos.length ? `<div class="folha imp-faixa"><div><h2>Do raio-x</h2><p class="peq">O raio-x${c.entrada?.raiox?.em ? " de " + c.entrada.raiox.em.split("-").reverse().join("/") : ""} conferiu ${novos.length} ponto${novos.length > 1 ? "s" : ""} que ainda não ${novos.length > 1 ? "estão" : "está"} aqui.</p></div><button class="btn pri" data-diag-raiox="${esc(c.id)}">Trazer para o diagnóstico</button></div>` : ""}
  <section class="folha"><div class="topo"><div><h2>Diagnóstico <span class="conta">${diagnostico.length}</span></h2>
    <p class="peq">Cada informação diz de onde veio: o que a equipe conferiu, o que o cliente falou e o que ainda é sugestão.${validar ? ` <b>${validar} falta${validar > 1 ? "m" : ""} validar.</b>` : ""}</p></div>
    <button class="btn" data-diag="" data-cliente="${esc(c.id)}">Incluir informação</button></div>
    ${diagnostico.length ? areas.map(a => `<h3 class="diag-area">${esc(DIAG_AREA[a])}</h3><ul class="fin-lista">${diagnostico.filter(g => g.area === a).map(linhaDiag).join("")}</ul>`).join("")
      : `<p class="vazio">Nada ainda. Comece pelo raio-x ou inclua o que a equipe já sabe.</p>`}</section>`;
}
function impDiag(cliente, id) {
  const g = id ? IMP[cliente]?.diagnostico?.find(k => k.id === id) : null;
  janela(`<h2>${g ? "Editar informação" : "Incluir informação"}</h2><form data-form="imp-diag" data-cliente="${esc(cliente)}" data-id="${esc(id || "")}">
    <div class="par"><label>Área<select name="area">${Object.entries(DIAG_AREA).map(([k, v]) => opc(k, v, g?.area || "google")).join("")}</select></label>
    <label>De onde veio<select name="origem">${Object.entries(DIAG_ORIGEM).map(([k, v]) => opc(k, v[0], g?.origem || "verificado")).join("")}</select></label></div>
    <label>Informação<textarea name="informacao" required maxlength="1000" rows="3" placeholder="Ex.: o perfil no Google tem 12 avaliações, nota 4,6">${esc(g?.informacao)}</textarea></label>
    <div class="par">${campo("Fonte", "fonte", g?.fonte, 'type="text" maxlength="160" placeholder="Ex.: Google Maps, conversa com o dono"')}${campo("Link da fonte", "fonte_url", g?.fonte_url, 'type="url" maxlength="600" placeholder="https://"')}
    ${campo("Data", "data", g?.data || new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }), 'type="date"')}
    <label>Confiança<select name="confiabilidade">${Object.entries(DIAG_CONF).map(([k, v]) => opc(k, v, g?.confiabilidade || "media")).join("")}</select></label></div>
    <label class="check"><input type="checkbox" name="precisa_validar" ${g?.precisa_validar ? "checked" : ""}>Ainda precisa ser validada</label>
    <p class="peq">Sugestão nasce marcada como "falta validar". Nada aqui vai para o cliente sozinho.</p>
    <div class="fila"><button class="btn pri">Salvar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}

/* ---------------------------------------------------------------- Questionário */
const linkQuest = q => q?.token ? new URL("questionario.html", location.href).href + "#" + q.token : "";
function zapQuest(c, q) {
  const quem = (IMP[c.id]?.contatos || []).find(x => x.papeis?.includes("proprietario") && x.whatsapp) || (IMP[c.id]?.contatos || []).find(x => x.whatsapp);
  const numero = quem?.whatsapp || c.whatsapp;
  if (!numero) return "";
  const nome = (quem?.nome || c.contato || "").split(" ")[0];
  const texto = `Oi${nome ? ", " + nome : ""}! Para começarmos o trabalho da ${c.nome}, preparei algumas perguntas sobre a empresa. Leva uns 10 minutos e dá para salvar e continuar depois: ${linkQuest(q)}`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}
// Respostas que completam o Cadastro: só onde ele está vazio. O que é diferente do Cadastro aparece para a pessoa decidir.
function questParaCadastro(c) {
  const cad = IMP[c.id]?.implantacao?.cadastro || {}, r = IMP[c.id]?.questionario?.respostas || {}, novos = {}, diferentes = [];
  for (const [, l] of PERGUNTAS) for (const [k, p, , destino] of l) {
    if (!destino || !r[k]) continue;
    if (!cad[destino]) novos[destino] = r[k]; else if (cad[destino].trim() !== r[k].trim()) diferentes.push(p);
  }
  return { novos, diferentes };
}
function abaQuestionario(c) {
  const espera = impEsperar(c);
  if (espera) return espera;
  const { implantacao: i, questionario: q } = IMP[c.id];
  if (!q) return `${impFaixa(c, i)}<div class="vazio-tela"><p><b>O cliente responde sozinho, pelo celular.</b></p>
    <p class="peq">${PERGUNTAS_CHAVES.length} perguntas sobre a empresa, o que vende, divulgação e quem aprova os posts. Ele pode salvar e continuar depois. O link é só deste cliente e só serve para responder.</p>
    <button class="btn pri" data-quest-criar="${esc(c.id)}">Criar o link do questionário</button></div>`;
  const r = q.respostas || {}, n = Object.keys(r).length, zap = zapQuest(c, q), { novos, diferentes } = questParaCadastro(c);
  const estado = q.status === "respondido" ? selo(`Respondido em ${quando(q.respondido_em)}`, "ok") + (q.revisado_em ? selo("Lido pela equipe", "") : selo("Ainda não lido", "warn"))
    : n ? selo(`Rascunho do cliente: ${n} de ${PERGUNTAS_CHAVES.length}`, "azul") : selo("Esperando o cliente", "warn");
  return `${impFaixa(c, i)}
  <section class="folha"><div class="topo"><div><h2>Questionário</h2><div class="fila selos">${estado}</div></div></div>
    <label>Link para o cliente<input readonly value="${esc(linkQuest(q))}" data-quest-link></label>
    <div class="fila"><button class="btn pri" data-quest-copiar>Copiar o link</button>${zap ? `<a class="btn" target="_blank" rel="noopener" href="${esc(zap)}">Mandar no WhatsApp</a>` : ""}
      <button class="leve" data-quest-novo="${esc(c.id)}">Trocar o link</button>${q.status === "respondido" ? `<button class="leve" data-quest-reabrir="${esc(c.id)}">Reabrir para o cliente</button>` : ""}</div>
    <p class="peq">O WhatsApp abre com a mensagem pronta; quem envia é você. Trocar o link desliga o antigo.</p></section>
  <section class="folha"><div class="topo"><div><h2>Respostas <span class="conta">${n}</span></h2>
    ${q.status !== "respondido" && n ? `<p class="peq">O cliente ainda não enviou; isto é o rascunho salvo${q.salvo_em ? " em " + quando(q.salvo_em) : ""}.</p>` : ""}</div>
    <div class="fila">${Object.keys(novos).length ? `<button class="btn pri" data-quest-cadastro="${esc(c.id)}">Levar ${Object.keys(novos).length} resposta${Object.keys(novos).length > 1 ? "s" : ""} ao Cadastro</button>` : ""}
    ${q.status === "respondido" && !q.revisado_em ? `<button class="btn" data-quest-lido="${esc(c.id)}">Marcar como lido</button>` : ""}</div></div>
    ${diferentes.length ? `<p class="peq">Diferente do que já está no Cadastro (não mudei): ${esc(diferentes.join("; "))}.</p>` : ""}
    ${n ? PERGUNTAS.map(([titulo, l]) => l.some(p => r[p[0]]) ? `<h3 class="diag-area">${esc(titulo)}</h3><dl class="quest">${l.filter(p => r[p[0]]).map(([k, p]) => `<dt>${esc(p)}</dt><dd>${esc(r[k])}</dd>`).join("")}</dl>` : "").join("")
      : `<p class="vazio">Nenhuma resposta ainda.</p>`}</section>`;
}

/* ---------------------------------------------------------------- Hoje e lista */
function diagAfazeres() {
  const l = [];
  for (const i of D.implantacoes || []) {
    const c = achar(i.cliente_id);
    if (!c || !daEmpresa(c.id)) continue;
    if (i.questionario?.status === "respondido" && !i.questionario.revisado_em)
      l.push({ t: `Questionário respondido: ${c.nome}`, s: "Ler as respostas e levar ao Cadastro", c, acao: `<button class="btn" data-abrir-imp="${esc(c.id)}" data-imp-aba="questionario">Ler as respostas</button>` });
  }
  return l;
}

/* ---------------------------------------------------------------- Eventos */
document.addEventListener("submit", async ev => {
  const f = ev.target;
  if (f.dataset.form !== "imp-diag") return;
  ev.preventDefault();
  const v = Object.fromEntries(new FormData(f)), botao = f.querySelector("button.pri"), cliente = f.dataset.cliente;
  v.precisa_validar = f.elements.precisa_validar.checked;
  botao.disabled = true;
  try { await rpc("nexo360_salvar_diagnostico", { p_id: f.dataset.id || null, p_cliente: cliente, p_dados: v }); $("#janela").close(); await impDepois(cliente, "Informação salva."); }
  catch (e) { avisar(msgImp(e), true); botao.disabled = false; }
});
document.addEventListener("click", async ev => {
  const q = s => ev.target.closest(s);
  let el;
  const faz = async (el, fn, ok, cliente = rota().id) => {
    el.disabled = true;
    try { await fn(); await impDepois(cliente, ok); } catch (e) { avisar(msgImp(e), true); el.disabled = false; }
  };
  if ((el = q("[data-diag]"))) return impDiag(el.dataset.cliente || rota().id, el.dataset.diag);
  if ((el = q("[data-diag-validar]"))) return faz(el, () => rpc("nexo360_salvar_diagnostico", { p_id: el.dataset.diagValidar, p_cliente: null, p_dados: { precisa_validar: false } }), "Marcado como validado.");
  if ((el = q("[data-diag-tirar]"))) {
    if (!confirm("Retirar esta informação do diagnóstico? Fica registrado no histórico.")) return;
    return faz(el, () => rpc("nexo360_excluir_diagnostico", { p_id: el.dataset.diagTirar }), "Informação retirada.");
  }
  if ((el = q("[data-diag-raiox]"))) {
    const c = achar(el.dataset.diagRaiox), itens = diagDoRaiox(c, IMP[c.id]?.diagnostico || []);
    return faz(el, () => rpc("nexo360_diagnostico_lote", { p_cliente: c.id, p_itens: itens, p_origem_texto: "o raio-x" }), `${itens.length} ponto${itens.length > 1 ? "s" : ""} do raio-x no diagnóstico.`, c.id);
  }
  if ((el = q("[data-quest-criar]"))) return faz(el, () => rpc("nexo360_questionario_link", { p_cliente: el.dataset.questCriar }), "Link criado. Copie ou mande no WhatsApp.");
  if ((el = q("[data-quest-novo]"))) {
    if (!confirm("Trocar o link? O link antigo para de funcionar. As respostas continuam.")) return;
    return faz(el, () => rpc("nexo360_questionario_link", { p_cliente: el.dataset.questNovo, p_novo: true }), "Link novo criado. O antigo parou de funcionar.");
  }
  if ((el = q("[data-quest-reabrir]"))) return faz(el, () => rpc("nexo360_questionario_link", { p_cliente: el.dataset.questReabrir, p_reabrir: true }), "Questionário reaberto. O cliente pode mexer de novo pelo mesmo link.");
  if ((el = q("[data-quest-lido]"))) return faz(el, () => rpc("nexo360_questionario_revisado", { p_cliente: el.dataset.questLido }), "Marcado como lido.");
  if ((el = q("[data-quest-cadastro]"))) {
    const c = achar(el.dataset.questCadastro), { novos } = questParaCadastro(c);
    return faz(el, async () => {
      await rpc("nexo360_salvar_implantacao", { p_cliente: c.id, p_dados: { cadastro: novos } });
      if (IMP[c.id]?.questionario?.status === "respondido") await rpc("nexo360_questionario_revisado", { p_cliente: c.id });
    }, "Respostas levadas ao Cadastro. O que já estava preenchido não mudou.", c.id);
  }
  if (q("[data-quest-copiar]")) {
    try { await navigator.clipboard.writeText($("[data-quest-link]").value); avisar("Link copiado. Cole na conversa com o cliente."); }
    catch { $("[data-quest-link]").select(); avisar("Copie o link selecionado com Ctrl+C.", true); }
  }
});
// Escolher "Sugestão" marca "ainda precisa ser validada" (dá para desmarcar).
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.matches('form[data-form="imp-diag"] select[name=origem]')) t.form.elements.precisa_validar.checked = t.value === "sugestao";
});
