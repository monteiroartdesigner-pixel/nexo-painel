/* Central Nexo 360 · conversa com o financeiro (NEXO Master, na Hostinger).
   A Central manda o login de quem está usando para a porta /_api/bridge/central do financeiro. Lá o servidor confere esse
   login no banco da Central e só responde para o administrador. Nenhuma chave fica guardada aqui.
   O que entra na tela: aba Financeiro na ficha (empresa, propostas, faturas), "Fazer orçamento" (monta a proposta no
   financeiro com o nível e a mensalidade) e, no Hoje, o que há para cobrar. Se o financeiro não responder, o resto segue. */
"use strict";
// O financeiro mora num endereço do mesmo domínio da Central: assim ele abre por DENTRO da Central (quadro),
// já logado, sem outra aba. Num endereço de outro domínio o navegador não guarda o login dentro do quadro;
// nesse caso (FIN_DENTRO falso) os links voltam a abrir em outra aba.
const FINANCEIRO = "https://financeiro.nexoprospect.com";
const FIN_DENTRO = /(^|\.)nexoprospect\.com$/.test(new URL(FINANCEIRO).hostname);
let FIN = null;   // null = consultando · { erro } = não respondeu · { clientes, geral, niveis } = respondeu
const FIN_ERROS = { sem_login: "Sua sessão acabou. Saia e entre de novo na Central.", sem_permissao: "O financeiro só responde ao administrador da NEXO.",
  central_fora_do_ar: "O financeiro não conseguiu conferir o seu login agora. Tente de novo em um minuto.", cliente_nao_encontrado: "O financeiro não achou este cliente na Central. Recarregue a página.",
  empresa_arquivada: "Esta empresa está arquivada no financeiro. Desarquive lá ou desligue aqui.", empresa_ja_ligada: "Essa empresa do financeiro já está ligada a outro cliente.",
  cliente_ja_ligado: "Este cliente já está ligado a outra empresa do financeiro.", empresa_nao_encontrada: "Essa empresa não existe mais no financeiro.",
  muitos_pedidos: "Muitas consultas seguidas. Espere um minuto." };
const fimErro = e => FIN_ERROS[String(e?.message || e)] || "O financeiro não respondeu agora.";
const SIT_FIN = { lead: ["Lead", ""], prospect: ["Em negociação", "azul"], active: ["Cliente ativo", "ok"], inactive: ["Inativo", ""], lost: ["Perdido", "bad"] };
const PROP_ST = { draft: ["Rascunho", ""], sent: ["Enviada", "warn"], approved: ["Aprovada", "ok"], rejected: ["Rejeitada", "bad"] };
const FAT_ST = { paga: ["Paga", "ok"], atrasada: ["Em atraso", "bad"], aberta: ["Em aberto", ""] };
// Link para uma página do financeiro. Com o financeiro por dentro, o clique fica na Central (ver o "click" abaixo).
const fora = (caminho, rotulo, classe = "btn") => `<a class="${classe}" href="${esc(FINANCEIRO + caminho)}" target="_blank" rel="noopener">${rotulo}${FIN_DENTRO ? "" : '<span aria-hidden="true"> ↗</span>'}</a>`;
const finDe = id => FIN?.clientes?.[id] || null;

