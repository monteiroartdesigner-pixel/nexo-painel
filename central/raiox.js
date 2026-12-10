/* Raio-x da Central: confere Google, site, redes, atendimento e anúncios de uma empresa e monta uma página (imagem) para mandar ao cliente.
   Os itens são os mesmos do Raio-X 360 do Prospect (painel/assets/raiox360.js). Fica guardado em cliente.entrada.raiox, que o banco já tem.
   Procura a empresa do mesmo jeito do Prospect: primeiro no que o Prospect já achou; se não estiver lá, pede para o robô dele pesquisar (a fila de links).
   O site é conferido na hora (função nexo360-raiox-auto, que também olha o Google se houver chave); o resto ele marca. Nada é enviado ao cliente sozinho.
   Usa funções de central.js e arte.js. */
"use strict";
// item: [chave, o que conferir, frase quando tem, frase quando falta]
const RX_AREAS = [
  { id: "google", nome: "Google", entrega: "Perfil do Google e avaliações", quando: "No primeiro mês", itens: [
    ["g_aparece", "Aparece no Google", "A empresa aparece no Google", "A empresa não aparece no Google"],
    ["g_dados", "Endereço, horário e telefone certos", "Endereço, horário e telefone no Google", "Endereço, horário ou telefone faltando no Google"],
    ["g_fotos", "Fotos do lugar e do trabalho", "Fotos no perfil do Google", "Poucas fotos no perfil do Google"],
    ["g_avaliacoes", "20 avaliações ou mais, com nota boa", "Boas avaliações de clientes", "Poucas avaliações de clientes"]] },
  { id: "site", nome: "Site", entrega: "Site de uma página", quando: "No primeiro mês", itens: [
    ["s_tem", "Tem site no ar", "Site no ar", "Não tem site no ar"],
    ["s_whats", "Abre bem no celular e tem botão de WhatsApp", "Site com botão de WhatsApp", "Sem site que abra bem no celular e chame no WhatsApp"]] },
  { id: "redes", nome: "Redes sociais", entrega: "Instagram (3 posts por semana e stories)", quando: "A partir do segundo mês", itens: [
    ["r_perfil", "Tem Instagram da empresa", "Instagram da empresa", "Sem Instagram da empresa"],
    ["r_posta", "Posta toda semana", "Instagram com posts toda semana", "Instagram sem posts toda semana"],
    ["r_bio", "A bio diz o que faz e leva ao WhatsApp", "Bio que leva o cliente ao WhatsApp", "A bio do Instagram não leva o cliente ao WhatsApp"]] },
  { id: "atendimento", nome: "Atendimento e vendas", entrega: "NEXO Prospect (funil, orçamento em PDF e lembretes)", quando: "No primeiro mês", itens: [
    ["a_whats", "WhatsApp Business da empresa", "WhatsApp Business da empresa", "Sem WhatsApp Business da empresa"],
    ["a_controle", "Anota os contatos e retorna os orçamentos", "Controle dos contatos e orçamentos", "Contatos e orçamentos sem controle de retorno"],
    ["a_prospec", "Busca clientes além da indicação", "Busca ativa de novos clientes", "Os clientes chegam quase só por indicação"]] },
  { id: "anuncios", nome: "Anúncios", entrega: "Anúncios no Google e no Instagram (a partir do dia 31)", quando: "A partir do segundo mês", itens: [
    ["t_meta", "Anúncio no Instagram ou Facebook", "Anúncios no Instagram e Facebook", "Sem anúncio no Instagram e Facebook"],
    ["t_google", "Anúncio no Google", "Anúncios no Google", "Sem anúncio no Google"]] },
];
const RX_TOTAL = RX_AREAS.reduce((n, a) => n + a.itens.length, 0);
// O que a NEXO faz em cada ponto que falta. Só o que está no pacote do Nexo 360.
const RX_SOLUCAO = {
  g_aparece: "Criar e verificar o perfil da empresa no Google",
  g_dados: "Corrigir endereço, horário e telefone no Google",
  g_fotos: "Colocar fotos do lugar e do trabalho no perfil do Google",
  g_avaliacoes: "Programa de avaliações: pedir para quem já é cliente avaliar",
  s_tem: "Site de uma página no ar, bom no celular e com botão de WhatsApp",
  s_whats: "Site que abre bem no celular, com botão de WhatsApp",
  r_perfil: "Criar o Instagram da empresa",
  r_posta: "Três posts por semana e stories, feitos pela NEXO",
  r_bio: "Escrever a bio com o que a empresa faz e o link do WhatsApp",
  a_whats: "Passar o WhatsApp da empresa para o WhatsApp Business",
  a_controle: "NEXO Prospect: funil dos contatos, orçamento em PDF e lembrete de retorno",
  a_prospec: "Busca ativa de clientes a partir do segundo mês: pelo menos 2 empresas por mês",
  t_meta: "Anúncio no Instagram e Facebook, depois que o Google e as redes estiverem em ordem",
  t_google: "Anúncio no Google, depois que o perfil e as avaliações estiverem em ordem",
};
const RX = {};   // o que está na tela, por empresa
const RX_BUSCA = {};   // busca automática por empresa: "indo" ou "falhou"
const RX_CONFERIDO = new Set();   // empresas cuja resposta do robô já foi conferida nesta visita
const AGENTE_PROSPECT = "00000000-0000-4000-a000-000000000201";
const RX_NOTA = "Raio-x do Nexo 360: veio só o nome e a cidade. Pesquise a empresa, ache site, Instagram e WhatsApp e escreva em presenca_digital o que achou e o que não achou.";
// o jeito que o robô escreve quando procurou e não achou site
const RX_SEM_SITE = /sem site|site( próprio)? não (foi )?(encontrado|achado)|não (achei|encontrei|encontrou|trouxe) (um |o )?site/i;
let RX_CONTATOS = null;
let RX_FILA = Promise.resolve(), RX_LOGO = null;

