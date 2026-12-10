/* Página que o cliente abre pelo link, sem senha: vê os posts dele e toca em Aprovar ou Pedir ajuste.
   O código do link vem depois do # (não vai para o servidor de páginas). Banco: nexo360_aprovacao, nexo360_aprovacao_arte, nexo360_responder. */
"use strict";
const sb = window.supabase.createClient("https://rtjcvvjmmljizkjnztlb.supabase.co", "sb_publishable_wInsjqMkI_MVpK8zJFbfeg_A-SPDB6y",   // chave pública
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const TIPOS = { post: "Post", carrossel: "Carrossel", reel: "Reel", story: "Story" };
let D = null;

const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dataBR = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";
const codigo = () => location.hash.slice(1).trim();
async function rpc(nome, args) { const { data, error } = await sb.rpc(nome, args); if (error) throw error; return data; }
function avisar(t, ruim) { const d = document.createElement("div"); d.className = "toast" + (ruim ? " ruim" : ""); d.setAttribute("role", ruim ? "alert" : "status"); d.textContent = t; $("#avisos").append(d); setTimeout(() => d.remove(), 4000); }
function recado(titulo, texto, tentar) {
  $("#app").innerHTML = `<div class="aviso-tela"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p>${tentar ? `<button class="btn pri" data-recarregar>Tentar de novo</button>` : ""}</div>`;
}

const meta = p => `${TIPOS[p.tipo] || "Post"}${p.data ? " · para o dia " + dataBR(p.data) : ""}`;
function resposta(p) {
  return p.status === "aprovado" ? `<p class="resposta ok"><b>Aprovado.</b> Obrigado!</p>`
    : `<p class="resposta ajuste"><b>Ajuste pedido.</b>${p.recado ? " " + esc(p.recado) : ""}</p>`;
}
function cartao(p) {
  const id = esc(p.id);
  return `<article class="post" data-post="${id}">
    ${p.miniatura ? `<img class="arte" data-arte="${id}" src="${esc(p.miniatura)}" alt="Arte: ${esc(p.titulo)}">` : ""}
    <div class="corpo"><p class="meta">${meta(p)}</p><h2>${esc(p.titulo)}</h2>
    ${p.legenda ? `<p class="legenda">${esc(p.legenda)}</p>` : ""}
    ${/^https?:\/\//i.test(p.link || "") ? `<p><a target="_blank" rel="noopener noreferrer" href="${esc(p.link)}">Abrir o vídeo ou arquivo</a></p>` : ""}
    <div class="responder"><div class="botoes"><button class="btn pri" data-aprovar="${id}">Aprovar</button><button class="btn" data-ajustar="${id}">Pedir ajuste</button></div></div></div></article>`;
}
const respondido = p => `<li>${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="">` : ""}<div><p class="meta">${meta(p)}</p><h3>${esc(p.titulo)}</h3>${resposta(p)}</div></li>`;

function contar() {
  const n = D.posts.filter(p => p.status === "aprovar").length;
  $("#situacao").textContent = n ? `${n === 1 ? "1 post esperando" : n + " posts esperando"} a sua resposta.` : "Pronto, não há nada esperando a sua resposta.";
}
function desenhar() {
  const esperando = D.posts.filter(p => p.status === "aprovar"), antes = D.posts.filter(p => p.status !== "aprovar");
  $("#app").innerHTML = `<h1>${esc(D.empresa)}</h1><p class="sub" id="situacao" role="status"></p>
    ${esperando.map(cartao).join("")}
    ${antes.length ? `<section><h2>Já respondidos</h2><ul class="antes">${antes.map(respondido).join("")}</ul></section>` : ""}`;
  contar();
  esperando.filter(p => p.miniatura).forEach(p => buscarArte(p.id));
}
// A lista vem com a miniatura; a arte inteira é buscada em seguida, uma por post.
async function buscarArte(id) {
  try {
    const { arte } = await rpc("nexo360_aprovacao_arte", { p_token: codigo(), p_post: id });
    const img = $(`img[data-arte="${CSS.escape(id)}"]`);
    if (img) img.src = arte;
  } catch { /* fica a miniatura */ }
}
async function carregar() {
  if (!/^[0-9a-f]{32}$/.test(codigo())) return recado("Link incompleto", "Abra o link inteiro que a NEXO mandou para você.");
  try { D = await rpc("nexo360_aprovacao", { p_token: codigo() }); }
  catch (e) {
    if (String(e?.message).includes("link_nao_vale")) return recado("Este link não vale mais", "Peça um link novo para a NEXO.");
    return recado("Não carregou", "Confira a internet e tente de novo.", true);
  }
  desenhar();
}
async function responder(id, qual, texto, caixa) {
  const botoes = caixa.querySelectorAll("button");
  botoes.forEach(b => { b.disabled = true; });
  try { await rpc("nexo360_responder", { p_token: codigo(), p_post: id, p_resposta: qual, p_recado: texto }); }
  catch (e) {
    const m = String(e?.message);
    if (/ja_respondido|post_nao_encontrado|link_nao_vale/.test(m)) { avisar("Esse post mudou. Atualizei a lista."); return carregar(); }
    botoes.forEach(b => { b.disabled = false; });
    return avisar("Não enviou. Confira a internet e toque de novo.", true);
  }
  const p = D.posts.find(x => x.id === id);
  p.status = qual; p.recado = texto;
  caixa.innerHTML = resposta(p);   // só este cartão muda: o que a pessoa estiver escrevendo em outro continua lá
  contar();
  avisar(qual === "aprovado" ? "Aprovação enviada." : "Pedido de ajuste enviado.");
}

document.addEventListener("click", ev => {
  const q = s => ev.target.closest(s);
  let el;
  if (q("[data-recarregar]")) return carregar();
  if ((el = q("[data-aprovar]"))) return responder(el.dataset.aprovar, "aprovado", null, el.closest(".responder"));
  if ((el = q("[data-ajustar]"))) {
    const caixa = el.closest(".responder"), id = el.dataset.ajustar;
    caixa.innerHTML = `<form data-id="${esc(id)}"><label>O que precisa mudar?<textarea name="recado" maxlength="600" required></textarea></label>
      <div class="botoes"><button class="btn pri">Enviar pedido</button><button type="button" class="btn" data-voltar="${esc(id)}">Voltar</button></div></form>`;
    return $("textarea", caixa).focus();
  }
  if ((el = q("[data-voltar]"))) {
    const id = esc(el.dataset.voltar);
    el.closest(".responder").innerHTML = `<div class="botoes"><button class="btn pri" data-aprovar="${id}">Aprovar</button><button class="btn" data-ajustar="${id}">Pedir ajuste</button></div>`;
  }
});
document.addEventListener("submit", ev => {
  ev.preventDefault();
  const f = ev.target, texto = f.elements.recado.value.trim();
  if (!texto) return avisar("Escreva o que precisa mudar.", true);
  responder(f.dataset.id, "ajustar", texto, f.closest(".responder"));
});
window.addEventListener("hashchange", carregar);
carregar();