async function ponte(acao, extra = {}) {
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error("sem_login");
  let r;
  // text/plain e o login no corpo: o navegador não faz a pré-checagem e o login nunca vai no endereço
  try { r = await fetch(FINANCEIRO + "/_api/bridge/central", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ token: data.session.access_token, acao, ...extra }) }); }
  catch { throw new Error("fora_do_ar"); }
  const j = await r.json().catch(() => null);
  if (!j?.ok) throw new Error(j?.erro || "fora_do_ar");
  return j;
}
// Cliente que fechou (ativo) tem de existir no financeiro, com o cadastro da Central. A ponte ("garantir") acha ou
// cadastra a empresa, liga as duas e preenche só os campos vazios de lá. Roda sozinha depois do status, um cliente
// por vez e uma vez por sessão; ao salvar o cadastro da Implantação roda de novo para levar os dados novos.
// Empresa parecida já cadastrada lá (candidata): não roda; a pessoa confirma pelo "Ligar".
// Quem foi desligado à mão fica de fora (guardado neste navegador): a ligação desfeita não volta sozinha.
const FIN_DESLIGADOS = new Set((() => { try { return JSON.parse(localStorage.getItem("nexo_fin_desligados") || "[]"); } catch { return []; } })());
const FIN_GARANTIDO = new Set(FIN_DESLIGADOS);
function finDesligado(id) {
  FIN_DESLIGADOS.add(id); FIN_GARANTIDO.add(id);
  try { localStorage.setItem("nexo_fin_desligados", JSON.stringify([...FIN_DESLIGADOS].slice(-200))); } catch { /* sem espaço: vale nesta sessão */ }
}
async function finGarantir(id, deNovo = false) {
  if (FIN_DESLIGADOS.has(id) || (!deNovo && FIN_GARANTIDO.has(id))) return false;
  FIN_GARANTIDO.add(id);
  try { return !!(await ponte("garantir", { cliente: id })).empresa; } catch { return false; }
}
async function carregarFinanceiro() {
  try { FIN = await ponte("status"); }
  catch (e) { FIN = { erro: fimErro(e) }; }
  if (FIN && !FIN.erro) {
    let criou = false;
    for (const c of D.clientes.filter(c => c.situacao === "ativo" && finDe(c.id) && !finDe(c.id).ligado && !finDe(c.id).candidata && !FIN_GARANTIDO.has(c.id)).slice(0, 5))
      criou = (await finGarantir(c.id)) || criou;
    if (criou) { try { FIN = await ponte("status"); } catch { /* fica o status de antes */ } }
  }
  finChegou();
}
// A resposta chega depois da tela. Só mexe no que é do financeiro: o menu, a aba Financeiro e o Hoje.
// As outras telas (criador de arte, raio-x, formulários) ficam como estão.
function finChegou() {
  if (!$(".casca")) return;
  const r = rota(), nav = $("aside nav"), aba = $("#fin-aba"), c = aba && achar(r.id);
  if (nav) { nav.innerHTML = menu(r); menuAVista(); }
  if (c) aba.outerHTML = abaFinanceiro(c);
  const fc = $("#fin-contrato"), cc = fc && achar(fc.dataset.cliente);
  if (cc && typeof caixaFinContrato === "function") fc.outerHTML = caixaFinContrato(cc);
  if (r.t === "contrato" && $(".contrato-doc") && typeof CONTRATO_MEXIDO !== "undefined" && !CONTRATO_MEXIDO) desenhar();   // a mensalidade do financeiro entra no contrato
  const faixa = $("#fin-faixa-nivel"); if (faixa) faixa.textContent = faixaDoNivel($("#janela [data-fin-nivel]")?.value);
  if (r.t !== "hoje" || $("#janela").open) return;
  const aberto = $("details.resto")?.open;
  desenhar();
  if (aberto && $("details.resto")) $("details.resto").open = true;
}

