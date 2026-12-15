/* Central Nexo 360 · Implantação de clientes (onboarding), Fase 2 (15/12/2026).
   Tudo pendura no cliente que já existe na Central (nexo.clientes360): não há outro cadastro de empresa.
   Tela "Implantação" (lista, o que falta, responsável) e, na ficha do cliente, as abas Cadastro, Contrato e Histórico.
   Banco: nexo360_implantacoes, nexo360_implantacao, nexo360_salvar_implantacao, nexo360_salvar_contato, nexo360_excluir_contato,
   nexo360_registrar_documento, nexo360_excluir_documento, nexo360_anotar e o bucket privado clientes360.
   Senha de cliente não entra aqui. Concluir a implantação não publica nada nem manda mensagem. */
"use strict";
const IMP_ST = { novo: ["Novo cliente", "azul"], aguardando_info: ["Aguardando informações", "warn"], em_implantacao: ["Em implantação", "azul"],
  aguardando_aprovacao: ["Aguardando aprovação", "warn"], concluida: ["Implantação concluída", "ok"], em_atendimento: ["Em atendimento", "ok"],
  suspenso: ["Suspenso", "bad"], encerrado: ["Encerrado", ""] };
const IMP_FIM = ["concluida", "em_atendimento", "suspenso", "encerrado"];
const PAPEIS = [["proprietario", "Proprietário"], ["marketing", "Marketing"], ["aprova", "Aprova campanhas e posts"], ["financeiro", "Financeiro"]];
const DOC_CAT = { contrato: "Contrato assinado", aditivo: "Aditivo", proposta: "Proposta comercial", documento: "Documento da empresa", outro: "Outro" };
const HIST = { cadastro: "Cadastro", contrato: "Contrato", documento: "Documento", contato: "Responsável do cliente", status: "Status",
  responsavel: "Responsável na NEXO", reuniao: "Reunião", decisao: "Decisão", aprovacao: "Aprovação", solicitacao: "Solicitação",
  observacao: "Observação", atendimento: "Atendimento" };