function estadoRx(c) {
  if (!RX[c.id]) {
    const g = c.entrada?.raiox || {};
    RX[c.id] = { marcas: { ...g.marcas }, instagram: g.instagram || "", site: g.site || "", nota: g.nota || "", avaliacoes: g.avaliacoes || "", recado: g.recado || "", auto: g.auto || null, prospect: g.prospect || null, pedido: g.pedido || null };
  }
  return RX[c.id];
}
function resumoRx(r) {
  const areas = RX_AREAS.map(a => {
    const tem = a.itens.filter(([k]) => r.marcas[k] === "tem"), falta = a.itens.filter(([k]) => r.marcas[k] === "falta");
    return { ...a, tem, falta, vistos: tem.length + falta.length };
  });
  const bons = areas.flatMap(a => a.tem.map(i => i[2])), faltam = areas.flatMap(a => a.falta.map(i => i[3]));
  return { areas, bons, faltam, vistos: bons.length + faltam.length, precisa: areas.filter(a => a.falta.length) };
}
// A solução de cada ponto que falta numa área, com os números do próprio cliente quando há.
function solucoes(a, r) {
  // sem site, "abre no celular" já está dentro da solução do site
  return a.falta.filter(([k]) => !(k === "s_whats" && r.marcas.s_tem === "falta")).map(([k, , , problema]) => {
    const n = parseInt(r.avaliacoes, 10);
    return { problema, solucao: k === "g_avaliacoes" && n < 20 ? `Programa de avaliações, para sair de ${n} e chegar a 20 em 90 dias` : RX_SOLUCAO[k] };
  });
}
function caixaSolucao(a, r) {
  if (!a.falta.length) return `<p class="peq">${a.vistos ? "Em ordem no que foi visto." : "Marque os itens para ver a solução."}</p>`;
  return `<h4>A NEXO resolve</h4><ul>${solucoes(a, r).map(x => `<li>${esc(x.solucao)}</li>`).join("")}</ul><p class="peq">${esc(a.entrega)}<br>${a.quando}</p>`;
}
const noGoogle = r => [r.nota.trim() && `nota ${r.nota.trim().replace(".", ",")}`, r.avaliacoes.trim() && `${r.avaliacoes.trim()} ${r.avaliacoes.trim() === "1" ? "avaliação" : "avaliações"}`].filter(Boolean).join(" · ");

function textoRaiox(c, r) {
  const s = resumoRx(r), linhas = [`${oi(c)} Aqui é o Ricardo, da NEXO. Fiz o raio-x da ${c.nome}.`];
  if (s.bons.length) linhas.push("", "*O que você já tem:*", ...s.bons.map(f => `✅ ${f}`));
  if (s.faltam.length) linhas.push("", "*O que está faltando e como o Nexo 360 resolve:*",
    ...s.precisa.flatMap(a => solucoes(a, r)).flatMap(x => ["", `⚠️ ${x.problema}`, `➡️ ${x.solucao}`]));
  linhas.push("", "Posso te explicar numa conversa rápida?");
  return linhas.join("\n");
}
const textoPedirDados = c => `${oi(c)} Aqui é o Ricardo, da NEXO. Para fazer o raio-x grátis da sua empresa, me manda:\n\n1. O nome da empresa, como está na fachada\n2. A cidade\n3. O @ do Instagram, se tiver\n4. O site, se tiver`;

