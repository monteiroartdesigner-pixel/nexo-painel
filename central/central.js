/* Central Nexo 360: Hoje, marketing das empresas, funil de clientes, ficha e contrato.
   Mesmo login do Prospect. Banco: nexo360_painel, nexo360_salvar_cliente, nexo360_importar_pedido, nexo360_excluir_cliente,
   nexo360_posts, nexo360_salvar_post, nexo360_excluir_post, nexo360_arte, nexo360_links, nexo360_link_novo (o link em que o
   cliente aprova sozinho, página aprovar.html) e, só para ler as marcas da NEXO, nexo_conteudos.
   O financeiro (propostas e faturas) fica em financeiro.js. A implantação de clientes (onboarding) fica em implantacao.js. */
"use strict";
const URL_BANCO = "https://rtjcvvjmmljizkjnztlb.supabase.co";
const CHAVE_PUBLICA = "sb_publishable_wInsjqMkI_MVpK8zJFbfeg_A-SPDB6y";   // chave pública (a mesma do Prospect)
const sb = window.supabase.createClient(URL_BANCO, CHAVE_PUBLICA, { auth: { persistSession: true, autoRefreshToken: true } });

const SERVICOS = [["google", "Perfil do Google e avaliações"], ["site", "Site de uma página"], ["prospect", "NEXO Prospect (CRM e funil)"], ["relatorio", "Relatório mensal"], ["instagram", "Instagram: 3 posts por semana"], ["prospeccao", "Prospecção ativa"], ["anuncios", "Anúncios no Google e no Instagram"]];
const NIVEIS = { basico: ["Básico", ["google", "site", "prospect", "relatorio"]], medio: ["Médio", ["google", "site", "prospect", "relatorio", "instagram", "prospeccao"]], avancado: ["Avançado", SERVICOS.map(s => s[0])] };
const SIT = { raiox: ["Pediu raio-x", "azul"], conversa: ["Em conversa", "azul"], proposta: ["Proposta enviada", "warn"], ativo: ["Cliente ativo", "ok"], pausado: ["Desativado", ""], perdido: ["Não fechou", "bad"] };
const FUNIL = ["raiox", "conversa", "proposta", "ativo"];
const ENTRADA = [["google_codigo", "Código de verificação do Google"], ["whatsapp", "WhatsApp da empresa"], ["fotos", "Um dia de fotos"], ["link_avaliacao", "Link para pedir avaliação"]];
const ERROS = { sem_permissao: "Esta central é só do administrador da NEXO.", informe_o_nome: "Escreva o nome da empresa.", whatsapp_invalido: "Esse WhatsApp está incompleto. Use DDD e número.", cliente_nao_encontrado: "Esse cliente não existe mais.", pedido_nao_encontrado: "Esse pedido não foi encontrado.", informe_o_titulo: "Escreva o título do post.", link_invalido: "O link precisa começar com https://", post_nao_encontrado: "Esse post não existe mais.", imagem_invalida: "Essa imagem não pôde ser guardada. Use JPG ou PNG." };
const POST_ST = { ideia: ["A fazer", ""], aprovar: ["Esperando aprovação", "warn"], ajustar: ["Ajustar", "bad"], aprovado: ["Aprovado", "azul"], publicado: ["Publicado", "ok"] };
const ABAS_MKT = { aprovar: ["Para aprovar", ["aprovar", "ajustar"]], fazer: ["A fazer", ["ideia"]], aprovados: ["Aprovados", ["aprovado"]], publicados: ["Publicados", ["publicado"]] };
const TIPOS = { post: "Post", carrossel: "Carrossel", reel: "Reel", story: "Story" };
const AGENTE_CASA = "00000000-0000-4000-a000-000000000101";   // as marcas da própria NEXO no NEXO Marketing
const QUADROS = { prospect: ["/", "NEXO Prospect"], marketing: ["/marketing.html?embutido=1", "NEXO Marketing: peças do robô"] };
// Telas do robô de marketing que abrem dentro da Central, sem o menu dele (15/12/2026: um caminho só).
const MKT_APP = { ideias: "Pedir peça", atividade: "Histórico", equipe: "Equipe", inicio: "Resumo do robô", agente: "Identidade", conhecimento: "Base da marca", integracoes: "Contas conectadas", funcoes: "Permissões", ajuda: "Ajuda" };
const abaDoApp = id => id === "robo" || id === "marcas" ? "aprovar" : /^app-[a-z]+$/.test(id || "") && MKT_APP[id.slice(4)] ? id.slice(4) : null;
const rumoApp = aba => aba === "aprovar" ? "#/marketing/robo" : "#/marketing/app-" + aba;
const CORES = ["#1d46c4", "#8a3b12", "#0b6b45", "#7a1f6b", "#a3131c", "#0f6e7e", "#6b5200", "#3b3f9e"];

let D = { clientes: [], pedidos: [], posts: [], casa: null, links: null, semPosts: false }, ABA = "resumo", EMPRESA = "";
try { EMPRESA = localStorage.getItem("c360.empresa") || ""; } catch { /* sem armazenamento: começa em todas */ }
const F = { q: "", nivel: "", nota: "" };