/* ---------------------------------------------------------------- o que o financeiro sugere */
function finSugestoes(c) {
  const f = finDe(c.id), l = [];
  if (!f?.ligado) return l;
  const p = f.propostas[0];
  if (p?.situacao === "approved" && p.nexo360 && ["raiox", "conversa", "proposta"].includes(c.situacao)) l.push({ tipo: "ativar", t: "A proposta foi aprovada no financeiro.", botao: "Marcar como cliente ativo" });
  else if (p?.situacao === "sent" && ["raiox", "conversa"].includes(c.situacao)) l.push({ tipo: "enviada", t: "A proposta foi enviada pelo financeiro.", botao: "Mover para Proposta enviada" });
  if (f.mensalidade_centavos > 0 && f.mensalidade_centavos !== (c.mensal_centavos || 0))
    l.push({ tipo: "mensal", t: c.mensal_centavos ? `No financeiro a mensalidade ativa é ${reais(f.mensalidade_centavos)}; nesta ficha está ${reais(c.mensal_centavos)}.` : `A mensalidade desta ficha está vazia; no financeiro é ${reais(f.mensalidade_centavos)}.`, botao: `Usar ${reais(f.mensalidade_centavos)} nesta ficha` });
  return l;
}
const botaoSugestao = (c, s, classe = "btn pri") => `<button class="${classe}" data-fin-aplicar="${s.tipo}" data-id="${esc(c.id)}">${s.botao}</button>`;
async function aplicarSugestao(tipo, id, botao) {
  const c = achar(id), f = finDe(id), p = f?.propostas?.[0];
  if (!c || !f?.ligado) return;
  const dados = tipo === "ativar" ? { situacao: "ativo", ...(p?.mensal_centavos && !c.mensal_centavos ? { mensal_centavos: p.mensal_centavos } : {}) }
    : tipo === "enviada" ? { situacao: "proposta" } : { mensal_centavos: f.mensalidade_centavos };
  if (await salvar(id, dados, tipo === "mensal" ? "Mensalidade atualizada." : "Situação atualizada.", botao)) desenhar();
}
// Entram no "Precisa de você": fatura em atraso e proposta que já andou no financeiro.
function finAfazeres(vivos) {
  const l = [];
  if (!FIN?.clientes) return l;
  for (const c of vivos) {
    const f = finDe(c.id);
    if (!f?.ligado) continue;
    const ver = `<button class="btn" data-fin-ver="${esc(c.id)}">Ver faturas</button>`;
    if (f.faturas.atrasadas) l.push({ t: `Cobrar fatura em atraso: ${c.nome}`, s: `${plural(f.faturas.atrasadas, "fatura", "faturas")} · ${reais(f.faturas.atraso_centavos)} · desde ${dataBR(f.faturas.proximo_vencimento)}`, ruim: true, c, acao: ver });
    for (const s of finSugestoes(c).filter(s => s.tipo !== "mensal")) l.push({ t: `${s.tipo === "ativar" ? "Proposta aprovada" : "Proposta enviada"}: ${c.nome}`, s: s.t + " Falta atualizar aqui.", c, acao: botaoSugestao(c, s, "btn") });
  }
  return l;
}

/* ---------------------------------------------------------------- Hoje */
const finNumero = (valor, legenda, ruim) => `<div class="fin-num"><b${ruim ? ' class="ruim"' : ""}>${valor}</b><span>${legenda}</span></div>`;
function finHoje() {
  if (!FIN) return "";
  if (FIN.erro) return `<section><h2>Financeiro</h2><p class="peq">${esc(FIN.erro)} <button class="leve" data-fin-recarregar>Tentar de novo</button></p></section>`;
  if (EMPRESA) {
    const f = finDe(EMPRESA);
    if (!f?.ligado) return "";
    return `<section><h2>Financeiro</h2><div class="folha fin-faixa">${finNumero(reais(f.faturas.atraso_centavos), `em atraso · ${plural(f.faturas.atrasadas, "fatura", "faturas")}`, f.faturas.atrasadas > 0)}
      ${finNumero(reais(f.faturas.aberto_centavos), `em aberto · ${plural(f.faturas.abertas, "fatura", "faturas")}`)}<button class="btn" data-fin-ver="${esc(EMPRESA)}">Ver faturas</button></div></section>`;
  }
  const g = FIN.geral;
  return `<section><h2>Financeiro</h2><div class="folha fin-faixa">${finNumero(reais(g.atraso_centavos), `em atraso · ${plural(g.atrasadas, "fatura", "faturas")}`, g.atrasadas > 0)}
    ${finNumero(reais(g.vencem_7_dias_centavos), `vence em 7 dias · ${plural(g.vencem_7_dias, "fatura", "faturas")}`)}${fora("/financeiro", "Abrir financeiro")}</div></section>`;
}