/* ---------------------------------------------------------------- onde procurar */
const arroba = t => String(t).trim().replace(/^.*instagram\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0].replace(/[^\w.]/g, "");
function enderecoDoSite(t) {
  const v = String(t).trim();
  if (!v) return "";
  try { const u = new URL(/^[a-z]+:\/\//i.test(v) ? v : "https://" + v); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : ""; }
  catch { return ""; }
}
function linksRx(area, c, r) {
  const q = encodeURIComponent, quem = `${c.nome} ${c.cidade || ""}`.trim(), site = enderecoDoSite(r.site), insta = arroba(r.instagram);
  const g = r.auto?.google || {}, mapa = g.estado === "achou" && /^https:\/\//.test(g.mapa || "") ? g.mapa : "";
  const l = {
    google: [mapa ? ["Ver no mapa", mapa] : ["Procurar no Google Maps", `https://www.google.com/maps/search/?api=1&query=${q(quem)}`], ["Procurar no Google", `https://www.google.com/search?q=${q(quem)}`]],
    site: [site ? ["Abrir o site", site] : ["Procurar o site", `https://www.google.com/search?q=${q(quem + " site")}`]],
    redes: [insta ? ["Abrir o Instagram", `https://www.instagram.com/${insta}/`] : ["Procurar o Instagram", `https://www.google.com/search?q=${q(quem + " instagram")}`], ["Procurar no Facebook", `https://www.facebook.com/search/pages?q=${q(c.nome)}`]],
    atendimento: [],
    anuncios: [["Anúncios no Instagram", `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=${q(c.nome)}`], ["Anúncios no Google", "https://adstransparency.google.com/?region=BR"]],
  }[area];
  return l.map(([n, u]) => `<a class="leve" target="_blank" rel="noopener noreferrer" href="${esc(u)}">${n}</a>`).join("");
}
function achadoRx(area, c, r) {
  const g = r.auto?.google || {}, s = r.auto?.site || {}, insta = arroba(r.instagram);
  const frase = {
    google: g.estado === "achou" ? `<b>Conferido no Google Maps</b>${noGoogle(r) ? ": " + esc(noGoogle(r)) : ""}` : "",
    site: { ok: "<b>Abri o site</b> e ele funciona.", nao_abriu: "<b>O site não abriu</b> para mim.", so_rede: "<b>Não tem site próprio</b>, só rede social." }[s.estado]
      || (g.estado === "achou" && !r.site ? "<b>O perfil no Google não tem site.</b>" : ""),
    redes: insta ? (r.auto?.instaDeBusca ? `<b>Achei @${esc(insta)} na busca.</b> Confira se é dessa empresa. <button class="leve" data-rx-recusar-insta>Não é esse</button>` : `<b>Instagram:</b> @${esc(insta)}`)
      : r.auto ? "<b>Não achei o Instagram</b> sozinho." : "",
    atendimento: "Isso só o cliente sabe: pergunte na conversa.",
    anuncios: "Anúncio eu não vejo sozinho: confira nos atalhos.",
  }[area];
  return `${frase ? `<p>${frase}</p>` : ""}${linksRx(area, c, r)}`;
}

/* ---------------------------------------------------------------- o que o Prospect sabe */
function contatosDoProspect(denovo) {
  if (!RX_CONTATOS || denovo) RX_CONTATOS = rpc("nexo_prospect_empresas", { p_agente: AGENTE_PROSPECT }).then(l => l || [], e => { RX_CONTATOS = null; throw e; });
  return RX_CONTATOS;
}
const rxSimples = t => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const rxCidade = t => rxSimples(String(t || "").split(/[-/,(]/)[0]);
// Só junta sozinho quando o nome é o mesmo e a cidade não desmente.
function mesmoContato(c, lista) {
  const nome = rxSimples(c.nome), cidade = rxCidade(c.cidade);
  return lista.find(e => rxSimples(e.nome) === nome && (!cidade || !e.cidade || rxCidade(e.cidade) === cidade));
}
// Procura a empresa no Prospect. Se havia um pedido para o robô, vê antes se ele já respondeu.
async function noProspect(c, r) {
  if (r.pedido?.status === "na_fila") {
    const p = (await rpc("nexo_links", { p_agente: AGENTE_PROSPECT }) || []).find(x => x.id === r.pedido.id);
    if (p && p.status !== "na_fila") r.pedido = { id: p.id, status: p.status, resultado: p.resultado_id || null };
  }
  const lista = await contatosDoProspect(true), quem = [r.prospect?.id, r.pedido?.resultado, c.lead_id].filter(Boolean);
  return lista.find(e => quem.includes(e.id)) || mesmoContato(c, lista) || null;
}
// Põe a empresa na fila do robô do Prospect, a mesma do "Mandar link ou contato".
async function pedirAoRobo(c, r) {
  const texto = `${c.nome} - ${c.cidade}`;
  try {
    const x = await rpc("nexo_mandar_link", { p_agente: AGENTE_PROSPECT, p_texto: texto, p_nota: RX_NOTA });
    r.pedido = { id: x.id, status: "na_fila" };
  } catch (e) {
    if (!String(e?.message).includes("já está na fila")) return;
    const p = (await rpc("nexo_links", { p_agente: AGENTE_PROSPECT }).catch(() => []) || []).find(x => x.status === "na_fila" && x.texto.toLowerCase() === texto.toLowerCase());
    if (p) r.pedido = { id: p.id, status: "na_fila" };
  }
}

/* ---------------------------------------------------------------- busca automática */
// Preenche só o que está em branco: o que ele marcou à mão não muda.
async function buscarRaiox(id) {
  let c = achar(id);
  if (!c || RX_BUSCA[id] === "indo") return;
  const r = estadoRx(c);
  RX_BUSCA[id] = "indo"; RX_CONFERIDO.add(id); atualizarRaiox(id);
  const preencheu = [], veio = [];
  const completar = (k, v) => { if (!r[k] && v) { r[k] = v; preencheu.push(k); } };
  const marcar = (k, v) => { if (!r.marcas[k]) { r.marcas[k] = v; return true; } return false; };

  const e = await noProspect(c, r).catch(() => null);
  if (e) {
    r.prospect = { id: e.id, texto: e.presenca_digital || "" };
    completar("instagram", e.instagram && "@" + arroba(e.instagram));
    completar("site", e.site);
  }
  let data = null;
  if (c.cidade) {
    const res = await sb.functions.invoke("nexo360-raiox-auto", { body: { nome: c.nome, cidade: c.cidade, site: r.site, instagram: r.instagram } })
      .catch(erro => ({ error: erro }));
    if (!res.error && res.data?.marcas) data = res.data;
  }
  if (!achar(id)) { delete RX_BUSCA[id]; return; }   // foi excluída enquanto procurava
  if (data) {
    for (const [k, v] of Object.entries(data.marcas)) if (marcar(k, v)) veio.push(k);
    for (const k of ["nota", "avaliacoes", "site", "instagram"]) completar(k, data[k]);
  }
  if (e) {
    if (e.instagram) marcar("r_perfil", "tem");
    if (!r.site && RX_SEM_SITE.test(e.presenca_digital || "")) { marcar("s_tem", "falta"); marcar("s_whats", "falta"); }
  }
  // não achou na hora (nem no Prospect, nem no Google): vai para o robô, uma vez só
  if (!e?.presenca_digital && data?.google?.estado !== "achou" && !r.pedido && c.cidade) await pedirAoRobo(c, r);
  if (!data && !e && !r.pedido) { RX_BUSCA[id] = "falhou"; return atualizarRaiox(id); }
  delete RX_BUSCA[id];
  // o contato e o ramo que o Prospect achou completam a ficha
  c = achar(id);
  const ficha = {}, zap = String(e?.whatsapp || "").replace(/\D/g, "");
  if (!c.whatsapp && zap.length >= 10 && zap.length <= 15) ficha.whatsapp = zap;
  if (!c.ramo && e?.segmento) ficha.ramo = e.segmento;
  if (Object.keys(ficha).length) await salvar(id, ficha);
  const antes = r.auto || {};
  r.auto = { em: hoje(), google: data?.google || antes.google, site: data?.siteVisto || antes.site,
    instaDeBusca: !!(data?.instaDeBusca && preencheu.includes("instagram")) || !!antes.instaDeBusca,
    veio: [...new Set([...(antes.veio || []), ...veio])], preencheu: [...new Set([...(antes.preencheu || []), ...preencheu])] };
  guardarRx(id); atualizarRaiox(id);
}
// O Google trouxe outra empresa: tira tudo o que veio do perfil dela.
function recusarGoogle(id) {
  const r = estadoRx(achar(id)), a = r.auto, doPerfil = a.site?.doGoogle;
  for (const k of a.veio || []) if (k.startsWith("g_") || (doPerfil && /^(s_|r_perfil)/.test(k)) || (!a.site?.url && k.startsWith("s_"))) delete r.marcas[k];
  for (const k of a.preencheu || []) if (k === "nota" || k === "avaliacoes" || doPerfil) r[k] = "";
  r.auto = { ...a, google: { estado: "recusado" }, site: doPerfil ? { estado: "nenhum" } : a.site };
  guardarRx(id); atualizarRaiox(id);
}
function atualizarRaiox(id) { const t = rota(); if (t.t === "cliente" && t.id === id && ABA === "raiox") desenhar(); }

function caixaBusca(c, r) {
  if (RX_BUSCA[c.id] === "indo") return `<div class="folha rx-busca indo" role="status"><b>Procurando a empresa…</b><p class="peq">Leva alguns segundos.</p></div>`;
  const de_novo = texto => `<button class="btn" data-rx-buscar>${texto}</button>`;
  if (!c.cidade && !r.prospect) return `<div class="folha rx-busca"><p><b>Escreva a cidade</b> para eu procurar sozinho.</p></div>`;
  if (RX_BUSCA[c.id] === "falhou") return `<div class="folha rx-busca" role="status"><p><b>Não consegui procurar sozinho agora.</b> Marque abaixo ou tente de novo.</p>${de_novo("Tentar de novo")}</div>`;
  if (!r.auto) return `<div class="folha rx-busca">${de_novo("Procurar sozinho")}</div>`;
  const g = r.auto.google || {};
  const robo = r.prospect?.texto ? `<b>Achei no Nexo Prospect:</b><br><span class="peq">${esc(r.prospect.texto)}</span>`
    : r.pedido?.status === "na_fila" ? "<b>Pedi para o robô do Prospect pesquisar.</b> Ele responde na próxima rodada (manhã, tarde ou noite). Volte aqui depois que eu preencho."
    : r.pedido ? "<b>O robô do Prospect não achou mais nada</b> sobre essa empresa."
    : r.prospect ? "<b>Achei no Nexo Prospect.</b>" : "";
  const linhas = [robo, {
    achou: `<b>Achei no Google:</b> ${esc(g.nome)}<br><span class="peq">${esc(g.endereco)}</span><br>${/^https:\/\//.test(g.mapa || "") ? `<a class="leve" href="${esc(g.mapa)}" target="_blank" rel="noopener noreferrer">Ver no mapa</a> ` : ""}<button class="leve" data-rx-recusar>Não é essa empresa</button>`,
    nao_achou: "<b>Não achei no Google</b> com esse nome nessa cidade. Procure abaixo e marque.",
    sem_chave: "<b>A parte do Google é com você:</b> toque em Procurar no Google Maps e marque.",
    erro: "<b>O Google não respondeu.</b> Tente de novo daqui a pouco.",
    recusado: "<b>Tirei os dados daquela empresa.</b> Procure a certa abaixo e marque.",
  }[g.estado]];
  return `<div class="folha rx-busca" role="status">${linhas.filter(Boolean).map(l => `<p>${l}</p>`).join("")}<p class="peq">Confira antes de mandar. O que ficar sem marcar não aparece no raio-x.</p>${de_novo("Buscar de novo")}</div>`;
}

/* ---------------------------------------------------------------- tela */
function abaRaiox(c) {
  const r = estadoRx(c);
  const entrada = (rot, nome, extra) => `<label>${rot}<input data-rx-campo="${nome}" value="${esc(nome === "cidade" ? c.cidade : r[nome])}" ${extra}></label>`;
  const pedir = c.whatsapp ? `<a class="leve" target="_blank" rel="noopener" href="${esc(zapDe(c, textoPedirDados(c)))}">Pedir esses dados ao cliente no WhatsApp</a>`
    : `<button class="leve" data-rx-pergunta="${esc(c.id)}">Copiar a pergunta para o cliente</button>`;
  return `<div class="rx"><div>
    ${caixaBusca(c, r)}
    <div class="folha"><h2>1. Dados da empresa</h2><p class="peq">Com o nome e a cidade eu já procuro, igual ao Prospect. Instagram e site ajudam a acertar.</p>
      <div class="par">${entrada("Cidade", "cidade", 'type="text" maxlength="80"')}${entrada("Instagram", "instagram", 'type="text" maxlength="80" placeholder="@nomedaempresa"')}</div>
      ${entrada("Site", "site", 'type="text" maxlength="200" placeholder="www.empresa.com.br"')}${pedir}</div>
    <h2>2. Confira e complete</h2>
    ${resumoRx(r).areas.map(a => `<div class="folha rx-area"><h3>${a.nome}</h3><div class="rx-lado"><div><div class="rx-achado" data-rx-links="${a.id}">${achadoRx(a.id, c, r)}</div>
      ${a.itens.map(([k, n]) => `<div class="rx-item"><span id="rx-${k}">${n}</span><span class="rx-marca" role="group" aria-labelledby="rx-${k}">${[["tem", "Tem"], ["falta", "Falta"]].map(([v, t]) => `<button type="button" data-rx-k="${k}" data-rx-v="${v}" aria-pressed="${r.marcas[k] === v}">${t}</button>`).join("")}</span></div>`).join("")}
      ${a.id === "google" ? `<div class="par rx-numeros">${entrada("Nota no Google (opcional)", "nota", 'type="text" inputmode="decimal" maxlength="3" placeholder="4,7"')}${entrada("Quantas avaliações (opcional)", "avaliacoes", 'type="text" inputmode="numeric" maxlength="6" placeholder="12"')}</div>` : ""}</div>
      <div class="rx-solucao" data-rx-solucao="${a.id}">${caixaSolucao(a, r)}</div></div></div>`).join("")}
    <div class="folha"><label>Seu recado no fim do raio-x (opcional)<textarea data-rx-campo="recado" maxlength="240" placeholder="Ex.: dá para resolver o Google já no primeiro mês.">${esc(r.recado)}</textarea></label></div>
  </div>
  <div class="rx-fim"><h2>3. Mande para o cliente</h2><p class="peq"><span data-rx-conta></span> <span data-rx-salvo role="status"></span></p>
    <div class="fila"><button class="btn pri" data-rx-copiar>Copiar imagem</button><button class="btn" data-rx-baixar>Baixar imagem</button><button class="btn" data-rx-enviar hidden>Enviar imagem</button>
      ${c.whatsapp ? `<a class="btn" target="_blank" rel="noopener" data-rx-zap>Mandar texto no WhatsApp</a>` : `<button class="btn" data-rx-texto>Copiar texto</button>`}</div>
    <p class="peq">Para mandar a imagem pelo computador: Copiar imagem e colar na conversa com Ctrl+V.</p>
    <canvas width="1080" height="600" role="img" aria-label="Prévia do raio-x"></canvas></div></div>`;
}

function guardarRx(id) {
  RX_FILA = RX_FILA.then(async () => {
    const c = achar(id);
    if (!c) return;
    const ok = await salvar(id, { entrada: { ...c.entrada, raiox: { ...RX[id], marcas: { ...RX[id].marcas }, em: hoje() } } });
    const aviso = document.querySelector("[data-rx-salvo]");
    if (aviso) aviso.textContent = ok ? "Salvo." : "Não salvou. Confira a internet.";
  });
}

function montarRaiox(id) {
  const raiz = document.querySelector(".rx");
  if (!achar(id) || !raiz) return;
  const r = estadoRx(achar(id)), tela = raiz.querySelector("canvas");
  const pintar = () => {
    const c = achar(id), s = resumoRx(r);
    desenharRaiox(tela, c, r);
    for (const a of s.areas) raiz.querySelector(`[data-rx-solucao="${a.id}"]`).innerHTML = caixaSolucao(a, r);
    raiz.querySelector("[data-rx-conta]").textContent = s.vistos ? `${s.vistos} de ${RX_TOTAL} itens marcados.` : "Marque os itens para liberar o envio.";
    raiz.querySelectorAll(".rx-fim button").forEach(b => { b.disabled = !s.vistos; });
    const zap = raiz.querySelector("[data-rx-zap]");
    if (zap) { if (s.vistos) { zap.href = zapDe(c, textoRaiox(c, r)); zap.removeAttribute("aria-disabled"); } else { zap.removeAttribute("href"); zap.setAttribute("aria-disabled", "true"); } }
  };
  const religar = () => raiz.querySelectorAll("[data-rx-links]").forEach(x => { x.innerHTML = achadoRx(x.dataset.rxLinks, achar(id), r); });
  pintar();
  document.fonts?.load(letra(850, 60)).then(pintar, () => {});
  if (!RX_LOGO) { const i = new Image(); i.onload = () => { RX_LOGO = i; if (tela.isConnected) pintar(); }; i.src = "nexo-r.webp"; }

  const arquivo = () => new Promise(ok => tela.toBlob(b => ok(new File([b], `raio-x-${nomeDeArquivo(achar(id).nome)}.png`, { type: "image/png" })), "image/png"));
  raiz.addEventListener("click", async ev => {
    const q = s => ev.target.closest(s);
    let el;
    if (q("[data-rx-buscar]")) { buscarRaiox(id); }
    else if (q("[data-rx-recusar]")) { recusarGoogle(id); }
    else if (q("[data-rx-recusar-insta]")) { r.instagram = ""; delete r.marcas.r_perfil; r.auto = { ...r.auto, instaDeBusca: false }; guardarRx(id); atualizarRaiox(id); }
    else if ((el = q("[data-rx-k]"))) {
      const k = el.dataset.rxK;
      if (r.marcas[k] === el.dataset.rxV) delete r.marcas[k]; else r.marcas[k] = el.dataset.rxV;   // tocar de novo desmarca
      raiz.querySelectorAll(`[data-rx-k="${k}"]`).forEach(b => b.setAttribute("aria-pressed", r.marcas[k] === b.dataset.rxV));
      pintar(); guardarRx(id);
    } else if (q("[data-rx-copiar]")) {
      try { await navigator.clipboard.write([new ClipboardItem({ "image/png": arquivo() })]); avisar("Imagem copiada. Cole na conversa com Ctrl+V."); }
      catch { avisar("Este navegador não copiou a imagem. Use Baixar imagem.", true); }
    } else if (q("[data-rx-baixar]")) {
      baixar(tela.toDataURL("image/jpeg", .92), `raio-x-${nomeDeArquivo(achar(id).nome)}.jpg`); avisar("Imagem baixada.");
    } else if (q("[data-rx-texto]")) {
      try { await navigator.clipboard.writeText(textoRaiox(achar(id), r)); avisar("Texto copiado."); }
      catch { avisar("Não deu para copiar o texto.", true); }
    } else if (q("[data-rx-enviar]")) {
      try { await navigator.share({ files: [await arquivo()] }); } catch { /* ele fechou a janela */ }
    }
  });
  raiz.addEventListener("input", ev => {
    const n = ev.target.dataset.rxCampo;
    if (!n || n === "cidade") return;
    r[n] = ev.target.value; pintar();
    if (n === "site" || n === "instagram") religar();
  });
  raiz.addEventListener("change", async ev => {
    const n = ev.target.dataset.rxCampo;
    if (!n) return;
    if (n !== "cidade") return guardarRx(id);
    if (await salvar(id, { cidade: ev.target.value }, "Cidade salva.")) { if (!r.auto && achar(id).cidade) return buscarRaiox(id); pintar(); religar(); }
  });
  if (navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] })) raiz.querySelector("[data-rx-enviar]").hidden = false;
  // raio-x novo já sai procurando. Uma vez por visita, tenta de novo o que ficou sem o Google ou esperando o robô.
  const novo = !r.auto && !Object.keys(r.marcas).length && (achar(id).cidade || r.prospect);
  const ficouFaltando = achar(id).cidade && (["sem_chave", "erro"].includes(r.auto?.google?.estado) || r.pedido?.status === "na_fila");
  if (!RX_BUSCA[id] && (novo || (ficouFaltando && !RX_CONFERIDO.has(id)))) buscarRaiox(id);
}

