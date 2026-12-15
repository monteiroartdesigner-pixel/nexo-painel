/* Central Nexo 360 · Fase 6: as ligações finas da Implantação (16/12/2026).
   Cadastro ← Prospect: mostra o que o Prospect já sabe da empresa e põe nos campos vazios do Cadastro (você confere e salva).
   Contrato ↔ financeiro: no passo Contrato, a proposta, a mensalidade ativa e as faturas do NEXO Master, com os atalhos.
   Estratégia ↔ posts: os próximos posts do cliente, cada um abrindo direto no editor do Marketing.
   Nada aqui grava sozinho: tudo passa pelos botões de salvar que já existem. */
"use strict";
const PROSP_CAD = {};   // cliente → undefined (não buscou) · "buscando" · null (não achou) · { erro } · a empresa do Prospect
// O que do Prospect vai para cada campo do Cadastro. Só preenche campo vazio.
const PROSP_CAMPOS = [["site", "site", "Site"], ["email", "email", "E-mail"], ["telefone", "whatsapp", "WhatsApp"], ["ramo", "segmento", "Segmento"], ["cidade", "cidade", "Cidade"]];

async function buscarNoProspect(c) {
  PROSP_CAD[c.id] = "buscando";
  try {
    const lista = await contatosDoProspect(), rx = estadoRx(c), quem = [c.lead_id, rx.prospect?.id, rx.pedido?.resultado].filter(Boolean);
    PROSP_CAD[c.id] = lista.find(e => quem.includes(e.id)) || mesmoContato(c, lista) || null;
  } catch { PROSP_CAD[c.id] = { erro: true }; }
  const caixa = $("#prospect-cadastro");
  if (caixa && caixa.dataset.cliente === c.id) caixa.outerHTML = caixaProspect(c);
}
function caixaProspect(c) {
  const p = PROSP_CAD[c.id], abre = `<section class="folha ligacao" id="prospect-cadastro" data-cliente="${esc(c.id)}">`;
  if (p === undefined) queueMicrotask(() => buscarNoProspect(c));
  if (p === undefined || p === "buscando") return `${abre}<h2>No Prospect</h2><p class="peq">Procurando esta empresa no Prospect…</p></section>`;
  if (!p || p.erro) return `${abre}<div class="topo"><div><h2>No Prospect</h2><p class="peq">${p?.erro ? "O Prospect não respondeu agora." : "Esta empresa não está no Prospect com o mesmo nome e cidade."}</p></div>
    ${p?.erro ? `<button class="btn" data-prospect-de-novo="${esc(c.id)}">Tentar de novo</button>` : `<a class="btn" href="#/prospect">Procurar no Prospect</a>`}</div></section>`;
  const tem = PROSP_CAMPOS.filter(([, k]) => p[k]);
  return `${abre}<div class="topo"><div><h2>No Prospect</h2><p class="peq">O que o Prospect já sabe de <b>${esc(p.nome)}</b>. O botão só preenche os campos vazios; você confere e salva.</p></div>
      <div class="fila">${tem.length ? `<button class="btn" data-prospect-usar="${esc(c.id)}">Usar no cadastro</button>` : ""}<a class="btn" href="#/prospect/${esc(p.id)}">Abrir no Prospect</a></div></div>
    ${tem.length || p.instagram ? `<dl class="prospect-dados">${tem.map(([, k, r]) => `<div><dt>${r}</dt><dd>${esc(p[k])}</dd></div>`).join("")}${p.instagram ? `<div><dt>Instagram</dt><dd>${esc(p.instagram)}</dd></div>` : ""}</dl>` : `<p class="peq">Sem site, e-mail nem WhatsApp no Prospect.</p>`}</section>`;
}
function usarProspect(id) {
  const p = PROSP_CAD[id], f = $('form[data-form="imp-cadastro"]');
  if (!p || p.erro || !f) return;
  let n = 0;
  for (const [campo, k] of PROSP_CAMPOS) {
    const el = f.elements[campo];
    if (el && !el.value.trim() && p[k]) { el.value = k === "site" && !/^https?:\/\//i.test(p[k]) ? "https://" + p[k] : p[k]; el.dispatchEvent(new Event("input", { bubbles: true })); n++; }
  }
  avisar(n ? `${plural(n, "campo preenchido", "campos preenchidos")} com o Prospect. Confira e clique em Salvar cadastro.` : "Os campos já estavam preenchidos. Nada mudou.");
}

/* ---------------------------------------------------------------- Contrato ↔ financeiro */
function caixaFinContrato(c) {
  const abre = `<section class="folha ligacao" id="fin-contrato" data-cliente="${esc(c.id)}"><div class="topo"><div><h2>No financeiro</h2>`;
  if (typeof finDe !== "function" || !FIN) return `${abre}<p class="peq">Consultando o financeiro…</p></div></div></section>`;
  if (FIN.erro) return `${abre}<p class="peq">${esc(FIN.erro)}</p></div><button class="leve" data-fin-recarregar>Tentar de novo</button></div></section>`;
  const f = finDe(c.id);
  if (!f?.ligado) return `${abre}<p class="peq">Este cliente ainda não está no financeiro. O orçamento cria a empresa e a proposta com a mensalidade.</p></div>
    <button class="btn" data-fin-orcar="${esc(c.id)}">Fazer orçamento</button></div></section>`;
  const p = f.propostas[0], ft = { ...f.faturas, atrasadas: Number(f.faturas.atrasadas) || 0, abertas: Number(f.faturas.abertas) || 0 };
  const linhas = [p ? `Proposta: <b>${esc(p.titulo)}</b> ${selo(PROP_ST[p.situacao]?.[0] || p.situacao, PROP_ST[p.situacao]?.[1])}` : "Nenhuma proposta ainda.",
    f.mensalidade_centavos ? `Mensalidade ativa: <b>${reais(f.mensalidade_centavos)}</b>` : "Sem mensalidade ativa.",
    ft.atrasadas ? `<span class="ruim">${plural(ft.atrasadas, "fatura", "faturas")} em atraso · ${reais(ft.atraso_centavos)}</span>` : ft.abertas ? `${plural(ft.abertas, "fatura", "faturas")} em aberto · ${reais(ft.aberto_centavos)}` : "Nenhuma fatura em aberto."];
  return `${abre}${linhas.map(l => `<p class="peq">${l}</p>`).join("")}</div>
    <div class="fila">${p ? fora("/proposta?id=" + encodeURIComponent(p.id), "Abrir proposta") : ""}<button class="btn" data-aba="financeiro">Ver faturas</button></div></div>
    ${finSugestoes(c).map(s => `<div class="fin-dica"><span>${esc(s.t)}</span>${botaoSugestao(c, s)}</div>`).join("")}</section>`;
}

/* ---------------------------------------------------------------- Estratégia ↔ posts */
function postsDaEstrategia(c) {
  if (D.semPosts) return `<p class="peq">O Marketing ainda não está ligado.</p>`;
  const todos = (D.posts || []).filter(p => p.cliente_id === c.id);
  if (!todos.length) return `<p class="peq">Nenhum post ainda. Crie os primeiros no Marketing, a partir dos temas acima.</p>`;
  const conta = st => todos.filter(p => st.includes(p.status)).length;
  const proximos = todos.filter(p => p.status !== "publicado").sort((a, b) => String(a.data || "9999").localeCompare(String(b.data || "9999"))).slice(0, 5);
  return `<p class="peq">${conta(["ideia"])} a fazer · ${conta(["aprovar", "ajustar"])} esperando aprovação · ${plural(conta(["aprovado"]), "aprovado", "aprovados")} · ${plural(conta(["publicado"]), "publicado", "publicados")}</p>
    ${proximos.length ? `<ul class="fin-lista posts-est">${proximos.map(p => `<li><div class="texto"><b>${esc(p.titulo)}</b> ${selo(...(POST_ST[p.status] || [p.status, ""]))}
      <div class="peq">${p.data ? "Para " + p.data.split("-").reverse().join("/") : "Sem data"}</div></div><a class="btn" href="#/arte/${esc(p.id)}">Abrir o post</a></li>`).join("")}</ul>` : ""}`;
}

document.addEventListener("click", ev => {
  const usar = ev.target.closest("[data-prospect-usar]");
  if (usar) return usarProspect(usar.dataset.prospectUsar);
  const denovo = ev.target.closest("[data-prospect-de-novo]");
  if (denovo) { const c = achar(denovo.dataset.prospectDeNovo); if (c) { delete PROSP_CAD[c.id]; RX_CONTATOS = null; buscarNoProspect(c); } }
});