/* ---------------------------------------------------------------- aba Financeiro da ficha */
function linhaProposta(p) {
  const valor = p.mensal_centavos ? `${reais(p.mensal_centavos)} por mês · 12 meses` : p.total_centavos ? reais(p.total_centavos) : "valor a definir";
  return `<li><div class="texto"><b>${esc(p.titulo)}</b> ${selo(PROP_ST[p.situacao]?.[0] || p.situacao, PROP_ST[p.situacao]?.[1])}<div class="peq">${valor} · versão ${p.versao}</div></div>${fora("/proposta?id=" + encodeURIComponent(p.id), "Abrir proposta")}</li>`;
}
function linhaFatura(f) {
  return `<li><div class="texto"><b>${esc(f.descricao)}</b><div class="peq">Vence em ${dataBR(f.vencimento)}/${f.vencimento.slice(0, 4)}${f.situacao !== "paga" && f.falta_centavos !== f.valor_centavos ? ` · falta ${reais(f.falta_centavos)}` : ""}</div></div>
    <div class="fila"><b>${reais(f.valor_centavos)}</b>${selo(...FAT_ST[f.situacao])}</div></li>`;
}
function abaFinanceiro(c) {
  const id = esc(c.id), f = finDe(c.id), abre = `<div id="fin-aba">`;
  if (!FIN) return `${abre}<p class="carregando">Consultando o financeiro…</p></div>`;
  if (FIN.erro) return `${abre}<div class="vazio-tela"><p><b>Sem resposta do financeiro</b></p><p class="peq">${esc(FIN.erro)}</p><button class="btn pri" data-fin-recarregar>Tentar de novo</button></div></div>`;
  if (!f?.ligado) return `${abre}<div class="vazio-tela"><p><b>Ainda não está no financeiro</b></p>
    <p class="peq">O orçamento cadastra a empresa no financeiro e monta a proposta com o nível e a mensalidade.</p>
    ${f?.candidata ? `<p class="peq">Já existe <b>${esc(f.candidata.nome)}</b> no financeiro.</p>` : ""}
    <div class="fila centro"><button class="btn pri" data-fin-orcar="${id}">Fazer orçamento</button>${f?.candidata ? `<button class="btn" data-fin-ligar="${id}" data-empresa="${esc(f.candidata.id)}">Ligar a ${esc(f.candidata.nome)}</button>` : ""}</div></div></div>`;
  const ft = f.faturas, emAndamento = f.propostas.some(p => ["draft", "sent"].includes(p.situacao));
  return `${abre}${finSugestoes(c).map(s => `<div class="fin-dica"><span>${esc(s.t)}</span>${botaoSugestao(c, s)}</div>`).join("")}
  <div class="duas"><div>
    <div class="folha"><h2>No financeiro</h2><p><b>${esc(f.empresa.nome)}</b> ${selo(SIT_FIN[f.empresa.situacao]?.[0] || f.empresa.situacao, SIT_FIN[f.empresa.situacao]?.[1])}${f.empresa.arquivada ? " " + selo("Arquivada", "warn") : ""}</p>
      <p class="peq">${f.mensalidade_centavos ? `Mensalidade ativa: <b>${reais(f.mensalidade_centavos)}</b>` : "Sem mensalidade ativa."}</p>
      <div class="fila">${fora("/empresa?id=" + encodeURIComponent(f.empresa.id), "Abrir empresa")}<button class="leve" data-fin-desligar="${id}">Desligar do financeiro</button></div></div>
    <div class="folha"><h2>Propostas</h2>${f.propostas.length ? `<ul class="fin-lista">${f.propostas.map(linhaProposta).join("")}</ul>` : `<p class="peq">Nenhuma proposta ainda.</p>`}
      <div class="fila"><button class="btn${emAndamento ? "" : " pri"}" data-fin-orcar="${id}"${emAndamento ? ' data-outro="1"' : ""}>${emAndamento ? "Fazer outro orçamento" : "Fazer orçamento"}</button></div></div>
  </div>
  <div class="folha"><h2>Faturas</h2><div class="fin-faixa">${finNumero(reais(ft.atraso_centavos), `em atraso · ${plural(ft.atrasadas, "fatura", "faturas")}`, ft.atrasadas > 0)}
      ${finNumero(reais(ft.aberto_centavos), `em aberto · ${plural(ft.abertas, "fatura", "faturas")}`)}${finNumero(reais(ft.recebido_centavos), "já recebido")}</div>
    ${ft.ultimas.length ? `<ul class="fin-lista">${ft.ultimas.map(linhaFatura).join("")}</ul>` : `<p class="peq">Nenhuma fatura ainda. Ela nasce no financeiro, em "Fechou? Lançar venda".</p>`}
    <div class="fila">${fora("/financeiro", "Abrir financeiro")}</div></div></div></div>`;
}