/* ---------------------------------------------------------------- a página que vai para o cliente */
function desenharRaiox(tela, c, r) {
  const medida = document.createElement("canvas");
  medida.width = 1080; medida.height = 10;
  tela.width = 1080; tela.height = Math.ceil(pintarRaiox(medida.getContext("2d"), c, r));
  pintarRaiox(tela.getContext("2d"), c, r);
}
// Desenha de cima para baixo e devolve a altura usada.
function pintarRaiox(x, c, r) {
  const W = 1080, M = 72, L = W - M * 2, AZUL = "#1D46C4", MARINHO = "#0B1537", TINTA = "#0E1A3C", SUAVE = "#46527A", PRATA = "#C9D2EA";
  const s = resumoRx(r);
  x.textBaseline = "top"; x.textAlign = "left";
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, W, x.canvas.height);
  const texto = (t, px, py, tam, peso, cor, max) => { x.font = letra(peso, tam); x.fillStyle = cor; x.fillText(t, px, py, max); };
  const linhas = (t, larg, tam, peso) => { x.font = letra(peso, tam); return quebrar(x, t, larg); };
  const paragrafo = (t, px, py, larg, tam, peso, cor) => { for (const l of linhas(t, larg, tam, peso)) { texto(l, px, py, tam, peso, cor, larg); py += tam * 1.35; } return py; };
  const caixa = (px, py, larg, alt, raio, cor) => { x.fillStyle = cor; x.beginPath(); x.roundRect(px, py, larg, alt, raio); x.fill(); };

  const nome = linhas(c.nome, L, 66, 850);
  const topo = 290 + nome.length * 76;
  x.fillStyle = MARINHO; x.fillRect(0, 0, W, topo);
  if (RX_LOGO) { x.filter = "brightness(1.35)"; x.drawImage(RX_LOGO, M, 48, 108, 108 * RX_LOGO.height / RX_LOGO.width); x.filter = "none"; }
  texto("Nexo 360", M + 130, 68, 42, 850, "#ffffff");
  texto("Raio-x digital", M, 168, 32, 600, PRATA);
  let y = 218;
  for (const l of nome) { texto(l, M, y, 66, 850, "#ffffff", L); y += 76; }
  const quando = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  texto([c.cidade, quando].filter(Boolean).join(" · "), M, y + 8, 30, 500, PRATA, L);
  y = topo + 48;
  if (!s.vistos) return paragrafo("Marque Tem ou Falta em cada item para montar o raio-x.", M, y, L, 36, 600, SUAVE) + 48;

  texto(`${s.bons.length} de ${s.vistos}`, M, y, 96, 850, AZUL); y += 108;
  y = paragrafo(s.vistos === 1 ? "ponto conferido está em ordem" : "pontos conferidos estão em ordem", M, y, L, 32, 600, SUAVE) + 22;
  for (const a of s.areas.filter(a => a.vistos)) {
    texto(a.nome, M, y, 30, 700, TINTA, 320);
    const bx = M + 340, bl = L - 340 - 130;
    caixa(bx, y + 6, bl, 22, 11, "#E3E9F7");
    if (a.tem.length) caixa(bx, y + 6, Math.max(22, bl * a.tem.length / a.vistos), 22, 11, AZUL);
    x.textAlign = "right"; texto(`${a.tem.length} de ${a.vistos}`, W - M, y, 30, 700, SUAVE); x.textAlign = "left";
    y += 52;
  }
  if (noGoogle(r)) y = paragrafo(`No Google hoje: ${noGoogle(r)}`, M, y + 12, L, 32, 700, TINTA);

  const titulo = t => { y += 34; x.fillStyle = "#CBD6EE"; x.fillRect(M, y, L, 2); y += 34; texto(t, M, y, 40, 850, TINTA); y += 66; };
  const marcador = (cor, tipo, n) => {
    x.fillStyle = cor; x.beginPath(); x.arc(M + 20, y + 20, 20, 0, Math.PI * 2); x.fill();
    if (tipo === "certo") { x.strokeStyle = "#ffffff"; x.lineWidth = 5; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(M + 11, y + 21); x.lineTo(M + 18, y + 27); x.lineTo(M + 30, y + 14); x.stroke(); }
    else { x.textAlign = "center"; texto(n, M + 20, y + 7, 28, 850, "#ffffff"); x.textAlign = "left"; }
  };
  const pares = s.precisa.flatMap(a => solucoes(a, r));
  if (pares.length) {
    titulo("O que falta e como a gente resolve");
    for (const p of pares) {
      marcador("#C22B35", "falta", "!");
      y = paragrafo(p.problema, M + 62, y + 1, L - 62, 32, 700, TINTA) + 2;
      y = paragrafo(`→ ${p.solucao}`, M + 62, y, L - 62, 30, 500, AZUL) + 24;
    }
  }
  if (s.bons.length) {
    titulo("O que já está bom");
    for (const f of s.bons) { marcador("#0A7A4B", "certo"); y = paragrafo(f, M + 62, y + 1, L - 62, 32, 500, TINTA) + 16; }
  }
  if (s.precisa.length) {
    titulo("Quando começa");
    for (const quando of ["No primeiro mês", "A partir do segundo mês"]) {
      const areas = s.precisa.filter(a => a.quando === quando);
      if (!areas.length) continue;
      texto(quando, M, y, 32, 700, AZUL); y += 46;
      y = paragrafo(areas.map(a => a.nome).join(", "), M, y, L, 32, 500, TINTA) + 22;
    }
  }
  if (r.recado.trim()) {
    const l = linhas(r.recado.trim(), L - 64, 32, 600);
    y += 20; caixa(M, y, L, l.length * 43 + 52, 18, "#E3EBFD");
    y += 28;
    for (const t of l) { texto(t, M + 32, y, 32, 600, TINTA, L - 64); y += 43; }
    y += 24;
  }
  y += 44;
  x.fillStyle = MARINHO; x.fillRect(0, y, W, 160);
  texto("Ricardo · NEXO", M, y + 38, 36, 850, "#ffffff");
  texto("WhatsApp (45) 98805-7280", M, y + 92, 30, 500, PRATA);
  return y + 160;
}
