/* NEXO Prospect: o código principal do painel (saiu do index.html em 15/12/2026 para a página abrir mais rápido:
   todos os scripts com defer baixam juntos e rodam na mesma ordem). */
"use strict";
/* ============================================================ base */
// Supabase (sb), $, $$, esc, urlSegura, hrefSeguro e FUSO vêm de assets/base.js (comum ao System e ao Prospect).
const S = { agente: null, papel: null, email: "", campanhas: [], empresas: [], tarefas: [], indic: null, faltaCrm: false,
            crm: { vista: "kanban", q: "", camp: "", prio: "", pais: "", contato: false, ordem: "pontuacao", dir: -1 } };
let MOCK = null; // testes locais: window.__prospect.mock(dados)

const ICONS = {
  rodizio: "M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3",
  enviar: "M21 4 3 11l7 2.5L12.5 21 21 4zM10 13.5 21 4",
  master: "M12 3l8 3v6c0 4.6-3.4 8.2-8 9-4.6-.8-8-4.4-8-9V6zM9 12l2 2 4-4",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  crm: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z",
  task: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
  camp: "M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1zM16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14",
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5M12 17.5h.01",
  card: "M3 6h18v13H3zM3 10h18M7 15h4",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  plus: "M12 5v14M5 12h14", x: "M18 6 6 18M6 6l12 12", back: "M15 18l-6-6 6-6",
  wa: "M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3zM9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-1.9-1-1 .8a4 4 0 0 1-2.2-2.2l.8-1-1-1.9z",
  mail: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 7l9 6 9-6",
  ig: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17.5 6.5h.01",
  web: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1", link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01", alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  play: "M6 4l14 8-14 8z", pause: "M7 4h4v16H7zM13 4h4v16h-4z", edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z", cal: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4", check: "M5 13l4 4L19 7",
  table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14", target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"
};
const ic = (n, cls = "ic") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n] || ""}"/></svg>`;
// A ursinha, mascote do NEXO Prospect (o mesmo desenho que já existia no painel). Aparece no login, nos
// estados vazios e na ajuda; nunca no meio dos dados.
const URSA_SVG = `<img src="assets/equipe/faro-rosto.webp" alt="">`;   // a onça Faro (pesquisa e prospecção) no lugar do antigo urso
const ursa = (tam = 56, cls = "") => `<span class="ursa ${cls}" style="width:${tam}px;height:${Math.round(tam * 1.07)}px">${URSA_SVG}</span>`;
const fala = (texto, tam = 56) => `<div class="ursa-fala">${ursa(tam)}<div class="balao">${texto}</div></div>`;
const LOGO =`<svg viewBox="0 0 24 24" fill="none" stroke="#CFE0FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19V5l14 14V5"/></svg>`;

const ST = { novo: ["Novo", ""], qualificado: ["Qualificado", "pri"], abordar: ["Abordar", "info"], abordado: ["Abordado", "info"],
  respondeu: ["Respondeu", "warn"], quente: ["Lead quente", "bad"], proposta: ["Proposta", "warn"], cliente: ["Cliente", "ok"], perdido: ["Perdido", "bad"], nao_contatar: ["Não contatar", "bad"] };
const FUNIL = ["novo", "qualificado", "abordar", "abordado", "respondeu", "quente", "proposta", "cliente"];
const PRIO = { alta: ["Alta", "ok"], media: ["Média", "warn"], baixa: ["Baixa", ""] };
const FONTES = [["busca_web", "Busca na web"], ["instagram_publico", "Instagram público (sem login)"], ["site_da_empresa", "Site da empresa"], ["plataformas_de_projetos", "Plataformas de projetos"]];
const DIAS = [[1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"], [7, "Dom"]];
const TURNOS = [["manha", "Manhã · 06:10"], ["tarde", "Tarde · 12:10"], ["noite", "Noite · 18:10"]];
const CANAIS = [["whatsapp", "WhatsApp"], ["instagram", "Instagram (direct)"], ["email", "E-mail"], ["linkedin", "LinkedIn"], ["telefone", "Telefone"]];
const ERROS = { sem_login: "Sua sessão acabou. Entre de novo.", sem_permissao: "Seu papel não permite esta ação.",
  campanha_invalida: "Confira os campos da busca.", campanha_pausada: "Ative a busca antes de pedir a pesquisa.", campanha_nao_encontrada: "Essa busca não existe mais. Atualize a página.",
  registro_invalido: "Confira o registro.", contato_invalido: "Confira o contato.", tarefa_invalida: "Confira a tarefa.", empresa_nao_encontrada: "Essa empresa não existe mais.",
  "Invalid login": "E-mail ou senha errados.", "Failed to fetch": "Sem internet ou servidor fora do ar." };
function msgErro(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  for (const k in ERROS) if (m.includes(k)) return ERROS[k] + (m.includes(":") && /invalida|invalido/.test(k) ? " " + m.split(":").slice(1).join(":").trim() : "");
  if (/function .* does not exist|Could not find the function/i.test(m)) return "Esta parte precisa da atualização do banco (migração do CRM).";
  return "Não deu certo: " + m;
}
let toastT;
function toast(t, erro = false) { const el = $("#toast"); el.textContent = t; el.className = "toast on" + (erro ? " erro" : ""); clearTimeout(toastT); toastT = setTimeout(() => el.className = "toast", erro ? 6000 : 3000); }
async function rpc(fn, args = {}) {
  if (MOCK) return MOCK(fn, args);
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    if (/sem_login|JWT/i.test(error.message)) { await sb.auth.signOut(); mostrarLogin(); }
    else if (/permission denied for function/i.test(error.message) && !(await sb.auth.getSession()).data.session) sessaoAcabou();
    throw error;
  }
  return data;
}
// Sessão encerrada em outra aba ou em outro aparelho (30/11/2026): o painel ficava aberto, mas nenhum botão funcionava.
function sessaoAcabou() {
  if (!S.agente || S.saindo) return;   // na tela de entrada, ou saindo pelo botão Sair, não há o que avisar
  S.saindo = true;
  try { sessionStorage.setItem("prospect.sessaoAcabou", "1"); } catch {}
  location.reload();
}
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: FUSO });
const somaDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA", { timeZone: FUSO }); };
const dataBR = d => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "";
const quando = iso => iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
const dinheiro = (c, m = "BRL") => c == null ? "" : (c / 100).toLocaleString("pt-BR", { style: "currency", currency: m, maximumFractionDigits: 0 });
const somaMoedas = o => { const p = Object.entries(o || {}).filter(([, v]) => v).map(([m, v]) => dinheiro(v, m)); return p.length ? p.join(" + ") : dinheiro(0); };
const iniciais = n => (String(n || "?").replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("") || "?").toUpperCase();
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(ltda|me|eireli|sa|inc|llc|clinica|studio|loja)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const scoreCls = n => n >= 70 ? "a" : n >= 45 ? "m" : "b";
// "2.000,50" -> 2000.5 · "2000.5" -> 2000.5 · "2,5" -> 2.5 · "2.000" -> 2000
const numero = v => { let s = String(v).trim().replace(/[^\d.,-]/g, ""); if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); return Number(s); };
const linhas = v => String(v || "").split("\n").map(x => x.trim()).filter(Boolean);
async function copiar(t, rot) { try { await navigator.clipboard.writeText(t); toast(`${rot} copiada. Revise antes de enviar.`); } catch { toast("Não deu para copiar: selecione o texto e copie.", true); } }
// Copia sem depender de permissão (o método antigo cobre o celular e navegadores que bloqueiam a API).
async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  const a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.cssText = "position:fixed;top:-1000px;opacity:0";
  document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand("copy"); } catch {} a.remove(); return ok;
}
// Instagram: o banco pode guardar "@perfil", "perfil" ou o link inteiro. O link ig.me não abre no computador: vai o perfil.
const usuarioIg = v => String(v || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];
const perfilIg = v => `https://www.instagram.com/${encodeURIComponent(usuarioIg(v))}/`;
// Mensagem sugerida do lead, no idioma da campanha.
// 17/12/2026: a 1ª mensagem vai SEM link (mensagem com link para quem não conhece parece spam e derrubou a resposta);
// o link escolhido em Meus links vai no 2º contato (msgComLink, fila "Para retomar").
const msgCamp = (camps = []) => camps.find(c => c.mensagem_pt || c.mensagem_en) || {};
const msgDe = (camps = []) => { const k = msgCamp(camps); return cadMensagem((k.idioma === "en" ? k.mensagem_en || k.mensagem_pt : k.mensagem_pt || k.mensagem_en) || "", k.idioma); };   // com o Meu cadastro
const msgComLink = (texto, camps = []) => mlAplicar(texto, msgCamp(camps));
// Botões de contato que copiam a mensagem no clique: o link abre e o texto já está pronto para colar (Ctrl+V).
function ligarCopiaAoAbrir(raiz, msg) {
  $$("[data-copia]", raiz).forEach(a => a.addEventListener("click", async () => {
    if (!msg) return;
    const ok = await copiarTexto(msg);
    toast(ok ? "Mensagem copiada. Na conversa, é só colar (Ctrl+V; no celular, segure e toque em Colar)." : "O navegador bloqueou a cópia: use o botão Copiar da mensagem.", !ok);
  }));
  // Sem contato público: a mensagem continua à mão, para quando o contato aparecer.
  $$("[data-msg-sem-contato]", raiz).forEach(b => b.onclick = () => copiar(msg, "Mensagem"));
  ligarCopiaNumero(raiz);
}
// WhatsApp no computador: o wa.me abre uma janela nova a cada clique. Copiar o número deixa colar
// direto na conversa nova do WhatsApp que já está aberto (Nova conversa > colar).
const foneWa = v => "+" + String(v || "").replace(/\D/g, "");
const foneBonito = v => { const d = String(v || "").replace(/\D/g, ""); const m = d.match(/^55(\d{2})(\d{4,5})(\d{4})$/); return m ? `+55 ${m[1]} ${m[2]}-${m[3]}` : foneWa(d); };
function ligarCopiaNumero(raiz) {
  $$("[data-copia-num]", raiz).forEach(b => b.onclick = async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const ok = await copiarTexto(foneWa(b.dataset.copiaNum));
    toast(ok ? `Número ${foneBonito(b.dataset.copiaNum)} copiado. No WhatsApp: Nova conversa, cole o número e depois a mensagem (botão Copiar da mensagem).`
             : "O navegador bloqueou a cópia: selecione o número e copie.", !ok);
  });
}

/* ============================================================ modal e gaveta */
function abrirModal(html, aoAbrir) {
  $("#modal").innerHTML = html; $("#modal").classList.add("on"); $("#overlay").classList.add("on");
  $$("[data-fechar]", $("#modal")).forEach(b => b.onclick = fecharModal);
  aoAbrir && aoAbrir($("#modal")); setTimeout(() => $("input,select,textarea", $("#modal"))?.focus(), 60);
}
function fecharModal() { $("#modal").classList.remove("on"); if (!$("#drawer").classList.contains("on")) $("#overlay").classList.remove("on"); }
function fecharGaveta() { $("#drawer").classList.remove("on"); $("#drawer").setAttribute("aria-hidden", "true"); if (!$("#modal").classList.contains("on")) $("#overlay").classList.remove("on"); }
$("#overlay").onclick = () => { if ($("#modal").classList.contains("on")) fecharModal(); else fecharGaveta(); };
document.addEventListener("keydown", e => { if (e.key === "Escape") { if ($("#modal").classList.contains("on")) fecharModal(); else fecharGaveta(); } });
function confirmar(titulo, texto, acao, rot = "Confirmar", perigo = false) {
  abrirModal(`<div class="modal-h"><h2>${esc(titulo)}</h2></div><div class="modal-b"><p class="t2" style="margin:0">${texto}</p></div>
    <div class="modal-f"><button class="btn ghost" data-fechar>Cancelar</button><button class="btn ${perigo ? "danger" : "pri"}" id="mOk">${esc(rot)}</button></div>`,
    m => $("#mOk", m).onclick = async () => { $("#mOk", m).disabled = true; try { await acao(); fecharModal(); } catch (e) { $("#mOk", m).disabled = false; toast(msgErro(e), true); } });
}