/* ---------------------------------------------------------------- Fazer orçamento */
const faixaDoNivel = n => { const x = FIN?.niveis?.[n]; return x ? `Faixa do nível ${x.nome}: ${reais(x.min_centavos)} a ${reais(x.max_centavos)} por mês.` : "Escolha o nível para ver a faixa de mensalidade."; };
function janelaOrcamento(c, novo) {
  janela(`<h2>Fazer orçamento</h2><p class="peq">${esc(c.nome)}. A proposta é montada no financeiro com o modelo do nível; você revisa e envia de lá.</p>
    <form data-form="orcamento" data-id="${esc(c.id)}" data-outro="${novo ? "1" : ""}">
    <label>Nível (só você vê)<select name="nivel" required data-fin-nivel>${opc("", "Escolha", c.nivel || "")}${Object.entries(NIVEIS).map(([k, v]) => opc(k, v[0], c.nivel)).join("")}</select></label>
    ${campo("Mensalidade (R$)", "mensal", c.mensal_centavos ? (c.mensal_centavos / 100).toFixed(2).replace(".", ",") : "", 'type="text" inputmode="decimal" placeholder="0,00" required')}
    <p class="peq" id="fin-faixa-nivel">${faixaDoNivel(c.nivel)}</p>
    <div class="fila"><button class="btn pri">Montar orçamento</button><button type="button" class="btn" data-fechar>Cancelar</button></div><p class="erro" role="alert"></p></form>`);
}
async function fazerOrcamento(f, botao) {
  const v = Object.fromEntries(new FormData(f)), id = f.dataset.id, c = achar(id), centavos = paraCentavos(v.mensal), erro = $(".erro", f);
  erro.textContent = "";
  if (!c) return;
  if (!NIVEIS[v.nivel]) return (erro.textContent = "Escolha o nível.");
  if (!centavos) return (erro.textContent = "Escreva a mensalidade só com números, como 499,00.");
  botao.disabled = true;
  // 1. guarda o nível e a mensalidade na Central (os serviços do nível só entram se nada estava marcado)
  const dados = { nivel: v.nivel, mensal_centavos: centavos, ...(c.servicos?.length ? {} : { servicos: NIVEIS[v.nivel][1] }) };
  if (!(await salvar(id, dados, "", botao))) return;
  // 2. pede a proposta ao financeiro
  let r;
  try { r = await ponte("orcamento", { cliente: id, novo: f.dataset.outro === "1" }); }
  catch (e) { botao.disabled = false; return (erro.textContent = fimErro(e)); }
  const como = { nova: "A empresa foi cadastrada no financeiro.", existente: "A empresa já existia no financeiro e foi ligada a este cliente.", ligada: "" }[r.empresa.como] || "";
  janela(`<h2>${r.proposta?.criada ? "Orçamento montado" : r.proposta ? "Já havia uma proposta em andamento" : "Empresa pronta no financeiro"}</h2>
    <p class="peq">${[como, r.proposta?.criada ? "A proposta é um rascunho: confira os textos, escreva o desafio do cliente e envie." : r.proposta ? "Abri a mesma proposta, para não duplicar." : "Monte a proposta no editor."].filter(Boolean).join(" ")}</p>
    <div class="fila">${fora(r.abrir, "Abrir a proposta", "btn pri")}<button class="btn" data-fechar>Fechar</button></div>`);
  carregarFinanceiro();
}