const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const emDias = n => { const d = new Date(hoje() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dataBR = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";
const reais = c => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const selo = (t, c = "") => `<span class="selo ${c}">${esc(t)}</span>`;
const achar = id => D.clientes.find(c => c.id === id);
const acharPost = id => D.posts.find(p => p.id === id);
const daEmpresa = id => !EMPRESA || id === EMPRESA;
const parado = c => ["pausado", "perdido"].includes(c.situacao);
const botaoLigar = (c, classe) => { const o = parado(c) ? "Ativar" : "Desativar"; return `<button class="${classe}" data-${o.toLowerCase()}="${esc(c.id)}" aria-label="${o} ${esc(c.nome)}">${o}</button>`; };
// Empresa desativada sai do Marketing, a não ser que ela mesma esteja escolhida.
const noMarketing = p => { const c = achar(p.cliente_id); return !!c && daEmpresa(c.id) && (!parado(c) || EMPRESA === c.id); };
const mesDoProjeto = c => { if (!c.inicio) return 0; const [a, m, d] = c.inicio.split("-").map(Number), [A, M, DD] = hoje().split("-").map(Number); return Math.max(1, (A - a) * 12 + (M - m) + (DD >= d ? 1 : 0)); };
const zapLink = c => `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Olá${c.contato ? ", " + c.contato.split(" ")[0] : ""}! Aqui é o Ricardo, da NEXO. `)}`;
const msgErro = e => { const m = String(e?.message || e); for (const k in ERROS) if (m.includes(k)) return ERROS[k]; return "Não deu certo agora. Confira a internet e tente de novo."; };
const abaDe = status => Object.keys(ABAS_MKT).find(k => ABAS_MKT[k][1].includes(status)) || "aprovar";
const rumoMkt = aba => aba === "aprovar" ? "#/marketing" : "#/marketing/" + aba;

// Cada empresa tem uma cor, para reconhecer de longe: a escolhida na arte ou uma da lista.
const corDe = c => marcaGuardada(c.id).cor || CORES[[...String(c.id)].reduce((s, l) => s + l.charCodeAt(0), 0) % CORES.length];
const sigla = c => c.nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
const marcaDe = c => { const cor = corDe(c); return `<span class="sigla" aria-hidden="true" style="background:${esc(cor)};color:${tintaSobre(cor)}">${esc(sigla(c))}</span>`; };

function avisar(t, ruim) { const d = document.createElement("div"); d.className = "toast" + (ruim ? " ruim" : ""); d.setAttribute("role", ruim ? "alert" : "status"); d.textContent = t; $("#avisos").append(d); setTimeout(() => d.remove(), 3500); }
async function rpc(nome, args) { const { data, error } = await sb.rpc(nome, args); if (error) throw error; return data; }
function escolherEmpresa(id) { EMPRESA = id; try { localStorage.setItem("c360.empresa", id); } catch { /* segue só nesta tela */ } }

/* ---------------------------------------------------------------- entrada */
// A hélice azul do site Nexo 360 atrás da entrada. O helice.js procura [data-helice] quando carrega, então entra depois da tela.
function ligarHelice() {
  if (!$(".entrada[data-helice]")) return;
  const s = document.createElement("script"); s.src = "helice.js?v=20261211e"; s.onload = () => s.remove(); document.body.append(s);
}
const logoGrande = `<div class="logo-entrada"><img src="nexo-r.webp" alt="NEXO" width="112" height="86"><span>Nexo 360</span></div>`;
function telaLogin() {
  fecharQuadros();
  $("#app").innerHTML = `<div class="entrada" data-helice=".foco-helice" data-escala="0.3"><i class="foco-helice" aria-hidden="true"></i>${logoGrande}<div class="folha"><h1>Entrar na Central</h1><p class="peq">Use o mesmo e-mail e senha do Prospect.</p>
    <form id="fLogin"><label>E-mail<input type="email" name="email" autocomplete="username" required></label><label>Senha<input type="password" name="senha" autocomplete="current-password" required></label>
    <button class="btn pri largo">Entrar</button><p class="erro" role="alert"></p></form></div></div>`;
  ligarHelice();
}
function telaRecado(titulo, texto) {
  fecharQuadros();
  $("#app").innerHTML = `<div class="entrada">${logoGrande}<div class="folha"><h1>${esc(titulo)}</h1><p class="peq">${esc(texto)}</p><div class="fila"><button class="btn pri" data-recarregar>Tentar de novo</button><button class="btn" data-sair>Sair</button></div></div></div>`;
}
async function carregar() {
  try {
    const painel = await rpc("nexo360_painel", {});
    // O Marketing é um extra: se falhar, o resto da Central continua funcionando.
    const [posts, casa, links, prospect, implantacoes] = await Promise.allSettled([rpc("nexo360_posts", {}), rpc("nexo_conteudos", { p_agente: AGENTE_CASA }), rpc("nexo360_links", {}), rpc("nexo_prospect_raiox_hoje", {}), rpc("nexo360_implantacoes", {})]);
    D = { ...painel, posts: posts.status === "fulfilled" ? posts.value || [] : [], semPosts: posts.status === "rejected",
      prospect: prospect.status === "fulfilled" && Array.isArray(prospect.value) ? prospect.value : [],   // o Prospect também é um extra
      casa: casa.status === "fulfilled" && Array.isArray(casa.value) ? casa.value : null,
      links: links.status === "fulfilled" ? links.value || {} : null,
      implantacoes: implantacoes.status === "fulfilled" && Array.isArray(implantacoes.value) ? implantacoes.value : null,   // a implantação também é um extra
      semImplantacao: implantacoes.status === "rejected" && impSemBanco(implantacoes.reason) };
    IMP = {};
    if (EMPRESA && !achar(EMPRESA)) escolherEmpresa("");
  }
  catch (e) {
    const m = String(e?.message || "") + String(e?.code || "");
    if (m.includes("sem_login")) { await sb.auth.signOut().catch(() => {}); telaLogin(); avisar("Sua sessão acabou. Entre de novo.", true); }
    else if (m.includes("sem_permissao")) telaRecado("Sem acesso", ERROS.sem_permissao);
    else if (m.includes("PGRST202") || m.includes("Could not find the function")) telaRecado("Falta ligar o banco", "A base da Central ainda não foi criada no banco de dados.");
    else telaRecado("Não carregou", msgErro(e));
    return false;
  }
  desenhar();
  setTimeout(preCarregarQuadros, 1200);   // depois que o Hoje já está na tela
  FIN = null; carregarFinanceiro();   // o financeiro é um extra: chega depois e, se falhar, o resto continua
  return true;
}
const soEsta = () => EMPRESA ? `Só ${esc(achar(EMPRESA)?.nome)}. <button class="leve" data-todas>Ver todas as empresas</button>` : "";

/* ---------------------------------------------------------------- Hoje */
function afazeres() {
  const h = hoje(), vivos = D.clientes.filter(c => !parado(c) && daEmpresa(c.id)), l = [];
  if (!EMPRESA) for (const p of D.pedidos) l.push({ t: `Novo pedido de raio-x: ${p.nome}`, s: [p.contato, p.cidade, p.ramo].filter(Boolean).join(" · "), acao: `<button class="btn pri" data-importar="${esc(p.lead_id)}">Fazer o raio-x</button>${xis(`data-descartar="${esc(p.lead_id)}"`, p.nome)}` });
  for (const c of vivos.filter(c => c.proxima_data && c.proxima_data <= h).sort((a, b) => a.proxima_data.localeCompare(b.proxima_data)))
    l.push({ t: `${c.proxima_acao || "Falar com o cliente"}: ${c.nome}`, s: c.proxima_data < h ? `Atrasado desde ${dataBR(c.proxima_data)}` : "Para hoje", ruim: c.proxima_data < h, c, id: c.id, feito: true, acao: c.situacao === "raiox" ? `<button class="btn" data-abrir-raiox="${esc(c.id)}">Fazer raio-x</button>` : "" });
  l.push(...finAfazeres(vivos));
  l.push(...impAfazeres(), ...diagAfazeres(), ...checklistAfazeres());
  for (const p of D.posts) {
    const c = vivos.find(x => x.id === p.cliente_id);
    if (!c) continue;
    const ir = rotulo => `<a class="btn" href="${rumoMkt(abaDe(p.status))}">${rotulo}</a>`;
    if (p.status === "aprovado" && p.data && p.data <= h) l.push({ t: `Publicar o post: ${p.titulo}`, s: `${c.nome} · ${p.data < h ? "atrasado desde " + dataBR(p.data) : "para hoje"}`, ruim: p.data < h, c, p, acao: ir("Ver post") });
    else if (p.status === "ajustar") l.push({ t: `Ajustar o post: ${p.titulo}`, s: c.nome + (p.observacao ? " · " + p.observacao : ""), c, p, acao: ir("Ver ajuste") });
    else if (p.status === "aprovar") l.push({ t: `Cliente ainda não aprovou: ${p.titulo}`, s: c.nome, c, p, acao: ir("Ver post") });
    else if (p.status === "ideia" && p.data && p.data <= emDias(2)) l.push({ t: `Fazer a arte: ${p.titulo}`, s: `${c.nome} · ${p.data < h ? "era para " + dataBR(p.data) : "sai em " + dataBR(p.data)}`, ruim: p.data < h, c, p, acao: `<a class="btn" href="#/arte/${esc(p.id)}">Criar arte</a>` });
  }
  if (!EMPRESA) {
    // Marketing da própria NEXO: as peças do robô esperando revisão (antes só apareciam dentro do Marketing)
    const rever = paraRever().length;
    if (rever) l.push({ nexo: true, t: "Revisar o Marketing da NEXO", s: `${plural(rever, "peça esperando", "peças esperando")} você. Nada é publicado sozinho.`, acao: `<a class="btn" href="#/marketing/robo">Ver as peças</a>` });
    // Prospect: quem ainda não recebeu contato. Com raio-x é só enviar; sem, monta-se com um clique na ficha.
    for (const p of (D.prospect || []).slice(0, 5)) l.push({ t: `${p.tem_raiox ? "Enviar o raio-x" : "Montar o raio-x"}: ${p.nome}`,
      s: [p.cidade, p.whatsapp ? "tem WhatsApp" : "só Instagram", "Prospect"].filter(Boolean).join(" · "), quem: { id: p.id, nome: p.nome },
      acao: `<a class="btn" href="#/prospect/${esc(p.id)}">Abrir no Prospect</a>` });
  }
  for (const c of vivos.filter(c => c.reuniao && c.reuniao >= h && c.reuniao <= emDias(7)).sort((a, b) => a.reuniao.localeCompare(b.reuniao)))
    l.push({ t: `Reunião com ${c.nome}`, s: c.reuniao === h ? "É hoje" : `Em ${dataBR(c.reuniao)}`, c, id: c.id });
  for (const c of vivos.filter(c => !c.proxima_data)) l.push({ t: `Definir o próximo passo: ${c.nome}`, s: SIT[c.situacao][0] + ". Sem data, o cliente some da sua vista.", c, id: c.id });
  for (const c of vivos.filter(c => c.situacao === "ativo")) {
    const falta = ENTRADA.filter(([k]) => !c.entrada?.[k]).map(e => e[1]);
    if (falta.length) l.push({ t: `Pedir ao cliente: ${c.nome}`, s: "Falta: " + falta.join(" · "), c, id: c.id });
  }
  return l;
}
function linhaAfazer(a, i) {
  const figura = a.p?.miniatura ? `<img class="mini" src="${esc(a.p.miniatura)}" alt="">` : a.c || a.quem ? marcaDe(a.c || a.quem)
    : a.nexo ? `<img class="mini" src="nexo-r.webp" alt="" style="object-fit:contain;padding:6px;background:#0b1220">` : `<span class="sigla novo" aria-hidden="true">+</span>`;
  return `<li class="afazer">${figura}<div class="texto"><b>${esc(a.t)}</b><div class="peq${a.ruim ? " ruim" : ""}">${esc(a.s)}</div></div>
    <div class="fila">${a.acao || ""}${a.feito ? `<button class="btn" data-feito="${esc(a.id)}">Feito</button>` : ""}${a.id ? `<a class="btn ${i === 0 ? "pri" : ""}" href="#/cliente/${esc(a.id)}">Abrir</a>` : ""}</div></li>`;
}
// A semana de todas as empresas numa tabela: o que sai em cada dia e quem está sem nada.
function semana() {
  if (D.semPosts) return "";
  const dias = Array.from({ length: 7 }, (_, i) => emDias(i));
  const empresas = D.clientes.filter(c => daEmpresa(c.id) && !parado(c) && (c.situacao === "ativo" || c.id === EMPRESA || D.posts.some(p => p.cliente_id === c.id && p.status !== "publicado")));
  if (!empresas.length) return "";
  const nomeDia = d => new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const celula = (c, d) => {
    const l = D.posts.filter(p => p.cliente_id === c.id && p.data === d);
    if (!l.length) return `<button class="mais" data-novo-post="${esc(c.id)}" data-dia="${d}" aria-label="Novo post para ${esc(c.nome)} em ${dataBR(d)}">+</button>`;
    return l.map(p => `<a class="marcado st-${p.status}" href="${rumoMkt(abaDe(p.status))}" title="${esc(p.titulo)} · ${POST_ST[p.status][0]}" aria-label="${esc(p.titulo)}, ${POST_ST[p.status][0]}">${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="">` : `<span>${TIPOS[p.tipo]}</span>`}</a>`).join("");
  };
  return `<section class="semana"><h2>Próximos 7 dias</h2><div class="rolagem"><table><thead><tr><th scope="col">Empresa</th>${dias.map((d, i) => `<th scope="col" class="${i ? "" : "hoje"}">${i ? nomeDia(d) : "hoje"} <b>${d.slice(8)}</b></th>`).join("")}</tr></thead>
    <tbody>${empresas.map(c => { const n = D.posts.filter(p => p.cliente_id === c.id && dias.includes(p.data)).length; return `<tr><th scope="row"><a href="#/cliente/${esc(c.id)}">${marcaDe(c)}<span><span class="nome">${esc(c.nome)}</span><small class="${n ? "" : "ruim"}">${n ? plural(n, "post", "posts") : "nada marcado"}</small></span></a></th>${dias.map(d => `<td>${celula(c, d)}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>
    <p class="legenda-cores"><span class="st-ideia">a fazer</span><span class="st-aprovar">esperando aprovação</span><span class="st-ajustar">ajustar</span><span class="st-aprovado">aprovado</span><span class="st-publicado">publicado</span></p></section>`;
}
function vHoje() {
  const l = afazeres(), ativos = D.clientes.filter(c => c.situacao === "ativo" && daEmpresa(c.id)), funil = D.clientes.filter(c => ["raiox", "conversa", "proposta"].includes(c.situacao) && daEmpresa(c.id));
  const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });
  const resto = l.slice(6);
  return `<div class="topo"><div><h1>Hoje</h1><p class="sub">${data}. ${soEsta()}</p></div>
    <p class="resumo"><span><b>${ativos.length}</b> ${ativos.length === 1 ? "cliente ativo" : "clientes ativos"}</span><span><b>${reais(ativos.reduce((s, c) => s + (c.mensal_centavos || 0), 0))}</b> por mês</span><span><b>${funil.length}</b> no funil</span></p><button class="btn pri" data-novo-raiox>Fazer raio-x</button></div>
  <section><h2>Precisa de você${l.length ? ` <span class="conta">${l.length}</span>` : ""}</h2>
  ${l.length ? `<ol class="lista">${l.slice(0, 6).map(linhaAfazer).join("")}</ol>${resto.length ? `<details class="resto"><summary>Ver mais ${resto.length}</summary><ol class="lista">${resto.map((a, i) => linhaAfazer(a, i + 6)).join("")}</ol></details>` : ""}`
    : `<div class="vazio-tela"><p><b>Nada pendente.</b></p><p class="peq">Cadastre uma empresa ou espere um pedido de raio-x pelo site.</p><button class="btn pri" data-novo>Cadastrar empresa</button></div>`}</section>
  ${finHoje()}
  ${semana()}`;
}

