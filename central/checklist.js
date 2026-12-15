/* Central Nexo 360 · Implantação, Fase 5 (15/12/2026): abas Estratégia e Checklist da ficha do cliente.
   Checklist: 16 etapas com % pronto, responsável e prazo. O que o sistema já enxerga (contrato anexado, questionário respondido...)
   conta sozinho; o resto a equipe marca. Estratégia: o planejamento de marketing do cliente. Não tem calendário próprio:
   os posts continuam no Marketing da Central. Aprovar a estratégia ou concluir o checklist não publica nada nem manda mensagem.
   Banco: nexo360_salvar_etapa, nexo360_salvar_estrategia (e o "auto" que vem em nexo360_implantacao/nexo360_implantacoes).
   Usa implantacao.js, diagnostico.js e central.js. As chaves das etapas são as mesmas de nexo.etapas360(). */
"use strict";
// [chave, etapa, onde se resolve (aba da ficha), o que o sistema confere sozinho ("" = só a equipe marca)]
const ETAPAS = [
  ["cadastro", "Cadastro empresarial concluído", "cadastro", "razão social e CNPJ preenchidos"],
  ["contrato", "Contrato anexado", "contrato", "contrato assinado nos arquivos"],
  ["servicos", "Serviços contratados cadastrados", "contrato", "serviços marcados no cliente"],
  ["questionario", "Questionário respondido", "questionario", "o cliente enviou as respostas"],
  ["responsaveis", "Responsáveis identificados", "cadastro", "alguém do cliente aprova os posts"],
  ["acessos", "Acessos solicitados", "acessos", "algum acesso cadastrado"],
  ["permissoes", "Permissões validadas", "acessos", "nenhum acesso pendente"],
  ["materiais", "Materiais recebidos", "arquivos", "logo, fotos, vídeos ou materiais nos arquivos"],
  ["site", "Site analisado", "diagnostico", "o diagnóstico tem o site"],
  ["redes", "Redes sociais analisadas", "diagnostico", "o diagnóstico tem as redes"],
  ["concorrentes", "Concorrentes identificados", "diagnostico", "o diagnóstico tem a concorrência"],
  ["diagnostico", "Diagnóstico concluído", "diagnostico", ""],
  ["estrategia", "Estratégia aprovada", "estrategia", "estratégia aprovada ou em execução"],
  ["planejamento", "Planejamento cadastrado", "estrategia", "objetivo, conteúdo e canais preenchidos"],
  ["equipe", "Equipe responsável definida", "checklist", "responsável na NEXO escolhido"],
  ["liberado", "Cliente liberado para atendimento", "checklist", ""],
];
const EST_ST = { rascunho: ["Rascunho", ""], em_revisao: ["Em revisão", "warn"], aprovada: ["Aprovada", "ok"], em_execucao: ["Em execução", "azul"], pausada: ["Pausada", "bad"] };
// [campo, rótulo, dica, linhas]
const EST_CAMPOS = [
  ["objetivo", "Objetivo principal", "O que o cliente quer alcançar nos próximos meses, em uma frase.", 2],
  ["publico", "Público-alvo", "Quem compra: idade, onde mora, o que procura.", 3],
  ["posicionamento", "Posicionamento", "Como a empresa quer ser lembrada e o que a separa dos concorrentes.", 3],
  ["conteudo", "Estratégia de conteúdo", "Temas, formatos e frequência.", 4],
  ["canais", "Canais de divulgação", "Instagram, Google, WhatsApp, site…", 2],
  ["campanhas", "Planejamento de campanhas", "Datas, promoções e lançamentos previstos.", 3],
  ["anuncios", "Estratégia de anúncios", "Onde anunciar, para quem e com que verba (a que o cliente informou).", 3],
  ["metas", "Metas", "Números que o cliente e a NEXO combinaram. Nada inventado.", 2],
  ["indicadores", "Indicadores de desempenho", "O que vai ser medido: alcance, mensagens, visitas, vendas…", 2],
  ["responsaveis", "Responsáveis", "Quem faz o quê, na NEXO e no cliente.", 2],
  ["prazos", "Prazos", "Quando cada parte começa e termina.", 2],
  ["observacoes", "Observações", "", 2],
];
Object.assign(ERROS_IMP, { etapa_desconhecida: "Essa etapa não existe no banco.", inicie_a_implantacao: "Inicie a implantação deste cliente primeiro.",
  diga_quem_aprovou: "Diga quem aprovou a estratégia e como (ex.: Maria, por WhatsApp).", dados_invalidos: "Algo no formulário veio errado. Tente de novo." });
Object.assign(HIST, { checklist: "Checklist", estrategia: "Estratégia" });
const hojeSP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const diaBR = d => d ? d.split("-").reverse().join("/") : "";

// Situação de cada etapa: feita pelo sistema, feita pela equipe, atrasada ou a fazer.
function etapas(i, auto) {
  const marcado = i?.checklist || {}, hoje = hojeSP();
  return ETAPAS.map(([k, nome, aba, regra]) => {
    const m = marcado[k] || {}, sozinho = !!auto?.[k], feito = sozinho || !!m.feito;
    return { k, nome, aba, regra, sozinho, feito, m, atrasada: !feito && m.prazo && m.prazo < hoje };
  });
}
const pctDe = l => Math.round(l.filter(e => e.feito).length / l.length * 100);

