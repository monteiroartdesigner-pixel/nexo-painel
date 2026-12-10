/* Central Nexo 360: Hoje, funil de clientes, ficha, contrato e Marketing.
   Mesmo login do Prospect. Banco: nexo360_painel, nexo360_salvar_cliente, nexo360_importar_pedido, nexo360_excluir_cliente,
   nexo360_posts, nexo360_salvar_post, nexo360_excluir_post e, só para ler as marcas da NEXO, nexo_conteudos. */
"use strict";
const URL_BANCO = "https://rtjcvvjmmljizkjnztlb.supabase.co";
const CHAVE_PUBLICA = "sb_publishable_wInsjqMkI_MVpK8zJFbfeg_A-SPDB6y";   // chave pública (a mesma do Prospect)
const sb = window.supabase.createClient(URL_BANCO, CHAVE_PUBLICA, { auth: { persistSession: true, autoRefreshToken: true } });

const SERVICOS = [["google", "Perfil do Google e avaliações"], ["site", "Site de uma página"], ["prospect", "NEXO Prospect (CRM e funil)"], ["relatorio", "Relatório mensal"], ["instagram", "Instagram: 3 posts por semana"], ["prospeccao", "Prospecção ativa"], ["anuncios", "Anúncios no Google e no Instagram"]];
const NIVEIS = { basico: ["Básico", ["google", "site", "prospect", "relatorio"]], medio: ["Médio", ["google", "site", "prospect", "relatorio", "instagram", "prospeccao"]], avancado: ["Avançado", SERVICOS.map(s => s[0])] };
const SIT = { raiox: ["Pediu raio-x", "azul"], conversa: ["Em conversa", "azul"], proposta: ["Proposta enviada", "warn"], ativo: ["Cliente ativo", "ok"], pausado: ["Pausado", ""], perdido: ["Não fechou", "bad"] };
const FUNIL = ["raiox", "conversa", "proposta", "ativo"];
const ENTRADA = [["google_codigo", "Código de verificação do Google"], ["whatsapp", "WhatsApp da empresa"], ["fotos", "Um dia de fotos"], ["link_avaliacao", "Link para pedir avaliação"]];
const ERROS = { sem_permissao: "Esta central é só do administrador da NEXO.", informe_o_nome: "Escreva o nome da empresa.", whatsapp_invalido: "Esse WhatsApp está incompleto. Use DDD e número.", cliente_nao_encontrado: "Esse cliente não existe mais.", pedido_nao_encontrado: "Esse pedido não foi encontrado.", informe_o_titulo: "Escreva o título do post.", link_invalido: "O link precisa começar com https://", post_nao_encontrado: "Esse post não existe mais." };
const POST_ST = { ideia: ["Ideia", ""], aprovar: ["Esperando aprovação", "warn"], ajustar: ["Ajustar", "bad"], aprovado: ["Aprovado", "azul"], publicado: ["Publicado", "ok"] };
const TIPOS = { post: "Post", carrossel: "Carrossel", reel: "Reel", story: "Story" };
const AGENTE_CASA = "00000000-0000-4000-a000-000000000101";   // as marcas da própria NEXO no NEXO Marketing
const MARCAS = { nexo_rm: "@nexo.rm", prospect: "NEXO Prospect", varzea: "NEXO Várzea", sport: "NEXO Sport" };
const ST_CASA = { rascunho: "Rascunho", revisar: "Para aprovar", pronto: "Aprovada", publicando: "Publicando", erro: "Com erro", publicado: "Publicada" };
const QUADROS = { prospect: ["/", "NEXO Prospect"], marketing: ["/marketing.html", "NEXO Marketing: suas marcas"] };

let D = { clientes: [], pedidos: [], posts: [], casa: null, semPosts: false }, ABA = "resumo";
const F = { q: "", nivel: "", nota: "", mkt: "" };