/* ---------------------------------------------------------------- Clientes (funil) */
const opc = (v, r, at) => `<option value="${esc(v)}" ${at === v ? "selected" : ""}>${esc(r)}</option>`;
const xis = (atributo, nome) => `<button class="xis" ${atributo} aria-label="Excluir ${esc(nome)}" title="Excluir"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg></button>`;
function cartao(c) {
  const atr = c.proxima_data && c.proxima_data < hoje();
  return `<div class="cli" data-id="${esc(c.id)}">${xis(`data-excluir="${esc(c.id)}"`, c.nome)}<div class="quem-e">${marcaDe(c)}<div><a class="nome" href="#/cliente/${esc(c.id)}">${esc(c.nome)}</a><div class="peq">${esc([c.ramo, c.cidade].filter(Boolean).join(" · "))}</div></div></div>
    <div class="fila selos">${c.nota ? selo("Nota " + c.nota, c.nota === "A" ? "ok" : c.nota === "B" ? "warn" : "") : ""}${c.nivel ? selo(NIVEIS[c.nivel][0], "azul") : ""}</div>
    <div class="passo${atr ? " atrasado" : ""}">${c.proxima_data ? `${atr ? "Atrasado: " : ""}${esc(c.proxima_acao || "Falar")} · ${dataBR(c.proxima_data)}` : "Sem próximo passo"}</div>
    ${c.situacao === "raiox" ? `<button class="leve" data-abrir-raiox="${esc(c.id)}">Fazer o raio-x</button>` : ""}
    <select data-mover="${esc(c.id)}" aria-label="Situação de ${esc(c.nome)}">${Object.entries(SIT).map(([k, v]) => opc(k, v[0], c.situacao)).join("")}</select>
    ${botaoLigar(c, "leve")}</div>`;
}
function filtrados() {
  const q = F.q.trim().toLowerCase();
  return D.clientes.filter(c => (!q || [c.nome, c.cidade, c.ramo, c.contato].join(" ").toLowerCase().includes(q)) && (!F.nivel || c.nivel === F.nivel) && (!F.nota || c.nota === F.nota));
}
function colunas() {
  const l = filtrados(), fora = l.filter(c => !FUNIL.includes(c.situacao));
  return `<div class="colunas">${FUNIL.map(s => { const i = l.filter(c => c.situacao === s); return `<section class="coluna" data-col="${s}" aria-label="${SIT[s][0]}"><h2><span>${SIT[s][0]}</span><span class="conta">${i.length}</span></h2>${i.map(cartao).join("") || `<div class="vazio">Ninguém aqui</div>`}</section>`; }).join("")}</div>
  ${fora.length ? `<details class="resto"><summary>Desativados e não fechados (${fora.length})</summary><div class="grade">${fora.map(cartao).join("")}</div></details>` : ""}`;
}
function vClientes() {
  return `<div class="topo"><div><h1>Clientes</h1><p class="sub">Do pedido de raio-x ao contrato.</p></div><div class="fila"><button class="btn" data-novo-raiox>Fazer raio-x</button><button class="btn pri" data-novo>Novo cliente</button></div></div>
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
    <form class="folha" data-form="passo"><h2>Próximo passo</h2>${campo("O que fazer", "proxima_acao", c.proxima_acao, 'type="text" maxlength="160" placeholder="Ex.: ligar e marcar reunião"')}
      ${campo("Quando", "proxima_data", c.proxima_data, 'type="date"')}
      <div class="fila"><button type="button" class="btn" data-em="1">Amanhã</button><button type="button" class="btn" data-em="3">Em 3 dias</button><button type="button" class="btn" data-em="7">Em 7 dias</button><button class="btn pri">Salvar</button></div></form>
    ${c.situacao === "ativo" ? `<div class="folha"><h2>Onde o projeto está: mês ${m} de 12</h2><div class="fases">${["Mês 1 · Implantação", "Meses 2 a 6 · Gestão", "Meses 7 a 12 · Acompanhamento"].map((f, i) => `<div class="${fase === i ? "agora" : ""}">${f}</div>`).join("")}</div></div>
    <div class="folha"><h2>O que o cliente precisa entregar</h2>${ENTRADA.map(([k, n]) => `<label class="check"><input type="checkbox" data-entrada="${k}" ${c.entrada?.[k] ? "checked" : ""}>${n}</label>`).join("")}</div>` : ""}
  </div>
  <form class="folha" data-form="dados"><h2>Dados</h2>${campo("Empresa", "nome", c.nome, 'type="text" required maxlength="120"')}
    <div class="par">${campo("Pessoa de contato", "contato", c.contato)}${campo("WhatsApp", "whatsapp", c.whatsapp, 'type="tel" inputmode="tel" placeholder="DDD e número"')}${campo("Ramo", "ramo", c.ramo)}${campo("Cidade", "cidade", c.cidade)}
    <label>Situação<select name="situacao">${Object.entries(SIT).map(([k, v]) => opc(k, v[0], c.situacao)).join("")}</select></label>
    <label>Classificação<select name="nota">${opc("", "Sem nota", c.nota || "")}${["A", "B", "C"].map(n => opc(n, "Nota " + n, c.nota)).join("")}</select></label></div>
    ${campo("Reunião do mês", "reuniao", c.reuniao, 'type="date"')}
    <label>Anotações<textarea name="observacao" maxlength="2000">${esc(c.observacao)}</textarea></label><button class="btn pri">Salvar dados</button></form></div>`;
}
function abaContrato(c) {
  return `<form data-form="contrato"><div class="duas"><div class="folha"><h2>O que está contratado</h2><p class="peq">Marque o que este cliente tem.</p>${SERVICOS.map(([k, n]) => `<label class="check"><input type="checkbox" name="servicos" value="${k}" ${c.servicos?.includes(k) ? "checked" : ""}>${n}</label>`).join("")}</div>
  <div class="folha"><h2>Contratação</h2><label>Nível (só você vê)<select name="nivel" data-nivel>${opc("", "A definir", c.nivel || "")}${Object.entries(NIVEIS).map(([k, v]) => opc(k, v[0], c.nivel)).join("")}</select></label>
    ${campo("Mensalidade (R$)", "mensal", c.mensal_centavos != null ? (c.mensal_centavos / 100).toFixed(2).replace(".", ",") : "", 'type="text" inputmode="decimal" placeholder="0,00"')}
    ${campo("Início do contrato", "inicio", c.inicio, 'type="date"')}
    <p class="peq">O contrato é de 12 meses. O cliente vê só "Nexo 360", nunca o nome do nível.</p><button class="btn pri">Salvar contrato</button></div></div></form>
  <button class="btn perigo" data-excluir="${esc(c.id)}">Excluir cliente</button>`;
}
function vCliente(id) {
  const c = achar(id);
  if (!c) return `<h1>Cliente não encontrado</h1><p><a href="#/clientes">Voltar para Clientes</a></p>`;
  return `<a href="#/clientes">← Clientes</a><div class="topo ficha"><div class="quem-e">${marcaDe(c)}<div><h1>${esc(c.nome)}</h1><p class="sub">${esc([c.ramo, c.cidade].filter(Boolean).join(" · "))} ${selo(SIT[c.situacao][0], SIT[c.situacao][1])}</p></div></div>
  <div class="fila">${c.whatsapp ? `<a class="btn pri" href="${esc(zapLink(c))}" target="_blank" rel="noopener">Abrir WhatsApp</a>` : ""}${botaoLigar(c, "btn")}<button class="btn perigo" data-excluir="${esc(c.id)}">Excluir</button></div></div>
  <div class="abas" role="tablist">${[["resumo", "Resumo"], ["implantacao", "Implantação"], ["raiox", "Raio-x"], ["marketing", "Marketing"], ["financeiro", "Financeiro"], ["historico", "Histórico"]].map(([k, n]) => `<button role="tab" aria-selected="${ABA === k || (k === "implantacao" && (ehPasso(ABA)))}" data-aba="${k}">${n}</button>`).join("")}</div>
  ${ABA === "implantacao" || ehPasso(ABA) ? abaImplantacao(c) : ABA === "historico" ? abaHistorico(c) : ABA === "financeiro" ? abaFinanceiro(c) : ABA === "marketing" ? abaMarketing(c) : ABA === "raiox" ? abaRaiox(c) : abaResumo(c)}`;
}