/* ---------------------------------------------------------------- Checklist */
function linhaEtapa(c, e) {
  const estado = e.feito ? (e.m.feito ? selo(`Feita${e.m.feito_por ? " por " + e.m.feito_por : ""}${e.m.feito_em ? " em " + quando(e.m.feito_em).slice(0, 10) : ""}`, "ok") : selo("O sistema já confere", "ok"))
    : e.atrasada ? selo(`Atrasada desde ${diaBR(e.m.prazo)}`, "bad") : selo("A fazer", "warn");
  const quem = [e.m.responsavel ? "Com " + esc(e.m.responsavel) : "", e.m.prazo && !e.atrasada ? "Prazo " + diaBR(e.m.prazo) : ""].filter(Boolean).join(" · ");
  const id = `et-${e.k}`;
  return `<li class="etapa${e.feito ? " feita" : ""}"><input type="checkbox" id="${id}" data-etapa-feito="${e.k}" ${e.feito ? "checked" : ""} ${e.sozinho ? "disabled" : ""}>
    <div class="texto"><label for="${id}"><b>${esc(e.nome)}</b></label><div class="fila selos">${estado}</div>
    ${e.regra ? `<div class="peq">${e.sozinho ? "Conta sozinho: " : "Conta sozinho quando: "}${esc(e.regra)}.</div>` : `<div class="peq">A equipe marca quando estiver pronto.</div>`}
    ${quem ? `<div class="peq">${quem}</div>` : ""}</div>
    <div class="fila">${e.aba !== "checklist" ? `<button class="btn" data-aba="${e.aba}">Abrir</button>` : ""}<button class="leve" data-etapa="${e.k}" data-cliente="${esc(c.id)}">Responsável e prazo</button></div></li>`;
}
function abaChecklist(c) {
  const espera = impEsperar(c);
  if (espera) return espera;
  const { implantacao: i, auto } = IMP[c.id];
  if (!i) return impFaixa(c, i);
  const l = etapas(i, auto), pct = pctDe(l), feitas = l.filter(e => e.feito).length, atrasadas = l.filter(e => e.atrasada).length;
  return `${impFaixa(c, i)}
  <section class="folha"><div class="topo"><div><h2>Checklist da implantação</h2>
    <p class="peq">${feitas} de ${l.length} etapas prontas${atrasadas ? ` · <b class="ruim">${atrasadas} atrasada${atrasadas > 1 ? "s" : ""}</b>` : ""}. Marcar a última etapa não muda o status nem manda mensagem ao cliente.</p></div>
    <b class="pct" aria-hidden="true">${pct}%</b></div>
    <div class="barra" role="img" aria-label="${pct}% do checklist pronto"><span style="width:${pct}%"></span></div>
    <ol class="fin-lista etapas">${l.map(e => linhaEtapa(c, e)).join("")}</ol></section>`;
}
function impEtapa(cliente, k) {
  const e = ETAPAS.find(x => x[0] === k), m = IMP[cliente]?.implantacao?.checklist?.[k] || {};
  janela(`<h2>${esc(e[1])}</h2><form data-form="imp-etapa" data-cliente="${esc(cliente)}" data-chave="${k}">
    ${campo("Responsável", "responsavel", m.responsavel, 'type="text" maxlength="80" placeholder="Quem cuida desta etapa"')}
    ${campo("Prazo", "prazo", m.prazo, 'type="date"')}
    <p class="peq">Fica no histórico. Ninguém recebe aviso fora da Central.</p>
    <div class="fila"><button class="btn pri">Salvar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}

/* ---------------------------------------------------------------- Estratégia */
function abaEstrategia(c) {
  const espera = impEsperar(c);
  if (espera) return espera;
  const { implantacao: i } = IMP[c.id];
  if (!i) return impFaixa(c, i);
  const s = i.estrategia || {}, st = s.status || "rascunho";
  const posts = D.semPosts ? null : (D.posts || []).filter(p => p.cliente_id === c.id);
  const conta = st => posts.filter(p => st.includes(p.status)).length;
  const mkt = posts == null ? `<p class="peq">O Marketing ainda não está ligado.</p>`
    : `<p class="peq">${posts.length ? `${conta(["ideia"])} a fazer · ${conta(["aprovar", "ajustar"])} esperando aprovação · ${conta(["aprovado"])} aprovados · ${conta(["publicado"])} publicados` : "Nenhum post ainda."}</p>`;
  return `${impFaixa(c, i)}
  <section class="folha"><div class="topo"><div><h2>Estratégia</h2><div class="fila selos">${selo(EST_ST[st][0], EST_ST[st][1])}</div>
    ${s.aprovou ? `<p class="peq">Aprovada${s.aprovada_em ? " em " + quando(s.aprovada_em) : ""}: ${esc(s.aprovou)}${s.aprovada_por ? " · registrado por " + esc(s.aprovada_por) : ""}</p>` : ""}</div>
    <button type="button" class="btn" data-est-completar="${esc(c.id)}">Completar com o Cadastro e o questionário</button></div>
    <form data-form="imp-estrategia" data-cliente="${esc(c.id)}">
      ${EST_CAMPOS.map(([k, r, d, n]) => `<label>${r}<textarea name="${k}" rows="${n}" maxlength="3000">${esc(s[k])}</textarea>${dica(d)}</label>`).join("")}
      <div class="par"><label>Situação<select name="status" data-est-status>${Object.entries(EST_ST).map(([k, v]) => opc(k, v[0], st)).join("")}</select></label>
      <label class="est-aprovou" ${st === "aprovada" && !s.aprovou ? "" : "hidden"}>Quem aprovou e como<input name="aprovou" maxlength="200" placeholder="Ex.: Maria (dona), por WhatsApp"></label></div>
      <p class="peq">Aprovar a estratégia não publica nada, não liga campanha e não manda mensagem.</p>
      <div class="fila"><button class="btn pri">Salvar a estratégia</button></div></form></section>
  <section class="folha"><div class="topo"><div><h2>Calendário editorial</h2><p class="peq">Os posts deste cliente ficam no Marketing da Central. Não existe um segundo calendário.</p>${mkt}</div>
    <button class="btn" data-aba="marketing">Abrir o Marketing deste cliente</button></div></section>`;
}

/* ---------------------------------------------------------------- Hoje */
function checklistAfazeres() {
  const l = [];
  for (const i of D.implantacoes || []) {
    const c = achar(i.cliente_id);
    if (!c || !daEmpresa(c.id) || IMP_FIM.includes(i.status)) continue;
    const atrasadas = etapas(i, i.auto).filter(e => e.atrasada);
    if (atrasadas.length) l.push({ t: `Checklist atrasado: ${c.nome}`, s: atrasadas.map(e => e.nome).join(", "), c,
      acao: `<button class="btn" data-abrir-imp="${esc(c.id)}" data-imp-aba="checklist">Ver o checklist</button>` });
  }
  return l;
}

/* ---------------------------------------------------------------- Eventos */
document.addEventListener("change", async ev => {
  const t = ev.target;
  if (t.matches("[data-est-status]")) {
    const s = IMP[t.form.dataset.cliente]?.implantacao?.estrategia || {};
    t.form.querySelector(".est-aprovou").hidden = !(t.value === "aprovada" && s.status !== "aprovada");
    return;
  }
  if (!t.matches("[data-etapa-feito]")) return;
  const cliente = rota().id;
  t.disabled = true;
  try { await rpc("nexo360_salvar_etapa", { p_cliente: cliente, p_etapa: t.dataset.etapaFeito, p_dados: { feito: t.checked } }); await impDepois(cliente, t.checked ? "Etapa marcada." : "Etapa desmarcada."); }
  catch (e) { t.checked = !t.checked; t.disabled = false; avisar(msgImp(e), true); }
});
document.addEventListener("submit", async ev => {
  const f = ev.target, tipo = f.dataset.form;
  if (tipo !== "imp-etapa" && tipo !== "imp-estrategia") return;
  ev.preventDefault();
  const v = Object.fromEntries(new FormData(f)), botao = f.querySelector("button.pri"), cliente = f.dataset.cliente;
  botao.disabled = true;
  try {
    if (tipo === "imp-etapa") {
      await rpc("nexo360_salvar_etapa", { p_cliente: cliente, p_etapa: f.dataset.chave, p_dados: { responsavel: v.responsavel, prazo: v.prazo } });
      $("#janela").close(); await impDepois(cliente, "Etapa salva.");
    } else {
      if (f.querySelector(".est-aprovou").hidden) delete v.aprovou;
      await rpc("nexo360_salvar_estrategia", { p_cliente: cliente, p_dados: v });
      await impDepois(cliente, "Estratégia salva.");
    }
  } catch (e) { avisar(msgImp(e), true); botao.disabled = false; }
});
document.addEventListener("click", ev => {
  let el;
  if ((el = ev.target.closest("button[data-etapa]"))) return impEtapa(el.dataset.cliente, el.dataset.etapa);
  if ((el = ev.target.closest("[data-est-completar]"))) {
    const d = IMP[el.dataset.estCompletar] || {}, cad = d.implantacao?.cadastro || {}, r = d.questionario?.respostas || {}, f = $('form[data-form="imp-estrategia"]');
    const fontes = { objetivo: cad.objetivos || r.objetivos, publico: cad.publico || r.publico, posicionamento: cad.diferenciais || r.diferenciais };
    let n = 0;
    for (const [k, v] of Object.entries(fontes)) if (v && !f.elements[k].value.trim()) { f.elements[k].value = v; n++; }
    avisar(n ? `${n} campo${n > 1 ? "s" : ""} completado${n > 1 ? "s" : ""}. Confira e salve.` : "Não havia nada novo para trazer (só completo campos vazios).");
  }
});