const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const emDias = n => { const d = new Date(hoje() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dataBR = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";
const reais = c => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const selo = (t, c = "") => `<span class="selo ${c}">${esc(t)}</span>`;
const achar = id => D.clientes.find(c => c.id === id);
const mesDoProjeto = c => { if (!c.inicio) return 0; const [a, m, d] = c.inicio.split("-").map(Number), [A, M, DD] = hoje().split("-").map(Number); return Math.max(1, (A - a) * 12 + (M - m) + (DD >= d ? 1 : 0)); };
const zapLink = c => `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Olá${c.contato ? ", " + c.contato.split(" ")[0] : ""}! Aqui é o Ricardo, da NEXO. `)}`;
const msgErro = e => { const m = String(e?.message || e); for (const k in ERROS) if (m.includes(k)) return ERROS[k]; return "Não deu certo agora. Confira a internet e tente de novo."; };

function avisar(t, ruim) { const d = document.createElement("div"); d.className = "toast" + (ruim ? " ruim" : ""); d.setAttribute("role", ruim ? "alert" : "status"); d.textContent = t; $("#avisos").append(d); setTimeout(() => d.remove(), 3500); }
async function rpc(nome, args) { const { data, error } = await sb.rpc(nome, args); if (error) throw error; return data; }

/* ---------------------------------------------------------------- entrada */
function telaLogin() {
  fecharQuadros();
  $("#app").innerHTML = `<div class="login"><div class="marca">Nexo <b>360</b></div><div class="card"><h1>Entrar na Central</h1><p class="peq">Use o mesmo e-mail e senha do Prospect.</p>
    <form id="fLogin"><label>E-mail<input type="email" name="email" autocomplete="username" required></label><label>Senha<input type="password" name="senha" autocomplete="current-password" required></label>
    <button class="btn pri" style="width:100%">Entrar</button><p class="erro" role="alert"></p></form></div></div>`;
}
function telaRecado(titulo, texto) {
  fecharQuadros();
  $("#app").innerHTML = `<div class="login"><div class="card"><h1>${esc(titulo)}</h1><p class="peq">${esc(texto)}</p><div class="fila"><button class="btn pri" data-recarregar>Tentar de novo</button><button class="btn" data-sair>Sair</button></div></div></div>`;
}
async function carregar() {
  try {
    const painel = await rpc("nexo360_painel", {});
    // O Marketing é um extra: se falhar, o resto da Central continua funcionando.
    const [posts, casa] = await Promise.allSettled([rpc("nexo360_posts", {}), rpc("nexo_conteudos", { p_agente: AGENTE_CASA })]);
    D = { ...painel, posts: posts.status === "fulfilled" ? posts.value || [] : [], semPosts: posts.status === "rejected",
      casa: casa.status === "fulfilled" && Array.isArray(casa.value) ? casa.value : null };
  }
  catch (e) {
    const m = String(e?.message || "") + String(e?.code || "");
    if (m.includes("sem_login")) { await sb.auth.signOut().catch(() => {}); telaLogin(); avisar("Sua sessão acabou. Entre de novo.", true); }
    else if (m.includes("sem_permissao")) telaRecado("Sem acesso", ERROS.sem_permissao);
    else if (m.includes("PGRST202") || m.includes("Could not find the function")) telaRecado("Falta ligar o banco", "A base da Central ainda não foi criada no banco de dados.");
    else telaRecado("Não carregou", msgErro(e));
    return false;
  }
  desenhar(); return true;
}

/* ---------------------------------------------------------------- Hoje */
function afazeres() {
  const h = hoje(), vivos = D.clientes.filter(c => !["pausado", "perdido"].includes(c.situacao)), l = [];
  for (const p of D.pedidos) l.push({ t: `Novo pedido de raio-x: ${p.nome}`, s: [p.contato, p.cidade, p.ramo].filter(Boolean).join(" · "), acao: `<button class="btn pri" data-importar="${esc(p.lead_id)}">Colocar no funil</button>` });
  for (const c of vivos.filter(c => c.proxima_data && c.proxima_data <= h).sort((a, b) => a.proxima_data.localeCompare(b.proxima_data)))
    l.push({ t: `${c.proxima_acao || "Falar com o cliente"}: ${c.nome}`, s: c.proxima_data < h ? `Atrasado desde ${dataBR(c.proxima_data)}` : "Para hoje", ruim: c.proxima_data < h, id: c.id, feito: true });
  for (const c of vivos.filter(c => c.reuniao && c.reuniao >= h && c.reuniao <= emDias(7)).sort((a, b) => a.reuniao.localeCompare(b.reuniao)))
    l.push({ t: `Reunião com ${c.nome}`, s: c.reuniao === h ? "É hoje" : `Em ${dataBR(c.reuniao)}`, id: c.id });
  const irMkt = `<a class="btn" href="#/marketing">Ver no Marketing</a>`;
  for (const p of D.posts) {
    const c = vivos.find(x => x.id === p.cliente_id);
    if (!c) continue;
    if (p.status === "aprovado" && p.data && p.data <= h) l.push({ t: `Publicar o post: ${p.titulo}`, s: `${c.nome} · ${p.data < h ? "atrasado desde " + dataBR(p.data) : "para hoje"}`, ruim: p.data < h, acao: irMkt });
    else if (p.status === "ajustar") l.push({ t: `Ajustar o post: ${p.titulo}`, s: c.nome, acao: irMkt });
    else if (p.status === "aprovar") l.push({ t: `Cliente ainda não aprovou: ${p.titulo}`, s: c.nome, acao: irMkt });
  }
  for (const c of vivos.filter(c => !c.proxima_data)) l.push({ t: `Definir o próximo passo: ${c.nome}`, s: SIT[c.situacao][0] + ". Sem data, o cliente some da sua vista.", id: c.id });
  for (const c of vivos.filter(c => c.situacao === "ativo")) {
    const falta = ENTRADA.filter(([k]) => !c.entrada?.[k]).map(e => e[1]);
    if (falta.length) l.push({ t: `Pedir ao cliente: ${c.nome}`, s: "Falta: " + falta.join(" · "), id: c.id });
  }
  return l;
}
function vHoje() {
  const l = afazeres(), ativos = D.clientes.filter(c => c.situacao === "ativo");
  return `<h1>Hoje</h1><p class="sub">O que precisa de você, em ordem. Resolveu o primeiro, vá para o próximo.</p>
  <div class="card">${l.length ? l.map((a, i) => `<div class="linha"><div><b>${i + 1}. ${esc(a.t)}</b><div class="peq"${a.ruim ? ' style="color:var(--bad)"' : ""}>${esc(a.s)}</div></div><div class="fila">${a.acao || ""}${a.feito ? `<button class="btn" data-feito="${esc(a.id)}">Feito</button>` : ""}${a.id ? `<a class="btn ${i === 0 ? "pri" : ""}" href="#/cliente/${esc(a.id)}">Abrir</a>` : ""}</div></div>`).join("")
    : `<p><b>Nada pendente.</b></p><p class="peq">Cadastre um cliente ou espere um pedido de raio-x pelo site.</p><button class="btn pri" data-novo>Cadastrar cliente</button>`}</div>
  <div class="numeros"><div class="card"><div class="peq">Clientes ativos</div><div class="num">${ativos.length}</div></div>
  <div class="card"><div class="peq">Mensalidades contratadas</div><div class="num">${reais(ativos.reduce((s, c) => s + (c.mensal_centavos || 0), 0))}</div></div>
  <div class="card"><div class="peq">No funil</div><div class="num">${D.clientes.filter(c => ["raiox", "conversa", "proposta"].includes(c.situacao)).length}</div></div></div>`;
}

/* ---------------------------------------------------------------- Clientes (funil) */
const opc = (v, r, at) => `<option value="${v}" ${at === v ? "selected" : ""}>${esc(r)}</option>`;
function cartao(c) {
  const atr = c.proxima_data && c.proxima_data < hoje();
  return `<div class="cli" data-id="${esc(c.id)}"><a class="nome" href="#/cliente/${esc(c.id)}">${esc(c.nome)}</a><div class="peq">${esc([c.ramo, c.cidade].filter(Boolean).join(" · "))}</div>
    <div class="fila" style="margin-top:6px">${c.nota ? selo("Nota " + c.nota, c.nota === "A" ? "ok" : c.nota === "B" ? "warn" : "") : ""}${c.nivel ? selo(NIVEIS[c.nivel][0], "azul") : ""}</div>
    <div class="passo${atr ? " atrasado" : ""}">${c.proxima_data ? `${atr ? "Atrasado: " : ""}${esc(c.proxima_acao || "Falar")} · ${dataBR(c.proxima_data)}` : "Sem próximo passo"}</div>
    <select data-mover="${esc(c.id)}" aria-label="Situação de ${esc(c.nome)}">${Object.entries(SIT).map(([k, v]) => opc(k, v[0], c.situacao)).join("")}</select></div>`;
}
function filtrados() {
  const q = F.q.trim().toLowerCase();
  return D.clientes.filter(c => (!q || [c.nome, c.cidade, c.ramo, c.contato].join(" ").toLowerCase().includes(q)) && (!F.nivel || c.nivel === F.nivel) && (!F.nota || c.nota === F.nota));
}
function colunas() {
  const l = filtrados(), fora = l.filter(c => !FUNIL.includes(c.situacao));
  return `<div class="colunas">${FUNIL.map(s => { const i = l.filter(c => c.situacao === s); return `<section class="coluna" data-col="${s}" aria-label="${SIT[s][0]}"><h2><span>${SIT[s][0]}</span><span class="conta">${i.length}</span></h2>${i.map(cartao).join("") || `<div class="vazio">Ninguém aqui</div>`}</section>`; }).join("")}</div>
  ${fora.length ? `<details class="card" style="margin-top:12px"><summary>Pausados e não fechados (${fora.length})</summary><div class="numeros" style="margin-top:10px">${fora.map(cartao).join("")}</div></details>` : ""}`;
}
function vClientes() {
  return `<div class="topo"><div><h1>Clientes</h1><p class="sub">Do pedido de raio-x ao contrato.</p></div><button class="btn pri" data-novo>Novo cliente</button></div>
  <div class="filtros"><input type="search" id="fq" placeholder="Buscar nome, cidade ou ramo" aria-label="Buscar cliente" value="${esc(F.q)}">
  <select id="fniv" aria-label="Nível">${opc("", "Qualquer nível", F.nivel)}${Object.entries(NIVEIS).map(([k, v]) => opc(k, v[0], F.nivel)).join("")}</select>
  <select id="fnota" aria-label="Classificação">${opc("", "Qualquer nota", F.nota)}${["A", "B", "C"].map(n => opc(n, "Nota " + n, F.nota)).join("")}</select></div>
  <div id="funil">${colunas()}</div><p class="peq">Nota A: dono, da região, quer começar em até 30 dias. B: dono, sem prazo. C: não decide ou está fora da região.</p>`;
}

/* ---------------------------------------------------------------- Ficha */
const campo = (rot, nome, v, extra = 'type="text"') => `<label>${rot}<input name="${nome}" value="${esc(v)}" ${extra}></label>`;
function abaResumo(c) {
  const m = mesDoProjeto(c), fase = m <= 1 ? 0 : m <= 6 ? 1 : 2;
  return `<div class="duas"><div>
    <form class="card" data-form="passo"><h2>Próximo passo</h2>${campo("O que fazer", "proxima_acao", c.proxima_acao, 'type="text" maxlength="160" placeholder="Ex.: ligar e marcar reunião"')}
      ${campo("Quando", "proxima_data", c.proxima_data, 'type="date"')}
      <div class="fila"><button type="button" class="btn" data-em="1">Amanhã</button><button type="button" class="btn" data-em="3">Em 3 dias</button><button type="button" class="btn" data-em="7">Em 7 dias</button><button class="btn pri">Salvar</button></div></form>
    ${c.situacao === "ativo" ? `<div class="card"><h2>Onde o projeto está: mês ${m} de 12</h2><div class="fases">${["Mês 1 · Implantação", "Meses 2 a 6 · Gestão", "Meses 7 a 12 · Acompanhamento"].map((f, i) => `<div class="${fase === i ? "agora" : ""}">${f}</div>`).join("")}</div></div>
    <div class="card"><h2>O que o cliente precisa entregar</h2>${ENTRADA.map(([k, n]) => `<label class="check"><input type="checkbox" data-entrada="${k}" ${c.entrada?.[k] ? "checked" : ""}>${n}</label>`).join("")}</div>` : ""}
  </div>
  <form class="card" data-form="dados"><h2>Dados</h2>${campo("Empresa", "nome", c.nome, 'type="text" required maxlength="120"')}
    <div class="par">${campo("Pessoa de contato", "contato", c.contato)}${campo("WhatsApp", "whatsapp", c.whatsapp, 'type="tel" inputmode="tel" placeholder="DDD e número"')}${campo("Ramo", "ramo", c.ramo)}${campo("Cidade", "cidade", c.cidade)}
    <label>Situação<select name="situacao">${Object.entries(SIT).map(([k, v]) => opc(k, v[0], c.situacao)).join("")}</select></label>
    <label>Classificação<select name="nota">${opc("", "Sem nota", c.nota || "")}${["A", "B", "C"].map(n => opc(n, "Nota " + n, c.nota)).join("")}</select></label></div>
    ${campo("Reunião do mês", "reuniao", c.reuniao, 'type="date"')}
    <label>Anotações<textarea name="observacao" maxlength="2000">${esc(c.observacao)}</textarea></label><button class="btn pri">Salvar dados</button></form></div>`;
}
function abaContrato(c) {
  return `<form data-form="contrato"><div class="duas"><div class="card"><h2>O que está contratado</h2><p class="peq">Marque o que este cliente tem.</p>${SERVICOS.map(([k, n]) => `<label class="check"><input type="checkbox" name="servicos" value="${k}" ${c.servicos?.includes(k) ? "checked" : ""}>${n}</label>`).join("")}</div>
  <div class="card"><h2>Contratação</h2><label>Nível (só você vê)<select name="nivel" data-nivel>${opc("", "A definir", c.nivel || "")}${Object.entries(NIVEIS).map(([k, v]) => opc(k, v[0], c.nivel)).join("")}</select></label>
    ${campo("Mensalidade (R$)", "mensal", c.mensal_centavos != null ? (c.mensal_centavos / 100).toFixed(2).replace(".", ",") : "", 'type="text" inputmode="decimal" placeholder="0,00"')}
    ${campo("Início do contrato", "inicio", c.inicio, 'type="date"')}
    <p class="peq">O contrato é de 12 meses. O cliente vê só "Nexo 360", nunca o nome do nível.</p><button class="btn pri">Salvar contrato</button></div></div></form>
  <button class="btn perigo" data-excluir="${esc(c.id)}">Excluir cliente</button>`;
}
function vCliente(id) {
  const c = achar(id);
  if (!c) return `<h1>Cliente não encontrado</h1><p><a href="#/clientes">Voltar para Clientes</a></p>`;
  return `<a href="#/clientes">← Clientes</a><div class="topo" style="margin-top:6px"><div><h1>${esc(c.nome)}</h1><p class="sub" style="margin:0">${esc([c.ramo, c.cidade].filter(Boolean).join(" · "))} ${selo(SIT[c.situacao][0], SIT[c.situacao][1])}</p></div>
  ${c.whatsapp ? `<a class="btn pri" href="${esc(zapLink(c))}" target="_blank" rel="noopener">Abrir WhatsApp</a>` : ""}</div>
  <div class="abas" role="tablist">${[["resumo", "Resumo"], ["contrato", "Contrato e serviços"], ["marketing", "Marketing"]].map(([k, n]) => `<button role="tab" aria-selected="${ABA === k}" data-aba="${k}">${n}</button>`).join("")}</div>
  ${ABA === "contrato" ? abaContrato(c) : ABA === "marketing" ? abaMarketing(c) : abaResumo(c)}`;
}

/* ---------------------------------------------------------------- Marketing */
function textoAprovacao(p, c) {
  return `Oi${c.contato ? ", " + c.contato.split(" ")[0] : ""}! Segue o ${TIPOS[p.tipo].toLowerCase()}${p.data ? " do dia " + dataBR(p.data) : ""} para você aprovar:\n\n${p.titulo}${p.legenda ? "\n\n" + p.legenda : ""}${p.link ? "\n\n" + p.link : ""}\n\nPosso publicar?`;
}
function linhaPost(p, comCliente) {
  const c = achar(p.cliente_id);
  if (!c) return "";
  const info = [comCliente ? c.nome : "", TIPOS[p.tipo], p.data ? dataBR(p.data) : "sem data"].filter(Boolean).join(" · ");
  const enviar = !["aprovado", "publicado"].includes(p.status)
    ? (c.whatsapp ? `<a class="btn" target="_blank" rel="noopener" href="${esc(`https://wa.me/${c.whatsapp}?text=${encodeURIComponent(textoAprovacao(p, c))}`)}">Mandar para aprovar</a>`
      : `<button class="btn" data-copiar-post="${esc(p.id)}">Copiar para aprovar</button>`) : "";
  return `<div class="linha" data-post="${esc(p.id)}"><div style="flex:1 1 220px;min-width:0"><b>${esc(p.titulo)}</b><div class="peq">${esc(info)}</div></div>
    <div class="fila">${p.status === "publicado" ? "" : `<a class="btn pri" href="#/arte/${esc(p.id)}">Criar arte</a>`}${/^https?:\/\//i.test(p.link || "") ? `<a class="btn" target="_blank" rel="noopener" href="${esc(p.link)}">Ver arte</a>` : ""}${enviar}
    <select data-post-status="${esc(p.id)}" aria-label="Situação de ${esc(p.titulo)}" style="width:auto;margin:0">${Object.entries(POST_ST).map(([k, v]) => opc(k, v[0], p.status)).join("")}</select>
    <button class="btn" data-editar-post="${esc(p.id)}">Editar</button></div></div>`;
}
const bloco = (titulo, lista, comCliente, vazio) => `<div class="card"><h2>${titulo}</h2>${lista.length ? lista.map(p => linhaPost(p, comCliente)).join("") : `<p class="peq">${vazio}</p>`}</div>`;
function gruposDePosts(lista, comCliente) {
  const emAberto = lista.filter(p => ["aprovar", "ajustar"].includes(p.status)), fila = lista.filter(p => ["ideia", "aprovado"].includes(p.status)),
    feitos = lista.filter(p => p.status === "publicado").sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 10);
  return bloco("Esperando aprovação ou ajuste", emAberto, comCliente, "Nada esperando.") + bloco("Programados", fila, comCliente, "Nenhum post programado.") + bloco("Publicados", feitos, comCliente, "Ainda nada publicado.");
}
const paraRever = () => (D.casa || []).filter(x => x.status === "revisar" || x.status === "erro");
function abasDoMarketing(marcas) {
  const n = paraRever().length;
  return `<nav class="abas" aria-label="Partes do Marketing"><a href="#/marketing" ${marcas ? "" : 'aria-current="page"'}>Posts dos clientes</a><a href="#/marketing/marcas" ${marcas ? 'aria-current="page"' : ""}>Minhas marcas${n ? ` (${n} para aprovar)` : ""}</a></nav>`;
}
function marcasDaNexo() {
  const link = `<a class="btn pri" href="#/marketing/marcas">Aprovar aqui</a>`;
  if (!D.casa) return `<div class="card"><h2>Suas marcas (NEXO Marketing)</h2><p class="peq">Não deu para carregar as peças agora.</p>${link}</div>`;
  const rever = paraRever();
  return `<div class="card"><div class="topo"><div><h2>Suas marcas (NEXO Marketing)</h2><p class="peq" style="margin-top:0">${rever.length ? `${rever.length} ${rever.length === 1 ? "peça esperando" : "peças esperando"} a sua aprovação.` : "Nenhuma peça esperando por você."}</p></div>${link}</div>
    ${rever.slice(0, 6).map(x => `<div class="linha"><div style="flex:1 1 220px;min-width:0"><b>${esc(x.pauta || "Peça sem título")}</b><div class="peq">${esc([MARCAS[x.marca] || x.marca, TIPOS[x.formato] || x.formato, x.agendado_para ? dataBR(new Date(x.agendado_para).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })) : ""].filter(Boolean).join(" · "))}</div></div>${selo(ST_CASA[x.status] || x.status, x.status === "erro" ? "bad" : "warn")}</div>`).join("")}</div>`;
}
function vMarketing() {
  if (D.semPosts) return `<h1>Marketing</h1><p class="sub">Os posts dos clientes.</p>${abasDoMarketing()}<div class="card"><p><b>Falta ligar o banco do Marketing.</b></p><p class="peq">Os posts dos clientes aparecem aqui depois disso.</p></div>${marcasDaNexo()}`;
  const lista = D.posts.filter(p => achar(p.cliente_id) && (!F.mkt || p.cliente_id === F.mkt));
  return `<div class="topo"><div><h1>Marketing</h1><p class="sub">Os posts de todos os clientes. Nada é publicado sozinho.</p></div>${D.clientes.length ? `<button class="btn pri" data-novo-post="${esc(F.mkt)}">Novo post</button>` : ""}</div>
    ${abasDoMarketing()}
    ${D.clientes.length ? `<div class="filtros"><select id="fmkt" aria-label="Cliente">${opc("", "Todos os clientes", F.mkt)}${D.clientes.map(c => opc(c.id, c.nome, F.mkt)).join("")}</select></div>${gruposDePosts(lista, true)}`
      : `<div class="card"><p><b>Cadastre o primeiro cliente para planejar os posts dele.</b></p><button class="btn pri" data-novo>Cadastrar cliente</button></div>`}
    ${marcasDaNexo()}`;
}
function abaMarketing(c) {
  if (D.semPosts) return `<div class="card"><p><b>Falta ligar o banco do Marketing.</b></p></div>`;
  const lista = D.posts.filter(p => p.cliente_id === c.id), feitos = lista.filter(p => p.status === "publicado").length;
  return `<div class="card"><div class="topo"><div><h2>${feitos} ${feitos === 1 ? "post publicado" : "posts publicados"}</h2><p class="peq" style="margin:0">Meta dos primeiros 90 dias: 36.${c.servicos?.includes("instagram") ? "" : " O Instagram não está no contrato deste cliente."}</p></div><button class="btn pri" data-novo-post="${esc(c.id)}">Novo post</button></div></div>${gruposDePosts(lista, false)}`;
}
function janelaPost(p, clienteId) {
  const x = p || { cliente_id: clienteId || "", tipo: "post", status: "ideia" };
  janela(`<h2>${p ? "Editar post" : "Novo post"}</h2><form data-form="post" data-id="${esc(p?.id || "")}">
    ${p ? "" : `<label>Cliente<select name="cliente_id" required>${opc("", "Escolha", x.cliente_id)}${D.clientes.map(c => opc(c.id, c.nome, x.cliente_id)).join("")}</select></label>`}
    ${campo("Título ou tema", "titulo", x.titulo, 'type="text" required maxlength="160"')}
    <div class="par"><label>Formato<select name="tipo">${Object.entries(TIPOS).map(([k, n]) => opc(k, n, x.tipo)).join("")}</select></label>${campo("Dia de publicar", "data", x.data, 'type="date"')}</div>
    <label>Legenda<textarea name="legenda" maxlength="2200">${esc(x.legenda)}</textarea></label>
    ${campo("Link da arte ou do vídeo", "link", x.link, 'type="url" placeholder="https://" maxlength="600"')}
    <label>Situação<select name="status">${Object.entries(POST_ST).map(([k, v]) => opc(k, v[0], x.status)).join("")}</select></label>
    <div class="fila"><button class="btn pri">Salvar post</button><button class="btn" name="depois" value="arte">Salvar e criar arte</button><button type="button" class="btn" data-fechar>Cancelar</button>${p ? `<button type="button" class="btn perigo" data-excluir-post="${esc(p.id)}">Excluir</button>` : ""}</div></form>`);
}
async function salvarPost(id, dados, ok, botao) {
  if (botao) botao.disabled = true;
  try {
    const p = await rpc("nexo360_salvar_post", { p_id: id, p_dados: dados });
    const i = D.posts.findIndex(x => x.id === p.id);
    if (i < 0) D.posts.push(p); else D.posts[i] = p;
    D.posts.sort((a, b) => String(a.data || "9999").localeCompare(String(b.data || "9999")));
    avisar(ok);
    return p;
  } catch (e) { avisar(msgErro(e), true); if (botao) botao.disabled = false; return null; }
}

/* ---------------------------------------------------------------- casca e navegação */
const rota = () => { const [t, id] = location.hash.replace(/^#\//, "").split("/"); return { t: ["clientes", "cliente", "marketing", "prospect", "arte"].includes(t) ? t : "hoje", id }; };
// Prospect e Marketing por dentro da Central: cada um abre uma vez e depois só aparece ou some.
function mostrarQuadro(qual) {
  const caixa = $("#quadros");
  if (qual && !$(`iframe[data-quadro="${qual}"]`, caixa)) {
    const f = document.createElement("iframe");
    f.dataset.quadro = qual; f.title = QUADROS[qual][1]; f.allow = "clipboard-write; web-share"; f.src = QUADROS[qual][0];
    caixa.append(f);
  }
  caixa.hidden = !qual; caixa.className = qual || "";
  for (const f of caixa.children) f.hidden = f.dataset.quadro !== qual;
}
function fecharQuadros() { const caixa = $("#quadros"); caixa.innerHTML = ""; caixa.hidden = true; }
function desenhar() {
  const r = rota(), n = afazeres().length;
  const quadro = r.t === "prospect" ? "prospect" : r.t === "marketing" && r.id === "marcas" ? "marketing" : null;
  const item = (k, nome, atual, extra = "") => `<a href="#/${k}" ${atual ? 'aria-current="page"' : ""}><span>${nome}</span>${extra}</a>`;
  const esperando = D.posts.filter(p => p.status === "aprovar" && achar(p.cliente_id)).length;
  const tela = r.t === "prospect" ? "" : quadro === "marketing" ? abasDoMarketing(true) : r.t === "arte" ? vArte(r.id) : r.t === "cliente" ? vCliente(r.id) : r.t === "clientes" ? vClientes() : r.t === "marketing" ? vMarketing() : vHoje();
  $("#app").innerHTML = `<div class="casca${quadro ? " embutido" : ""}"><aside><div class="marca">Nexo <b>360</b></div><nav aria-label="Menu principal">${item("hoje", "Hoje", r.t === "hoje", n ? `<span class="conta">${n}</span>` : "")}${item("clientes", "Clientes", r.t === "clientes" || r.t === "cliente")}${item("marketing", "Marketing", r.t === "marketing" || r.t === "arte", esperando ? `<span class="conta">${esperando}</span>` : "")}${item("prospect", "Prospect", r.t === "prospect")}</nav>
    <div class="fim"><button class="sair" data-sair>Sair</button></div></aside>
    <main>${tela}</main></div>`;
  mostrarQuadro(quadro);
  if (r.t === "arte") montarArte(r.id);
}
async function salvar(id, dados, ok, botao) {
  if (botao) botao.disabled = true;
  try {
    const c = await rpc("nexo360_salvar_cliente", { p_id: id, p_dados: dados });
    const i = D.clientes.findIndex(x => x.id === c.id);
    if (i < 0) D.clientes.unshift(c); else D.clientes[i] = c;
    if (ok) avisar(ok);
    return c;
  } catch (e) { avisar(msgErro(e), true); if (botao) botao.disabled = false; return null; }
}
function janela(html) { const j = $("#janela"); j.innerHTML = html; j.showModal(); return j; }
function novoCliente() {
  janela(`<h2>Novo cliente</h2><form data-form="novo">${campo("Empresa", "nome", "", 'type="text" required maxlength="120"')}
    <div class="par">${campo("Pessoa de contato", "contato", "")}${campo("WhatsApp", "whatsapp", "", 'type="tel" inputmode="tel" placeholder="DDD e número"')}${campo("Ramo", "ramo", "")}${campo("Cidade", "cidade", "")}
    <label>Situação<select name="situacao">${FUNIL.map(k => opc(k, SIT[k][0], "conversa")).join("")}</select></label>
    <label>Classificação<select name="nota">${opc("", "Sem nota", "")}${["A", "B", "C"].map(n => opc(n, "Nota " + n, "")).join("")}</select></label></div>
    <div class="fila"><button class="btn pri">Cadastrar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}