/* ============================================================ navegação */
const MODS = [["inicio", "Início", "home"], ["cadastro", "Meu cadastro", "user", "Cadastro"], ["links", "Meus links", "link", "Links"], ["crm", "Clientes", "crm"], ["enviar", "Para enviar", "enviar", "Enviar"], ["tarefas", "Tarefas", "task"], ["campanhas", "Buscas", "camp"], ["plano", "Meu plano", "card", "Plano"], ["ajuda", "Ajuda", "help"]];
// 25/11/2026, Ricardo: o Prospect é um app independente, sem ligação com o Marketing. Os Leads do Instagram (Várzea) ficam só no Marketing.
const MOD_CONV = ["conversas", "Conversas", "mail", "Conversas"];   // F5 (24/11/2026): conversas do SDR, junto com o WhatsApp e SDR
const MOD_SDR = ["whatsapp", "WhatsApp e SDR", "wa", "WhatsApp"];
const MOD_CANAIS = ["canais", "Conectar canais", "link", "Canais"];   // 24/11/2026: cadastro e guia para ligar WhatsApp e Instagram (mesmo recurso do SDR)   // 24/11/2026: só aparece para quem tem o recurso no plano (ou é Master)
const MOD_RODIZIO = ["rodizio", "Rodízio", "rodizio"];   // 26/11/2026: rodízio entre vendedoras, só para quem administra (assets/rodizio.js)
const MOD_MASTER = ["master", "Master", "master"];   // 25/11/2026: o Master de clientes mora aqui (assets/master-clientes.js)
const sdrVisivel = () => S.papel === "plataforma" || !!(PL.sits[S.empresaId]?.recursos || []).includes("prospect_sdr_whatsapp");
function rotaAtual() { const r = (location.hash.replace(/^#\/?/, "") || "inicio").split("?")[0]; return MODS.some(m => m[0] === r) ? r : MODS[0][0]; }
// 30/11/2026 (pedido do Ricardo): menu em grupos, com Clientes em destaque (é onde se faz a prospecção). Aqui é só a ordem de mostrar:
// quais abas cada login tem continua decidido pelo MODS. Na barra do celular, o trabalho do dia vem primeiro.
const MENU_GRUPOS = [["", ["inicio"]], ["Minha conta", ["cadastro", "plano", "links"]], ["Prospecção", ["crm", "campanhas", "enviar", "conversas", "tarefas"]],
  ["WhatsApp", ["whatsapp", "canais"]], ["Administração", ["rodizio", "master"]], ["", ["ajuda"]]];
const MENU_CELULAR = ["inicio", "crm", "campanhas", "enviar", "conversas", "tarefas", "cadastro", "plano", "links", "whatsapp", "canais", "rodizio", "master", "ajuda"];
function menuEmGrupos() {
  const sobra = MODS.filter(m => !MENU_GRUPOS.some(g => g[1].includes(m[0])));   // aba fora dos grupos (tela da vendedora) fica no começo
  return MENU_GRUPOS.map(([t, ks], i) => [t, ks.map(k => MODS.find(m => m[0] === k)).filter(Boolean).concat(i ? [] : sobra)]).filter(g => g[1].length);
}
function pintarNav() {
  const r = rotaAtual(), pend = S.tarefas.filter(t => !t.feita && t.vence_em <= hoje()).length;
  const item = ([k, n, i]) => `<a href="#/${k}" ${r === k ? 'aria-current="page"' : ""} class="${modTrancado(k) ? "trancado" : ""}${k === "master" ? " nav-master" : ""}${k === "crm" ? " nav-forte" : ""}">${ic(i)}<span>${n}</span>${k === "tarefas" && pend ? `<b class="cnt">${pend}</b>` : ""}${k === "enviar" && !modTrancado(k) && typeof filaTotal === "function" && filaTotal() ? `<b class="cnt neutro" title="Mensagens prontas para enviar ou retomar">${filaTotal()}</b>` : ""}${k === "campanhas" && typeof abAvisoNoMenu === "function" ? abAvisoNoMenu() : ""}${k === "conversas" && typeof cvAguardando === "function" && cvAguardando() ? `<b class="cnt" title="Leads quentes aguardando você">${cvAguardando()}</b>` : ""}</a>`;
  $("#nav").innerHTML = menuEmGrupos().map(([t, ms], i) => `${t ? `<p class="nav-grupo">${t}</p>` : i ? `<hr class="nav-linha">` : ""}${ms.map(item).join("")}`).join("");
  const posicao = m => { const i = MENU_CELULAR.indexOf(m[0]); return i < 0 ? 0 : i; };
  $("#bottom").innerHTML = [...MODS].sort((a, b) => posicao(a) - posicao(b)).map(m => item([m[0], m[3] || m[1], m[2]])).join("");
  const bx = $("#bottom"), ca = $("a[aria-current]", bx);   // a aba aberta fica à vista na barra que rola
  if (ca && bx.scrollWidth > bx.clientWidth) bx.scrollLeft = ca.offsetLeft + ca.offsetWidth <= bx.clientWidth ? 0 : ca.offsetLeft - (bx.clientWidth - ca.offsetWidth) / 2;   // se já cabe, Clientes continua à vista
  if (typeof appPintar === "function") appPintar();   // botão "Baixar app" e o balãozinho de clientes para responder
  if (typeof abPintar === "function") abPintar();     // aviso de busca que não rodou
}
window.addEventListener("hashchange", () => { pintarNav(); render(); window.scrollTo(0, 0); fichaDoLink(); });
// "Abrir no Prospect" do Hoje da Central chega como #/crm?ficha=<id>: abre a ficha e tira o pedido do endereço.
function fichaDoLink() {
  const m = location.hash.match(/[?&]ficha=([\w-]{1,64})(?:&|$)/);
  if (!m || !S.agente) return;
  history.replaceState(null, "", location.pathname + location.search + "#/crm");
  abrirFicha(m[1]);
}
// Plano (assets/plano.js): o Prospect inteiro pede o recurso "prospect"; o WhatsApp e SDR pede o dele. Meu plano nunca tranca.
const PRO_RECURSO = { rodizio: "prospect", inicio: "prospect", cadastro: "prospect", links: "prospect", crm: "prospect", enviar: "prospect", tarefas: "prospect", campanhas: "prospect", whatsapp: "prospect_sdr_whatsapp", conversas: "prospect_sdr_whatsapp", canais: "prospect_sdr_whatsapp" };
const empresaDoModulo = () => S.empresaId;
const modTrancado = k => !!PRO_RECURSO[k] && !planoTem(PRO_RECURSO[k], empresaDoModulo(k));
function render() {
  const r = rotaAtual(), el = $("#main");
  if (S.vendedora) return vendedoraRender(el);   // a vendedora só tem Meus contatos e Ajuda (assets/vendedora.js)
  if (modTrancado(r)) el.innerHTML = planoBloqueio(PRO_RECURSO[r], empresaDoModulo(r));
  else ({ inicio: vInicio, cadastro: cadastroTela, links: mlTela, crm: vCrm, enviar: vEnviar, tarefas: vTarefas, campanhas: vCampanhas, plano: vPlano, whatsapp: sdrTela, canais: canaisTela, conversas: cvTela, ajuda: vAjuda, master: vMaster, rodizio: vRodizio })[r](el);
  if (r !== "master") planoFaixa(S.empresaId, el);   // o Master não é de uma empresa: sem faixa de plano nem equipe
  if (r !== "master" && !modTrancado(r) && typeof vendasEquipe === "function") vendasEquipe(el);   // onças da equipe nesta aba (23/11/2026)
  document.title = `${typeof cvTitulo === "function" ? cvTitulo() : ""}${typeof abTitulo === "function" ? abTitulo() : ""}${MODS.find(m => m[0] === r)[1]} · NEXO Prospect`;
}

/* ============================================================ Meu plano (assets/meuplano.js) */
// O plano e o pagamento do Prospect moram aqui (antes ficavam no Marketing: a volta do checkout caía numa tela que não conferia o pagamento).
function vPlano(el) {
  el.innerHTML = `<div class="page-h"><div><h1>Meu plano</h1><p>O seu plano de hoje e os planos do NEXO Prospect.</p></div></div><div id="mpHost"></div>`;
  meuPlano($("#mpHost", el));
}

/* ============================================================ legado: leads do Instagram (não aparece mais no Prospect) */
// O leads.js veio do System e espera estes nomes: st (agente da Onça, leads, aba), aviso e podeEditar. Sem acesso à Onça aqui, vLeads não é mais chamado.
const st = { agente: null, papel: null, marca: "", leads: [], aba: "leads" };
const aviso = (t, erro = false) => toast(t, erro);
const podeEditar = () => ["plataforma", "dono", "admin", "editor"].includes(st.papel);
async function vLeads(el) {
  el.innerHTML = `<div class="page-h"><div><h1>Leads do Instagram</h1><p>Encontrados pela onça Faro para a <span class="ld-marca">${esc(st.marca || "NEXO VÁRZEA")}</span>. Confirme, aborde e acompanhe. Nada é enviado sozinho.</p></div></div>
    <div class="ld-host" id="ldHost"><div class="sk" style="height:46px"></div><div class="sk" style="height:320px"></div></div>`;
  if (!st.agente) { $("#ldHost").innerHTML = `<div class="alert warn">${ic("alert")}<div>Seu login não tem acesso aos leads do Instagram.</div></div>`; return; }
  try { st.leads = await rpc("nexo_leads", { p_agente: st.agente }) || []; }
  catch (e) { $("#ldHost").innerHTML = `<div class="alert warn">${ic("alert")}<div>${esc(msgErro(e))}</div></div>`; return; }
  if (rotaAtual() === "leads" && typeof vendasEquipe === "function") { el.querySelector(":scope > .vq")?.remove(); vendasEquipe(el); }   // agora com o número de leads
  if (rotaAtual() === "leads") leadsTela($("#ldHost"));
}

/* ============================================================ dados */
async function carregarTudo() {
  // Tudo de uma vez (15/12/2026): antes eram 8 consultas em fila, uma esperando a outra.
  const [camp, emp, ind, oper, rodadas, tarefas] = await Promise.all([
    rpc("nexo_prospect_campanhas", { p_agente: S.agente }),
    rpc("nexo_prospect_empresas", { p_agente: S.agente, p_campanha: null }),
    rpc("nexo_prospect_indicadores", { p_agente: S.agente, p_campanha: null }).catch(() => null),
    rpc("nexo_prospect_operacao", { p_agente: S.agente }).catch(() => null),
    rpc("nexo_rodada_status", { p_agente: S.agente }).catch(() => null),   // migração 20261119210000
    rpc("nexo_prospect_tarefas", { p_agente: S.agente, p_filtro: "todas" }).then(l => l || [], () => null),
    cadCarregar(),   // Meu cadastro (assets/cadastro.js)
    mlCarregar(),    // Meus links (assets/meus-links.js)
    abCarregar(),    // aviso de busca que não rodou (assets/aviso-busca.js)
    typeof rodCarregar === "function" ? rodCarregar() : null]);
  S.campanhas = camp || []; S.empresas = emp || []; S.indic = ind; S.oper = oper; S.rodadas = rodadas;
  S.tarefas = tarefas || []; S.faltaCrm = tarefas === null;
  marcarDuplicados(); pintarNav();
}
function marcarDuplicados() {
  const mapa = {};
  S.empresas.forEach(e => { e._dup = null; const k = norm(e.nome).split(" ").slice(0, 2).join(" ") + "|" + norm(e.cidade); if (k.length > 3) (mapa[k] = mapa[k] || []).push(e); });
  Object.values(mapa).filter(g => g.length > 1).forEach(g => g.forEach(e => e._dup = g.filter(x => x !== e).map(x => x.nome)));
}
const campDe = (e, id) => (e.campanhas || []).find(x => !id || x.id === id) || {};
const melhorPrio = e => (e.campanhas || []).map(c => c.prioridade).sort((a, b) => ["alta", "media", "baixa"].indexOf(a) - ["alta", "media", "baixa"].indexOf(b))[0];
const tarefaDe = e => S.tarefas.filter(t => !t.feita && t.empresa === e.id).sort((a, b) => a.vence_em < b.vence_em ? -1 : 1)[0];
// "Pediu retorno": tarefa com data cujo título começa com RETORNO. O CRM destaca o lead até a tarefa ser concluída.
const RETORNO = "Retorno pedido pelo lead";
const retornoDe = e => S.tarefas.filter(t => !t.feita && t.empresa === e.id && String(t.titulo || "").startsWith(RETORNO)).sort((a, b) => a.vence_em < b.vence_em ? -1 : 1)[0];
const tomRetorno = r => r.vence_em < hoje() ? "bad" : r.vence_em === hoje() ? "warn" : "info";
// Até o dia combinado o retorno fica quieto (só uma etiqueta); no dia e depois dele vira alerta: sobe ao topo e pisca (02/12/2026).
const retornoVale = r => !!r && r.vence_em <= hoje();
const rotRetorno = r => r.vence_em < hoje() ? `Retorno atrasado · ${dataBR(r.vence_em).slice(0, 5)}` : r.vence_em === hoje() ? "FALAR HOJE" : `Retorno ${dataBR(r.vence_em).slice(0, 5)}`;
const ehRetorno = t => String(t.titulo || "").startsWith(RETORNO);
// Classificação flexível: a equipe ficou em dúvida e perguntou antes de escrever a mensagem.
const duvidaDe = e => { const c = e.classificacao || (e.dados && e.dados.classificacao); return c && c.pergunta && !c.resposta ? c : null; };
function proximoPasso(e) {
  const t = tarefaDe(e), k = campDe(e), contato = e.whatsapp || e.email || e.instagram;
  const dv = duvidaDe(e);
  if (dv && !["perdido", "nao_contatar", "cliente"].includes(e.status)) return { t: "Responder a dúvida da equipe", d: dv.pergunta, tom: "warn" };
  const rt = retornoDe(e);
  if (rt) return { t: rt.vence_em <= hoje() ? "Ele pediu retorno: fale hoje" : "Ele pediu retorno", d: `${rt.titulo.slice(RETORNO.length).replace(/^:\s*/, "") || "Combinado com o lead"} · ${dataBR(rt.vence_em)}`, tom: rt.vence_em <= hoje() ? "warn" : "pri" };
  if (t) return { t: t.vence_em < hoje() ? "Tarefa atrasada" : t.vence_em === hoje() ? "Tarefa para hoje" : "Próxima tarefa", d: `${t.titulo} · ${dataBR(t.vence_em)}`, tom: t.vence_em <= hoje() ? "warn" : "" };
  if (["perdido", "nao_contatar", "cliente"].includes(e.status)) return { t: e.status === "cliente" ? "Cliente" : "Encerrado", d: e.status === "cliente" ? "Acompanhe a entrega e peça indicação." : "Nenhuma ação pendente.", tom: "" };
  if (["novo", "qualificado", "abordar"].includes(e.status)) return contato ? { t: "Fazer a primeira abordagem", d: k.mensagem_pt || k.mensagem_en || k.oportunidade ? "Abra a ficha: a mensagem sugerida está lá para revisar e enviar." : "Escreva uma mensagem curta citando o que você viu.", tom: "pri" } : { t: "Achar um contato", d: "A empresa ainda não tem contato comercial público.", tom: "" };
  if (e.status === "abordado") return { t: "Fazer follow-up", d: "Sem resposta? O 2º contato aparece em Para enviar 3 dias depois do primeiro.", tom: "pri" };
  if (e.status === "quente") return { t: "Assumir a conversa agora", d: "A IA passou este lead para você: abra o WhatsApp e continue de onde ela parou.", tom: "pri" };
  if (e.status === "respondeu") return { t: "Marcar dia e hora", d: "Proponha dois horários para mostrar. Evite terminar com \"fico à disposição\".", tom: "pri" };
  if (e.status === "proposta") return { t: "Negociar e fechar", d: "Confirme se a proposta chegou e tire as dúvidas.", tom: "pri" };
  return { t: "Revisar", d: "", tom: "" };
}

/* ============================================================ INÍCIO */
const saudacao = () => { const h = Number(new Date().toLocaleString("en-US", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" })); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; };
function kpi(lbl, v, sub, i) { return `<div class="card kpi"><div class="lbl">${ic(i)}${lbl}</div><div class="kpi-n">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`; }
function vInicio(el) {
  const i = S.indic || {}, ativas = S.campanhas.filter(c => c.status === "ativa"), h = hoje();
  const atrasadas = S.tarefas.filter(t => !t.feita && t.vence_em < h), deHoje = S.tarefas.filter(t => !t.feita && t.vence_em === h);
  const pendentes = S.tarefas.filter(t => !t.feita);
  const duvidas = S.empresas.filter(e => duvidaDe(e) && !["perdido", "nao_contatar", "cliente"].includes(e.status)).slice(0, 6);
  const semAbordar = S.empresas.filter(e => ["novo", "qualificado", "abordar"].includes(e.status) && melhorPrio(e) === "alta" && !duvidaDe(e)).slice(0, 6);
  const funil = [["Encontradas", i.empresas || 0], ["Qualificadas", i.qualificadas || 0], ["Abordadas", i.abordadas || 0], ["Responderam", i.responderam || 0], ["Propostas", i.propostas || 0], ["Contratos", i.contratos || 0]];
  const max = Math.max(1, ...funil.map(f => f[1]));
  const nome = (S.nome || "").trim().split(/\s+/)[0];   // primeiro nome do cadastro; sem nome, só a saudação
  const vazio = !S.empresas.length;
  el.innerHTML = `
    <div class="page-h"><div class="row" style="gap:14px;flex-wrap:nowrap">${ursa(48, "oi")}<div><h1>${saudacao()}${nome ? ", " + esc(nome) : ""}</h1><p>${new Date().toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" })} · ${pl(ativas.length, "campanha ativa", "campanhas ativas")}</p></div></div>
      <div class="row">${S.rodadas?.master ? `<button class="btn emergencia" data-rodada="buscar" title="Faz a busca agora para a casa e para todos os clientes, fora dos 3 horários">${ic("bolt")}Busca de emergência</button>` : ""}<a class="btn" href="#/campanhas">${ic("camp")}Buscas</a><a class="btn pri" href="#/crm">${ic("crm")}Abrir Clientes</a></div></div>
    ${cadCartaoInicio()}
    <div id="pLinks"></div>
    ${vazio ? `<div class="card"><div class="empty">${ursa(72)}<h2>Comece em 3 passos</h2>
      <ol><li>Abra <b>Buscas</b> e revise os filtros da busca que você quer usar.</li><li>Clique em <b>Ativar</b> e depois em <b>Pedir pesquisa</b>.</li><li>Na rodada seguinte (06:10, 12:10 ou 18:10) as empresas aparecem aqui e em Clientes, com a evidência e a mensagem pronta.</li></ol>
      <a class="btn pri" href="#/campanhas">Ir para Buscas</a></div></div>` : ""}
    <div class="grid g-2">
      <div class="card"><div class="card-h"><h2>Foco de hoje</h2><span class="badge ${atrasadas.length ? "bad" : deHoje.length ? "warn" : "ok"}">${pl(atrasadas.length, "atrasada", "atrasadas")} · ${deHoje.length} para hoje</span></div>
        <div class="list">${[...atrasadas, ...deHoje].sort((a, b) => ehRetorno(b) - ehRetorno(a)).slice(0, 6).map(t => `<div class="li" data-emp="${t.empresa}"><div class="av">${iniciais(t.empresa_nome)}</div><div class="grow"><div style="font-weight:600">${esc(t.titulo)}</div><div class="peq muted">${esc(t.empresa_nome)}</div></div><span class="badge ${t.vence_em < h ? "bad" : "warn"}${ehRetorno(t) ? " pisca" : ""}">${t.vence_em < h ? "atrasada · " + dataBR(t.vence_em) : ehRetorno(t) ? "FALAR HOJE" : "hoje"}</span></div>`).join("")
          || (S.faltaCrm ? `<div class="alert warn">${ic("alert")}<div>As tarefas aparecem depois da atualização do banco (migração do CRM).</div></div>`
            : `<div class="empty" style="padding:18px"><div class="peq">Nenhuma tarefa vencendo. Ao registrar uma abordagem, crie o follow-up.</div></div>`)}</div>
        ${duvidas.length ? `<h3 style="margin:16px 0 6px">Dúvidas da equipe para você</h3><div class="list">${duvidas.map(e => `<div class="li" data-emp="${e.id}"><div class="av">${iniciais(e.nome)}</div><div class="grow"><div style="font-weight:600">${esc(e.nome)}</div><div class="peq muted">${esc(duvidaDe(e).pergunta)}</div></div><span class="badge warn">responder</span></div>`).join("")}</div>` : ""}
        ${semAbordar.length ? `<h3 style="margin:16px 0 6px">Prioritárias ainda sem abordagem</h3><div class="list">${semAbordar.map(e => `<div class="li" data-emp="${e.id}"><div class="av">${iniciais(e.nome)}</div><div class="grow"><div style="font-weight:600">${esc(e.nome)}</div><div class="peq muted">${esc([e.segmento, e.cidade].filter(Boolean).join(" · "))}</div></div><span class="score ${scoreCls(e.pontuacao)}">${e.pontuacao ?? "–"}</span></div>`).join("")}</div>` : ""}
      </div>
      <div class="card"><div class="card-h"><h2>Funil comercial</h2><span class="muted peq">todas as buscas</span></div>
        <div class="funil">${funil.map(([n, v]) => `<div class="f"><span class="t2">${n}</span><div class="bar"><i style="width:${Math.round(100 * v / max)}%"></i></div><b class="tnum" style="text-align:right">${v}</b></div>`).join("")}</div>
        <div class="peq muted" style="margin-top:12px">Abordagens, respostas, propostas e contratos contam o que você registra na ficha de cada lead.</div></div>
    </div>
    ${quadroAutomacao()}
    ${quadroRodadas()}
    ${S.indic ? `<div class="grid g-kpi">
      ${kpi("Leads em Clientes", i.empresas || 0, `${i.com_contato || 0} com contato`, "crm")}
      ${kpi("Qualificados", i.qualificadas || 0, "nota 45 ou mais", "check")}
      ${kpi("Prioritários", i.prioritarias || 0, "prioridade alta", "bolt")}
      ${kpi("Buscas ativas", ativas.length, `${i.pesquisas?.buscas || 0} pesquisas feitas`, "camp")}
      ${kpi("Contatos realizados", i.abordadas || 0, "", "wa")}
      ${kpi("Respostas", i.responderam || 0, i.abordadas ? Math.round(100 * (i.responderam || 0) / i.abordadas) + "% das abordagens" : "", "mail")}
      ${kpi("Propostas", i.propostas || 0, Object.keys(i.propostas_valor || {}).length ? somaMoedas(i.propostas_valor) : "", "edit")}
      ${kpi("Contratos", i.contratos || 0, "", "target")}
      ${kpi("Receita", somaMoedas(i.receita), "contratos registrados", "bolt")}
      ${kpi("Tarefas pendentes", S.faltaCrm ? "–" : pendentes.length, atrasadas.length ? `${pl(atrasadas.length, "atrasada", "atrasadas")}` : "", "task")}
    </div>` : `<div class="alert warn">${ic("alert")}<div>Os indicadores não carregaram agora. Recarregue a página em instantes.</div></div>`}
    ${S.empresas.length ? `<div class="grid g-2">
      <div class="card"><div class="card-h"><h2>Leads por nicho</h2></div>${barras((i.por_nicho || []).map(x => [x.nome, x.n]))}</div>
      <div class="card"><div class="card-h"><h2>Leads por país</h2></div>${barras(Object.entries(i.por_pais || {}).map(([k, v]) => [k === "BR" ? "Brasil" : k === "US" ? "Estados Unidos" : k, v]))}</div></div>` : ""}`;
  $$("[data-emp]", el).forEach(x => x.onclick = () => abrirFicha(x.dataset.emp));
  $$("[data-rodada]", el).forEach(b => b.onclick = () => pedirRodada(b.dataset.rodada, b));
  // Mandar link ou contato (assets/links.js): o Ricardo cola o link e o robô faz o resto.
  if (typeof linksCaixa === "function") linksCaixa($("#pLinks", el), {
    rpc, agente: S.agente, esc, avisar: toast, msgErro, quando, pode: !["leitor"].includes(S.papel),
    abrir: async p => {
      if (p.destino !== "prospect") { toast("Esse link virou um lead do NEXO Várzea. Ele fica no Marketing, fora do Prospect."); return; }
      if (!S.empresas.some(x => x.id === p.resultado_id)) { try { await carregarTudo(); } catch {} }
      abrirFicha(p.resultado_id);
    } });
}
function barras(itens) {
  if (!itens.length) return `<div class="muted peq">Sem dados ainda.</div>`;
  const m = Math.max(...itens.map(x => x[1]), 1);
  return `<div class="funil">${itens.map(([n, v]) => `<div class="f"><span class="t2" title="${esc(n)}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n)}</span><div class="bar"><i style="width:${Math.round(100 * v / m)}%"></i></div><b class="tnum" style="text-align:right">${v}</b></div>`).join("")}</div>`;
}

/* ============================================================ CRM */
function filtrados() {
  const f = S.crm, q = norm(f.q);
  let l = S.empresas.filter(e => (!q || norm([e.nome, e.cidade, e.segmento, e.instagram, e.email, e.origem].join(" ")).includes(q))
    && (!f.camp || (e.campanhas || []).some(c => c.id === f.camp)) && (!f.prio || (e.campanhas || []).some(c => c.prioridade === f.prio))
    && (!f.pais || e.pais === f.pais) && (!f.contato || e.whatsapp || e.email || e.instagram) && (!f.n360 || ehNexo360(e)) && (typeof rodPassa !== "function" || rodPassa(e)));
  const k = f.ordem;
  l.sort((a, b) => { const va = k === "proxima" ? (tarefaDe(a)?.vence_em || "9999") : a[k] ?? "", vb = k === "proxima" ? (tarefaDe(b)?.vence_em || "9999") : b[k] ?? ""; return (va > vb ? 1 : va < vb ? -1 : 0) * f.dir; });
  if (k === "pontuacao" && f.dir < 0) l.sort((a, b) => ehNexo360(b) - ehNexo360(a));
  return l;
}
function vCrm(el) {
  const f = S.crm;
  el.innerHTML = `
    <div class="page-h"><div><h1>Clientes</h1><p>Cada empresa encontrada pelo robô, do primeiro contato ao contrato.</p></div>
      <div class="seg" role="group" aria-label="Visualização"><button data-v="kanban" aria-pressed="${f.vista === "kanban"}">${ic("crm")}Kanban</button><button data-v="tabela" aria-pressed="${f.vista === "tabela"}">${ic("table")}Tabela</button></div></div>
    <div class="toolbar">
      <label class="search">${ic("search")}<span class="sr">Buscar</span><input class="input" id="fq" placeholder="Buscar empresa, cidade, nicho…" value="${esc(f.q)}"></label>
      <select class="select" id="fc" aria-label="Busca"><option value="">Todas as buscas</option>${S.campanhas.map(c => `<option value="${c.id}" ${f.camp === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select>
      <select class="select" id="fp" aria-label="Prioridade"><option value="">Qualquer prioridade</option>${Object.entries(PRIO).map(([k, [n]]) => `<option value="${k}" ${f.prio === k ? "selected" : ""}>Prioridade ${n.toLowerCase()}</option>`).join("")}</select>
      <select class="select" id="fpa" aria-label="País"><option value="">BR e EUA</option><option value="BR" ${f.pais === "BR" ? "selected" : ""}>Brasil</option><option value="US" ${f.pais === "US" ? "selected" : ""}>Estados Unidos</option></select>
      <button class="chip" id="fct" aria-pressed="${f.contato}">${ic("wa")}Com contato</button>
      <button class="chip" id="f360" aria-pressed="${!!f.n360}">Nexo 360</button>
      <span class="muted peq" id="fnum"></span>
    </div>
    ${typeof rodAbas === "function" ? rodAbas() : ""}
    <div id="crmCorpo"></div>`;
  if (typeof rodAbasLigar === "function") rodAbasLigar(el);
  $$("[data-v]", el).forEach(b => b.onclick = () => { f.vista = b.dataset.v; try { localStorage.setItem("prospect.vista", f.vista); } catch {} vCrm(el); });
  $("#fq").oninput = e => { f.q = e.target.value; corpoCrm(); };
  $("#fc").onchange = e => { f.camp = e.target.value; corpoCrm(); };
  $("#fp").onchange = e => { f.prio = e.target.value; corpoCrm(); };
  $("#fpa").onchange = e => { f.pais = e.target.value; corpoCrm(); };
  $("#f360").onclick = e => { f.n360 = !f.n360; e.currentTarget.setAttribute("aria-pressed", f.n360); corpoCrm(); };
  $("#fct").onclick = e => { f.contato = !f.contato; e.currentTarget.setAttribute("aria-pressed", f.contato); corpoCrm(); };
  corpoCrm();
}
function corpoCrm() {
  const el = $("#crmCorpo"), l = filtrados();
  $("#fnum").textContent = `${l.length} de ${S.empresas.length}`;
  if (!S.empresas.length) { el.innerHTML = `<div class="card"><div class="empty">${ursa(64)}<h2>Nenhum cliente ainda</h2><p class="muted" style="margin:0;max-width:440px">As empresas entram aqui quando o robô pesquisa uma busca ativa. Ative uma busca e peça uma pesquisa.</p><a class="btn pri" href="#/campanhas">Ir para Buscas</a></div></div>`; return; }
  if (!l.length) { el.innerHTML = `<div class="card"><div class="empty"><h2>Nada com esses filtros</h2><button class="btn" id="limpar">Limpar filtros</button></div></div>`; $("#limpar").onclick = () => { Object.assign(S.crm, { q: "", camp: "", prio: "", pais: "", contato: false, n360: false }); vCrm($("#main")); }; return; }
  S.crm.vista === "kanban" ? kanban(el, l) : tabela(el, l);
}
/* Quem pediu o raio-x pelo site Nexo 360 (mesmo nome que aparece no NEXO MASTER). */
const ehNexo360 = e => (e.origem || e.dados?.origem) === "Nexo 360";
const seloNexo360 = e => ehNexo360(e) ? `<span class="badge" style="background:#1D46C4;color:#fff" title="Pediu o raio-x pelo site Nexo 360">Nexo 360</span>` : "";
function cardLead(e) {
  const t = tarefaDe(e), p = melhorPrio(e), rt = retornoDe(e), alerta = retornoVale(rt);
  return `<div class="kc${alerta ? " retorno " + tomRetorno(rt) : ""}${typeof cvDoLead === "function" && cvDoLead(e)?.nao_lida_humano ? " aguardando" : ""}" draggable="true" data-id="${e.id}" tabindex="0">
    ${alerta ? `<div class="ret-faixa" title="${esc(rt.titulo)} · ${dataBR(rt.vence_em)}">${ic("cal")}<b>${esc(rotRetorno(rt))}</b></div>` : ""}
    ${rt && !alerta ? `<div class="meta"><span class="badge ret-tag" title="${esc(rt.titulo)}">${ic("cal")}${esc(rotRetorno(rt))}</span></div>` : ""}
    <div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><span class="nm">${esc(e.nome)}</span><span class="row" style="gap:2px;flex-wrap:nowrap;align-items:center"><span class="score ${scoreCls(e.pontuacao)}">${e.pontuacao ?? "–"}</span>${xContato(e)}</span></div>
    <div class="meta">${esc([e.segmento, e.cidade].filter(Boolean).join(" · "))}</div>
    <div class="meta">${seloNexo360(e)}${typeof rodSelo === "function" ? rodSelo(e) : ""}${typeof cvBadge === "function" ? cvBadge(e) : ""}${p ? `<span class="badge ${PRIO[p][1]}">${PRIO[p][0]}</span>` : ""}${e.whatsapp ? ic("wa") : ""}${e.email ? ic("mail") : ""}${e.instagram ? ic("ig") : ""}${e._dup ? `<span class="badge warn" title="Parecida com: ${esc(e._dup.join(", "))}">possível duplicado</span>` : ""}${duvidaDe(e) ? `<span class="badge warn" title="${esc(duvidaDe(e).pergunta)}">dúvida para você</span>` : ""}</div>
    ${t && t !== rt ? `<div class="meta"><span class="badge ${t.vence_em < hoje() ? "bad" : t.vence_em === hoje() ? "warn" : ""}">${ic("cal")}${dataBR(t.vence_em)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.titulo)}</span></div>` : ""}
    <div class="meta"><select class="select kc-st" data-st="${e.id}" draggable="false" ${["leitor"].includes(S.papel) ? "disabled" : ""} aria-label="Classificar ${esc(e.nome)}">${Object.entries(ST).map(([k, [n]]) => `<option value="${k}" ${e.status === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
  </div>`;
}
function kanban(el, l) {
  const cols = [...FUNIL, "perdido"];
  // Quem pediu retorno sobe para o topo da coluna (o mais urgente primeiro); o resto mantém a ordem.
  const urg = e => { const r = retornoDe(e); return retornoVale(r) ? r.vence_em : ehNexo360(e) ? "9998" : "9999"; };   // só o retorno que já venceu sobe
  el.innerHTML = `<div class="kanban">${cols.map(s => { const itens = l.filter(e => s === "perdido" ? ["perdido", "nao_contatar"].includes(e.status) : e.status === s).map((e, i) => [e, i]).sort((a, b) => urg(a[0]) < urg(b[0]) ? -1 : urg(a[0]) > urg(b[0]) ? 1 : a[1] - b[1]).map(x => x[0]); return `
    <section class="col" data-col="${s}" aria-label="${ST[s][0]}"><div class="col-h"><span class="dot" style="color:${{ cliente: "var(--ok)", perdido: "var(--bad)", proposta: "var(--warn)", respondeu: "var(--warn)", quente: "var(--bad)" }[s] || "var(--primary)"}"></span>${ST[s][0]}<span class="n">${itens.length}</span></div>
      <div class="col-b">${itens.map(cardLead).join("") || `<div class="muted peq" style="text-align:center;padding:14px 6px">Arraste um lead para cá</div>`}</div></section>`; }).join("")}</div>`;
  $$(".kc", el).forEach(c => {
    c.onclick = () => abrirFicha(c.dataset.id);
    c.onkeydown = ev => { if (ev.key === "Enter") abrirFicha(c.dataset.id); };
    c.ondragstart = ev => { ev.dataTransfer.setData("text/plain", c.dataset.id); c.classList.add("drag"); };
    c.ondragend = () => c.classList.remove("drag");
  });
  // Classificar direto no card (também serve no celular, onde arrastar não funciona).
  $$(".kc-st", el).forEach(sel => {
    ["click", "mousedown", "keydown", "dragstart"].forEach(t => sel.addEventListener(t, ev => ev.stopPropagation()));
    sel.onchange = () => mudarStatus(sel.dataset.st, sel.value);
  });
  ligarXContato(el);
  $$(".col", el).forEach(col => {
    col.ondragover = ev => { ev.preventDefault(); col.classList.add("over"); };
    col.ondragleave = () => col.classList.remove("over");
    col.ondrop = async ev => { ev.preventDefault(); col.classList.remove("over"); const id = ev.dataTransfer.getData("text/plain"); await mudarStatus(id, col.dataset.col); };
  });
}
function tabela(el, l) {
  const f = S.crm, cab = (k, n) => `<th data-ord="${k}" aria-sort="${f.ordem === k ? (f.dir > 0 ? "ascending" : "descending") : "none"}">${n}${f.ordem === k ? (f.dir > 0 ? " ↑" : " ↓") : ""}</th>`;
  el.innerHTML = `<div class="table-wrap"><table><thead><tr>${cab("nome", "Empresa")}${cab("pontuacao", "Nota")}<th>Prioridade</th>${cab("status", "Status")}<th class="hide-m">Contato</th>${cab("cidade", "Local")}<th class="hide-m">Busca</th>${cab("proxima", "Próxima ação")}</tr></thead>
    <tbody>${l.map(e => { const t = tarefaDe(e), p = melhorPrio(e); return `<tr data-id="${e.id}">
      <td><div style="font-weight:600">${esc(e.nome)} ${seloNexo360(e)} ${typeof rodSelo === "function" ? rodSelo(e) : ""}</div><div class="peq muted">${esc(e.segmento || "")}${e._dup ? ` · <span style="color:var(--warn)">possível duplicado</span>` : ""}</div></td>
      <td><span class="score ${scoreCls(e.pontuacao)}">${e.pontuacao ?? "–"}</span></td>
      <td>${p ? `<span class="badge ${PRIO[p][1]}">${PRIO[p][0]}</span>` : `<span class="muted">–</span>`}</td>
      <td><span class="badge ${ST[e.status]?.[1] || ""}">${ST[e.status]?.[0] || esc(e.status)}</span></td>
      <td class="hide-m"><span class="row muted" style="gap:6px">${e.whatsapp ? ic("wa") : ""}${e.email ? ic("mail") : ""}${e.instagram ? ic("ig") : ""}${urlSegura(e.site) ? ic("web") : ""}</span></td>
      <td class="t2">${esc([e.cidade, e.pais].filter(Boolean).join(", "))}</td>
      <td class="hide-m t2">${esc((e.campanhas || []).map(c => c.nome).join(", "))}</td>
      <td>${retornoDe(e) ? `<span class="badge ${tomRetorno(retornoDe(e))}">${ic("cal")}${esc(rotRetorno(retornoDe(e)))}</span> <span class="peq t2">pediu retorno</span>` : t ? `<span class="badge ${t.vence_em < hoje() ? "bad" : t.vence_em === hoje() ? "warn" : ""}">${dataBR(t.vence_em)}</span> <span class="peq t2">${esc(t.titulo)}</span>` : `<span class="peq muted">${esc(proximoPasso(e).t)}</span>`}</td></tr>`; }).join("")}</tbody></table></div>`;
  $$("[data-ord]", el).forEach(th => th.onclick = () => { const k = th.dataset.ord; f.dir = f.ordem === k ? -f.dir : (k === "pontuacao" ? -1 : 1); f.ordem = k; tabela(el, filtrados()); });
  $$("tr[data-id]", el).forEach(tr => tr.onclick = () => abrirFicha(tr.dataset.id));
}
async function mudarStatus(id, status, silencioso) {
  const e = S.empresas.find(x => x.id === id);
  if (!e || e.status === status || (status === "perdido" && e.status === "nao_contatar")) return;
  const antes = e.status; e.status = status; if (rotaAtual() === "crm") corpoCrm();
  try { await rpc("nexo_prospect_mudar_empresa", { p_empresa: id, p_status: status, p_nota: null }); if (!silencioso) toast(`${e.nome}: ${ST[status][0]}.`); }
  catch (err) { e.status = antes; if (rotaAtual() === "crm") corpoCrm(); toast(msgErro(err), true); }
}

/* ============================================================ FICHA DO LEAD */
// Orçamento pelo financeiro: só o administrador da NEXO, na empresa da casa. Abre a Central, que cadastra o contato como
// cliente (se ainda não for) e monta a proposta no financeiro. Dentro da Central, troca a tela dela; sozinho, abre outra aba.
const orcamento360 = e => S.master && S.casa ? `<a class="btn sm pri" data-orcamento360 href="central/#/orcamento/${encodeURIComponent(e.id)}" target="${window.top === window ? "_blank" : "_top"}" rel="noopener" title="Abre a Central: o contato vira cliente e a proposta é montada no financeiro">${ic("edit")}Fazer orçamento</a>` : "";
let fichaAba = "visao";
async function abrirFicha(id) {
  const d = $("#drawer"), e0 = S.empresas.find(x => x.id === id);
  d.innerHTML = `<div class="drawer-h"><div class="grow"><div class="sk" style="height:22px;width:60%"></div><div class="sk" style="height:14px;width:40%;margin-top:8px"></div></div><button class="btn icon ghost" data-x aria-label="Fechar">${ic("x")}</button></div><div class="drawer-b"><div class="sk" style="height:90px"></div><div class="sk" style="height:160px"></div></div>`;
  d.classList.add("on"); d.setAttribute("aria-hidden", "false"); $("#overlay").classList.add("on"); $("[data-x]", d).onclick = fecharGaveta;
  let f;
  try { f = await rpc("nexo_prospect_ficha", { p_empresa: id }); }
  catch (err) { f = e0 ? { empresa: e0, campanhas: e0.campanhas || [], historico: [], tarefas: [], _semCrm: true } : null; if (!f) { fecharGaveta(); toast(msgErro(err), true); return; } }
  pintarFicha(f);
}
function pintarFicha(f) {
  const d = $("#drawer"), e = { ...(S.empresas.find(x => x.id === f.empresa.id) || {}), ...f.empresa };
  const camps = f.campanhas || [], pp = proximoPasso({ ...e, campanhas: camps });
  const pode = !["leitor"].includes(S.papel);
  d.innerHTML = `
    <div class="drawer-h"><div class="av" style="width:44px;height:44px;font-size:15px">${iniciais(e.nome)}</div>
      <div class="grow"><h2 style="font-size:19px">${esc(e.nome)}</h2><div class="peq muted">${esc([e.segmento, e.cidade, e.estado, e.pais].filter(Boolean).join(" · "))}${e.pesquisado_em ? " · visto em " + dataBR(e.pesquisado_em) : ""}</div>
        <div class="row" style="margin-top:8px"><span class="score ${scoreCls(e.pontuacao)}" title="Nota do código">${e.pontuacao ?? "–"}</span>
          <select class="select" id="fSt" style="width:auto;height:30px;min-height:30px;padding:3px 8px" ${pode ? "" : "disabled"} aria-label="Status comercial">${Object.entries(ST).map(([k, [n]]) => `<option value="${k}" ${e.status === k ? "selected" : ""}>${n}</option>`).join("")}</select>
          ${seloNexo360(e)}${e._dup ? `<span class="badge warn" title="${esc(e._dup.join(", "))}">possível duplicado de ${esc(e._dup[0])}</span>` : ""}</div>
        ${typeof rodFicha === "function" ? rodFicha(e) : ""}</div>
      <button class="btn icon ghost" data-x aria-label="Fechar">${ic("x")}</button></div>
    <div class="drawer-b">
      <div class="next"><div class="peq" style="color:#8DB5FF;font-weight:600;text-transform:uppercase;letter-spacing:.06em">Próximo passo</div><div style="font-weight:700;font-size:15.5px;margin-top:3px">${esc(pp.t)}</div><div class="t2 peq">${esc(pp.d)}</div>
        <div class="row" style="margin-top:10px">
          ${e.whatsapp ? `<a class="btn sm" data-copia target="_blank" rel="noopener" href="https://wa.me/${esc(e.whatsapp)}${msgDe(camps) ? "?text=" + encodeURIComponent(msgDe(camps)) : ""}" title="Abre o WhatsApp com a mensagem e deixa ela copiada">${ic("wa")}WhatsApp</a>
            <button class="btn sm" data-copia-num="${esc(e.whatsapp)}" title="Copia o número para colar no WhatsApp que já está aberto, sem abrir janela nova">${ic("copy")}Copiar número</button>` : ""}
          ${e.email ? `<a class="btn sm" data-copia href="mailto:${esc(e.email)}${msgDe(camps) ? "?body=" + encodeURIComponent(cadCorpoEmail(msgDe(camps))) : ""}" title="Abre o e-mail com a mensagem e deixa ela copiada">${ic("mail")}E-mail</a>` : ""}
          ${e.instagram ? `<a class="btn sm" data-copia target="_blank" rel="noopener" href="${esc(perfilIg(e.instagram))}" title="Copia a mensagem e abre o perfil: toque em Mensagem e cole">${ic("ig")}@${esc(usuarioIg(e.instagram))}</a>` : ""}
          ${msgDe(camps) && (e.whatsapp || e.email || e.instagram) ? `<span class="peq muted" style="flex-basis:100%">Ao tocar num contato, a mensagem sugerida já vai copiada: lá é só colar (Ctrl+V).</span>` : ""}
          ${urlSegura(e.site) ? `<a class="btn sm" target="_blank" rel="noopener" href="${hrefSeguro(e.site)}">${ic("web")}Site</a>` : ""}
          ${pode && (!e.whatsapp || !e.instagram) ? `<button class="btn sm" data-add-contato title="Achou o número no perfil do Instagram, no site ou no Google? Guarde aqui: o WhatsApp é o contato que mais vale">${ic("plus")}${!e.whatsapp ? "Salvar WhatsApp" : "Adicionar Instagram"}</button>` : ""}
          ${!e.whatsapp && !e.email && !e.instagram ? `<span class="peq muted">Sem contato comercial público.</span>` : ""}
          ${msgDe(camps) && !e.whatsapp && !e.email && !e.instagram ? `<button class="btn sm" data-msg-sem-contato>${ic("copy")}Copiar mensagem</button><span class="peq muted" style="flex-basis:100%">A mensagem já está pronta: guarde para quando achar o contato.</span>` : ""}
        </div></div>
      ${typeof rx360 === "function" ? rx360(e, pode) : ""}
      ${typeof rxCartao === "function" ? rxCartao(e) : ""}
      ${(() => { const dv = duvidaDe(e); if (!dv) return ""; return `<div class="alert warn" style="flex-direction:column;align-items:stretch">
        <div><b>${esc(dv.pergunta)}</b>${(dv.sinais || []).length ? `<div class="peq t2">O que a equipe viu: ${esc(dv.sinais.join(" · "))}</div>` : ""}
          <div class="peq t2">A mensagem só é escrita depois da sua resposta, na próxima rodada.</div></div>
        <div class="row">${(dv.opcoes || []).map(o => `<button class="btn sm" data-resp="${esc(o)}" ${pode ? "" : "disabled"}>${esc(o)}</button>`).join("")}
          <input class="input" data-outro placeholder="Outra resposta…" maxlength="160" style="flex:1 1 160px;min-height:30px;height:30px" ${pode ? "" : "disabled"}>
          <button class="btn sm pri" data-enviar ${pode ? "" : "disabled"}>Responder</button></div></div>`; })()}
      ${pode ? `<div class="row">${[["retorno", "Pediu retorno", "cal"], ["abordagem", "Registrar contato", "wa"], ["resposta", "Resposta", "mail"], ["proposta", "Proposta", "edit"], ["contrato", "Contrato", "target"], ["nota", "Anotação", "edit"]].map(([t, n, i]) => `<button class="btn sm" data-reg="${t}">${ic(i)}${n}</button>`).join("")}${orcamento360(e)}</div>` : ""}
      <div class="tabs" role="tablist">${[["visao", "Oportunidade"], ["tarefas", `Tarefas (${(f.tarefas || []).filter(t => !t.feita).length})`], ["historico", "Histórico"]].map(([k, n]) => `<button role="tab" data-aba="${k}" aria-selected="${fichaAba === k}">${n}</button>`).join("")}</div>
      <div id="fAba"></div>
      ${f._semCrm ? `<div class="alert warn">${ic("alert")}<div>Histórico e tarefas aparecem depois da atualização do banco (migração do CRM).</div></div>` : ""}
    </div>`;
  $("[data-x]", d).onclick = fecharGaveta;
  ligarCopiaAoAbrir(d, msgDe(camps));
  const bc = $("[data-add-contato]", d); if (bc) bc.onclick = () => modalContato(f, e);
  const fs = $("#fSt", d); if (fs) fs.onchange = async () => { await mudarStatus(e.id, fs.value); };
  if (typeof rodFichaLigar === "function") rodFichaLigar(d);
  if (typeof rx360Ligar === "function") rx360Ligar(d, e);
  if (typeof rxCartaoLigar === "function") rxCartaoLigar(d, e);
  $$("[data-aba]", d).forEach(b => b.onclick = () => { fichaAba = b.dataset.aba; pintarFicha(f); });
  $$("[data-reg]", d).forEach(b => b.onclick = () => b.dataset.reg === "retorno" ? modalRetorno(f) : modalRegistro(f, b.dataset.reg));
  const responder = async resp => {
    resp = String(resp || "").trim(); if (!resp) { toast("Escolha uma opção ou escreva a resposta.", true); return; }
    try { await rpc("nexo_prospect_confirmar", { p_empresa: e.id, p_resposta: resp }); toast("Respondido. A equipe escreve a mensagem na próxima rodada."); await recarregarFicha(e.id); }
    catch (err) { toast(msgErro(err), true); }
  };
  $$("[data-resp]", d).forEach(b => b.onclick = () => responder(b.dataset.resp));
  const env = $("[data-enviar]", d); if (env) env.onclick = () => responder($("[data-outro]", d).value);
  const a = $("#fAba", d);
  if (fichaAba === "visao") abaOportunidade(a, e, camps);
  else if (fichaAba === "tarefas") abaTarefas(a, f, pode);
  else abaHistorico(a, f);
}
function propostaTexto(e, k) {
  const en = k.idioma === "en", lugar = [e.cidade, e.estado].filter(Boolean).join(", "), preco = k.preco_sugerido_centavos ? dinheiro(k.preco_sugerido_centavos, k.moeda) : en ? "to be agreed" : "a combinar", serv = k.servico_recomendado || k.servico;
  return en ? `Proposal · ${serv}\nFor: ${e.nome}${lugar ? ` (${lugar})` : ""}\n\nWhat I noticed: ${k.oportunidade}\nWhat I propose: ${serv}\n${k.oferta ? `What you get: ${k.oferta}\n` : ""}Investment: ${preco}\n\nRicardo Monteiro · NEXO Intelligence & Automation`
    : `Proposta · ${serv}\nPara: ${e.nome}${lugar ? ` (${lugar})` : ""}\n\nO que eu vi: ${k.oportunidade}\nO que proponho: ${serv}\n${k.oferta ? `O que você recebe: ${k.oferta}\n` : ""}Investimento: ${preco}\n\nRicardo Monteiro · NEXO Inteligência e Automação`;
}
// Análise comercial feita pelo robô (dados.analise). O projeto de referência é só para você: a mensagem não cita cliente.
const PROJ_NEXO = { scariot: "Scariot Bike · loja online", fornari: "Fornari · catálogo e rodízio de vendedoras", meinerz: "Meinerz · sistema de orçamentos",
  movin: "MOVIN · painel + app do cliente", nexo_sport: "NEXO Sport · plataforma para escolinhas", panarotto: "Panarotto · atendimento em campo",
  godoi: "Godoi · CRM e manutenções", agente_marketing: "Agente de marketing NEXO" };
function blocoAnalise(e) {
  const a = (e.dados && e.dados.analise) || e.analise; if (!a) return "";
  const pot = { alto: ["Alto", "ok"], medio: ["Médio", "warn"], baixo: ["Baixo", ""] }[a.potencial];
  return `<div class="analise"><div class="row between"><b>Análise comercial</b>${pot ? `<span class="badge ${pot[1]}">Potencial ${pot[0].toLowerCase()}</span>` : ""}</div>
    ${a.o_que_faz ? `<div><span class="peq muted">O que a empresa faz</span><div>${esc(a.o_que_faz)}</div></div>` : ""}
    ${(a.problemas || []).length ? `<div><span class="peq muted">Problemas prováveis (do que foi visto)</span><ul style="margin:2px 0 0;padding-left:18px">${a.problemas.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div>` : ""}
    ${a.sistema_sugerido ? `<div><span class="peq muted">Sistema que a NEXO faria</span><div>${esc(a.sistema_sugerido)}</div></div>` : ""}
    ${a.projeto_referencia ? `<div><span class="peq muted">Projeto de referência (só para você)</span><div>${esc(PROJ_NEXO[a.projeto_referencia] || a.projeto_referencia)}</div></div>` : ""}
    ${a.abordagem ? `<div><span class="peq muted">Melhor abordagem</span><div class="t2">${esc(a.abordagem)}</div></div>` : ""}
    ${a.proxima_acao ? `<div><span class="peq muted">Próxima ação</span><div><b>${esc(a.proxima_acao)}</b></div></div>` : ""}
  </div>`;
}

// Próxima rodada do robô (seg. a sáb., 06:10 manhã, 12:10 tarde, 18:10 noite) e quais campanhas entram nela.
function proximaRodadaProspect() {
  const agora = new Date(), sp = new Date(agora.toLocaleString("en-US", { timeZone: FUSO })), dif = agora - sp;
  for (let d = 0; d < 8; d++) for (const [h, m, t] of [[6, 10, "manha"], [12, 10, "tarde"], [18, 10, "noite"]]) {
    const n = new Date(sp); n.setDate(n.getDate() + d); n.setHours(h, m, 0, 0);
    const dia = ((n.getDay() + 6) % 7) + 1;   // 1 = segunda … 7 = domingo
    if (n > sp && dia <= 6) return { quando: new Date(+n + dif), turno: t, dia };
  }
  return null;
}
// Rodadas das 06:10, 12:10 e 18:10: mostra se a entrega chegou e quando (pedido do Ricardo, 18/11/2026).
// O master tem os botões "Gravar agora" (traz o que a equipe já entregou) e "Rodar a busca agora" (rodada extra).
function quadroRodadas() {
  const r = S.rodadas; if (!r) return "";
  const hora = d => new Date(d).toLocaleString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
  const dia = d => { const x = new Date(d).toLocaleDateString("pt-BR", { timeZone: FUSO }), hoje = new Date().toLocaleDateString("pt-BR", { timeZone: FUSO });
    return x === hoje ? "hoje" : new Date(d).toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit" }); };
  const semAsMinhas = x => typeof abMinhaFalhou === "function" && abMinhaFalhou() && new Date(x.horario).getTime() === new Date(AB.dados.horario).getTime();
  const linha = x => {
    const [rot, cls] = semAsMinhas(x) ? ["Suas buscas não rodaram", "bad"] : { gravada: ["Chegou", "ok"], aguardando: ["Pesquisando", "info"], atrasada: ["Não chegou", "bad"] }[x.estado] || [x.estado, ""];
    const det = semAsMinhas(x) ? `Nenhuma das suas buscas deste horário rodou.${r.master ? " Use a Busca de emergência." : ""}` : x.estado === "gravada"
      ? `Gravada às ${hora(x.gravado_em)} · ${pl(x.empresas_novas, "empresa nova", "empresas novas")} para você${r.master && x.leads_novos != null ? ` · ${pl(x.leads_novos, "lead", "leads")} do Várzea` : ""}`
      : x.estado === "aguardando" ? "A equipe está pesquisando. A entrega chega em até 40 minutos."
      : `Passou do horário e a entrega não foi gravada.${r.master ? " Use os botões abaixo." : " A NEXO já foi avisada."}`;
    return `<div class="rd-l ${cls}"><b class="tnum">${hora(x.horario)}</b><span class="muted peq">${dia(x.horario)}</span>
      <span class="badge ${cls}"><span class="dot"></span>${rot}</span><span class="peq t2" style="flex:1 1 220px;min-width:0">${det}</span></div>`;
  };
  const atrasada = (r.rodadas || []).some(x => x.estado === "atrasada" || semAsMinhas(x));
  return `<section class="card stack"><div class="card-h" style="margin:0"><h2>Rodadas da equipe</h2><span class="muted peq">06:10 · 12:10 · 18:10</span></div>
    <div class="rd-lista">${(r.rodadas || []).map(linha).join("") || `<div class="muted peq">Nenhuma rodada ainda.</div>`}</div>
    ${r.master ? `<div class="rd-master${atrasada ? " alerta" : ""}"><div class="peq"><b>Master:</b> se uma rodada não chegou, grave o que a equipe já entregou. Se não houve entrega, peça uma rodada extra.</div>
      <div class="row"><button class="btn sm" data-rodada="gravar" title="Traz para o painel o que a equipe já entregou">${ic("check")}Gravar agora</button>
        <button class="btn sm" data-rodada="buscar" title="Faz uma rodada de busca fora dos 3 horários">${ic("bolt")}Rodar a busca agora</button></div>
      ${(r.pedidos || []).length ? `<div class="peq muted">Pedidos recentes: ${r.pedidos.map(p => `${p.acao === "rodada_gravar_pedida" ? "gravar" : "buscar"} às ${hora(p.em)}`).join(" · ")}</div>` : ""}</div>` : ""}
  </section>`;
}
async function pedirRodada(acao, b) {
  b.disabled = true;
  try {
    const sessao = (await sb.auth.getSession()).data.session;
    if (!sessao) throw new Error("Entre de novo no painel.");
    const r = await fetch(`${SUPABASE_URL}/functions/v1/nexo-rodada`, { method: "POST",
      headers: { Authorization: "Bearer " + sessao.access_token, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ acao }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || "Não deu para disparar agora.");
    toast(!d.disparado ? `Já está rodando (${d.motivo}).` : acao === "gravar" ? "Gravação disparada. Os leads aparecem em uns 3 minutos." : "Busca de emergência pedida para todos. A equipe começa em uns 2 minutos e entrega em uns 15.");
    try { S.rodadas = await rpc("nexo_rodada_status", { p_agente: S.agente }); } catch {}
  } catch (e) { toast(e.message || "Falhou.", true); }
  finally { b.disabled = false; }
}
function quadroAutomacao() {
  const o = S.oper;
  if (!o) return `<div class="alert">${ic("info")}<div>O quadro da automação aparece depois da atualização do banco (migração 20261117000000_nexo_prospect_automacao.sql).</div></div>`;
  const prox = proximaRodadaProspect(), nomesTurno = { manha: "manhã", tarde: "tarde", noite: "noite" };
  const daVez = prox ? (o.campanhas || []).filter(c => c.status === "ativa" && ((c.modo === "automatico" && (c.turnos || []).includes(prox.turno) && (c.dias || []).includes(prox.dia) && c.rodadas_sem_novas < 3) || c.pedida)) : [];
  const paradas = (o.campanhas || []).filter(c => c.status === "ativa" && c.modo === "automatico" && c.rodadas_sem_novas >= 3);
  const h = o.hoje || {}, em = o.empresas || {};
  // O selo não pode dizer "sem erro" com rodada vermelha embaixo: se o robô cai antes de registrar o erro, só as rodadas mostram (23/11/2026).
  const atrasadas = ((S.rodadas && S.rodadas.rodadas) || []).filter(x => x.estado === "atrasada").length;
  const k = (n, v, sub) => `<div class="auto-k"><span>${n}</span><b class="num">${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  return `<section class="card stack"><div class="card-h" style="margin:0"><h2>Automação</h2>
      <span class="badge ${atrasadas || (typeof abMinhaFalhou === "function" && abMinhaFalhou()) ? "bad" : o.erros && o.erros.length ? "warn" : "ok"}"><span class="dot"></span>${typeof abMinhaFalhou === "function" && abMinhaFalhou() ? "Uma busca não rodou" : atrasadas ? pl(atrasadas, "rodada não chegou", "rodadas não chegaram") : o.erros && o.erros.length ? pl(o.erros.length, "aviso", "avisos") + " em 48 h" : "Rodando sem erro"}</span></div>
    <div class="auto-grid">
      ${k("Pesquisas hoje", h.rodadas || 0, `${h.buscas || 0} buscas`)}
      ${k("Encontradas hoje", h.encontradas || 0, `${h.novas || 0} novas`)}
      ${k("Aprovadas", em.aprovadas || 0, "nota 45 ou mais")}
      ${k("Descartadas", (o.rejeitadas_hoje || 0) + (em.descartadas || 0), `${o.rejeitadas_hoje || 0} hoje pelo código`)}
      ${k("Mensagens prontas", o.mensagens_prontas || 0, "esperando você")}
      ${k("Dúvidas", em.com_duvida || 0, "para você responder")}
    </div>
    <div class="auto-prox">${ic("cal")}<div>${prox ? `<b>Próxima rodada: ${prox.quando.toLocaleString("pt-BR", { timeZone: FUSO, weekday: "long", hour: "2-digit", minute: "2-digit" })}</b> (${nomesTurno[prox.turno]})
      <div class="peq t2">${daVez.length ? "Entram: " + daVez.map(c => esc(c.nome)).join(", ") : "Nenhuma busca neste turno."}</div>` : "Sem rodada prevista."}
      <div class="peq muted">Última rodada: ${o.ultima_rodada ? quando(o.ultima_rodada) : "ainda não houve"}. Pode atrasar alguns minutos.</div></div></div>
    <details class="auto-det"><summary>Buscas em execução (${(o.campanhas || []).filter(c => c.status === "ativa").length})</summary>
      <div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>Busca</th><th>Turno</th><th>Pesquisas hoje</th><th>Última pesquisa</th><th>Situação</th></tr></thead><tbody>
      ${(o.campanhas || []).map(c => `<tr><td>${esc(c.nome)}</td><td>${c.modo === "automatico" ? (c.turnos || []).map(t => nomesTurno[t] || t).join(", ") : "manual"}</td>
        <td class="tnum">${c.buscas_hoje} de ${c.limite}</td><td>${c.ultima ? quando(c.ultima) : "–"}</td>
        <td>${c.status !== "ativa" ? `<span class="badge">${esc(c.status)}</span>` : c.rodadas_sem_novas >= 3 ? `<span class="badge warn">parada por economia</span>` : c.pedida ? `<span class="badge info">pesquisa pedida</span>` : `<span class="badge ok">no ar</span>`}</td></tr>`).join("")}
      </tbody></table></div></details>
    ${paradas.length ? `<div class="alert warn">${ic("alert")}<div><b>${paradas.map(c => esc(c.nome)).join(", ")}</b> ${paradas.length > 1 ? "pararam" : "parou"} por economia: 3 rodadas seguidas sem empresa nova. Ajuste os filtros em Buscas para voltar.</div></div>` : ""}
    ${(o.erros || []).length ? `<details class="auto-det"><summary>Avisos e erros (48 h)</summary><div class="list" style="margin-top:6px">${o.erros.map(x => `<div class="peq" style="padding:6px 0;border-top:1px solid var(--border)"><span class="muted">${quando(x.em)}</span> · <b>${esc(x.acao.replace(/_/g, " "))}</b> ${esc(x.texto || "")}</div>`).join("")}</div></details>` : ""}
  </section>`;
}

function abaOportunidade(a, e, camps) {
  if (!camps.length) { a.innerHTML = `<div class="muted">Sem busca ligada.</div>`; return; }
  a.innerHTML = camps.map((k, i) => `<div class="stack" style="${i ? "border-top:1px solid var(--border);padding-top:16px" : ""}">
    <div class="row between"><h3>${esc(k.nome)}</h3>${k.prioridade ? `<span class="badge ${PRIO[k.prioridade][1]}">Prioridade ${PRIO[k.prioridade][0].toLowerCase()}</span>` : ""}</div>
    ${e.dados?.presenca_digital || e.presenca_digital ? `<div><div class="peq muted">Presença digital</div><div>${esc(e.dados?.presenca_digital || e.presenca_digital)}</div></div>` : ""}
    ${k.oportunidade ? `<div><div class="peq muted">Oportunidade</div><div style="font-weight:600">${esc(k.oportunidade)}</div></div>` : `<div class="alert">${ic("info")}<div>Sem oportunidade comprovada: o robô não achou evidência suficiente. Pesquise antes de abordar.</div></div>`}
    ${k.servico_recomendado ? `<div><div class="peq muted">Serviço recomendado</div><div>${esc(k.servico_recomendado)}${k.preco_sugerido_centavos ? ` · <b>${dinheiro(k.preco_sugerido_centavos, k.moeda)}</b>` : ""}</div></div>` : ""}
    ${k.justificativa ? `<div><div class="peq muted">Por quê</div><div class="t2">${esc(k.justificativa)}</div></div>` : ""}
    ${i === 0 ? blocoAnalise(e) : ""}
    ${(k.evidencias || []).length ? `<div><div class="peq muted">Evidências</div><ul style="margin:4px 0 0;padding-left:18px">${k.evidencias.map(v => `<li><a href="${hrefSeguro(v.onde)}" target="_blank" rel="noopener">${esc(v.o_que)}</a></li>`).join("")}</ul></div>` : ""}
    ${["pt", "en"].filter(l => k["mensagem_" + l]).map(l => `<div><div class="row between"><span class="peq muted">Mensagem em ${l === "pt" ? "português" : "inglês"}</span><button class="btn sm ghost" data-copiar="${i}:${l}">${ic("copy")}Copiar</button></div><div class="msg">${esc(textoPronto(k, l))}</div></div>`).join("")}
    ${mlSeletor(k, i)}
    ${k.oportunidade ? `<div class="row"><button class="btn sm" data-prop="${i}">${ic("copy")}Copiar proposta</button></div>` : ""}
  </div>`).join("") + (urlSegura(e.fonte_url) ? `<div class="peq muted" style="margin-top:10px">Fonte: <a href="${hrefSeguro(e.fonte_url)}" target="_blank" rel="noopener">${esc(e.fonte_url.replace(/^https?:\/\//, "").slice(0, 60))}</a></div>` : "");
  $$("[data-copiar]", a).forEach(b => b.onclick = () => { const [i, l] = b.dataset.copiar.split(":"); copiar(textoPronto(camps[i], l), "Mensagem"); });
  $$("[data-prop]", a).forEach(b => b.onclick = () => copiar(propostaTexto(e, camps[b.dataset.prop]), "Proposta"));
  mlLigarSeletores(a, e.id, camps);
}
const textoPronto = (k, l) => l === "pt" ? mlAplicar(cadMensagem(k.mensagem_pt, k.idioma), k) : mlAplicar(k["mensagem_" + l], { ...k, idioma: l });
function abaTarefas(a, f, pode) {
  const ts = f.tarefas || [];
  a.innerHTML = `${pode && !f._semCrm ? `<form class="row" id="novaT" style="align-items:flex-end"><label class="field grow"><span>Nova tarefa</span><input class="input" id="tTit" placeholder="Ex.: follow-up pelo WhatsApp" required></label>
      <label class="field"><span>Quando</span><input class="input" type="date" id="tData" value="${somaDias(2)}" required></label><button class="btn pri" type="submit">${ic("plus")}Criar</button></form>` : ""}
    <div class="list" style="margin-top:8px">${ts.map(t => `<div class="task"><button class="chk" role="checkbox" aria-checked="${t.feita}" data-t="${t.id}" ${pode ? "" : "disabled"} aria-label="Concluir">${t.feita ? ic("check") : ""}</button>
      <div class="grow"><div style="${t.feita ? "text-decoration:line-through;color:var(--muted)" : "font-weight:600"}">${esc(t.titulo)}</div><div class="peq ${!t.feita && t.vence_em < hoje() ? "" : "muted"}" style="${!t.feita && t.vence_em < hoje() ? "color:var(--bad)" : ""}">${t.feita ? "feita " + quando(t.feita_em) : (t.vence_em < hoje() ? "atrasada · " : "") + dataBR(t.vence_em)}</div></div></div>`).join("") || `<div class="muted peq" style="padding:10px 0">Nenhuma tarefa. Crie o próximo contato para não perder o timing.</div>`}</div>`;
  const nt = $("#novaT", a);
  if (nt) nt.onsubmit = async ev => { ev.preventDefault(); try { await rpc("nexo_prospect_salvar_tarefa", { p_empresa: f.empresa.id, p_id: null, p_titulo: $("#tTit", a).value, p_vence_em: $("#tData", a).value, p_campanha: f.campanhas?.[0]?.id || null }); toast("Tarefa criada."); await recarregarFicha(f.empresa.id); } catch (e) { toast(msgErro(e), true); } };
  $$("[data-t]", a).forEach(b => b.onclick = async () => { try { await rpc("nexo_prospect_concluir_tarefa", { p_tarefa: b.dataset.t, p_feita: b.getAttribute("aria-checked") !== "true" }); await recarregarFicha(f.empresa.id); } catch (e) { toast(msgErro(e), true); } });
}
function abaHistorico(a, f) {
  const nomes = { abordagem: "Contato feito", resposta: "Resposta recebida", proposta: "Proposta enviada", contrato: "Contrato fechado", nota: "Anotação", status: "Status alterado" };
  const h = f.historico || [];
  a.innerHTML = h.length ? `<div class="timeline">${h.map(x => `<div class="tl"><div class="row between"><b>${nomes[x.tipo] || esc(x.tipo)}${x.canal ? ` · ${esc(x.canal)}` : ""}${x.valor_centavos ? ` · ${dinheiro(x.valor_centavos, x.moeda)}` : ""}</b><span class="peq muted">${quando(x.em)}</span></div>${x.texto ? `<div class="t2 peq">${esc(x.texto)}</div>` : ""}</div>`).join("")}</div>`
    : `<div class="muted peq">Nada registrado ainda. Use os botões acima para registrar contatos, respostas e propostas.</div>`;
}
async function recarregarFicha(id) {
  await carregarTudo();
  let f;
  try { f = await rpc("nexo_prospect_ficha", { p_empresa: id }); }
  catch { const e0 = S.empresas.find(x => x.id === id); f = { empresa: e0, campanhas: e0?.campanhas || [], historico: [], tarefas: [], _semCrm: true }; }
  if (f.empresa) pintarFicha(f); if (["inicio", "crm", "tarefas"].includes(rotaAtual())) render();
}
// Guardar à mão o WhatsApp (e o Instagram) que você achou: o WhatsApp é o contato que mais vale, e o Instagram fica junto.
function modalContato(f, e) {
  abrirModal(`<div class="modal-h"><h2>Salvar contato</h2><p class="muted" style="margin:6px 0 0">${esc(e.nome)} · O WhatsApp é o contato que mais vale; se tiver os dois, salve juntos. Nada é enviado.</p></div>
    <form class="modal-b" id="mf">
      ${!e.whatsapp ? `<label class="field"><span>WhatsApp</span><input class="input" id="cWa" inputmode="tel" autocomplete="off" maxlength="200" placeholder="(45) 99999-0000 ou o link wa.me/…"><span class="peq muted">Cole o número ou o link do WhatsApp do perfil do Instagram (wa.me/…). O código tira o resto.</span></label>` : ""}
      ${!e.instagram ? `<label class="field"><span>Instagram</span><input class="input" id="cIg" autocomplete="off" maxlength="200" placeholder="@usuario ou o link do perfil"></label>` : ""}
    </form>
    <div class="modal-f"><button class="btn ghost" data-fechar>Cancelar</button><button class="btn pri" id="mSalvar">Salvar contato</button></div>`, m => {
    $("#mf", m).onsubmit = ev => { ev.preventDefault(); $("#mSalvar", m).click(); };
    $("#mSalvar", m).onclick = async () => {
      const wa = $("#cWa", m)?.value.trim() || null, ig = $("#cIg", m)?.value.trim() || null;
      if (!wa && !ig) { toast("Escreva o WhatsApp ou o Instagram.", true); return; }
      $("#mSalvar", m).disabled = true;
      try { await rpc("nexo_prospect_contato", { p_empresa: e.id, p_whatsapp: wa, p_instagram: ig }); fecharModal(); toast("Contato salvo."); await recarregarFicha(e.id); }
      catch (err) { $("#mSalvar", m).disabled = false; toast(msgErro(err), true); }
    };
  });
}
// O lead pediu para você voltar a falar com ele numa data: vira tarefa de retorno e o CRM destaca o lead até ela ser concluída.
function modalRetorno(f) {
  const e = f.empresa, k = f.campanhas?.[0] || {};
  if (S.faltaCrm) { toast("O retorno precisa da atualização do banco (migração do CRM).", true); return; }
  abrirModal(`<div class="modal-h"><h2>Pediu retorno</h2><p class="muted" style="margin:6px 0 0">${esc(e.nome)} · Marque o dia combinado. O lead fica em destaque em Clientes até você concluir o retorno.</p></div>
    <form class="modal-b" id="mf">
      <label class="field"><span>Retornar em</span><input class="input" type="date" id="retData" value="${somaDias(1)}" min="${hoje()}" required></label>
      <div class="row" style="gap:6px">${[["Amanhã", 1], ["Em 3 dias", 3], ["Semana que vem", 7], ["Em 15 dias", 15]].map(([n, d]) => `<button type="button" class="chip" data-dias="${d}">${n}</button>`).join("")}</div>
      <label class="field"><span>O que foi combinado (opcional)</span><input class="input" id="retObs" maxlength="140" placeholder="Ex.: ligar depois das 14h, quer ver o orçamento com o sócio"></label>
      <label class="row peq"><input type="checkbox" id="retHist" checked> Registrar no histórico como resposta do lead (o status passa para Respondeu)</label>
    </form>
    <div class="modal-f"><button class="btn ghost" data-fechar>Cancelar</button><button class="btn pri" id="mSalvar">${ic("cal")}Marcar retorno</button></div>`, m => {
    $$("[data-dias]", m).forEach(b => b.onclick = () => { $("#retData", m).value = somaDias(Number(b.dataset.dias)); });
    $("#mSalvar", m).onclick = async () => {
      const form = $("#mf", m); if (!form.reportValidity()) return;
      const data = $("#retData", m).value, obs = $("#retObs", m).value.trim();
      $("#mSalvar", m).disabled = true;
      try {
        if ($("#retHist", m).checked) await rpc("nexo_prospect_registrar", { p_empresa: e.id, p_campanha: k.id || null, p_tipo: "resposta", p_canal: null,
          p_texto: `Pediu retorno para ${dataBR(data)}${obs ? ". " + obs : ""}`, p_valor_centavos: null, p_moeda: null });
        await rpc("nexo_prospect_salvar_tarefa", { p_empresa: e.id, p_id: null, p_titulo: (obs ? `${RETORNO}: ${obs}` : RETORNO).slice(0, 200), p_vence_em: data, p_campanha: k.id || null });
        fecharModal(); toast(`Retorno marcado para ${dataBR(data)}.`); await recarregarFicha(e.id);
      } catch (err) { $("#mSalvar", m).disabled = false; toast(msgErro(err), true); }
    };
  });
}
function modalRegistro(f, tipo) {
  const e = f.empresa, k = f.campanhas?.[0] || {}, moeda = k.moeda || (e.pais === "US" ? "USD" : "BRL");
  const T = { abordagem: ["Registrar contato", "Conte por onde você falou com a empresa. O status passa para Abordado."], resposta: ["Registrar resposta", "O que a empresa respondeu? O status passa para Respondeu."],
    proposta: ["Registrar proposta", "Valor que você propôs. O status passa para Proposta."], contrato: ["Registrar contrato", "Valor fechado. Entra na receita do painel e o lead vira Cliente."], nota: ["Nova anotação", "Fica no histórico do lead."] }[tipo];
  abrirModal(`<div class="modal-h"><h2>${T[0]}</h2><p class="muted" style="margin:6px 0 0">${esc(e.nome)} · ${T[1]}</p></div>
    <form class="modal-b" id="mf">
      ${tipo === "abordagem" ? `<label class="field"><span>Canal</span><select class="select" id="rCanal">${CANAIS.map(([v, n]) => `<option value="${v}" ${(k.canal_abordagem || "whatsapp") === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}
      ${["proposta", "contrato"].includes(tipo) ? `<label class="field"><span>Valor (${moeda === "USD" ? "US$" : "R$"})</span><input class="input" id="rValor" inputmode="decimal" placeholder="0" value="${k.preco_sugerido_centavos ? k.preco_sugerido_centavos / 100 : ""}" ${tipo === "contrato" ? "required" : ""}><small>${tipo === "proposta" ? "Opcional. Vazio = proposta sem valor." : "Obrigatório."}</small></label>` : ""}
      <label class="field"><span>${tipo === "nota" ? "Anotação" : "Observação (opcional)"}</span><textarea class="textarea" id="rTexto" ${tipo === "nota" ? "required" : ""}></textarea></label>
      ${(tipo === "abordagem" || tipo === "proposta") && !S.faltaCrm ? `<label class="row peq"><input type="checkbox" id="rFollow" checked> Criar follow-up para <input class="input" type="date" id="rFData" value="${somaDias(tipo === "proposta" ? 3 : 2)}" style="width:auto;min-height:32px;height:32px"></label>` : ""}
    </form>
    <div class="modal-f"><button class="btn ghost" data-fechar>Cancelar</button><button class="btn pri" id="mSalvar">Salvar</button></div>`, m => {
    $("#mSalvar", m).onclick = async () => {
      const form = $("#mf", m); if (!form.reportValidity()) return;
      let valor = null; const vi = $("#rValor", m);
      if (vi && vi.value.trim()) { const n = numero(vi.value); if (!isFinite(n) || n <= 0) { toast("Valor inválido.", true); return; } valor = Math.round(n * 100); }
      $("#mSalvar", m).disabled = true;
      try {
        await rpc("nexo_prospect_registrar", { p_empresa: e.id, p_campanha: k.id || null, p_tipo: tipo, p_canal: $("#rCanal", m)?.value || null, p_texto: $("#rTexto", m).value || null, p_valor_centavos: valor, p_moeda: valor != null ? moeda : null });
        if ($("#rFollow", m)?.checked && !S.faltaCrm) await rpc("nexo_prospect_salvar_tarefa", { p_empresa: e.id, p_id: null, p_titulo: tipo === "proposta" ? "Confirmar recebimento da proposta" : "Follow-up da abordagem", p_vence_em: $("#rFData", m).value, p_campanha: k.id || null });
        fecharModal(); toast("Registrado."); await recarregarFicha(e.id);
      } catch (err) { $("#mSalvar", m).disabled = false; toast(msgErro(err), true); }
    };
  });
}

/* ============================================================ TAREFAS */
let tarefaFiltro = "hoje";
function vTarefas(el) {
  const h = hoje(), ab = S.tarefas.filter(t => !t.feita);
  const grupos = { hoje: ab.filter(t => t.vence_em <= h), proximas: ab.filter(t => t.vence_em > h), concluidas: S.tarefas.filter(t => t.feita) };
  el.innerHTML = `<div class="page-h"><div><h1>Tarefas</h1><p>Follow-ups e retornos. Crie tarefas na ficha de cada lead ou ao registrar um contato.</p></div></div>
    ${S.faltaCrm ? `<div class="alert warn">${ic("alert")}<div>As tarefas precisam da atualização do banco (migração do CRM). Depois de aplicada, esta tela passa a funcionar.</div></div>` : `
    <div class="tabs" role="tablist">${[["hoje", `Hoje e atrasadas (${grupos.hoje.length})`], ["proximas", `Próximas (${grupos.proximas.length})`], ["concluidas", `Concluídas (${grupos.concluidas.length})`]].map(([k, n]) => `<button role="tab" data-f="${k}" aria-selected="${tarefaFiltro === k}">${n}</button>`).join("")}</div>
    <div class="card" style="padding:6px 16px">${grupos[tarefaFiltro].map(t => `<div class="task"><button class="chk" role="checkbox" aria-checked="${t.feita}" data-t="${t.id}" aria-label="Concluir">${t.feita ? ic("check") : ""}</button>
      <div class="grow" data-emp="${t.empresa}" style="cursor:pointer"><div style="font-weight:600;${t.feita ? "text-decoration:line-through;color:var(--muted)" : ""}">${esc(t.titulo)}</div><div class="peq muted">${esc(t.empresa_nome)}</div></div>
      <span class="badge ${!t.feita && t.vence_em < h ? "bad" : !t.feita && t.vence_em === h ? "warn" : ""}">${t.feita ? "feita" : t.vence_em < h ? "atrasada · " + dataBR(t.vence_em) : t.vence_em === h ? "hoje" : dataBR(t.vence_em)}</span>
      ${!t.feita && t.whatsapp ? `<a class="btn sm icon ghost" data-copia-emp="${esc(t.empresa)}" href="https://wa.me/${esc(t.whatsapp)}" target="_blank" rel="noopener" aria-label="WhatsApp (copia a mensagem sugerida)">${ic("wa")}</a>
        <button class="btn sm icon ghost" data-copia-num="${esc(t.whatsapp)}" aria-label="Copiar número do WhatsApp" title="Copiar número">${ic("copy")}</button>` : ""}</div>`).join("")
      || `<div class="empty">${ursa(56)}<div>${tarefaFiltro === "hoje" ? "Tudo em dia por hoje." : tarefaFiltro === "proximas" ? "Nenhuma tarefa futura." : "Nenhuma tarefa concluída nos últimos 30 dias."}</div></div>`}</div>`}`;
  $$("[data-f]", el).forEach(b => b.onclick = () => { tarefaFiltro = b.dataset.f; vTarefas(el); });
  $$("[data-emp]", el).forEach(x => x.onclick = () => abrirFicha(x.dataset.emp));
  ligarCopiaNumero(el);
  $$("[data-copia-emp]", el).forEach(a => a.addEventListener("click", async () => {
    const msg = msgDe(S.empresas.find(x => x.id === a.dataset.copiaEmp)?.campanhas); if (!msg) return;
    const ok = await copiarTexto(msg); toast(ok ? "Mensagem copiada. Na conversa, é só colar (Ctrl+V)." : "O navegador bloqueou a cópia.", !ok);
  }));
  $$("[data-t]", el).forEach(b => b.onclick = async () => { try { await rpc("nexo_prospect_concluir_tarefa", { p_tarefa: b.dataset.t, p_feita: b.getAttribute("aria-checked") !== "true" }); await carregarTudo(); vTarefas(el); toast("Tarefa atualizada."); } catch (e) { toast(msgErro(e), true); } });
}

/* ============================================================ CAMPANHAS */
const STC = { ativa: ["Ativa", "ok"], pausada: ["Pausada", "warn"], encerrada: ["Encerrada", ""] };
const podeAdm = () => ["plataforma", "dono", "admin"].includes(S.papel);
function vCampanhas(el) {
  el.innerHTML = `<div class="page-h"><div><h1>Buscas</h1><p>O que o robô procura. Cada busca tem filtros, oferta, preço e agenda próprios.</p></div>
      <button class="btn pri" id="nova" ${podeAdm() ? "" : "disabled"}>${ic("plus")}Nova busca</button></div>
    <div class="alert">${ic("info")}<div>O robô pesquisa as buscas <b>ativas</b>: as automáticas na agenda escolhida e as manuais quando você clica em <b>Pedir pesquisa</b>. A pesquisa sai na rodada seguinte (06:10, 12:10 ou 18:10). Nada é enviado a ninguém.</div></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))">${S.campanhas.map(c => { const [st, cl] = STC[c.status] || [c.status, ""];
      const faltas = [!c.oferta && "oferta", !(c.moeda && c.preco_min_centavos != null) && "faixa de preço", !c.canal_abordagem && "canal"].filter(Boolean);
      return `<article class="card stack" data-c="${c.id}" style="gap:10px">
        <div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><div><h2>${esc(c.nome)}</h2><div class="peq muted">${esc(c.servico)}</div></div><span class="badge ${cl}"><span class="dot"></span>${st}</span></div>
        <div class="row">${c.modo === "automatico" ? `<span class="badge pri">${ic("cal")}Automática · ${pl((c.dias_semana || []).length, "dia", "dias")}</span>` : `<span class="badge">Manual</span>`}<span class="badge">${(c.paises || []).join(" + ")}</span><span class="badge">${c.idioma === "en" ? "Inglês" : "Português"}</span></div>
        <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px;text-align:center">
          <div><div class="num" style="font-size:20px">${c.empresas}</div><div class="peq muted">leads</div></div>
          <div><div class="num" style="font-size:20px">${c.prioritarias}</div><div class="peq muted">prioritários</div></div>
          <div><div class="num" style="font-size:20px">${c.buscas_7d ?? 0}</div><div class="peq muted">pesquisas 7 dias</div></div></div>
        ${c.pesquisa_pedida_em ? `<div class="alert" style="padding:8px 10px">${ic("info")}<div class="peq">Pesquisa pedida ${quando(c.pesquisa_pedida_em)}: sai na próxima rodada.</div></div>` : ""}
        ${c.modo === "automatico" && c.status === "ativa" && c.rodadas_sem_novas >= 3 ? `<div class="alert warn" style="padding:8px 10px">${ic("alert")}<div class="peq">Parada por economia: ${c.rodadas_sem_novas} rodadas sem empresa nova. Revise os filtros.</div></div>` : ""}
        ${faltas.length ? `<div class="peq" style="color:var(--warn)">Falta configurar: ${faltas.join(", ")}.</div>` : ""}
        <div class="row" style="margin-top:auto">
          ${c.status === "ativa" && !c.pesquisa_pedida_em ? `<button class="btn sm pri" data-pedir ${podeAdm() ? "" : "disabled"}>${ic("bolt")}Pedir pesquisa</button>` : ""}
          ${c.status === "ativa" ? `<button class="btn sm" data-st="pausada" ${podeAdm() ? "" : "disabled"}>${ic("pause")}Pausar</button>` : `<button class="btn sm" data-st="ativa" ${podeAdm() ? "" : "disabled"}>${ic("play")}${c.status === "encerrada" ? "Reabrir" : "Ativar"}</button>`}
          <button class="btn sm" data-ed ${podeAdm() ? "" : "disabled"}>${ic("edit")}Editar</button>
          <button class="btn sm ghost" data-leads>Ver leads</button>
          <button class="btn sm danger" data-ex style="margin-left:auto" aria-label="Excluir a busca ${esc(c.nome)}" ${podeAdm() ? "" : "disabled"}>${ic("trash")}Excluir</button>
        </div></article>`; }).join("") || `<div class="card"><div class="empty"><h2>Nenhuma busca</h2><button class="btn pri" id="nova2">Criar a primeira</button></div></div>`}</div>`;
  const nova = () => assistente(null);
  $("#nova").onclick = nova; $("#nova2") && ($("#nova2").onclick = nova);
  $$("[data-c]", el).forEach(card => {
    const c = S.campanhas.find(x => x.id === card.dataset.c);
    $("[data-ed]", card).onclick = () => assistente(c);
    $("[data-leads]", card).onclick = () => { S.crm.camp = c.id; location.hash = "#/crm"; };
    $("[data-ex]", card).onclick = () => { excluirBusca(c, el); document.querySelector("#modal [data-fechar]")?.focus(); };   // o foco entra na janela, em "Cancelar"
    const p = $("[data-pedir]", card);
    if (p) p.onclick = () => confirmar("Pedir pesquisa", `O robô pesquisa <b>${esc(c.nome)}</b> na próxima rodada (06:10, 12:10 ou 18:10), até ${c.limite_pesquisas_dia} buscas.`, async () => { await rpc("nexo_prospect_pedir_pesquisa", { p_campanha: c.id }); toast("Pedido registrado."); await carregarTudo(); vCampanhas(el); }, "Pedir pesquisa");
    $$("[data-st]", card).forEach(b => b.onclick = async () => { try { await rpc("nexo_prospect_status_campanha", { p_campanha: c.id, p_status: b.dataset.st }); toast(b.dataset.st === "ativa" ? "Busca ativa." : "Busca pausada."); await carregarTudo(); vCampanhas(el); } catch (e) { toast(msgErro(e), true); } });
  });
}
// Excluir busca (28/11/2026): o banco apaga a que está vazia e só esconde a que tem leads ou histórico, que ficam como estão.
function excluirBusca(c, el) {
  const guarda = c.empresas ? ` ${c.empresas === 1 ? "O lead dela continua" : `Os ${c.empresas} leads dela continuam`} em <b>Clientes</b>, com a análise, a mensagem e o histórico.` : " O que já estiver ligado a ela no histórico é mantido.";
  confirmar("Excluir busca?", `<b>${esc(c.nome)}</b> sai da lista e o robô não pesquisa mais por ela.${guarda} Pelo painel, não dá para desfazer.`, async () => {
    const r = await rpc("nexo_prospect_excluir_campanha", { p_campanha: c.id });
    if (S.crm.camp === c.id) S.crm.camp = "";
    S.campanhas = S.campanhas.filter(x => x.id !== c.id);
    if (rotaAtual() === "campanhas") vCampanhas(el);
    toast(r?.leads ? "Busca excluída. Os leads continuam em Clientes." : "Busca excluída.");
    await carregarTudo(); if (rotaAtual() === "campanhas") vCampanhas(el);
  }, "Excluir busca", true);
}

// Excluir contato (08/12/2026): o xizinho do card em Clientes e em Para enviar. Só dono e admin; "Não contatar" fica protegido (é a lista de quem pediu para parar).
const podeExcluirContato = e => podeAdm() && e.status !== "nao_contatar";
const xContato = e => podeExcluirContato(e) ? `<button type="button" class="kc-x" data-x-contato="${esc(e.id)}" draggable="false" aria-label="Excluir ${esc(e.nome)}" title="Excluir contato"><span aria-hidden="true">×</span></button>` : "";
function ligarXContato(el) {
  $$("[data-x-contato]", el).forEach(b => {
    ["click", "mousedown", "keydown", "dragstart"].forEach(t => b.addEventListener(t, ev => ev.stopPropagation()));
    b.addEventListener("click", () => { const e = S.empresas.find(x => x.id === b.dataset.xContato); if (e) { excluirContato(e); document.querySelector("#modal [data-fechar]")?.focus(); } });   // o foco entra na janela, em "Cancelar"
  });
}
function excluirContato(e) {
  const jaFalou = ["respondeu", "quente", "proposta", "cliente"].includes(e.status) ? ` <b>Esse contato já está em conversa ou negociação.</b>` : "";
  confirmar("Excluir contato?", `<b>${esc(e.nome)}</b> sai de Clientes, com o histórico, as tarefas e a mensagem pronta.${jaFalou} O robô pode achar essa empresa de novo mais tarde: para nunca mais abordar, marque <b>Não contatar</b>. Pelo painel, não dá para desfazer.`, async () => {
    await rpc("nexo_prospect_excluir_empresa", { p_empresa: e.id });
    S.empresas = S.empresas.filter(x => x.id !== e.id);
    S.tarefas = (S.tarefas || []).filter(t => t.empresa !== e.id);
    toast(`${e.nome}: contato excluído.`);
    pintarNav(); render();
  }, "Excluir contato", true);
}

function assistente(c0) {
  const c = c0 ? JSON.parse(JSON.stringify(c0)) : { nome: "", servico: "", modo: "manual", idioma: "pt", paises: ["BR"], estados: [], cidades: [], nichos: [], palavras_chave: [], palavras_negativas: [], fontes: ["busca_web", "instagram_publico", "site_da_empresa"], limite_pesquisas_dia: 10, dias_semana: [1, 2, 3, 4, 5], turnos: ["manha", "tarde", "noite"], custo_por_busca_centavos: 0 };
  let passo = 1;
  const P = [["O que você vende", "Serviço, oferta e para quem é."], ["Onde procurar", "Países, estados, cidades e idioma."], ["Como encontrar", "Nichos, palavras-chave e fontes."], ["Abordagem e execução", "Canal, preço e agenda."]];
  const ta = (id, v, ph) => `<textarea class="textarea" id="${id}" placeholder="${ph}">${esc((v || []).join("\n"))}</textarea>`;
  const ler = m => {
    const g = id => $("#" + id, m);
    if (passo === 1) Object.assign(c, { nome: g("aNome").value.trim(), servico: g("aServ").value.trim(), oferta: g("aOferta").value.trim(), cliente_ideal: g("aIdeal").value.trim(), problemas: g("aProb").value.trim() });
    if (passo === 2) Object.assign(c, { paises: $$("[data-pais][aria-pressed=true]", m).map(x => x.dataset.pais), estados: linhas(g("aEst").value), cidades: linhas(g("aCid").value), idioma: $("[data-idi][aria-pressed=true]", m)?.dataset.idi || "pt" });
    if (passo === 3) Object.assign(c, { nichos: linhas(g("aNic").value), palavras_chave: linhas(g("aPal").value), palavras_negativas: linhas(g("aNeg").value), fontes: $$("[data-fonte][aria-pressed=true]", m).map(x => x.dataset.fonte), limite_pesquisas_dia: Number(g("aLim").value || 0) });
    if (passo === 4) Object.assign(c, { canal_abordagem: g("aCanal").value, moeda: g("aMoeda").value || null, preco_min_centavos: g("aMin").value === "" ? null : Math.round(Number(g("aMin").value) * 100), preco_max_centavos: g("aMax").value === "" ? null : Math.round(Number(g("aMax").value) * 100), modo: $("[data-modo][aria-pressed=true]", m)?.dataset.modo || "manual", dias_semana: $$("[data-dia][aria-pressed=true]", m).map(x => Number(x.dataset.dia)), turnos: $$("[data-turno][aria-pressed=true]", m).map(x => x.dataset.turno), custo_por_busca_centavos: Math.round(Number(g("aCusto").value || 0) * 100) });
  };
  const valida = () => {
    if (passo === 1 && (!c.nome || !c.servico)) return "Preencha o nome e o serviço.";
    if (passo === 2 && !c.paises.length) return "Escolha ao menos um país.";
    if (passo === 3 && !c.fontes.length) return "Escolha ao menos uma fonte.";
    if (passo === 3 && (c.limite_pesquisas_dia < 0 || c.limite_pesquisas_dia > 200)) return "Limite de 0 a 200 buscas por dia.";
    if (passo === 4 && (c.preco_min_centavos != null || c.preco_max_centavos != null) && !c.moeda) return "Escolha a moeda do preço.";
    if (passo === 4 && c.preco_min_centavos != null && c.preco_max_centavos != null && c.preco_min_centavos > c.preco_max_centavos) return "O preço mínimo está maior que o máximo.";
    if (passo === 4 && c.modo === "automatico" && (!c.dias_semana.length || !c.turnos.length)) return "No modo automático, escolha dias e horários.";
    return "";
  };
  const corpo = () => {
    if (passo === 1) return `<label class="field"><span>Nome da busca</span><input class="input" id="aNome" maxlength="80" value="${esc(c.nome)}" placeholder="Ex.: Sites para clínicas"></label>
      <label class="field"><span>Serviço oferecido</span><input class="input" id="aServ" maxlength="160" value="${esc(c.servico)}" placeholder="Ex.: Criação de sites"></label>
      <label class="field"><span>Oferta e benefício</span><textarea class="textarea" id="aOferta" placeholder="O que você entrega e por que vale a pena. A mensagem do robô usa isto.">${esc(c.oferta || "")}</textarea></label>
      <label class="field"><span>Cliente ideal</span><textarea class="textarea" id="aIdeal" placeholder="Que tipo de empresa você quer atender?">${esc(c.cliente_ideal || "")}</textarea></label>
      <label class="field"><span>Problemas que você resolve</span><textarea class="textarea" id="aProb" placeholder="O que essa empresa perde sem o seu serviço?">${esc(c.problemas || "")}</textarea></label>`;
    if (passo === 2) return `<div class="field"><span>Países</span><div class="chips">${[["BR", "Brasil"], ["US", "Estados Unidos"]].map(([k, n]) => `<button type="button" class="chip" data-pais="${k}" aria-pressed="${c.paises.includes(k)}">${n}</button>`).join("")}</div></div>
      <label class="field"><span>Estados</span>${ta("aEst", c.estados, "Um por linha. Vazio = país inteiro.\nPR\nFlorida")}</label>
      <label class="field"><span>Cidades</span>${ta("aCid", c.cidades, "Uma por linha. Vazio = estado inteiro.\nCuritiba")}</label>
      <div class="field"><span>Idioma das mensagens</span><div class="chips">${[["pt", "Português"], ["en", "Inglês"]].map(([k, n]) => `<button type="button" class="chip" data-idi="${k}" data-grupo="idi" aria-pressed="${c.idioma === k}">${n}</button>`).join("")}</div></div>`;
    if (passo === 3) return `<label class="field"><span>Nichos</span>${ta("aNic", c.nichos, "Um por linha.\nclínicas\nrestaurantes")}</label>
      <label class="field"><span>Palavras-chave</span>${ta("aPal", c.palavras_chave, "Sinais de oportunidade.\nsem site\nlink na bio")}</label>
      <label class="field"><span>Palavras negativas</span>${ta("aNeg", c.palavras_negativas, "Quem descartar.\nfranquia nacional")}<small>Empresas com essas palavras são ignoradas.</small></label>
      <div class="field"><span>Fontes autorizadas</span><div class="chips">${FONTES.map(([k, n]) => `<button type="button" class="chip" data-fonte="${k}" aria-pressed="${(c.fontes || []).includes(k)}">${n}</button>`).join("")}</div><small>Só fontes públicas, sem login.</small></div>
      <label class="field"><span>Limite de buscas por dia</span><input class="input" type="number" id="aLim" min="0" max="200" value="${c.limite_pesquisas_dia}" style="max-width:140px"></label>`;
    return `<label class="field"><span>Canal de abordagem</span><select class="select" id="aCanal"><option value="">Escolher</option>${CANAIS.filter(x => x[0] !== "telefone").map(([k, n]) => `<option value="${k}" ${c.canal_abordagem === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <div class="row" style="align-items:flex-end"><label class="field" style="flex:1 1 120px"><span>Moeda</span><select class="select" id="aMoeda"><option value="">Sem preço</option><option value="BRL" ${c.moeda === "BRL" ? "selected" : ""}>R$ real</option><option value="USD" ${c.moeda === "USD" ? "selected" : ""}>US$ dólar</option></select></label>
        <label class="field" style="flex:1 1 110px"><span>Preço mínimo</span><input class="input" type="number" min="0" id="aMin" value="${c.preco_min_centavos != null ? c.preco_min_centavos / 100 : ""}"></label>
        <label class="field" style="flex:1 1 110px"><span>Preço máximo</span><input class="input" type="number" min="0" id="aMax" value="${c.preco_max_centavos != null ? c.preco_max_centavos / 100 : ""}"></label></div>
      <small class="muted">Sem faixa, o robô não sugere preço.</small>
      <div class="field"><span>Execução</span><div class="chips">${[["manual", "Manual (eu peço)"], ["automatico", "Automática (na agenda)"]].map(([k, n]) => { const tr = k === "automatico" && !planoTem("prospect_ia", S.empresaId) && c.modo !== "automatico";
        return `<button type="button" class="chip" data-modo="${k}" data-grupo="modo" aria-pressed="${c.modo === k}" ${tr ? `disabled title="Disponível no plano ${PLANO_DE.prospect_ia}"` : ""}>${n}${tr ? ` · plano ${PLANO_DE.prospect_ia}` : ""}</button>`; }).join("")}</div></div>
      <div id="aAgenda" class="stack" ${c.modo === "automatico" ? "" : "hidden"}><div class="chips">${DIAS.map(([d, n]) => `<button type="button" class="chip" data-dia="${d}" aria-pressed="${(c.dias_semana || []).includes(d)}">${n}</button>`).join("")}</div>
        <div class="chips">${TURNOS.map(([t, n]) => `<button type="button" class="chip" data-turno="${t}" aria-pressed="${(c.turnos || []).includes(t)}">${n}</button>`).join("")}</div>
        <small class="muted">3 rodadas seguidas sem empresa nova param a busca até você editar os filtros.</small></div>
      <label class="field"><span>Custo estimado por busca (R$)</span><input class="input" type="number" min="0" step="0.01" id="aCusto" value="${((c.custo_por_busca_centavos || 0) / 100).toFixed(2)}" style="max-width:160px"><small>A rotina do Claude já está no seu plano: R$ 0,00.</small></label>`;
  };
  const desenhar = () => abrirModal(`<div class="modal-h"><div class="steps">${P.map((_, i) => `<i class="${i < passo ? "on" : ""}"></i>`).join("")}</div>
      <div class="peq muted">Passo ${passo} de 4</div><h2>${P[passo - 1][0]}</h2><p class="muted" style="margin:4px 0 0">${P[passo - 1][1]}</p></div>
    <div class="modal-b">${corpo()}</div>
    <div class="modal-f"><button class="btn ghost" ${passo === 1 ? "data-fechar" : 'id="aVolta"'}>${passo === 1 ? "Cancelar" : "Voltar"}</button><button class="btn pri" id="aSeg">${passo === 4 ? (c.id ? "Salvar alterações" : "Criar busca") : "Continuar"}</button></div>`, m => {
    $$(".chip", m).forEach(b => b.onclick = () => { const g = b.dataset.grupo; if (g) $$(`[data-grupo="${g}"]`, m).forEach(x => x.setAttribute("aria-pressed", x === b)); else b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"); if (g === "modo") $("#aAgenda", m).hidden = b.dataset.modo !== "automatico"; });
    $("#aVolta", m) && ($("#aVolta", m).onclick = () => { ler(m); passo--; desenhar(); });
    $("#aSeg", m).onclick = async () => {
      ler(m); const erro = valida(); if (erro) { toast(erro, true); return; }
      if (passo < 4) { passo++; desenhar(); return; }
      $("#aSeg", m).disabled = true;
      const dados = { nome: c.nome, servico: c.servico, modo: c.modo, idioma: c.idioma, limite_pesquisas_dia: c.limite_pesquisas_dia, paises: c.paises, estados: c.estados, cidades: c.cidades, nichos: c.nichos, palavras_chave: c.palavras_chave, palavras_negativas: c.palavras_negativas, fontes: c.fontes, cliente_ideal: c.cliente_ideal || "", problemas: c.problemas || "", oferta: c.oferta || "", canal_abordagem: c.canal_abordagem || "", moeda: c.moeda || "", preco_min_centavos: c.preco_min_centavos ?? "", preco_max_centavos: c.preco_max_centavos ?? "", dias_semana: c.dias_semana, turnos: c.turnos, custo_por_busca_centavos: c.custo_por_busca_centavos || 0 };
      try { await rpc("nexo_prospect_salvar_campanha", { p_agente: S.agente, p_id: c.id || null, p_dados: dados }); fecharModal(); toast(c.id ? "Busca salva." : "Busca criada. Ative quando quiser que o robô pesquise."); await carregarTudo(); if (rotaAtual() === "campanhas") vCampanhas($("#main")); }
      catch (e) { $("#aSeg", m).disabled = false; toast(msgErro(e), true); }
    };
  });
  desenhar();
}

/* ============================================================ AJUDA */
function vAjuda(el) {
  el.innerHTML = `<div class="page-h"><div><h1>Ajuda</h1><p>Como a área de Vendas trabalha e o que ela nunca faz.</p></div></div>
    ${fala("Eu procuro as empresas e preparo a mensagem. <b>Quem decide e envia é você</b>: nada sai daqui sozinho.", 60)}
    <div class="grid g-2">
      <div class="card stack"><h2>Como funciona</h2>
        <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px" class="t2">
          <li><b>Busca:</b> você diz o que vende, onde e para quem.</li>
          <li><b>Pesquisa:</b> nas rodadas de 06:10, 12:10 e 18:10, o robô procura empresas em fontes públicas.</li>
          <li><b>Conferência:</b> o código só aceita empresa com fonte, só guarda contato comercial público e calcula a nota (0 a 100).</li>
          <li><b>Clientes:</b> você vê a oportunidade, a evidência e a mensagem pronta. Revisa, copia e envia pelo seu canal.</li>
          <li><b>Acompanhamento:</b> registre contatos, propostas e contratos; crie follow-ups. O painel mostra o funil e a receita.</li></ol></div>
      <div class="card stack"><h2>O que ele nunca faz</h2>
        <ul style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px" class="t2">
          <li>Enviar mensagem sozinho.</li><li>Inventar oportunidade, cliente, número ou preço.</li>
          <li>Guardar celular ou e-mail pessoal.</li><li>Entrar logado em Instagram ou outra rede.</li>
          <li>Sugerir preço fora da faixa que você definiu.</li></ul></div>
      <div class="card stack"><h2>Nota e prioridade</h2><p class="t2" style="margin:0">A nota soma contato disponível (até 30), evidências (até 30), oportunidade comprovada (20), atividade recente (15) e segmento identificado (5). <b>Alta</b> a partir de 70, <b>média</b> de 45 a 69.</p></div>
      <div class="card stack"><h2>Glossário</h2><dl class="t2" style="margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 14px">
        <dt><b>Lead</b></dt><dd style="margin:0">Empresa encontrada pelo robô.</dd><dt><b>Evidência</b></dt><dd style="margin:0">O que foi visto e o link onde foi visto.</dd>
        <dt><b>Follow-up</b></dt><dd style="margin:0">Retorno combinado com data.</dd><dt><b>Duplicado</b></dt><dd style="margin:0">Nome parecido na mesma cidade; confira antes de abordar.</dd></dl></div>
    </div>`;
}

/* ============================================================ login e início */
let expVideo = null;
function mostrarLogin() { $("#telaApp").classList.add("oculto"); $("#telaLogin").classList.remove("oculto");
  if (typeof explicadorMontar === "function") expVideo = explicadorMontar($("#explicador"), { base: "" }) || expVideo; }
contaLigarLogin($("#formLogin"), $("#lEmail"));
$("#formLogin").onsubmit = async ev => {
  ev.preventDefault(); $("#lErro").textContent = ""; $("#lEntrar").disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: $("#lEmail").value.trim(), password: $("#lSenha").value });
  $("#lEntrar").disabled = false;
  if (error) { $("#lErro").textContent = msgErro(error); return; }
  iniciar();
};
// Logo e cores: a mesma janela do NEXO System (assets/aparencia.js), com o contexto do Prospect.
window.AP_CTX = { agente: () => S.agente, logo: () => S.logo, guardarLogo: v => { S.logo = v; }, aviso: m => toast(m) };
$$("[data-marca]").forEach(b => b.addEventListener("click", abrirAparencia));
$$("[data-sair]").forEach(b => b.onclick = async () => { S.saindo = true; await sb.auth.signOut(); location.reload(); });
if (sb?.auth?.onAuthStateChange) sb.auth.onAuthStateChange(evento => { if (evento === "SIGNED_OUT") sessaoAcabou(); });
try { if (sessionStorage.getItem("prospect.sessaoAcabou")) { sessionStorage.removeItem("prospect.sessaoAcabou"); $("#lErro").textContent = "Sua sessão acabou. Entre de novo."; } } catch {}
async function iniciar() {
  $$("[data-logo]").forEach(x => x.innerHTML = LOGO); $$("[data-ic]").forEach(x => x.outerHTML = ic(x.dataset.ic));
  $$("[data-ursa]").forEach(x => x.innerHTML = URSA_SVG);
  if (!MOCK) { const { data } = await sb.auth.getSession(); if (!data.session) { mostrarLogin(); return; } }
  if (!MOCK) await contaPosLogin();   // aceita convites e termina cadastro pendente (assets/conta.js)
  const ctx = await rpc("nexo_contexto");
  S.email = ctx.email || "";
  try { const { data } = await sb.auth.getSession(); S.nome = data.session?.user?.user_metadata?.full_name || ""; } catch { S.nome = ""; }
  // Qual empresa abre em Vendas. O Master enxerga todas: abre sempre a da casa (NEXO Inteligência), e só vê a de
  // um cliente pelo botão "Ver o painel deste cliente" da ficha, com aviso na tela. Cliente só tem a própria empresa (o banco já filtra).
  const comVendas = (ctx.empresas || []).filter(e => (e.agentes || []).some(a => a.slug === "prospect"));
  let escolhida = null;
  if (ctx.plataforma) { try { escolhida = sessionStorage.getItem("vendas.empresa"); } catch {} }
  const emp = comVendas.find(e => e.id === escolhida)
    || (ctx.plataforma ? comVendas.find(e => e.slug === "nexo-inteligencia") : null)
    || comVendas.find(e => e.papel === "dono") || comVendas[0];
  S.master = !!ctx.plataforma; S.casa = emp?.slug === "nexo-inteligencia";
  $("#telaLogin").classList.add("oculto"); $("#telaApp").classList.remove("oculto"); expVideo?.parar();
  $("#quem").textContent = S.email;
  if (!emp) { $("#main").innerHTML = `<div class="card"><div class="empty"><h2>Sem acesso à área de Vendas</h2><p class="muted" style="margin:0;max-width:440px">O login ${esc(S.email)} ainda não está liberado no Nexo Prospect. Peça à NEXO para liberar este e-mail. Se acabaram de liberar, atualize a página.</p></div></div>`; return; }
  S.agente = emp.agentes.find(a => a.slug === "prospect").id; S.papel = emp.papel; S.empresaId = emp.id; S.empresaNome = emp.nome;
  if (emp.papel === "vendedora") return vendedoraAbrir();   // não carrega nada das outras telas (e o banco recusaria)
  Suporte.iniciar({ produto: "Vendas", onca: { nome: "Faro", img: "assets/equipe/faro-rosto.webp" }, rpc, nome: () => S.nome,
    empresa: () => emp.nome, abas: ["inicio", "crm", "tarefas", "campanhas", "ajuda"], ir: k => { location.hash = "#/" + k; } });
  if (["plataforma", "dono", "admin"].includes(emp.papel)) { const be = $("#btnEquipeP"); be.classList.remove("oculto"); be.onclick = () => abrirEquipe(emp.id, emp.nome); }
  await planoCarregar(S.empresaId);
  if (await mpRetornoPagamento()) location.hash = "#/plano";   // volta do checkout da InfinitePay: confere o pagamento e abre Meu plano
  if (sdrVisivel() && !MODS.includes(MOD_SDR)) { MODS.splice(MODS.length - 1, 0, MOD_CONV, MOD_SDR, MOD_CANAIS); cvIniciar(); }
  if (S.master && !MODS.includes(MOD_MASTER)) MODS.push(MOD_MASTER);
  rpc("nexo_resumo", { p_agente: S.agente }).then(r => { S.logo = r?.identidade?.logo_painel || null; aplicarLogo(); }).catch(() => aplicarLogo());
  try { S.crm.vista = localStorage.getItem("prospect.vista") || "kanban"; } catch {}
  $("#main").innerHTML = `<div class="sk" style="height:34px;width:260px"></div><div class="grid g-kpi">${"<div class='sk' style='height:92px'></div>".repeat(5)}</div><div class="sk" style="height:280px"></div>`;
  try { await carregarTudo(); } catch (e) { $("#main").innerHTML = `<div class="alert warn">${ic("alert")}<div>${esc(msgErro(e))}</div></div>`; return; }
  if (ROD.dados && !MODS.includes(MOD_RODIZIO)) MODS.splice(MODS.findIndex(m => m[0] === "plano"), 0, MOD_RODIZIO);
  pintarNav(); render(); fichaDoLink();
  // Master olhando a empresa de um cliente: aviso fixo no topo, para não confundir com a NEXO.
  if (ctx.plataforma && emp.slug !== "nexo-inteligencia") {
    document.body.insertAdjacentHTML("afterbegin", `<div class="aviso-cliente" role="status">Você está vendo a empresa <b>${esc(emp.nome)}</b>, que é cliente. Tudo o que mudar aqui muda para ela. <button type="button" id="voltarNexo">Voltar para a NEXO</button></div>`);
    $("#voltarNexo").onclick = () => { try { sessionStorage.removeItem("vendas.empresa"); } catch {} location.reload(); };
  }
}
window.__prospect = { mock(fn) { MOCK = fn; return iniciar(); }, estado: S };
$$("[data-ursa]").forEach(x => x.innerHTML = URSA_SVG);
if (sb) iniciar(); else { mostrarLogin(); $("#lErro").textContent = "Não deu para carregar o sistema de login. Verifique a internet."; }