const HIST_MAO = ["reuniao", "decisao", "aprovacao", "solicitacao", "observacao", "atendimento"];
const DOC_TIPOS = ["application/pdf", "image/png", "image/jpeg", "image/webp", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.oasis.opendocument.text", "text/plain"];
const DOC_MAX = 25 * 1024 * 1024;
// [campo, rótulo, atributos, dica]. Os campos nome, ramo e cidade são do cliente (os mesmos do funil): não se repetem aqui.
const CAD_EMPRESA = [["razao_social", "Razão social", 'maxlength="160"'], ["cnpj", "CNPJ", 'inputmode="numeric" maxlength="20"', "Como está no cartão CNPJ."],
  ["ie", "Inscrição estadual", 'maxlength="30"', "Deixe vazio se a empresa não tem."], ["fundacao", "Data de fundação", 'type="date"'],
  ["endereco", "Endereço completo", 'maxlength="200"'], ["uf", "Estado (UF)", 'maxlength="2" autocapitalize="characters"'], ["cep", "CEP", 'inputmode="numeric" maxlength="9"'],
  ["telefone", "Telefone comercial", 'type="tel" maxlength="20"'], ["email", "E-mail comercial", 'type="email" maxlength="160"'],
  ["site", "Site oficial", 'type="url" maxlength="200" placeholder="https://"'], ["horario", "Horário de funcionamento", 'maxlength="160"', "Ex.: seg a sex, 8h às 18h."]];
const CAD_VENDE = [["produtos", "Principais produtos"], ["servicos", "Principais serviços"], ["diferenciais", "Diferenciais da empresa"], ["regioes", "Regiões atendidas"],
  ["publico", "Público-alvo"], ["faixa_preco", "Faixa de preço", "Do mais barato ao mais caro, como o cliente falou."], ["concorrentes", "Principais concorrentes"],
  ["objetivos", "Objetivos comerciais"], ["dificuldades", "Principais dificuldades"]];

let IMP = {};   // IMP[cliente] = { implantacao, contatos, documentos, historico } | { erro }
let IMP_FILTRO = "";
const impSemBanco = e => /PGRST202|Could not find the function|nexo360_implantac/.test(String(e?.message || "") + String(e?.code || ""));
const ERROS_IMP = { status_invalido: "Esse status não existe.", campo_desconhecido: "Um campo do formulário não é aceito pelo banco.", texto_longo: "Um dos textos passou de 2.000 letras.",
  data_invalida: "Uma das datas está incompleta.", prazo_invalido: "O prazo é em meses, só números.", contato_nao_encontrado: "Esse responsável já tinha sido retirado.",
  telefone_invalido: "Esse telefone está incompleto. Use DDD e número.", email_invalido: "Esse e-mail não parece certo.", informe_o_titulo: "Dê um nome ao documento.",
  caminho_invalido: "O arquivo foi para a pasta errada. Tente de novo.", arquivo_nao_enviado: "O arquivo não chegou. Tente enviar de novo.",
  documento_nao_encontrado: "Esse documento já tinha sido retirado.", tipo_invalido: "Escolha o tipo do registro.", escreva_o_registro: "Escreva o que aconteceu." };
const msgImp = e => { const m = String(e?.message || e); for (const k in ERROS_IMP) if (m.includes(k)) return ERROS_IMP[k]; return msgErro(e); };
const quando = t => new Date(t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const tamanhoDe = b => b == null ? "" : b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
const telBR = n => { const d = String(n || "").replace(/^55/, ""); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : n || ""; };
const dica = t => t ? `<small class="dica">${esc(t)}</small>` : "";

// O básico que precisa estar pronto antes de o cliente ir para o atendimento. O checklist completo vem na Fase 5.
function impFaltas(i, c, contatos, documentos) {
  const cad = i?.cadastro || {}, f = [];
  const aprova = contatos ? contatos.some(x => x.papeis?.includes("aprova")) : i?.aprova > 0;
  const contrato = documentos ? documentos.some(d => d.categoria === "contrato") : i?.contratos > 0;
  if (!cad.razao_social || !cad.cnpj) f.push("cadastro da empresa");
  if (!contrato) f.push("contrato assinado");
  if (!c?.servicos?.length) f.push("serviços contratados");
  if (!aprova) f.push("quem aprova os posts");
  if (!i?.responsavel) f.push("responsável na NEXO");
  return f;
}
const IMP_BASICO = 5;
const impDe = id => (D.implantacoes || []).find(i => i.cliente_id === id);

async function impRecarregarLista() {
  try { D.implantacoes = await rpc("nexo360_implantacoes", {}) || []; D.semImplantacao = false; }
  catch (e) { if (impSemBanco(e)) D.semImplantacao = true; }
}
async function impCarregar(id, denovo) {
  if (IMP[id] && !denovo) return IMP[id];
  try { IMP[id] = await rpc("nexo360_implantacao", { p_cliente: id }); }
  catch (e) { IMP[id] = { erro: impSemBanco(e) ? "banco" : msgImp(e) }; }
  return IMP[id];
}
// Chamado pelo desenhar(): as abas da implantação aparecem com "Carregando…" e se completam quando o banco responde.
function montarImplantacao(id) {
  if (IMP[id]) return;
  impCarregar(id).then(() => { const r = rota(); if (r.t === "cliente" && r.id === id && ["cadastro", "contrato", "historico"].includes(ABA)) desenhar(); });
}
async function impDepois(id, ok) {
  await Promise.all([impCarregar(id, true), impRecarregarLista()]);
  if (ok) avisar(ok);
  desenhar();
}

/* ---------------------------------------------------------------- Tela Implantação */
function cartaoImp(i) {
  const c = achar(i.cliente_id);
  if (!c) return "";
  const falta = impFaltas(i, c), feito = IMP_BASICO - falta.length;
  return `<div class="cli imp"><div class="quem-e">${marcaDe(c)}<div><a class="nome" href="#/cliente/${esc(c.id)}" data-abrir-imp="${esc(c.id)}">${esc(c.nome)}</a><div class="peq">${esc([c.ramo, c.cidade].filter(Boolean).join(" · "))}</div></div></div>
    <div class="fila selos">${selo(IMP_ST[i.status][0], IMP_ST[i.status][1])}</div>
    <div class="barra" role="img" aria-label="${feito} de ${IMP_BASICO} itens básicos prontos"><span style="width:${Math.round(feito / IMP_BASICO * 100)}%"></span></div>
    <p class="peq">${feito} de ${IMP_BASICO} itens básicos · ${i.responsavel ? "Responsável: " + esc(i.responsavel) : '<span class="ruim">Sem responsável na NEXO</span>'}</p>
    ${falta.length ? `<p class="peq">Falta: ${esc(falta.join(", "))}</p>` : `<p class="peq bom">Básico completo.</p>`}
    <p class="peq">Atualizado em ${quando(i.atualizado_em)}</p></div>`;
}
function vImplantacao() {
  const topo = `<div class="topo"><div><h1>Implantação</h1><p class="sub">Do contrato assinado ao cliente pronto para o atendimento. Qualquer pessoa da equipe continua daqui.</p></div>${D.semImplantacao ? "" : `<button class="btn pri" data-imp-novo>Iniciar implantação</button>`}</div>`;
  if (D.semImplantacao) return `${topo}<div class="vazio-tela"><p><b>Falta ligar o banco da Implantação.</b></p><p class="peq">O resto da Central continua funcionando.</p></div>`;
  if (!D.implantacoes) return `${topo}<p class="carregando">Carregando…</p>`;
  const l = D.implantacoes.filter(i => achar(i.cliente_id) && daEmpresa(i.cliente_id));
  const andando = l.filter(i => !IMP_FIM.includes(i.status)), prontos = l.filter(i => IMP_FIM.includes(i.status));
  if (!l.length) return `${topo}<div class="vazio-tela"><p><b>Nenhum cliente em implantação.</b></p><p class="peq">Quando uma empresa fechar com a NEXO, comece por aqui: cadastro, contrato, responsáveis e histórico ficam num lugar só.</p><button class="btn pri" data-imp-novo>Iniciar implantação</button></div>`;
  return `${topo}<section><h2>Em implantação <span class="conta">${andando.length}</span></h2>${andando.length ? `<div class="grade">${andando.map(cartaoImp).join("")}</div>` : `<p class="vazio">Nenhuma em andamento.</p>`}</section>
    ${prontos.length ? `<details class="resto"><summary>Concluídas, em atendimento ou paradas (${prontos.length})</summary><div class="grade">${prontos.map(cartaoImp).join("")}</div></details>` : ""}`;
}
function impNovo() {
  const ja = new Set((D.implantacoes || []).map(i => i.cliente_id));
  const livres = D.clientes.filter(c => !ja.has(c.id)).sort((a, b) => (b.situacao === "ativo") - (a.situacao === "ativo") || a.nome.localeCompare(b.nome));
  if (!livres.length) return janela(`<h2>Iniciar implantação</h2><p>Todos os clientes já estão em implantação. Cadastre a empresa primeiro.</p><div class="fila"><button class="btn pri" data-novo>Cadastrar empresa</button><button class="btn" data-fechar>Fechar</button></div>`);
  janela(`<h2>Iniciar implantação</h2><p class="peq">Escolha a empresa que fechou com a NEXO. Os dados que ela já tem na Central vêm junto.</p>
    <form data-form="imp-iniciar"><label>Empresa<select name="cliente" required>${livres.map(c => opc(c.id, `${c.nome}${c.situacao === "ativo" ? "" : " (" + SIT[c.situacao][0].toLowerCase() + ")"}`, "")).join("")}</select></label>
    ${campo("Responsável na NEXO", "responsavel", "", 'type="text" maxlength="80" placeholder="Quem cuida da conta"')}
    <div class="fila"><button class="btn pri">Começar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}

/* ---------------------------------------------------------------- Abas da ficha */
function impFaixa(c, i) {
  if (!i) return `<div class="folha imp-faixa"><div><h2>Implantação</h2><p class="peq">Este cliente ainda não está em implantação.</p></div><button class="btn pri" data-imp-iniciar="${esc(c.id)}">Iniciar implantação</button></div>`;
  return `<form class="folha imp-faixa" data-form="imp-faixa"><label>Status da implantação<select name="status">${Object.entries(IMP_ST).map(([k, v]) => opc(k, v[0], i.status)).join("")}</select></label>
    <label>Responsável na NEXO<input name="responsavel" value="${esc(i.responsavel)}" maxlength="80" placeholder="Quem cuida da conta"></label><button class="btn">Salvar</button>
    <p class="peq largo">Mudar o status não publica nada nem manda mensagem para o cliente.</p></form>`;
}
function impEsperar(c) {
  const d = IMP[c.id];
  if (!d) return `<p class="carregando">Carregando…</p>`;
  if (d.erro === "banco") return `<div class="vazio-tela"><p><b>Falta ligar o banco da Implantação.</b></p><p class="peq">O resto da ficha continua funcionando.</p></div>`;
  if (d.erro) return `<div class="vazio-tela"><p><b>Não carregou.</b></p><p class="peq">${esc(d.erro)}</p><button class="btn" data-imp-recarregar="${esc(c.id)}">Tentar de novo</button></div>`;
  return null;
}
function linhaContato(x) {
  const meios = [x.whatsapp ? `WhatsApp ${telBR(x.whatsapp)}` : "", x.telefone ? `Tel. ${telBR(x.telefone)}` : "", x.email || ""].filter(Boolean).join(" · ");
  return `<li><div class="texto"><b>${esc(x.nome)}</b>${x.cargo ? ` <span class="peq">· ${esc(x.cargo)}</span>` : ""}
    <div class="fila selos">${(x.papeis || []).map(p => selo(PAPEIS.find(q => q[0] === p)?.[1] || p, p === "aprova" ? "ok" : "")).join("")}</div>
    ${meios ? `<div class="peq">${esc(meios)}</div>` : ""}${x.observacao ? `<div class="peq">${esc(x.observacao)}</div>` : ""}</div>
    <div class="fila">${x.whatsapp ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(x.whatsapp)}">WhatsApp</a>` : ""}<button class="btn" data-imp-contato="${esc(x.id)}">Editar</button><button class="leve" data-imp-tirar-contato="${esc(x.id)}">Retirar</button></div></li>`;
}
function abaCadastro(c) {
  const espera = impEsperar(c);
  if (espera) return espera;
  const { implantacao: i, contatos } = IMP[c.id], cad = i?.cadastro || {};
  const linha = ([k, r, a = "", d]) => `<label>${r}<input name="${k}" value="${esc(cad[k])}" ${a.includes("type=") ? a : 'type="text" ' + a}>${dica(d)}</label>`;
  const area = ([k, r, d]) => `<label>${r}<textarea name="${k}" maxlength="2000" rows="2">${esc(cad[k])}</textarea>${dica(d)}</label>`;
  return `${impFaixa(c, i)}
  <form data-form="imp-cadastro"><div class="duas"><div class="folha"><h2>Dados da empresa</h2>
    ${campo("Nome fantasia", "nome", c.nome, 'type="text" required maxlength="120"')}
    <div class="par">${linha(CAD_EMPRESA[0])}${linha(CAD_EMPRESA[1])}${linha(CAD_EMPRESA[2])}${campo("Segmento", "ramo", c.ramo, 'type="text" maxlength="80"')}${linha(CAD_EMPRESA[3])}${campo("Cidade", "cidade", c.cidade, 'type="text" maxlength="80"')}${linha(CAD_EMPRESA[5])}${linha(CAD_EMPRESA[6])}</div>
    ${linha(CAD_EMPRESA[4])}<div class="par">${CAD_EMPRESA.slice(7).map(linha).join("")}</div></div>
    <div class="folha"><h2>O que vende e para quem</h2><p class="peq">Com as palavras do cliente. O que for suposição, anote como suposição.</p>${CAD_VENDE.map(area).join("")}</div></div>
    <div class="fila"><button class="btn pri">Salvar cadastro</button></div></form>
  <section class="folha"><div class="topo"><div><h2>Responsáveis do cliente</h2><p class="peq">Dono, marketing, quem aprova campanhas e posts, financeiro. Pode ter mais de um.</p></div><button class="btn" data-imp-contato="" data-cliente="${esc(c.id)}">Incluir responsável</button></div>
    ${contatos.length ? `<ul class="fin-lista">${contatos.map(linhaContato).join("")}</ul>` : `<p class="vazio">Ninguém cadastrado ainda.</p>`}</section>`;
}
function impContato(cliente, id) {
  const x = id ? IMP[cliente]?.contatos.find(k => k.id === id) : null;
  janela(`<h2>${x ? "Editar responsável" : "Incluir responsável"}</h2><form data-form="imp-contato" data-cliente="${esc(cliente)}" data-id="${esc(id || "")}">
    ${campo("Nome", "nome", x?.nome, 'type="text" required maxlength="120"')}
    <div class="par">${campo("Cargo ou função", "cargo", x?.cargo, 'type="text" maxlength="80"')}${campo("WhatsApp", "whatsapp", x?.whatsapp, 'type="tel" inputmode="tel" placeholder="DDD e número"')}
    ${campo("Telefone", "telefone", x?.telefone, 'type="tel" inputmode="tel" placeholder="DDD e número"')}${campo("E-mail", "email", x?.email, 'type="email" maxlength="160"')}</div>
    <fieldset class="papeis"><legend>O que essa pessoa faz</legend>${PAPEIS.map(([k, n]) => `<label class="check"><input type="checkbox" name="papeis" value="${k}" ${x?.papeis?.includes(k) ? "checked" : ""}>${n}</label>`).join("")}</fieldset>
    <label>Observação<textarea name="observacao" maxlength="600" rows="2">${esc(x?.observacao)}</textarea></label>
    <div class="fila"><button class="btn pri">Salvar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}
// Contrato: o que já existia (serviços, nível, mensalidade, data) continua igual; entram as condições e os documentos.
function abaContratoImp(c) {
  const espera = impEsperar(c);
  const base = abaContrato(c).replace(/<button class="btn perigo" data-excluir="[^"]*">Excluir cliente<\/button>/, "");   // o Excluir já fica no topo da ficha
  if (espera) return base + espera;
  const { implantacao: i, documentos } = IMP[c.id], k = i?.contrato || {};
  const prazo = Number(k.prazo_meses || 12);
  let venceCalc = "";
  if (c.inicio && !k.vencimento) { const d = new Date(c.inicio + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + prazo); venceCalc = d.toISOString().slice(0, 10); }
  return `${impFaixa(c, i)}${base}
  ${i ? `<form class="folha" data-form="imp-contrato"><h2>Datas e condições</h2>
    <div class="par">${campo("Início do atendimento", "inicio_atendimento", k.inicio_atendimento, 'type="date"')}${campo("Prazo (meses)", "prazo_meses", k.prazo_meses, 'type="number" min="1" max="999" inputmode="numeric" placeholder="12"')}
    <label>Vencimento<input name="vencimento" type="date" value="${esc(k.vencimento)}">${dica(venceCalc ? "Se ficar vazio: " + venceCalc.split("-").reverse().join("/") + ", pela data de contratação e o prazo." : "")}</label>
    ${campo("Responsável comercial", "responsavel_comercial", k.responsavel_comercial, 'type="text" maxlength="80" placeholder="Quem fechou o contrato"')}</div>
    <label>Condições de pagamento<input name="condicoes_pagamento" value="${esc(k.condicoes_pagamento)}" maxlength="300" placeholder="Ex.: boleto todo dia 10">${dica("O valor e as faturas vêm do financeiro, na aba Financeiro. Aqui é só a combinação.")}</label>
    <label>Observações e condições especiais<textarea name="observacoes" maxlength="2000" rows="3">${esc(k.observacoes)}</textarea></label>
    <button class="btn pri">Salvar condições</button></form>` : ""}
  <section class="folha"><h2>Documentos</h2><p class="peq">Contrato assinado, aditivos, propostas e documentos da empresa. Ficam numa pasta privada: só o administrador abre.</p>
    ${documentos.length ? `<ul class="fin-lista">${documentos.map(linhaDoc).join("")}</ul>` : `<p class="vazio">Nenhum documento ainda.</p>`}
    <form data-form="imp-doc" data-cliente="${esc(c.id)}" class="imp-doc"><div class="par"><label>Tipo<select name="categoria">${Object.entries(DOC_CAT).map(([v, r]) => opc(v, r, "contrato")).join("")}</select></label>
      ${campo("Nome do documento", "titulo", "", 'type="text" required maxlength="160" placeholder="Ex.: Contrato Nexo 360 assinado"')}</div>
      <div class="par"><label>Arquivo<input type="file" name="arquivo" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.odt,.txt">${dica("Até 25 MB. PDF, imagem, Word, Excel ou texto.")}</label>
      <label>Ou link do Google Drive<input type="url" name="link" maxlength="600" placeholder="https://drive.google.com/…">${dica("Use o link em vez de enviar de novo um arquivo que já está no Drive.")}</label></div>
      <button class="btn pri">Anexar documento</button></form></section>`;
}
function linhaDoc(d) {
  const id = esc(d.id);
  return `<li><div class="texto"><b>${esc(d.titulo)}</b> <span class="peq">${d.versao > 1 ? "versão " + d.versao : ""}</span>
    <div class="fila selos">${selo(DOC_CAT[d.categoria], d.categoria === "contrato" ? "ok" : "")}${d.link ? selo("Google Drive", "azul") : ""}</div>
    <div class="peq">Enviado por ${esc(d.enviado_por)} em ${quando(d.enviado_em)}${d.tamanho ? " · " + tamanhoDe(d.tamanho) : ""}</div></div>
    <div class="fila"><button class="btn" data-imp-abrir-doc="${id}">Abrir</button>${d.caminho ? `<label class="leve arquivo">Nova versão<input type="file" data-imp-versao="${id}" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.odt,.txt"></label>` : ""}<button class="leve" data-imp-tirar-doc="${id}">Retirar</button></div></li>`;
}
function abaHistorico(c) {
  const espera = impEsperar(c);
  if (espera) return espera;
  const { historico } = IMP[c.id];
  const l = IMP_FILTRO ? historico.filter(h => h.tipo === IMP_FILTRO) : historico;
  return `<form class="folha" data-form="imp-anotar" data-cliente="${esc(c.id)}"><h2>Registrar</h2><p class="peq">Reunião, decisão, aprovação, pedido do cliente. Quem assumir a conta lê aqui o que aconteceu.</p>
    <div class="par"><label>Tipo<select name="tipo">${HIST_MAO.map(k => opc(k, HIST[k], "reuniao")).join("")}</select></label></div>
    <label>O que aconteceu<textarea name="texto" required maxlength="2000" rows="3" placeholder="Ex.: reunião com o dono; ficou decidido focar em orçamento pelo WhatsApp"></textarea></label>
    <button class="btn pri">Registrar</button></form>
  <section class="folha"><div class="topo"><h2>Histórico <span class="conta">${historico.length}</span></h2>
    <label class="quem"><span>Mostrar</span><select data-imp-filtro>${opc("", "Tudo", IMP_FILTRO)}${Object.entries(HIST).map(([k, v]) => opc(k, v, IMP_FILTRO)).join("")}</select></label></div>
    ${l.length ? `<ol class="fin-lista hist">${l.map(h => `<li><div class="texto"><div class="fila selos">${selo(HIST[h.tipo] || h.tipo, HIST_MAO.includes(h.tipo) ? "azul" : "")}<span class="peq">${quando(h.em)} · ${esc(h.autor)}</span></div><p>${esc(h.texto)}</p></div></li>`).join("")}</ol>`
      : `<p class="vazio">${IMP_FILTRO ? "Nada desse tipo." : "Nada registrado ainda. As mudanças no cadastro, no contrato e nos documentos entram aqui sozinhas."}</p>`}</section>`;
}

/* ---------------------------------------------------------------- Hoje */
function impAfazeres() {
  const l = [];
  for (const i of D.implantacoes || []) {
    const c = achar(i.cliente_id);
    if (!c || !daEmpresa(c.id) || IMP_FIM.includes(i.status)) continue;
    const falta = impFaltas(i, c);
    if (falta.length) l.push({ t: `Implantação: ${c.nome}`, s: "Falta: " + falta.join(", "), c, acao: `<button class="btn" data-abrir-imp="${esc(c.id)}">Abrir a implantação</button>` });
  }
  return l;
}

/* ---------------------------------------------------------------- Arquivos */
const nomeArquivo = n => String(n).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(-80) || "arquivo";
async function impEnviar(cliente, arquivo) {
  if (!DOC_TIPOS.includes(arquivo.type)) { avisar("Esse tipo de arquivo não é aceito. Use PDF, imagem, Word, Excel ou texto.", true); return null; }
  if (arquivo.size > DOC_MAX) { avisar("O arquivo passa de 25 MB.", true); return null; }
  const caminho = `${cliente}/${Date.now()}-${nomeArquivo(arquivo.name)}`;
  const { error } = await sb.storage.from("clientes360").upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) { avisar("O arquivo não subiu. Confira a internet e tente de novo.", true); return null; }
  return { caminho, tipo: arquivo.type, tamanho: arquivo.size };
}
async function impAbrirDoc(cliente, id) {
  const d = IMP[cliente]?.documentos.find(x => x.id === id);
  if (!d) return;
  if (d.link) return window.open(d.link, "_blank", "noopener");
  const aba = window.open("", "_blank");   // abre já no clique (senão o navegador bloqueia) e recebe o endereço depois
  const { data, error } = await sb.storage.from("clientes360").createSignedUrl(d.caminho, 120);
  if (error || !data?.signedUrl) { aba?.close(); return avisar("Não deu para abrir o arquivo agora.", true); }
  if (aba) { aba.opener = null; aba.location.href = data.signedUrl; } else location.href = data.signedUrl;
}

/* ---------------------------------------------------------------- Eventos */
document.addEventListener("submit", async ev => {
  const f = ev.target, tipo = f.dataset.form || "";
  if (!tipo.startsWith("imp-")) return;
  const botao = ev.submitter || f.querySelector("button:not([type=button])"), v = Object.fromEntries(new FormData(f)), id = rota().id;
  const tenta = async (fn, ok, cliente = id) => {
    if (botao) botao.disabled = true;
    try { await fn(); if ($("#janela").open) $("#janela").close(); await impDepois(cliente, ok); }
    catch (e) { if (e?.message !== "ja_avisado") avisar(msgImp(e), true); if (botao) botao.disabled = false; }
  };
  if (tipo === "imp-iniciar") return tenta(async () => { await rpc("nexo360_salvar_implantacao", { p_cliente: v.cliente, p_dados: { status: "novo", responsavel: v.responsavel } }); ABA = "cadastro"; location.hash = "#/cliente/" + v.cliente; }, "Implantação iniciada.", v.cliente);
  if (tipo === "imp-faixa") return tenta(() => rpc("nexo360_salvar_implantacao", { p_cliente: id, p_dados: { status: v.status, responsavel: v.responsavel } }), "Implantação salva.");
  if (tipo === "imp-cadastro") {
    const c = achar(id), base = {};
    for (const k of ["nome", "ramo", "cidade"]) if ((v[k] || "").trim() !== (c[k] || "")) base[k] = v[k];
    const cadastro = Object.fromEntries([...CAD_EMPRESA, ...CAD_VENDE].map(([k]) => [k, v[k] ?? ""]));
    if (cadastro.uf) cadastro.uf = cadastro.uf.toUpperCase();
    return tenta(async () => {
      if (Object.keys(base).length && !(await salvar(id, base))) throw new Error("ja_avisado");
      if (IMP[id]?.implantacao) await rpc("nexo360_salvar_implantacao", { p_cliente: id, p_dados: { cadastro } });
      else await rpc("nexo360_salvar_implantacao", { p_cliente: id, p_dados: { status: "novo", cadastro } });
    }, "Cadastro salvo.");
  }
  if (tipo === "imp-contato") {
    const dados = { ...v, papeis: new FormData(f).getAll("papeis") };
    return tenta(() => rpc("nexo360_salvar_contato", { p_id: f.dataset.id || null, p_cliente: f.dataset.cliente, p_dados: dados }), "Responsável salvo.", f.dataset.cliente);
  }
  if (tipo === "imp-contrato") return tenta(() => rpc("nexo360_salvar_implantacao", { p_cliente: id, p_dados: { contrato: v } }), "Condições salvas.");
  if (tipo === "imp-doc") {
    const cliente = f.dataset.cliente, arquivo = f.querySelector("[name=arquivo]").files[0], link = (v.link || "").trim();
    if (!arquivo && !link) return avisar("Escolha um arquivo ou cole o link do Drive.", true);
    if (arquivo && link) return avisar("Use o arquivo ou o link, não os dois.", true);
    if (link && !/^https:\/\/\S+$/i.test(link)) return avisar("O link precisa começar com https://", true);
    return tenta(async () => {
      const enviado = arquivo ? await impEnviar(cliente, arquivo) : { link };
      if (!enviado) throw new Error("ja_avisado");
      await rpc("nexo360_registrar_documento", { p_cliente: cliente, p_dados: { categoria: v.categoria, titulo: v.titulo, ...enviado } });
    }, "Documento anexado.", cliente);
  }
  if (tipo === "imp-anotar") return tenta(() => rpc("nexo360_anotar", { p_cliente: f.dataset.cliente, p_tipo: v.tipo, p_texto: v.texto }), "Registrado no histórico.", f.dataset.cliente);
});
document.addEventListener("click", async ev => {
  const q = s => ev.target.closest(s);
  let el;
  if ((el = q("[data-abrir-imp]"))) { ev.preventDefault(); ABA = "cadastro"; return irPara("#/cliente/" + el.dataset.abrirImp); }
  if (q("[data-imp-novo]")) return impNovo();
  if ((el = q("[data-imp-iniciar]"))) {
    el.disabled = true;
    try { await rpc("nexo360_salvar_implantacao", { p_cliente: el.dataset.impIniciar, p_dados: { status: "novo" } }); await impDepois(el.dataset.impIniciar, "Implantação iniciada."); }
    catch (e) { avisar(msgImp(e), true); el.disabled = false; }
    return;
  }
  if ((el = q("[data-imp-recarregar]"))) { delete IMP[el.dataset.impRecarregar]; return desenhar(); }
  if ((el = q("[data-imp-contato]"))) return impContato(el.dataset.cliente || rota().id, el.dataset.impContato);
  if ((el = q("[data-imp-tirar-contato]"))) {
    if (!confirm("Retirar este responsável da lista? Fica registrado no histórico.")) return;
    try { await rpc("nexo360_excluir_contato", { p_id: el.dataset.impTirarContato }); await impDepois(rota().id, "Responsável retirado."); } catch (e) { avisar(msgImp(e), true); }
    return;
  }
  if ((el = q("[data-imp-abrir-doc]"))) return impAbrirDoc(rota().id, el.dataset.impAbrirDoc);
  if ((el = q("[data-imp-tirar-doc]"))) {
    if (!confirm("Retirar este documento da lista? O arquivo continua guardado e fica registrado no histórico.")) return;
    try { await rpc("nexo360_excluir_documento", { p_id: el.dataset.impTirarDoc }); await impDepois(rota().id, "Documento retirado da lista."); } catch (e) { avisar(msgImp(e), true); }
  }
});
document.addEventListener("change", async ev => {
  const t = ev.target;
  if (t.matches("[data-imp-filtro]")) { IMP_FILTRO = t.value; return desenhar(); }
  if (t.matches("[data-imp-versao]") && t.files[0]) {
    const cliente = rota().id, anterior = IMP[cliente]?.documentos.find(d => d.id === t.dataset.impVersao);
    t.disabled = true;
    try {
      const enviado = await impEnviar(cliente, t.files[0]);
      if (!enviado) { t.disabled = false; return; }
      await rpc("nexo360_registrar_documento", { p_cliente: cliente, p_dados: { titulo: anterior?.titulo || t.files[0].name, anterior: t.dataset.impVersao, ...enviado } });
      await impDepois(cliente, "Nova versão anexada. A anterior continua guardada.");
    } catch (e) { avisar(msgImp(e), true); t.disabled = false; }
  }
});