const paraCentavos = t => { const s = String(t).trim(); if (!s) return ""; const n = Number(s.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null; };

document.addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = ev.target, tipo = f.dataset.form, botao = ev.submitter || f.querySelector("button:not([type=button])"), v = Object.fromEntries(new FormData(f));
  if (f.id === "fLogin") {
    botao.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: v.email, password: v.senha });
    if (error) { botao.disabled = false; $(".erro", f).textContent = "E-mail ou senha não conferem."; return; }
    return carregar();
  }
  if (tipo === "novo") { const c = await salvar(null, v, "Cliente cadastrado.", botao); if (c) { $("#janela").close(); ABA = "resumo"; location.hash = "#/cliente/" + c.id; desenhar(); } return; }
  if (tipo === "post") {
    const p = await salvarPost(f.dataset.id || null, v, "Post salvo.", botao);
    if (p) { $("#janela").close(); if (ev.submitter?.value === "arte") location.hash = "#/arte/" + p.id; else desenhar(); }
    return;
  }
  if (tipo === "arte") { await salvarPost(f.dataset.id, { legenda: v.legenda }, "Legenda salva no post.", botao); botao.disabled = false; return; }
  const id = rota().id;
  if (tipo === "passo") { if (await salvar(id, v, "Próximo passo salvo.", botao)) desenhar(); return; }
  if (tipo === "dados") { if (await salvar(id, v, "Dados salvos.", botao)) desenhar(); return; }
  if (tipo === "contrato") {
    const centavos = paraCentavos(v.mensal);
    if (centavos === null) return avisar("Escreva a mensalidade só com números, como 499,00.", true);
    const dados = { nivel: v.nivel, inicio: v.inicio, mensal_centavos: centavos, servicos: new FormData(f).getAll("servicos") };
    if (await salvar(id, dados, "Contrato salvo.", botao)) desenhar();
  }
});
document.addEventListener("click", async ev => {
  const q = s => ev.target.closest(s);
  let el;
  if (q("[data-sair]")) { await sb.auth.signOut(); return telaLogin(); }
  if (q("[data-recarregar]")) return carregar();
  if (q("[data-novo]")) return novoCliente();
  if (q("[data-fechar]")) return $("#janela").close();
  if ((el = q("[data-aba]"))) { ABA = el.dataset.aba; return desenhar(); }
  if ((el = q("[data-novo-post]"))) return janelaPost(null, el.dataset.novoPost);
  if ((el = q("[data-editar-post]"))) return janelaPost(D.posts.find(p => p.id === el.dataset.editarPost));
  if ((el = q("[data-copiar-post]"))) {
    const p = D.posts.find(x => x.id === el.dataset.copiarPost);
    try { await navigator.clipboard.writeText(textoAprovacao(p, achar(p.cliente_id))); avisar("Texto copiado. Cole na conversa com o cliente."); }
    catch { avisar("Não deu para copiar. Abra o post e copie a legenda.", true); }
    return;
  }
  if ((el = q("[data-excluir-post]"))) {   // dois cliques: o primeiro só troca o texto do botão
    if (!el.dataset.certeza) { el.dataset.certeza = "1"; el.textContent = "Clique de novo para excluir"; return; }
    el.disabled = true;
    try { await rpc("nexo360_excluir_post", { p_id: el.dataset.excluirPost }); D.posts = D.posts.filter(p => p.id !== el.dataset.excluirPost); $("#janela").close(); avisar("Post excluído."); desenhar(); }
    catch (e) { el.disabled = false; avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-em]"))) { el.form.elements.proxima_data.value = emDias(Number(el.dataset.em)); return; }
  if ((el = q("[data-importar]"))) {
    el.disabled = true;
    try { const r = await rpc("nexo360_importar_pedido", { p_lead: el.dataset.importar }); await carregar(); avisar("Pedido no funil."); ABA = "resumo"; location.hash = "#/cliente/" + r.id; }
    catch (e) { el.disabled = false; avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-feito]"))) {
    const id = el.dataset.feito;
    if (await salvar(id, { proxima_acao: "", proxima_data: "" }, "Feito. Agora anote o próximo passo.", el)) { ABA = "resumo"; location.hash = "#/cliente/" + id; }
    return;
  }
  if ((el = q("[data-excluir]"))) {
    const c = achar(el.dataset.excluir);
    janela(`<h2>Excluir cliente?</h2><p><b>${esc(c.nome)}</b> sai da Central.</p><div class="fila"><button class="btn perigo" data-confirmar="${esc(c.id)}">Excluir</button><button class="btn" data-fechar>Cancelar</button></div>`);
    return;
  }
  if ((el = q("[data-confirmar]"))) {
    el.disabled = true;
    try { await rpc("nexo360_excluir_cliente", { p_id: el.dataset.confirmar }); D.clientes = D.clientes.filter(c => c.id !== el.dataset.confirmar); $("#janela").close(); avisar("Cliente excluído."); location.hash = "#/clientes"; }
    catch (e) { el.disabled = false; avisar(msgErro(e), true); }
  }
});
document.addEventListener("input", ev => { if (ev.target.id === "fq") { F.q = ev.target.value; $("#funil").innerHTML = colunas(); } });
document.addEventListener("change", async ev => {
  const t = ev.target;
  if (t.id === "fniv") { F.nivel = t.value; $("#funil").innerHTML = colunas(); }
  else if (t.id === "fnota") { F.nota = t.value; $("#funil").innerHTML = colunas(); }
  else if (t.id === "fmkt") { F.mkt = t.value; desenhar(); }
  else if (t.dataset.postStatus) { await salvarPost(t.dataset.postStatus, { status: t.value }, "Situação do post atualizada."); desenhar(); }
  else if (t.dataset.mover) { await salvar(t.dataset.mover, { situacao: t.value }, "Situação atualizada."); desenhar(); }
  else if (t.dataset.entrada) { const c = achar(rota().id); await salvar(c.id, { entrada: { ...c.entrada, [t.dataset.entrada]: t.checked } }, "Anotado."); desenhar(); }
  else if (t.matches("[data-nivel]") && NIVEIS[t.value]) {
    const inclui = NIVEIS[t.value][1];
    t.form.querySelectorAll('[name="servicos"]').forEach(x => { x.checked = inclui.includes(x.value); });
  }
});
window.addEventListener("hashchange", () => { if (document.querySelector(".casca")) { desenhar(); scrollTo(0, 0); } });

(async () => { const { data } = await sb.auth.getSession(); if (data.session) carregar(); else telaLogin(); })();
