/* Página que o cliente abre pelo link, sem senha, para preencher a implantação (16/12/2026).
   Tudo o que ele salva entra na hora na ficha dele na Central: Cadastro, Responsáveis, Acessos (sem senha) e Logotipo.
   O código do link vem depois do # (não vai para o servidor de páginas). "Terminei" só passa com os obrigatórios dele.
   Banco: nexo360_ficha, nexo360_ficha_salvar. */
"use strict";
const sb = window.supabase.createClient("https://rtjcvvjmmljizkjnztlb.supabase.co", "sb_publishable_wInsjqMkI_MVpK8zJFbfeg_A-SPDB6y",   // chave pública
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
let D = null, mexeu = false;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const codigo = () => location.hash.slice(1).trim();
async function rpc(nome, args) { const { data, error } = await sb.rpc(nome, args); if (error) throw error; return data; }
function avisar(t, ruim) { const d = document.createElement("div"); d.className = "toast" + (ruim ? " ruim" : ""); d.setAttribute("role", ruim ? "alert" : "status"); d.textContent = t; $("#avisos").append(d); setTimeout(() => d.remove(), 5000); }
function recado(titulo, texto, tentar) {
  $("#app").innerHTML = `<div class="aviso-tela"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p>${tentar ? `<button class="btn pri" data-recarregar>Tentar de novo</button>` : ""}</div>`;
}

// [chave, rótulo, obrigatório, atributos, dica]
const EMPRESA = [
  ["razao_social", "Razão social", true, 'maxlength="160" autocomplete="organization"', "Como está no cartão CNPJ."],
  ["cnpj", "CNPJ", true, 'inputmode="numeric" maxlength="20" placeholder="00.000.000/0000-00"'],
  ["ie", "Inscrição estadual", false, 'maxlength="30"', "Deixe vazio se a empresa não tem."],
  ["endereco", "Endereço completo", true, 'maxlength="200" autocomplete="street-address"', "Rua, número, bairro e cidade."],
  ["cep", "CEP", false, 'inputmode="numeric" maxlength="9" autocomplete="postal-code"'],
  ["uf", "Estado (UF)", false, 'maxlength="2" autocapitalize="characters" placeholder="PR"'],
  ["telefone", "Telefone comercial", "um", 'type="tel" maxlength="20" autocomplete="tel"'],
  ["email", "E-mail comercial", "um", 'type="email" maxlength="160" autocomplete="email"'],
  ["site", "Site", false, 'type="url" maxlength="200" placeholder="https://"', "Se tiver."],
  ["horario", "Horário de funcionamento", false, 'maxlength="160"', "Ex.: seg a sex, 8h às 18h; sáb, 8h às 12h."],
];
const PAPEIS = [["proprietario", "Dono ou sócio"], ["aprova", "Aprova os posts"], ["marketing", "Cuida do marketing"], ["financeiro", "Financeiro"]];
const PLAT = { google_perfil: "Perfil da empresa no Google", instagram: "Instagram", facebook: "Página do Facebook", meta_business: "Meta Business (anúncios)",
  site: "Painel do site", dominio: "Domínio (registro.br etc.)", hospedagem: "Hospedagem", whatsapp_business: "WhatsApp Business", google_ads: "Google Ads",
  google_analytics: "Google Analytics", search_console: "Google Search Console", email: "E-mail", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", outro: "Outro" };
const FALTA = { razao_social: "Razão social", cnpj: "CNPJ", endereco: "Endereço completo", contato_comercial: "Telefone ou e-mail comercial",
  aprova: "Quem aprova os posts, com WhatsApp", acesso: "Pelo menos uma conta (Google, Instagram…)", logotipo: "Link do logotipo" };
const ERROS = { whatsapp_invalido: "Um WhatsApp está incompleto. Use DDD e número.", email_invalido: "Um e-mail está incompleto.", link_invalido: "O link do logotipo precisa começar com https://",
  nome_invalido: "Escreva o nome da pessoa.", texto_longo: "Um campo ficou longo demais.", dados_invalidos: "Algo no formulário veio errado. Recarregue a página e tente de novo." };

const obrig = o => o === true ? ' <span class="ob" aria-hidden="true">*</span>' : o === "um" ? ' <span class="ob" aria-hidden="true">*</span><small class="inline">telefone ou e-mail</small>' : "";
const rotPapeis = p => (p || []).map(k => PAPEIS.find(x => x[0] === k)?.[1]).filter(Boolean).join(", ");
function linhaPessoa(n) {
  return `<fieldset class="linha pessoa"><legend>Pessoa ${n}</legend><div class="dois">
    <div class="pergunta"><label>Nome<input name="nome" maxlength="120" autocomplete="off"></label></div>
    <div class="pergunta"><label>Cargo<input name="cargo" maxlength="80" placeholder="Ex.: sócio, gerente"></label></div>
    <div class="pergunta"><label>WhatsApp<input name="whatsapp" type="tel" inputmode="tel" maxlength="20" placeholder="(45) 99999-9999"></label></div>
    <div class="pergunta"><label>E-mail<input name="email" type="email" maxlength="160"></label></div></div>
    <div class="papeis">${PAPEIS.map(([k, r]) => `<label class="marca"><input type="checkbox" name="papeis" value="${k}">${r}</label>`).join("")}</div></fieldset>`;
}
function linhaAcesso() {
  return `<div class="linha acesso dois"><div class="pergunta"><label>Conta<select name="plataforma"><option value="">Escolha</option>${Object.entries(PLAT).map(([k, r]) => `<option value="${k}">${esc(r)}</option>`).join("")}</select></label></div>
    <div class="pergunta"><label>Usuário ou e-mail de login<input name="usuario" maxlength="160" autocomplete="off" placeholder="Ex.: @suaempresa"></label></div></div>`;
}
function desenhar() {
  const cad = D.cadastro || {}, falta = D.faltam || [];
  const ja = (l, f) => l.length ? `<ul class="ja">${l.map(f).join("")}</ul>` : "";
  if (D.status === "enviada") {
    $("#app").innerHTML = `<h1>${esc(D.empresa)}</h1><div class="enviado"><b>Tudo recebido. Obrigado!</b><p>A equipe da NEXO já está com os seus dados. Se precisar mudar alguma coisa, é só avisar.</p></div>
      <section class="bloco"><h2>Dados da empresa</h2><dl class="lido">${EMPRESA.filter(([k]) => cad[k]).map(([k, r]) => `<dt>${esc(r)}</dt><dd>${esc(cad[k])}</dd>`).join("")}</dl></section>`;
    return;
  }
  $("#app").innerHTML = `<h1>${esc(D.empresa)}</h1>
    <p class="sub">Para começarmos a implantação, precisamos destes dados. Tudo o que você salvar já chega na NEXO. Dá para salvar e continuar depois pelo mesmo link. <b>Nunca escreva senhas aqui.</b></p>
    ${falta.length ? `<div class="faltando" role="status"><b>Ainda faltam ${falta.length} ${falta.length > 1 ? "itens" : "item"} obrigatório${falta.length > 1 ? "s" : ""}:</b> ${falta.map(k => esc(FALTA[k] || k)).join(" · ")}</div>`
      : `<div class="faltando ok" role="status"><b>Os obrigatórios estão completos.</b> Confira e toque em "Terminei".</div>`}
    <form id="f" novalidate>
    <fieldset class="bloco"><h2>1. Dados da empresa</h2><p class="peq">Os itens com <span class="ob">*</span> são obrigatórios.</p>
      <div class="dois">${EMPRESA.map(([k, r, o, a, d]) => `<div class="pergunta${["razao_social", "endereco"].includes(k) ? " largo" : ""}"><label for="e-${k}">${esc(r)}${obrig(o)}${d ? `<small>${esc(d)}</small>` : ""}</label>
        <input id="e-${k}" name="${k}" ${a.includes("type=") ? a : 'type="text" ' + a} value="${esc(cad[k])}"></div>`).join("")}</div></fieldset>
    <fieldset class="bloco"><h2>2. Quem são os responsáveis</h2>
      <p class="peq">Pelo menos uma pessoa que <b>aprova os posts</b>, com WhatsApp <span class="ob">*</span>. Pode incluir o dono, quem cuida do marketing e o financeiro.</p>
      ${ja(D.contatos, x => `<li><b>${esc(x.nome)}</b>${x.cargo ? ` · ${esc(x.cargo)}` : ""}${x.papeis?.length ? ` · ${esc(rotPapeis(x.papeis))}` : ""}${x.whatsapp ? "" : " · sem WhatsApp"}</li>`)}
      <div id="pessoas">${linhaPessoa(D.contatos.length + 1)}</div><button type="button" class="leve" data-mais-pessoa>+ Incluir outra pessoa</button></fieldset>
    <fieldset class="bloco"><h2>3. Contas da empresa</h2>
      <p class="peq">Onde a empresa já tem conta e qual é o usuário <span class="ob">*</span>. <b>Não mande senha.</b> A NEXO pede o acesso pela própria plataforma, por convite.</p>
      ${ja(D.acessos, a => `<li><b>${esc(PLAT[a.plataforma] || a.plataforma)}</b>${a.usuario ? ` · ${esc(a.usuario)}` : ""}</li>`)}
      <div id="acessos">${linhaAcesso()}</div><button type="button" class="leve" data-mais-acesso>+ Incluir outra conta</button></fieldset>
    <fieldset class="bloco"><h2>4. Logotipo</h2>
      ${D.logotipo ? `<p class="recebido">Logotipo recebido. Se quiser mandar outra versão, cole o link abaixo.</p>` : `<p class="peq">Coloque o logotipo numa pasta do Google Drive, libere para "qualquer pessoa com o link" e cole o link aqui <span class="ob">*</span>.</p>`}
      <div class="pergunta"><label for="e-logo">Link do logotipo<input id="e-logo" name="logotipo" type="url" maxlength="600" placeholder="https://drive.google.com/…"></label></div></fieldset>
    <div class="acoes"><button type="button" class="btn" data-salvar>Salvar</button><button class="btn pri">Terminei</button></div>
    <p class="salvo" id="salvo" role="status"></p></form>`;
}
function coletar() {
  const cadastro = Object.fromEntries(EMPRESA.map(([k]) => [k, ($(`#f [name="${k}"]`)?.value || "").trim()]).filter(([, v]) => v));
  const contatos = $$("#pessoas .pessoa").map(f => ({ nome: $("[name=nome]", f).value.trim(), cargo: $("[name=cargo]", f).value.trim(), whatsapp: $("[name=whatsapp]", f).value.trim(),
    email: $("[name=email]", f).value.trim(), papeis: $$("[name=papeis]:checked", f).map(c => c.value) })).filter(c => c.nome || c.whatsapp || c.email);
  const acessos = $$("#acessos .acesso").map(l => ({ plataforma: $("[name=plataforma]", l).value, usuario: $("[name=usuario]", l).value.trim() })).filter(a => a.plataforma);
  return { cadastro, contatos, acessos, logotipo: $("#e-logo").value.trim() };
}
function conferir(d) {
  for (const c of d.contatos) {
    if (!c.nome) return "Escreva o nome de cada pessoa (ou apague a linha).";
    const n = c.whatsapp.replace(/\D/g, "");
    if (c.whatsapp && (n.length < 10 || n.length > 13)) return `O WhatsApp de ${c.nome} está incompleto. Use DDD e número.`;
    if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) return `O e-mail de ${c.nome} está incompleto.`;
  }
  if (d.cadastro.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.cadastro.email)) return "O e-mail comercial está incompleto.";
  if (d.cadastro.cnpj && d.cadastro.cnpj.replace(/\D/g, "").length !== 14) return "O CNPJ tem 14 números.";
  if (d.logotipo && !/^https:\/\/\S+$/i.test(d.logotipo)) return "O link do logotipo precisa começar com https://";
  if (/senha|password/i.test(JSON.stringify(d.acessos))) return "Não escreva senha no campo de usuário. A NEXO pede o acesso por convite.";
  return "";
}
async function carregar() {
  if (!/^[0-9a-f]{64}$/.test(codigo())) return recado("Link incompleto", "Abra o link inteiro que a NEXO mandou para você.");
  try { D = await rpc("nexo360_ficha", { p_token: codigo() }); }
  catch (e) {
    if (String(e?.message).includes("link_nao_vale")) return recado("Este link não vale mais", "Peça um link novo para a NEXO.");
    return recado("Não carregou", "Confira a internet e tente de novo.", true);
  }
  mexeu = false;
  desenhar();
}
async function gravar(concluir, botao) {
  const d = coletar(), erro = conferir(d);
  if (erro) return avisar(erro, true);
  botao.disabled = true;
  try { await rpc("nexo360_ficha_salvar", { p_token: codigo(), p_dados: d, p_concluir: concluir }); }
  catch (e) {
    botao.disabled = false;
    const m = String(e?.message || "");
    if (/ja_enviada|link_nao_vale/.test(m)) { avisar("Este link já foi concluído."); return carregar(); }
    if (m.includes("faltam_obrigatorios")) {
      const l = (m.split("faltam_obrigatorios:")[1] || "").split(",").map(k => FALTA[k.trim()]).filter(Boolean);
      return avisar("Para terminar, ainda falta: " + l.join(", ") + ".", true);
    }
    const k = Object.keys(ERROS).find(x => m.includes(x));
    return avisar(k ? ERROS[k] : "Não salvou. Confira a internet e tente de novo.", true);
  }
  mexeu = false;
  await carregar();
  scrollTo(0, 0);
  if (concluir) return avisar("Pronto! A NEXO recebeu tudo.");
  $("#salvo").textContent = "Salvo às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + ". Já chegou na NEXO. Pode fechar e voltar pelo mesmo link.";
  avisar("Salvo. Já chegou na NEXO.");
}

document.addEventListener("click", ev => {
  if (ev.target.closest("[data-recarregar]")) return carregar();
  if (ev.target.closest("[data-mais-pessoa]")) return $("#pessoas").insertAdjacentHTML("beforeend", linhaPessoa(D.contatos.length + $$("#pessoas .pessoa").length + 1));
  if (ev.target.closest("[data-mais-acesso]")) return $("#acessos").insertAdjacentHTML("beforeend", linhaAcesso());
  const b = ev.target.closest("[data-salvar]");
  if (b) gravar(false, b);
});
document.addEventListener("submit", ev => {
  ev.preventDefault();
  if (!confirm("Terminou de preencher? Depois disso, para mudar alguma coisa é só pedir para a NEXO.")) return;
  gravar(true, ev.target.querySelector(".btn.pri"));
});
document.addEventListener("input", () => { mexeu = true; });
window.addEventListener("beforeunload", ev => { if (mexeu) { ev.preventDefault(); ev.returnValue = ""; } });
window.addEventListener("hashchange", carregar);
carregar();