// Chegou do Prospect (#/orcamento/<contato>): o contato vira cliente da Central, se ainda não for, e o orçamento abre.
// O endereço troca para a ficha do cliente, para o "voltar" do navegador não repetir o pedido.
let ORCANDO = "";
async function orcamentoDoProspect(id) {
  if (ORCANDO === id) return;
  ORCANDO = id;
  let c = null;
  try { c = await clienteDoProspect(id, "conversa", "Contato do Prospect cadastrado na Central.", null, true); }
  catch (e) { avisar(msgErro(e), true); }
  ORCANDO = "";
  if (rota().t !== "orcamento" || rota().id !== id) return;   // ele já foi para outra tela
  if (!c) { if (!$(".toast.ruim")) avisar("Não achei esse contato no Prospect.", true); return location.replace("#/clientes"); }
  ABA = "financeiro";
  if (EMPRESA) escolherEmpresa(c.id);
  location.replace("#/cliente/" + c.id);
  janelaOrcamento(c, false);
}

// ---- Login único: o financeiro abre já logado ----------------------------------------------------
// A Central pede ao financeiro um bilhete de 60 segundos, de uso único, com o login de quem está aqui, e abre o
// endereço do bilhete. Lá só entra quem já é administrador do financeiro com o mesmo e-mail. Sem bilhete (outro
// e-mail, financeiro fora do ar), abre o endereço de sempre e o financeiro pede a senha dele.
// O bilhete tem prazo para chegar: financeiro lento não deixa a aba nova parada em branco.
const dentroDe = (ms, pedido) => Promise.race([pedido, new Promise((_, nao) => setTimeout(() => nao(new Error("demorou")), ms))]);
// Só vale o endereço da entrada do próprio financeiro: qualquer outra resposta é tratada como falha.
async function bilhete(caminho, prazo) {
  const r = await dentroDe(prazo, ponte("entrar", { para: caminho }));
  if (typeof r.entrar !== "string" || !r.entrar.startsWith("/_api/bridge/entrar?")) throw new Error("fora_do_ar");
  return FINANCEIRO + r.entrar;
}
async function enderecoLogado(caminho) {
  try { return await bilhete(caminho, 8000); }
  catch { return FINANCEIRO + caminho; }
}
// Veio da tela de entrada do financeiro ("Entrar pela Central Nexo 360"): devolve a pessoa para lá, já dentro.
let ENTRANDO = false;
async function entrarNoFinanceiro() {
  if (ENTRANDO) return;
  ENTRANDO = true;
  let destino;
  try { destino = await bilhete("/", 10000); }
  catch (e) { destino = FINANCEIRO + "/login?central=" + (String(e?.message) === "sem_conta" ? "sem-conta" : "falhou"); }
  location.replace(destino);
}
// O financeiro por dentro da Central (rota #/financeiro). O quadro fica aberto ao trocar de tela; um link para
// uma página de lá (#/financeiro/<caminho>) leva o quadro até ela, sempre pelo bilhete (abre já logado).
let FIN_PEDIDO = null;
function quadroFinanceiro(caminho) {
  const caixa = $("#quadros");
  let f = $('iframe[data-quadro="financeiro"]', caixa);
  if (!f) {
    f = document.createElement("iframe");
    f.dataset.quadro = "financeiro"; f.title = "NEXO Financeiro"; f.allow = "clipboard-write";
    caixa.append(f);
    FIN_PEDIDO = null;
  }
  if (!caminho && FIN_PEDIDO) return;            // voltou ao Financeiro: fica onde estava
  const pedido = caminho || "/";
  FIN_PEDIDO = pedido;
  enderecoLogado(pedido).then(u => { if (FIN_PEDIDO === pedido && f.isConnected) f.src = u; });
}
const caminhoDoFinanceiro = a => a.pathname + a.search;
const irAoFinanceiro = caminho => { const j = $("#janela"); if (j?.open) j.close(); location.hash = "#/financeiro/" + encodeURIComponent(caminho); };