/* ---------------------------------------------------------------- Marketing */
// O link em que o cliente aprova sozinho. Vazio enquanto o banco dele não estiver ligado.
const linkDe = c => D.links?.[c.id] ? new URL("aprovar.html", location.href).href + "#" + D.links[c.id] : "";
const oi = c => `Oi${c.contato ? ", " + c.contato.split(" ")[0] : ""}!`;
const zapDe = (c, texto) => `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(texto)}`;
function textoAprovacao(p, c) {
  const oque = `o ${TIPOS[p.tipo].toLowerCase()}${p.data ? " do dia " + dataBR(p.data) : ""}`, link = linkDe(c);
  if (link) return `${oi(c)} Segue ${oque} para você aprovar: ${p.titulo}\n\nAbra o link, veja como ficou e toque em Aprovar ou Pedir ajuste:\n${link}`;
  return `${oi(c)} Segue ${oque} para você aprovar:\n\n${p.titulo}${p.legenda ? "\n\n" + p.legenda : ""}${p.link ? "\n\n" + p.link : ""}\n\nPosso publicar?`;
}
function caixaLink(c) {
  const link = linkDe(c);
  if (!link) return "";
  const n = D.posts.filter(p => p.cliente_id === c.id && p.status === "aprovar").length;
  const texto = `${oi(c)} Aqui você vê os posts e aprova pelo celular:\n${link}`;
  return `<div class="folha link-cliente"><div><h2>Link de aprovação: ${esc(c.nome)}</h2><p class="peq">O cliente abre sem senha, vê a arte e responde. ${n ? plural(n, "post esperando", "posts esperando") + "." : "Nenhum post esperando agora."}</p></div>
    <div class="fila"><button class="btn pri" data-copiar-link="${esc(c.id)}">Copiar link</button>${c.whatsapp ? `<a class="btn" target="_blank" rel="noopener" href="${esc(zapDe(c, texto))}">Mandar no WhatsApp</a>` : ""}<a class="leve" target="_blank" rel="noopener" href="${esc(link)}">Ver como o cliente vê</a><button class="leve" data-trocar-link="${esc(c.id)}">Trocar link</button></div></div>`;
}
function cardPost(p) {
  const c = achar(p.cliente_id);
  if (!c) return "";
  const id = esc(p.id), tem = Boolean(p.miniatura), atrasado = p.data && p.data < hoje() && p.status !== "publicado";
  const figura = tem ? `<button class="arte-post" data-ver-arte="${id}" aria-label="Ver grande a arte de ${esc(p.titulo)}"><img src="${esc(p.miniatura)}" alt=""></button>`
    : `<a class="arte-post sem" href="#/arte/${id}" style="--cor:${esc(corDe(c))}"><span>Sem arte</span></a>`;
  const zap = (rotulo, classe) => c.whatsapp ? `<a class="${classe}" target="_blank" rel="noopener" data-enviado="${id}" href="${esc(zapDe(c, textoAprovacao(p, c)))}">${rotulo}</a>`
    : `<button class="${classe}" data-copiar-post="${id}">Copiar mensagem para o cliente</button>`;
  const editor = classe => `<a class="${classe}" href="#/arte/${id}">${tem ? "Mudar a arte" : "Criar arte"}</a>`;
  const pronta = `<label class="leve arquivo">${tem ? "Trocar por arte pronta" : "Enviar arte pronta"}<input type="file" accept="image/*" data-pronta="${id}"></label>`;
  const imagem = tem ? `<button class="leve" data-copiar-arte="${id}">Copiar imagem</button><button class="leve" data-baixar-arte="${id}">Baixar</button>` : "";
  const situacao = (para, rotulo, classe) => `<button class="${classe}" data-situacao="${para}" data-p="${id}">${rotulo}</button>`;
  const [fortes, leves] = {
    ideia: tem ? [zap("Mandar para aprovar", "btn pri"), imagem + editor("leve")] : [editor("btn pri"), pronta + zap(linkDe(c) ? "Mandar sem arte" : "Mandar só o texto", "leve")],
    aprovar: [situacao("aprovado", "Aprovar", "btn pri") + `<button class="btn" data-ajuste="${id}">Pedir ajuste</button>`, zap("Mandar de novo", "leve") + (linkDe(c) ? `<button class="leve" data-copiar-link="${esc(c.id)}">Copiar link</button>` : "") + imagem + editor("leve")],
    ajustar: [editor("btn pri") + zap("Mandar de novo", "btn"), pronta + situacao("aprovado", "Aprovar assim", "leve")],
    aprovado: [situacao("publicado", "Já publiquei", "btn pri") + (p.legenda ? `<button class="btn" data-copiar-legenda-post="${id}">Copiar legenda</button>` : ""), imagem || editor("leve")],
    publicado: ["", imagem],
  }[p.status];
  return `<article class="post" data-post="${id}">${figura}<div class="corpo">
    <p class="de">${marcaDe(c)}<span>${esc(c.nome)}</span></p>
    <h3>${esc(p.titulo)}</h3>
    <p class="meta">${selo(POST_ST[p.status][0], POST_ST[p.status][1])}<span class="${atrasado ? "ruim" : ""}">${TIPOS[p.tipo]} · ${p.data ? (atrasado ? "atrasado, era " : "") + dataBR(p.data) : "sem data"}</span></p>
    ${p.status === "ajustar" && p.observacao ? `<p class="recado">Pediu: ${esc(p.observacao)}</p>` : ""}
    ${p.status === "aprovado" && /^Cliente aprovou/.test(p.observacao || "") ? `<p class="recado bom">${esc(p.observacao)}</p>` : ""}
    ${p.legenda ? `<p class="legenda">${esc(p.legenda)}</p>` : ""}
    ${fortes ? `<div class="fila">${fortes}</div>` : ""}
    <div class="fila leves">${leves}${/^https?:\/\//i.test(p.link || "") ? `<a class="leve" target="_blank" rel="noopener" href="${esc(p.link)}">Abrir link</a>` : ""}<button class="leve" data-editar-post="${id}">Editar</button></div></div></article>`;
}
const ordenar = (l, aba) => aba === "publicados" ? [...l].sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 30) : l;
const paraRever = () => (D.casa || []).filter(x => x.status === "revisar" || x.status === "erro");
function abasDoMarketing(atual) {
  const meus = D.posts.filter(noMarketing);
  const aba = (k, nome, n, href) => `<a href="${href}" ${atual === k ? 'aria-current="page"' : ""}>${nome}${n ? ` <span class="conta">${n}</span>` : ""}</a>`;
  const app = atual?.startsWith("app-") ? atual.slice(4) : "";
  const mais = `<label class="mais${app ? " atual" : ""}"><span class="sr">Mais telas do Marketing</span><select data-mkt-mais>
    <option value="">${app ? esc(MKT_APP[app]) : "Mais"}</option>${Object.entries(MKT_APP).filter(([k]) => k !== app).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select></label>`;
  return `<nav class="abas" aria-label="Partes do Marketing">${Object.entries(ABAS_MKT).map(([k, [nome, st]]) => aba(k, nome, k === "publicados" ? 0 : meus.filter(p => st.includes(p.status)).length, rumoMkt(k))).join("")}${aba("robo", "Peças do robô", paraRever().length, "#/marketing/robo")}${mais}</nav>`;
}
function vMarketing(aba) {
  const cabeca = `<div class="topo"><div><h1>Marketing</h1><p class="sub">${soEsta() || "Os posts de todas as empresas. Nada é publicado sozinho."}</p></div>${D.clientes.length && !D.semPosts ? `<button class="btn pri" data-novo-post="">Novo post</button>` : ""}</div>${abasDoMarketing(aba)}`;
  if (D.semPosts) return `${cabeca}<div class="vazio-tela"><p><b>Falta ligar o banco do Marketing.</b></p><p class="peq">Os posts dos clientes aparecem aqui depois disso.</p></div>`;
  if (!D.clientes.length) return `${cabeca}<div class="vazio-tela"><p><b>Cadastre a primeira empresa para planejar os posts dela.</b></p><button class="btn pri" data-novo>Cadastrar empresa</button></div>`;
  const meus = D.posts.filter(noMarketing);
  const lista = ordenar(meus.filter(p => ABAS_MKT[aba][1].includes(p.status)), aba);
  const doCliente = EMPRESA && aba === "aprovar" ? caixaLink(achar(EMPRESA)) : "";
  if (lista.length) return `${cabeca}${doCliente}<div class="posts">${lista.map(cardPost).join("")}</div>`;
  const aFazer = meus.filter(p => p.status === "ideia").length;
  const vazio = { aprovar: "Nada esperando aprovação.", fazer: "Nenhum post a fazer.", aprovados: "Nenhum post aprovado esperando para sair.", publicados: "Ainda nada publicado." }[aba];
  return `${cabeca}${doCliente}<div class="vazio-tela"><p><b>${vazio}</b></p>${aba === "aprovar" && aFazer ? `<a class="btn pri" href="#/marketing/fazer">Ver ${plural(aFazer, "post a fazer", "posts a fazer")}</a>` : `<button class="btn pri" data-novo-post="">Novo post</button>`}</div>`;
}
function abaMarketing(c) {
  if (D.semPosts) return `<div class="vazio-tela"><p><b>Falta ligar o banco do Marketing.</b></p></div>`;
  const lista = D.posts.filter(p => p.cliente_id === c.id), feitos = lista.filter(p => p.status === "publicado").length;
  const grupos = Object.entries(ABAS_MKT).map(([aba, [nome, st]]) => {
    const l = ordenar(lista.filter(p => st.includes(p.status)), aba);
    if (!l.length) return "";
    const posts = `<div class="posts">${l.map(cardPost).join("")}</div>`;
    return aba === "publicados" ? `<details class="resto"><summary>Publicados (${l.length})</summary>${posts}</details>` : `<h2>${nome}</h2>${posts}`;
  }).join("");
  return `<div class="topo meta90"><div><h2>${plural(feitos, "post publicado", "posts publicados")}</h2><p class="peq">Meta dos primeiros 90 dias: 36.${c.servicos?.includes("instagram") ? "" : " O Instagram não está no contrato deste cliente."}</p></div><button class="btn pri" data-novo-post="${esc(c.id)}">Novo post</button></div>
    <progress max="36" value="${Math.min(36, feitos)}" aria-label="Posts publicados da meta de 36"></progress>${caixaLink(c)}${grupos || `<div class="vazio-tela"><p><b>Nenhum post ainda.</b></p></div>`}`;
}
function janelaPost(p, clienteId, dia) {
  const x = p || { cliente_id: clienteId || EMPRESA || "", tipo: "post", status: "ideia", data: dia || "" };
  janela(`<h2>${p ? "Editar post" : "Novo post"}</h2><form data-form="post" data-id="${esc(p?.id || "")}">
    ${p ? "" : `<label>Empresa<select name="cliente_id" required>${opc("", "Escolha", x.cliente_id)}${D.clientes.map(c => opc(c.id, c.nome, x.cliente_id)).join("")}</select></label>`}
    ${campo("Título ou tema", "titulo", x.titulo, 'type="text" required maxlength="160"')}
    <div class="par"><label>Formato<select name="tipo">${Object.entries(TIPOS).map(([k, n]) => opc(k, n, x.tipo)).join("")}</select></label>${campo("Dia de publicar", "data", x.data, 'type="date"')}</div>
    <label>Legenda<textarea name="legenda" maxlength="2200">${esc(x.legenda)}</textarea></label>
    <label>Foto ou vídeo do computador<input type="file" name="arquivo" accept="image/*,video/mp4,video/quicktime"></label>
    <p class="peq">A foto vira a arte do post. Vídeo: MP4 ou MOV, até 50 MB.</p>
    ${campo("Ou cole o link do vídeo (opcional)", "link", x.link, 'type="url" placeholder="https://" maxlength="600"')}
    <label>Situação<select name="status">${Object.entries(POST_ST).map(([k, v]) => opc(k, v[0], x.status)).join("")}</select></label>
    <div class="fila"><button class="btn pri">Salvar post</button><button class="btn" name="depois" value="arte">Salvar e criar arte</button><button type="button" class="btn" data-fechar>Cancelar</button>${p ? `<button type="button" class="btn perigo" data-excluir-post="${esc(p.id)}">Excluir</button>` : ""}</div></form>`);
}
function janelaAjuste(p) {
  janela(`<h2>Pedir ajuste</h2><p class="peq">${esc(p.titulo)}</p><form data-form="ajuste" data-id="${esc(p.id)}">
    <label>O que precisa mudar?<textarea name="observacao" maxlength="600" required>${esc(p.observacao)}</textarea></label>
    <div class="fila"><button class="btn pri">Salvar ajuste</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}
async function salvarPost(id, dados, ok, botao) {
  if (botao) botao.disabled = true;
  try {
    const p = await rpc("nexo360_salvar_post", { p_id: id, p_dados: dados });
    const i = D.posts.findIndex(x => x.id === p.id);
    if (i < 0) D.posts.push(p); else D.posts[i] = p;
    D.posts.sort((a, b) => String(a.data || "9999").localeCompare(String(b.data || "9999")));
    if (ok) avisar(ok);
    return p;
  } catch (e) { avisar(msgErro(e), true); if (botao) botao.disabled = false; return null; }
}

/* ---------------------------------------------------------------- imagens guardadas */
const ARTES = {};   // arte inteira já buscada, por post
async function arteInteira(id) {
  if (!ARTES[id]) ARTES[id] = (await rpc("nexo360_arte", { p_id: id })).arte;
  return ARTES[id];
}
// Guarda a imagem (do criador de arte ou de um arquivo pronto) no post.
async function guardarArte(id, fonte, botao) {
  const imagens = imagensDaArte(fonte);
  const p = await salvarPost(id, imagens, null, botao);
  if (!p) return null;
  if (!p.miniatura) { avisar("A imagem não foi guardada: falta ligar o banco das artes.", true); if (botao) botao.disabled = false; return null; }
  ARTES[id] = imagens.arte;
  avisar("Arte guardada no post.");
  return p;
}
function baixar(href, nome) { const l = document.createElement("a"); l.href = href; l.download = nome; document.body.append(l); l.click(); l.remove(); }
const emPng = dataUrl => new Promise((ok, falhou) => {
  const i = new Image();
  i.onload = () => { const t = document.createElement("canvas"); t.width = i.width; t.height = i.height; t.getContext("2d").drawImage(i, 0, 0); t.toBlob(ok, "image/png"); };
  i.onerror = falhou; i.src = dataUrl;
});

/* ---------------------------------------------------------------- arquivo enviado no post */
// O vídeo fica no armazenamento privado; o post leva um link curto, que a função nexo360-arquivo abre.
const PASTA_ARQUIVOS = "00000000-0000-4000-a000-000000000002/00000000-0000-4000-a000-000000000201";
const VIDEOS = { "video/mp4": "mp4", "video/quicktime": "mov" };
// Um quadro do vídeo vira a capa do post. Se o navegador não abrir o vídeo, fica sem capa.
const capaDoVideo = arquivo => new Promise(ok => {
  const v = document.createElement("video"), url = URL.createObjectURL(arquivo);
  const fim = r => { clearTimeout(prazo); URL.revokeObjectURL(url); ok(r); };
  const prazo = setTimeout(() => fim(null), 6000);
  v.muted = true; v.preload = "auto"; v.onerror = () => fim(null);
  v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 1) / 2); };
  v.onseeked = () => { const t = document.createElement("canvas"); t.width = v.videoWidth; t.height = v.videoHeight; if (!t.width) return fim(null); t.getContext("2d").drawImage(v, 0, 0); fim(t); };
  v.src = url;
});
// Devolve o que o arquivo acrescenta ao post, ou null (com o aviso já dado).
async function prepararArquivo(arquivo) {
  const recusa = texto => { avisar(texto, true); return null; };
  if (arquivo.type.startsWith("image/")) {
    try { return imagensDaArte(await createImageBitmap(arquivo)); }
    catch { return recusa("Não consegui abrir essa imagem. Use JPG ou PNG."); }
  }
  const fim = VIDEOS[arquivo.type];
  if (!fim) return recusa("Esse tipo não entra. Envie uma foto ou um vídeo MP4 ou MOV.");
  if (arquivo.size > 50 * 1024 * 1024) return recusa("O vídeo passa de 50 MB. Envie um menor ou cole o link dele.");
  avisar("Enviando o vídeo. Não feche a tela.");
  const nome = `${crypto.randomUUID()}.${fim}`;
  const { error } = await sb.storage.from("nexo-anexos").upload(`${PASTA_ARQUIVOS}/${nome}`, arquivo, { contentType: arquivo.type });
  if (error) return recusa("O vídeo não subiu. Confira a internet e tente de novo.");
  const capa = await capaDoVideo(arquivo);
  return { link: `${URL_BANCO}/functions/v1/nexo360-arquivo?a=${nome}`, ...(capa ? imagensDaArte(capa) : {}) };
}

/* ---------------------------------------------------------------- casca e navegação */
const rota = () => { const [t, id] = location.hash.replace(/^#\//, "").split("/"); return { t: ["clientes", "cliente", "implantacao", "marketing", "prospect", "arte", "orcamento", "entrar-financeiro", "financeiro", "contrato"].includes(t) ? t : "hoje", id }; };
// Prospect e Marketing por dentro da Central: cada um abre uma vez e depois só aparece ou some.
function mostrarQuadro(qual, pedido = "") {
  const caixa = $("#quadros"), velho = qual && $(`iframe[data-quadro="${qual}"]`, caixa);
  if (qual && QUADROS[qual] && !velho) {
    const f = document.createElement("iframe");
    f.dataset.quadro = qual; f.title = QUADROS[qual][1]; f.allow = "clipboard-write; web-share"; f.src = QUADROS[qual][0] + pedido;
    f.onload = () => { f.dataset.pronto = "1"; };
    caixa.append(f);
  } else if (velho && pedido) {
    // já aberto: só troca o endereço de dentro; ainda carregando: recomeça já no contato pedido
    if (velho.dataset.pronto) { try { if (velho.contentWindow.location.hash !== pedido) velho.contentWindow.location.hash = pedido; } catch { velho.src = QUADROS[qual][0] + pedido; } }
    else velho.src = QUADROS[qual][0] + pedido;
  }
  caixa.hidden = !qual; caixa.className = qual || "";
  for (const f of caixa.children) f.hidden = f.dataset.quadro !== qual;
}
// Prospect e Marketing já ficam carregando escondidos logo depois que a Central abre (15/12/2026):
// quando ele clica, a tela aparece na hora, em vez de carregar o sistema inteiro do zero.
function preCarregarQuadros() {
  const caixa = $("#quadros");
  for (const qual of ["prospect", "marketing"]) {
    if ($(`iframe[data-quadro="${qual}"]`, caixa)) continue;
    const f = document.createElement("iframe");
    f.dataset.quadro = qual; f.title = QUADROS[qual][1]; f.allow = "clipboard-write; web-share"; f.src = QUADROS[qual][0]; f.hidden = true;
    f.onload = () => { f.dataset.pronto = "1"; };
    caixa.append(f);
  }
}
window.addEventListener("message", e => {
  if (e.origin !== location.origin || e.data?.nexo !== "marketing" || !(e.data.aba === "aprovar" || MKT_APP[e.data.aba])) return;
  const r = rota(), novo = rumoApp(e.data.aba);
  if (r.t === "marketing" && abaDoApp(r.id) && location.hash !== novo) { history.replaceState(null, "", novo); desenhar(); }
});
function fecharQuadros() { const caixa = $("#quadros"); caixa.innerHTML = ""; caixa.hidden = true; }
function menu(r) {
  const item = (k, nome, atual, num) => `<a href="#/${k}" ${atual ? 'aria-current="page"' : ""}><span>${nome}</span>${num ? `<span class="conta">${num}</span>` : ""}</a>`;
  const esperando = D.posts.filter(p => ["aprovar", "ajustar"].includes(p.status) && noMarketing(p)).length;
  return `${item("hoje", "Hoje", r.t === "hoje", afazeres().length)}${item("marketing", "Marketing", r.t === "marketing" || r.t === "arte", esperando)}${item("clientes", "Clientes", r.t === "clientes" || r.t === "cliente" || r.t === "contrato")}${item("implantacao", "Implantação", r.t === "implantacao", (D.implantacoes || []).filter(i => !IMP_FIM.includes(i.status) && achar(i.cliente_id)).length)}${item("prospect", "Prospect", r.t === "prospect")}${FIN_DENTRO ? item("financeiro", "Financeiro", r.t === "financeiro", FIN?.geral?.atrasadas) : `<a class="fora" href="${FINANCEIRO}" target="_blank" rel="noopener"><span>Financeiro<span aria-hidden="true"> ↗</span></span>${FIN?.geral?.atrasadas ? `<span class="conta" title="Faturas em atraso">${FIN.geral.atrasadas}</span>` : ""}</a>`}`;
}
// No celular estreito o menu de baixo rola de lado: o item da tela atual fica à vista.
function menuAVista() {
  const atual = $("aside nav [aria-current=page]"), nav = atual?.parentElement;
  if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = atual.offsetLeft - nav.offsetLeft - 40;
}
function desenhar() {
  const r = rota();
  const appAba = r.t === "marketing" ? abaDoApp(r.id) : null;   // telas do robô, abertas dentro da Central
  const aba = r.t !== "marketing" ? "" : appAba ? "app" : ABAS_MKT[r.id] ? r.id : "aprovar";
  const noFin = r.t === "financeiro" && FIN_DENTRO;
  const quadro = r.t === "prospect" ? "prospect" : noFin ? "financeiro" : appAba ? "marketing" : null;
  const tela = r.t === "prospect" || noFin ? "" : quadro === "marketing" ? abasDoMarketing(appAba === "aprovar" ? "robo" : "app-" + appAba) : r.t === "arte" ? vArte(r.id) : r.t === "orcamento" ? `<p class="carregando">Preparando o orçamento…</p>` : r.t === "entrar-financeiro" ? `<p class="carregando">Abrindo o financeiro…</p>` : r.t === "cliente" ? vCliente(r.id) : r.t === "contrato" ? vContratoDoc(r.id) : r.t === "clientes" ? vClientes() : r.t === "implantacao" ? vImplantacao() : r.t === "marketing" ? vMarketing(aba) : vHoje();
  const seletor = quadro ? "" : `<label class="quem"><span>Empresa</span><select id="empresa">${opc("", "Todas as empresas", EMPRESA)}${[...D.clientes].sort((a, b) => a.nome.localeCompare(b.nome)).map(c => opc(c.id, c.nome, EMPRESA)).join("")}<option value="__nova">+ Cadastrar empresa</option></select></label>`;
  $("#app").innerHTML = `<div class="casca${quadro ? " embutido" : ""}"><aside><div class="cabeca"><a class="marca" href="#/hoje"><img src="nexo-r.webp" alt="NEXO" width="46" height="35"><span>Nexo 360</span></a>${seletor}</div>
    <nav aria-label="Menu principal">${menu(r)}</nav>
    <div class="fim"><button class="sair" data-sair>Sair</button></div></aside>
    <main>${tela}</main></div>`;
  if (noFin) quadroFinanceiro(r.id ? decodeURIComponent(r.id) : null);
  const ficha = r.t === "prospect" && /^[0-9a-f-]{36}$/i.test(r.id || "") ? r.id : "";
  mostrarQuadro(quadro, ficha ? "#/crm?ficha=" + encodeURIComponent(ficha) : appAba ? "#aba=" + appAba : "");
  if (ficha) history.replaceState(null, "", "#/prospect");   // a ficha abre uma vez só, não a cada redesenho
  const marcada = $(".abas [aria-current=page], .abas [aria-selected=true]");   // no celular as abas rolam de lado: a atual fica à vista
  if (marcada) marcada.parentElement.scrollLeft = marcada.offsetLeft - marcada.parentElement.offsetLeft - 40;
  menuAVista();
  if (r.t === "arte") montarArte(r.id);
  if (r.t === "orcamento") orcamentoDoProspect(r.id);
  if (r.t === "entrar-financeiro") entrarNoFinanceiro();
  if (r.t === "cliente" && ABA === "raiox") montarRaiox(r.id);
  if (r.t === "cliente" && IMP_ABAS.includes(ABA)) montarImplantacao(r.id);
  if (r.t === "implantacao" && !D.implantacoes && !D.semImplantacao) impRecarregarLista().then(() => { if (rota().t === "implantacao") desenhar(); });
}
async function salvar(id, dados, ok, botao) {
  if (botao) botao.disabled = true;
  try {
    const c = await rpc("nexo360_salvar_cliente", { p_id: id, p_dados: dados });
    const i = D.clientes.findIndex(x => x.id === c.id);
    if (i < 0) D.clientes.unshift(c); else D.clientes[i] = c;
    if (D.links && !D.links[c.id]) D.links = await rpc("nexo360_links", {}).catch(() => D.links);
    if (ok) avisar(ok);
    return c;
  } catch (e) { avisar(msgErro(e), true); if (botao) botao.disabled = false; return null; }
}
function janela(html) { const j = $("#janela"); j.innerHTML = html; j.showModal(); return j; }
function novoCliente(entrarNela) {
  janela(`<h2>Cadastrar empresa</h2><form data-form="novo" data-entrar="${entrarNela ? "1" : ""}">${campo("Empresa", "nome", "", 'type="text" required maxlength="120"')}
    <div class="par">${campo("Pessoa de contato", "contato", "")}${campo("WhatsApp", "whatsapp", "", 'type="tel" inputmode="tel" placeholder="DDD e número"')}${campo("Ramo", "ramo", "")}${campo("Cidade", "cidade", "")}
    <label>Situação<select name="situacao">${FUNIL.map(k => opc(k, SIT[k][0], "conversa")).join("")}</select></label>
    <label>Classificação<select name="nota">${opc("", "Sem nota", "")}${["A", "B", "C"].map(n => opc(n, "Nota " + n, "")).join("")}</select></label></div>
    <div class="fila"><button class="btn pri">Cadastrar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
}
// Apaga o contato do Prospect (o mesmo X de lá) e fecha a tela dele, para reabrir já sem o contato.
async function apagarDoProspect(lead) {
  try { await rpc("nexo_prospect_excluir_empresa", { p_empresa: lead }); }
  catch (e) { if (!String(e?.message).includes("contato_nao_encontrado")) throw e; }   // já tinha sido apagado lá
  fecharQuadros();
}
// Começar um raio-x do zero: o nome e a cidade bastam; a empresa entra no funil.
function novoRaiox() {
  const j = janela(`<h2>Fazer um raio-x</h2><p class="peq">Escreva o nome. Se o Prospect já achou a empresa, toque nela. Se não, escreva a cidade que o robô pesquisa.</p><form data-form="novo-raiox">${campo("Nome da empresa", "nome", "", 'type="text" required maxlength="120" autocomplete="off"')}
    <div class="sugestoes" data-sugestoes aria-live="polite"></div>
    ${campo("Cidade", "cidade", "", 'type="text" required maxlength="80"')}
    <div class="par">${campo("Pessoa de contato", "contato", "")}${campo("WhatsApp", "whatsapp", "", 'type="tel" inputmode="tel" placeholder="DDD e número"')}${campo("Instagram", "instagram", "", 'type="text" maxlength="80" placeholder="@nomedaempresa"')}${campo("Site", "site", "", 'type="text" maxlength="200"')}</div>
    <div class="fila"><button class="btn pri">Começar</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`);
  const nome = j.querySelector('[name="nome"]'), lista = j.querySelector("[data-sugestoes]");
  contatosDoProspect(true).catch(() => {});   // já vai buscando enquanto ele digita
  nome.addEventListener("input", async () => {
    const q = rxSimples(nome.value);
    const todos = q.length < 3 ? [] : await contatosDoProspect().catch(() => []);
    if (rxSimples(nome.value) !== q) return;   // já digitou outra coisa
    const achados = todos.filter(e => rxSimples(e.nome).includes(q)).slice(0, 5);
    lista.innerHTML = achados.length ? `<p class="peq">Já está no Prospect. Toque para fazer o raio-x:</p>${achados.map(e => `<button type="button" class="sugestao" data-do-prospect="${esc(e.id)}"><b>${esc(e.nome)}</b><span>${esc([e.cidade, e.segmento].filter(Boolean).join(" · "))}</span></button>`).join("")}` : "";
  });
}
// Raio-x de quem o Prospect já achou: leva os dados junto e não cadastra duas vezes.
const doProspect = id => D.clientes.find(c => c.lead_id === id || c.entrada?.raiox?.prospect?.id === id);
async function clienteDoProspect(id, situacao, ok, botao, denovo) {
  const tem = doProspect(id);
  if (tem) return tem;
  const e = (await contatosDoProspect(denovo)).find(x => x.id === id);
  if (!e) return null;
  const zap = String(e.whatsapp || "").replace(/\D/g, "");
  return salvar(null, { nome: e.nome, cidade: e.cidade || "", ramo: e.segmento || "", whatsapp: zap.length >= 10 && zap.length <= 15 ? zap : "", situacao,
    entrada: { raiox: { marcas: {}, prospect: { id: e.id, texto: e.presenca_digital || "" } } } }, ok, botao);
}
async function raioxDoProspect(id, botao) {
  const c = await clienteDoProspect(id, "raiox", "Empresa no funil.", botao);
  if (c) { $("#janela").close(); ABA = "raiox"; if (EMPRESA) escolherEmpresa(c.id); irPara("#/cliente/" + c.id); }
}
const paraCentavos = t => { const s = String(t).trim(); if (!s) return ""; const n = Number(s.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null; };
const irPara = hash => { if (location.hash === hash) desenhar(); else location.hash = hash; };

document.addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = ev.target, tipo = f.dataset.form, botao = ev.submitter || f.querySelector("button:not([type=button])"), v = Object.fromEntries(new FormData(f));
  if (f.id === "fLogin") {
    botao.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: v.email, password: v.senha });
    if (error) { botao.disabled = false; $(".erro", f).textContent = "E-mail ou senha não conferem."; return; }
    return carregar();
  }
  if (tipo === "novo") {
    const c = await salvar(null, v, "Empresa cadastrada.", botao);
    if (c) { $("#janela").close(); ABA = "resumo"; if (f.dataset.entrar) escolherEmpresa(c.id); irPara("#/cliente/" + c.id); }
    return;
  }
  if (tipo === "novo-raiox") {
    const { instagram, site, ...dados } = v;
    const c = await salvar(null, { ...dados, situacao: "raiox", entrada: { raiox: { instagram, site, marcas: {} } } }, "Empresa no funil.", botao);
    if (c) { $("#janela").close(); ABA = "raiox"; if (EMPRESA) escolherEmpresa(c.id); irPara("#/cliente/" + c.id); }
    return;
  }
  if (tipo === "post") {
    const { arquivo, ...dados } = v;
    let doArquivo = {};
    if (arquivo?.size) {
      botao.disabled = true;
      doArquivo = await prepararArquivo(arquivo);
      if (!doArquivo) { botao.disabled = false; return; }
    }
    const p = await salvarPost(f.dataset.id || null, { ...dados, ...doArquivo }, "Post salvo.", botao);
    if (!p) return;
    if (doArquivo.arte) ARTES[p.id] = doArquivo.arte;
    $("#janela").close();
    if (ev.submitter?.value === "arte") return irPara("#/arte/" + p.id);
    if (rota().t === "marketing") return irPara(rumoMkt(abaDe(p.status)));
    return desenhar();
  }
  if (tipo === "ajuste") {
    if (await salvarPost(f.dataset.id, { status: "ajustar", observacao: v.observacao }, "Ajuste anotado.", botao)) { $("#janela").close(); desenhar(); }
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
  if (q("[data-novo-raiox]")) return novoRaiox();
  if ((el = q("[data-do-prospect]"))) return raioxDoProspect(el.dataset.doProspect, el);
  if ((el = q("[data-abrir-raiox]"))) { ABA = "raiox"; return irPara("#/cliente/" + el.dataset.abrirRaiox); }
  if ((el = q("[data-rx-pergunta]"))) {
    try { await navigator.clipboard.writeText(textoPedirDados(achar(el.dataset.rxPergunta))); avisar("Pergunta copiada."); }
    catch { avisar("Não deu para copiar.", true); }
    return;
  }
  if (q("[data-fechar]")) return $("#janela").close();
  if (q("[data-todas]")) { escolherEmpresa(""); return desenhar(); }
  if ((el = q("[data-aba]"))) { ABA = el.dataset.aba; return desenhar(); }
  if ((el = q("[data-novo-post]"))) return janelaPost(null, el.dataset.novoPost, el.dataset.dia);
  if ((el = q("[data-editar-post]"))) return janelaPost(acharPost(el.dataset.editarPost));
  if ((el = q("[data-ajuste]"))) return janelaAjuste(acharPost(el.dataset.ajuste));
  if ((el = q("[data-situacao]"))) {
    const para = el.dataset.situacao;
    if (await salvarPost(el.dataset.p, { status: para }, para === "aprovado" ? "Aprovado. Foi para a aba Aprovados." : "Publicado. Foi para a aba Publicados.", el)) desenhar();
    return;
  }
  if ((el = q("[data-enviado]"))) {   // o link do WhatsApp abre sozinho; aqui só movemos o post para "Esperando aprovação"
    const p = acharPost(el.dataset.enviado);
    if (p && ["ideia", "ajustar"].includes(p.status) && await salvarPost(p.id, { status: "aprovar" }, "Agora está em Para aprovar.")) desenhar();
    return;
  }
  if ((el = q("[data-copiar-post]"))) {
    const p = acharPost(el.dataset.copiarPost);
    try { await navigator.clipboard.writeText(textoAprovacao(p, achar(p.cliente_id))); avisar("Mensagem copiada. Cole na conversa com o cliente."); }
    catch { return avisar("Não deu para copiar. Abra o post e copie a legenda.", true); }
    // Com o link, o cliente só enxerga o post depois que ele está em "Para aprovar".
    if (D.links && ["ideia", "ajustar"].includes(p.status) && await salvarPost(p.id, { status: "aprovar" })) desenhar();
    return;
  }
  if ((el = q("[data-copiar-link]"))) {
    try { await navigator.clipboard.writeText(linkDe(achar(el.dataset.copiarLink))); avisar("Link copiado. Cole na conversa com o cliente."); }
    catch { avisar("Não deu para copiar. Use Mandar no WhatsApp.", true); }
    return;
  }
  if ((el = q("[data-trocar-link]"))) {   // dois cliques, porque o link antigo para de funcionar
    if (!el.dataset.certeza) { el.dataset.certeza = "1"; el.textContent = "Clique de novo: o link antigo para de funcionar"; return; }
    el.disabled = true;
    try { D.links[el.dataset.trocarLink] = (await rpc("nexo360_link_novo", { p_cliente: el.dataset.trocarLink })).token; avisar("Link novo criado. Mande de novo para o cliente."); desenhar(); }
    catch (e) { el.disabled = false; avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-copiar-legenda-post]"))) {
    try { await navigator.clipboard.writeText(acharPost(el.dataset.copiarLegendaPost).legenda); avisar("Legenda copiada."); }
    catch { avisar("Não deu para copiar. Abra o post e copie a legenda.", true); }
    return;
  }
  if ((el = q("[data-ver-arte]"))) {
    const p = acharPost(el.dataset.verArte);
    const j = janela(`<h2>${esc(p.titulo)}</h2><img class="grande" src="${esc(p.miniatura)}" alt="Arte do post"><div class="fila"><button class="btn" data-fechar>Fechar</button></div>`);
    try { const a = await arteInteira(p.id), i = $("img.grande", j); if (i) i.src = a; } catch (e) { avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-baixar-arte]"))) {
    const p = acharPost(el.dataset.baixarArte);
    try { baixar(await arteInteira(p.id), `${nomeDeArquivo(achar(p.cliente_id).nome)}-${p.data || nomeDeArquivo(p.titulo)}.jpg`); avisar("Imagem baixada."); }
    catch (e) { avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-copiar-arte]"))) {
    const id = el.dataset.copiarArte;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": arteInteira(id).then(emPng) })]); avisar("Imagem copiada. Cole na conversa com Ctrl+V."); }
    catch { avisar("Este navegador não copiou a imagem. Use Baixar.", true); }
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
    try { const r = await rpc("nexo360_importar_pedido", { p_lead: el.dataset.importar }); await carregar(); avisar("Pedido no funil."); ABA = "raiox"; location.hash = "#/cliente/" + r.id; }
    catch (e) { el.disabled = false; avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-feito]"))) {
    const id = el.dataset.feito;
    if (await salvar(id, { proxima_acao: "", proxima_data: "" }, "Feito. Agora anote o próximo passo.", el)) { ABA = "resumo"; location.hash = "#/cliente/" + id; }
    return;
  }
  if ((el = q("[data-desativar]"))) {   // guarda onde estava, para o Ativar devolver ao mesmo lugar
    const c = achar(el.dataset.desativar);
    if (await salvar(c.id, { situacao: "pausado", entrada: { ...c.entrada, antes: c.situacao } }, "Desativado. Fica guardado no fim da página Clientes.", el)) desenhar();
    return;
  }
  if ((el = q("[data-ativar]"))) {
    const c = achar(el.dataset.ativar), volta = FUNIL.includes(c.entrada?.antes) ? c.entrada.antes : "ativo";
    if (await salvar(c.id, { situacao: volta }, `Ativado: ${SIT[volta][0]}.`, el)) desenhar();
    return;
  }
  if ((el = q("[data-excluir]"))) {
    const c = achar(el.dataset.excluir);
    janela(`<h2>Excluir ${esc(c.nome)}?</h2><p>Sai da Central: Hoje, Clientes, Marketing, os posts e o link de aprovação. Não dá para desfazer.</p>${c.lead_id || estadoRx(c).prospect ? "<p>O contato no Prospect também é apagado.</p>" : ""}${typeof finDe === "function" && finDe(c.id)?.ligado ? "<p>No Financeiro, a empresa vai para as arquivadas e dá para restaurar lá. Se tiver cobrança em aberto, ela continua ativa no Financeiro.</p>" : ""}${parado(c) ? "" : "<p>Para parar só por um tempo, use Desativar.</p>"}<div class="fila"><button class="btn perigo" data-confirmar="${esc(c.id)}">Excluir</button><button class="btn" data-fechar>Cancelar</button></div>`);
    return;
  }
  if ((el = q("[data-descartar]"))) {
    const p = D.pedidos.find(x => x.lead_id === el.dataset.descartar);
    janela(`<h2>Excluir o pedido de ${esc(p.nome)}?</h2><p>Ele some da Central e do Prospect. Não dá para desfazer por aqui.</p><div class="fila"><button class="btn perigo" data-confirmar-pedido="${esc(p.lead_id)}">Excluir</button><button class="btn" data-fechar>Cancelar</button></div>`);
    return;
  }
  if ((el = q("[data-confirmar-pedido]"))) {
    el.disabled = true;
    try {
      await apagarDoProspect(el.dataset.confirmarPedido);
      D.pedidos = D.pedidos.filter(x => x.lead_id !== el.dataset.confirmarPedido);
      $("#janela").close(); avisar("Pedido excluído."); desenhar();
    }
    catch (e) { el.disabled = false; avisar(msgErro(e), true); }
    return;
  }
  if ((el = q("[data-confirmar]"))) {
    el.disabled = true;
    try {
      const c = achar(el.dataset.confirmar), rx = c && estadoRx(c), lead = c?.lead_id || rx?.prospect?.id;
      // ligado ao financeiro: a empresa de lá é arquivada (não apagada) ANTES, enquanto a Central ainda conhece o cliente
      let fin = "", finErro = false, arquivou = false;
      if (c && typeof finDe === "function" && (FIN === null || FIN?.erro)) { fin = " Confira no Financeiro se a empresa precisa ser arquivada."; finErro = true; }
      else if (c && typeof finDe === "function" && finDe(c.id)?.ligado)
        fin = await ponte("arquivar", { cliente: c.id }).then(() => { arquivou = true; return ""; },
          e => e.message === "cobranca_aberta" ? " No Financeiro, a empresa tem cobrança em aberto e continua ativa." : (finErro = true, " O Financeiro não respondeu: arquive a empresa lá."));
      try { await rpc("nexo360_excluir_cliente", { p_id: el.dataset.confirmar }); }
      catch (e) { if (arquivou) e.finArquivou = true; throw e; }
      // o robô ainda não pesquisou: tira da fila, para ela não aparecer depois no Prospect
      if (rx?.pedido?.status === "na_fila") await rpc("nexo_cancelar_link", { p_pedido: rx.pedido.id }).catch(() => {});
      const sobrou = lead ? await apagarDoProspect(lead).then(() => false, () => true) : false;
      D.clientes = D.clientes.filter(c => c.id !== el.dataset.confirmar);
      D.posts = D.posts.filter(p => p.cliente_id !== el.dataset.confirmar);
      if (EMPRESA === el.dataset.confirmar) escolherEmpresa("");
      $("#janela").close(); avisar((sobrou ? "Saiu da Central, mas o contato continua no Prospect. Apague lá pelo X." : "Excluído da Central.") + fin, sobrou || finErro);
      irPara(rota().t === "cliente" ? "#/clientes" : location.hash || "#/hoje");
    }
    catch (e) { el.disabled = false; avisar(msgErro(e) + (e?.finArquivou ? " A empresa já foi arquivada no Financeiro: restaure lá em Empresas, Arquivadas." : ""), true); }
  }
});
document.addEventListener("input", ev => { if (ev.target.id === "fq") { F.q = ev.target.value; $("#funil").innerHTML = colunas(); } });
document.addEventListener("change", async ev => {
  const t = ev.target;
  if (t.matches("[data-mkt-mais]")) { if (t.value) location.hash = rumoApp(t.value); }
  else if (t.id === "fniv") { F.nivel = t.value; $("#funil").innerHTML = colunas(); }
  else if (t.id === "fnota") { F.nota = t.value; $("#funil").innerHTML = colunas(); }
  else if (t.id === "empresa") {
    if (t.value === "__nova") { t.value = EMPRESA; return novoCliente(true); }
    escolherEmpresa(t.value);
    const r = rota();
    if (r.t === "clientes" || r.t === "cliente") irPara(t.value ? "#/cliente/" + t.value : "#/clientes");
    else if (r.t === "arte") irPara("#/marketing");
    else desenhar();
  }
  else if (t.dataset.pronta) {
    const arquivo = t.files?.[0];
    if (!arquivo) return;
    let img;
    try { img = await createImageBitmap(arquivo); }
    catch { t.value = ""; return avisar("Não consegui abrir essa imagem. Use JPG ou PNG.", true); }
    if (await guardarArte(t.dataset.pronta, img)) desenhar();
  }
  else if (t.dataset.mover) { await salvar(t.dataset.mover, { situacao: t.value }, "Situação atualizada."); desenhar(); }
  else if (t.dataset.entrada) { const c = achar(rota().id); await salvar(c.id, { entrada: { ...c.entrada, [t.dataset.entrada]: t.checked } }, "Anotado."); desenhar(); }
  else if (t.matches("[data-nivel]") && NIVEIS[t.value]) {
    const inclui = NIVEIS[t.value][1];
    t.form.querySelectorAll('[name="servicos"]').forEach(x => { x.checked = inclui.includes(x.value); });
  }
});
window.addEventListener("hashchange", () => { if (document.querySelector(".casca")) { desenhar(); scrollTo(0, 0); } });

(async () => { const { data } = await sb.auth.getSession(); if (data.session) carregar(); else telaLogin(); })();
