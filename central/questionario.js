/* Página que o cliente abre pelo link, sem senha, para responder o questionário de implantação (onboarding, Fase 4).
   O código do link vem depois do # (não vai para o servidor de páginas). Pode salvar e continuar depois; depois de enviar, só a NEXO reabre.
   Banco: nexo360_questionario, nexo360_questionario_salvar. As perguntas estão em perguntas.js. */
"use strict";
const sb = window.supabase.createClient("https://rtjcvvjmmljizkjnztlb.supabase.co", "sb_publishable_wInsjqMkI_MVpK8zJFbfeg_A-SPDB6y",   // chave pública
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
let D = null, mexeu = false;

const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const codigo = () => location.hash.slice(1).trim();
async function rpc(nome, args) { const { data, error } = await sb.rpc(nome, args); if (error) throw error; return data; }
function avisar(t, ruim) { const d = document.createElement("div"); d.className = "toast" + (ruim ? " ruim" : ""); d.setAttribute("role", ruim ? "alert" : "status"); d.textContent = t; $("#avisos").append(d); setTimeout(() => d.remove(), 4000); }
function recado(titulo, texto, tentar) {
  $("#app").innerHTML = `<div class="aviso-tela"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p>${tentar ? `<button class="btn pri" data-recarregar>Tentar de novo</button>` : ""}</div>`;
}
const CURTAS = ["razao_social", "cnpj", "telefone", "email", "site", "instagram", "horario", "melhor_horario"];

function campo([k, pergunta, dica]) {
  const v = D.respostas[k] || "", id = "q-" + k;
  const extra = k === "email" ? 'type="email"' : k === "telefone" ? 'type="tel"' : k === "site" ? 'type="url" placeholder="https://"' : 'type="text"';
  return `<div class="pergunta"><label for="${id}">${esc(pergunta)}${dica ? `<small>${esc(dica)}</small>` : ""}</label>
    ${CURTAS.includes(k) ? `<input id="${id}" name="${k}" ${extra} maxlength="300" value="${esc(v)}" autocomplete="off">` : `<textarea id="${id}" name="${k}" maxlength="2000">${esc(v)}</textarea>`}</div>`;
}
function desenhar() {
  if (D.status === "respondido") {
    $("#app").innerHTML = `<h1>${esc(D.empresa)}</h1><div class="enviado"><b>Respostas enviadas. Obrigado!</b><p>A equipe da NEXO já recebeu. Se precisar mudar alguma coisa, é só avisar.</p></div>
      <section><h2>O que você respondeu</h2><dl class="lido">${PERGUNTAS.flatMap(([, l]) => l).filter(p => D.respostas[p[0]]).map(([k, p]) => `<dt>${esc(p)}</dt><dd>${esc(D.respostas[k])}</dd>`).join("")}</dl></section>`;
    return;
  }
  $("#app").innerHTML = `<h1>${esc(D.empresa)}</h1><p class="sub">Para começarmos o trabalho, conte um pouco sobre a empresa. Leva uns 10 minutos. Responda o que souber: dá para salvar e continuar depois.</p>
    <form id="q">${PERGUNTAS.map(([titulo, l]) => `<fieldset class="bloco"><h2>${esc(titulo)}</h2>${l.map(campo).join("")}</fieldset>`).join("")}
    <div class="acoes"><button type="button" class="btn" data-salvar>Salvar e continuar depois</button><button class="btn pri">Enviar respostas</button></div>
    <p class="salvo" id="salvo" role="status"></p></form>`;
}
const respostas = () => Object.fromEntries(PERGUNTAS_CHAVES.map(k => [k, ($(`[name="${k}"]`)?.value || "").trim()]).filter(([, v]) => v));

async function carregar() {
  if (!/^[0-9a-f]{64}$/.test(codigo())) return recado("Link incompleto", "Abra o link inteiro que a NEXO mandou para você.");
  try { D = await rpc("nexo360_questionario", { p_token: codigo() }); }
  catch (e) {
    if (String(e?.message).includes("link_nao_vale")) return recado("Este link não vale mais", "Peça um link novo para a NEXO.");
    return recado("Não carregou", "Confira a internet e tente de novo.", true);
  }
  D.respostas = D.respostas || {};
  mexeu = false;
  desenhar();
}
async function gravar(enviar, botao) {
  const r = respostas();
  if (enviar && !Object.keys(r).length) return avisar("Responda pelo menos uma pergunta.", true);
  botao.disabled = true;
  try { await rpc("nexo360_questionario_salvar", { p_token: codigo(), p_respostas: r, p_enviar: enviar }); }
  catch (e) {
    botao.disabled = false;
    const m = String(e?.message);
    if (/ja_enviado|link_nao_vale/.test(m)) { avisar("Este questionário já foi enviado."); return carregar(); }
    return avisar("Não salvou. Confira a internet e tente de novo.", true);
  }
  D.respostas = r; mexeu = false; botao.disabled = false;
  if (enviar) { D.status = "respondido"; desenhar(); scrollTo(0, 0); return avisar("Respostas enviadas."); }
  $("#salvo").textContent = "Salvo às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + ". Pode fechar e voltar pelo mesmo link.";
  avisar("Salvo.");
}

document.addEventListener("click", ev => {
  if (ev.target.closest("[data-recarregar]")) return carregar();
  const b = ev.target.closest("[data-salvar]");
  if (b) gravar(false, b);
});
document.addEventListener("submit", ev => {
  ev.preventDefault();
  if (!confirm("Enviar as respostas para a NEXO? Depois de enviar, para mudar é só pedir para a equipe.")) return;
  gravar(true, ev.target.querySelector(".btn.pri"));
});
document.addEventListener("input", () => { mexeu = true; });
window.addEventListener("beforeunload", ev => { if (mexeu) { ev.preventDefault(); ev.returnValue = ""; } });
window.addEventListener("hashchange", carregar);
carregar();