document.addEventListener("click", ev => {
  const a = ev.target.closest("a[href]");
  if (!a || a.origin !== FINANCEIRO || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  if (FIN_DENTRO) { ev.preventDefault(); return irAoFinanceiro(caminhoDoFinanceiro(a)); }
  const aba = window.open("", "_blank");   // abre no clique (depois da consulta o navegador barraria); o endereço vem em seguida
  if (!aba) return;                         // janela barrada: o link segue como sempre
  ev.preventDefault();
  try {
    aba.opener = null;
    aba.document.title = "Abrindo o financeiro…";
    aba.document.documentElement.style.background = "#05060b";
    aba.document.body.style.cssText = "margin:0;min-height:100vh;display:grid;place-items:center;color:#c9d0e0;font:500 15px system-ui,sans-serif";
    aba.document.body.textContent = "Abrindo o financeiro…";
  } catch { /* só enfeite */ }
  enderecoLogado(caminhoDoFinanceiro(a)).then(u => { if (!aba.closed) aba.location.replace(u); });
});

document.addEventListener("submit", ev => { if (ev.target.dataset.form === "orcamento") { ev.preventDefault(); fazerOrcamento(ev.target, ev.submitter || ev.target.querySelector("button.pri")); } });
document.addEventListener("change", ev => { if (ev.target.matches("[data-fin-nivel]")) $("#fin-faixa-nivel").textContent = faixaDoNivel(ev.target.value); });
document.addEventListener("click", async ev => {
  const q = s => ev.target.closest(s);
  let el;
  if (q("[data-fin-recarregar]")) { FIN = null; desenhar(); return carregarFinanceiro(); }
  if ((el = q("[data-fin-ver]"))) { ABA = "financeiro"; return irPara("#/cliente/" + el.dataset.finVer); }
  if ((el = q("[data-fin-aplicar]"))) return aplicarSugestao(el.dataset.finAplicar, el.dataset.id, el);
  if ((el = q("[data-fin-orcar]"))) { const c = achar(el.dataset.finOrcar); return c && janelaOrcamento(c, el.dataset.outro === "1"); }
  if ((el = q("[data-fin-ligar]"))) {
    el.disabled = true;
    try { await ponte("ligar", { cliente: el.dataset.finLigar, empresa: el.dataset.empresa }); avisar("Ligado ao financeiro."); await carregarFinanceiro(); }
    catch (e) { el.disabled = false; avisar(fimErro(e), true); }
    return;
  }
  if ((el = q("[data-fin-desligar]"))) return janela(`<h2>Desligar do financeiro?</h2><p class="peq">A empresa, as propostas e as faturas continuam no financeiro. Só deixam de aparecer nesta ficha.</p>
    <div class="fila"><button class="btn perigo" data-fin-desligar-sim="${esc(el.dataset.finDesligar)}">Desligar</button><button class="btn" data-fechar>Cancelar</button></div>`);
  if ((el = q("[data-fin-desligar-sim]"))) {
    el.disabled = true;
    try { await ponte("desligar", { cliente: el.dataset.finDesligarSim }); finDesligado(el.dataset.finDesligarSim); $("#janela").close(); avisar("Desligado do financeiro."); await carregarFinanceiro(); }
    catch (e) { el.disabled = false; avisar(fimErro(e), true); }
  }
});
