"use strict";
// ============================================================================
// MEU CADASTRO · quem usa o NEXO Prospect (30/11/2026, pedido do Ricardo): nome, número e dados pessoais ou da empresa,
// para as mensagens saírem se apresentando com eles. Antes ficava na 1ª etapa de "Conectar canais"; o registro é o mesmo.
// NUNCA pede senha, código, CPF nem data de nascimento (o banco recusa).
// Usa S, rpc, esc, ic, toast, msgErro, pintarNav e rotaAtual do Prospect (index.html).
// Banco: public.nexo_meu_cadastro / nexo_meu_cadastro_salvar.
// ============================================================================

// campo: [rótulo, tipo, dica, autocomplete]
const CAD_CAMPOS = {
  dono_nome: ["Seu nome completo", "text", "", "name"],
  nome_mensagem: ["Como você quer ser chamado nas mensagens", "text", "Só o nome: a empresa entra sozinha. Vazio = o seu primeiro nome.", "nickname"],
  dono_celular: ["Seu WhatsApp (com DDD)", "tel", "Ex.: (45) 99999-0000", "tel"],
  dono_email: ["Seu e-mail", "email", "Se for conectar o WhatsApp, os códigos da Meta chegam aqui.", "email"],
  empresa_nome: ["Nome da empresa", "text", "Como quer aparecer nas mensagens.", "organization"],
  atividade: ["O que você faz ou vende", "area", "Uma ou duas frases.", "off"],
  cidade_uf: ["Cidade e estado", "text", "", "off"], endereco: ["Endereço", "text", "", "street-address"], site: ["Site", "text", "", "url"],
  email_comercial: ["E-mail comercial", "email", "", "off"], telefone_comercial: ["Telefone comercial (com DDD)", "tel", "", "off"],
  tem_cnpj: ["A empresa já tem CNPJ?", "escolha", "Sem CNPJ não tem problema.", "off"], cnpj: ["CNPJ", "text", "Só se já existir.", "off"],
};
const CAD_EMAILS = new Set(["dono_email", "email_comercial"]), CAD_FONES = new Set(["dono_celular", "telefone_comercial"]);
const CAD_SO_EMPRESA = new Set(["empresa_nome", "tem_cnpj", "cnpj"]);

const cadTxt = v => String(v ?? "").trim();
// Nome de pessoa ou de empresa sem a pontuação que sobrou no fim: "Empresa X," saía "Empresa X,." nas mensagens (30/11/2026). O ponto fica ("Ltda.").
const cadNome = v => cadTxt(v).replace(/[\s,;:|\/–—-]+$/, "");
const cadPode = () => ["plataforma", "dono", "admin", "editor"].includes(S.papel);
const cadErroCampo = (k, v) => !cadTxt(v) ? "" : CAD_EMAILS.has(k) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cadTxt(v)) ? "Confira o e-mail: falta o @ ou o final (.com)."
  : CAD_FONES.has(k) && (String(v).replace(/\D/g, "").length < 10 || String(v).replace(/\D/g, "").length > 15) ? "Confira o número: use o DDD, por exemplo (45) 99999-0000." : "";
const cadObrigatorios = d => ["dono_nome", "dono_celular", ...(d.tipo_conta === "pessoa" ? [] : ["empresa_nome"])];
const cadFalta = d => cadObrigatorios(d).filter(k => !cadTxt(d[k]));
const cadCompleto = d => !!d && !cadFalta(d).length;

// ---------------------------------------------------------------- as mensagens
// Troca de letra por letra (mantém o tamanho do texto, para achar o ponto certo no original).
const cadSemAcento = s => Array.from(String(s || ""), c => c.normalize("NFD")[0].toLowerCase()).join("");
function cadNomeCurto(d) {
  let nome = cadNome(d?.nome_mensagem);
  const empresa = cadSemAcento(cadNome(d?.empresa_nome)), onde = empresa ? cadSemAcento(nome).indexOf(empresa) : -1;
  // "Ana, da Empresa X" neste campo sairia "Ana, da Empresa X, da Empresa X": fica só o que vem antes da empresa.
  if (onde >= 0) nome = nome.slice(0, onde).replace(/(?:[\s,|–-]|\s(?:da|do|de))+$/i, "").trim();
  return nome || cadTxt(d?.dono_nome).split(/\s+/)[0] || "";
}
const cadTemPalavra = (texto, palavra) => new RegExp(`(^|[^a-z0-9])${palavra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(texto);
const cadArtigo = empresa => /^(grupo|studio|estudio|instituto|escritorio|salao|mercado|supermercado|laboratorio|atelie|centro|restaurante|hotel|colegio|consultorio)\b/.test(cadSemAcento(empresa)) ? "do" : "da";

// Cumprimento que abre a mensagem (texto sem acento e em minúscula), em três formas:
//  "Olá." / "Olá, tudo bem?"  ·  "Oi, pessoal da Dr. Fulano!"  ·  "Oi, Fulana!" / "Oi, Beltrano, tudo bem?"
// Títulos ("Oi, Dra. Ana") não contam como fim de frase.
const CAD_CUMPRIMENTO = /^\s*(?:ola|oi|bom dia|boa tarde|boa noite)(?:,?\s*(?:tudo (?:bem|certo))?[.!?]|,?\s*(?:pessoal|equipe)(?:(?!\bvi\b)[^!?\n]){0,60}!|,\s*(?!(?:dr|dra|sr|sra|prof)\b)[a-z]{2,20}(?:,\s*tudo (?:bem|certo))?[!?])(?:\s+tudo (?:bem|certo)[^.!?\n]{0,20}\?)?\s+/;

// Põe o nome de quem envia na mensagem. Só mexe quando reconhece a frase com segurança; na dúvida, o texto fica como está:
//  1) a mensagem já cita o nome -> não muda;
//  2) "Aqui é da/a <empresa da conta>" -> "Aqui é Nome, da <empresa>";
//  3) ninguém se apresenta e a mensagem abre com um cumprimento -> "Aqui é Nome, da Empresa." logo depois do cumprimento.
function cadPessoalizar(msg, d, conta) {
  const texto = String(msg || ""), nome = cadNomeCurto(d);
  if (!texto || !nome || !cadCompleto(d)) return texto;
  const t = cadSemAcento(texto);
  if (t.length !== texto.length || cadTemPalavra(t, cadSemAcento(nome).split(/\s+/)[0])) return texto;
  const empresa = d.tipo_conta === "pessoa" ? "" : cadNome(d.empresa_nome);
  const nomes = [empresa, conta].map(n => cadSemAcento(cadNome(n))).filter(x => x.length >= 3);
  const m = /(^|[^a-z0-9])aqui e (?:(da|do|a|o) )?/.exec(t);
  if (m) {
    const inicio = m.index + m[1].length, fim = m.index + m[0].length, resto = t.slice(fim);
    if (!m[2] || !nomes.some(x => resto.startsWith(x) && !/[a-z0-9]/.test(resto[x.length] || ""))) return texto;
    return texto.slice(0, inicio + "aqui e ".length) + `${nome}, ${m[2] === "do" || m[2] === "o" ? "do" : "da"} ` + texto.slice(fim);
  }
  // Já se apresenta de outro jeito ("Somos…", "Aqui na <empresa>…"): citou a empresa ou falou de si, não mexe.
  if (nomes.some(x => cadTemPalavra(t, x)) || /(^|[^a-z])(aqui quem fala|quem fala|somos|sou|me chamo|meu nome|falo d[ao]|falamos d[ao])($|[^a-z])/.test(t)) return texto;
  const oi = CAD_CUMPRIMENTO.exec(t);
  if (!oi || !/\p{Lu}/u.test(texto.charAt(oi[0].length))) return texto;
  const quem = `Aqui é ${nome}${empresa ? `, ${cadArtigo(empresa)} ${empresa}` : ""}${empresa.endsWith(".") ? "" : "."} `;
  return texto.slice(0, oi[0].length) + quem + texto.slice(oi[0].length);
}

// E-mail: assinatura com nome, empresa e número no fim.
function cadAssinar(corpo, d) {
  const texto = String(corpo || "");
  if (!texto || !cadCompleto(d)) return texto;
  const fone = cadTxt(d.dono_celular).replace(/\D/g, "");
  if (texto.replace(/\D/g, "").includes(fone)) return texto;
  const empresa = d.tipo_conta === "pessoa" ? "" : cadNome(d.empresa_nome);
  const ultima = cadSemAcento(texto.trim().split("\n").pop());
  return `${texto.trimEnd()}\n\n${[cadTxt(d.dono_nome), empresa && ultima !== cadSemAcento(empresa) ? empresa : "", cadTxt(d.dono_celular)].filter(Boolean).join("\n")}`;
}

// O nome da empresa mudou no Meu cadastro: as mensagens prontas (escritas com o nome antigo ou com o nome da conta) saem com o novo.
// Só depois de salvar no Meu cadastro, só para empresa, e só o nome inteiro, como palavra.
function cadTrocarNome(msg, d, conta) {
  let texto = String(msg || "");
  const novo = cadNome(d?.empresa_nome), n = cadSemAcento(novo);
  if (!texto || !d?.tipo_conta || d.tipo_conta === "pessoa" || !novo) return texto;
  const antigos = [conta, ...(Array.isArray(d.empresa_anteriores) ? d.empresa_anteriores : [])].map(cadNome)
    .filter(a => a.length >= 4 && cadSemAcento(a) !== n).sort((a, b) => b.length - a.length);
  for (const antigo of antigos) {
    const t = cadSemAcento(texto), x = cadSemAcento(antigo);
    if (t.length !== texto.length) break;
    const achados = [], jaNovo = [];
    for (let j = t.indexOf(n); j >= 0; j = t.indexOf(n, j + 1)) jaNovo.push(j);
    for (let i = t.indexOf(x); i >= 0; i = t.indexOf(x, i + x.length))   // fora o trecho que já faz parte do nome novo ("Alfa" dentro de "Alfa Motores")
      if (!/[a-z0-9]/.test(t[i - 1] || "") && !/[a-z0-9]/.test(t[i + x.length] || "") && !jaNovo.some(j => j <= i && i + x.length <= j + n.length)) achados.push(i);
    for (const i of achados.reverse()) texto = texto.slice(0, i) + novo + texto.slice(i + x.length);
  }
  return texto;
}

// Usadas pelo painel (index.html): aplicam o cadastro carregado.
const cadMensagem = (texto, idioma) => idioma === "en" ? String(texto || "") : cadPessoalizar(cadTrocarNome(texto, S.cadastro?.dados, S.empresaNome), S.cadastro?.dados, S.empresaNome);
const cadCorpoEmail = texto => cadAssinar(texto, S.cadastro?.dados);

// ---------------------------------------------------------------- Início
function cadAssinaturaCurta(d) { return d.tipo_conta === "pessoa" ? cadNomeCurto(d) : `${cadNomeCurto(d)}, ${cadArtigo(d.empresa_nome)} ${cadNome(d.empresa_nome)}`; }
function cadCartaoInicio() {
  if (!S.cadastro) return "";   // banco sem a função (ou sem acesso): o Início fica como antes
  const d = S.cadastro.dados || {};
  if (!cadCompleto(d)) return `<div class="card cad-chamada falta"><div class="grow"><h2>${cadPode() ? "Faça o seu cadastro" : "Falta o cadastro da empresa"}</h2>
      <p class="muted">${cadPode() ? "Seu nome, número e dados da empresa. Eles entram nas mensagens que você envia." : "Peça ao dono ou a um administrador para preencher."}</p></div>
      ${cadPode() ? `<a class="btn pri" href="#/cadastro">Preencher cadastro</a>` : ""}</div>`;
  return `<div class="card cad-chamada"><div class="grow"><p>Suas mensagens se apresentam como <b>${esc(cadAssinaturaCurta(d))}</b>.</p></div>
      <a class="btn sm" href="#/cadastro">${ic("edit")}${cadPode() ? "Editar cadastro" : "Ver cadastro"}</a></div>`;
}

// ---------------------------------------------------------------- aba Meu cadastro
// Exemplo mostrado na tela: uma mensagem pronta da própria conta que mude com o cadastro; sem nenhuma, um modelo marcado como exemplo.
function cadExemplo(d) {
  for (const e of S.empresas || []) for (const k of e.campanhas || []) {
    if (!k.mensagem_pt || k.idioma === "en") continue;
    const nova = cadPessoalizar(k.mensagem_pt, d, S.empresaNome);
    if (nova !== k.mensagem_pt) return { texto: nova, rotulo: `Uma mensagem pronta sua, para ${e.nome}` };
  }
  const empresa = d.tipo_conta === "pessoa" ? "" : cadNome(d.empresa_nome) || "sua empresa";
  return { texto: cadPessoalizar("Olá, tudo bem? Pesquisei a Loja Exemplo na internet e quis falar com vocês. Posso mostrar, sem compromisso?", { ...d, empresa_nome: empresa }, S.empresaNome), rotulo: "Exemplo" };
}

// Antes e depois para o pré-save: uma mensagem pronta que cite o nome antigo; sem nenhuma, um modelo.
function cadExemploDeTroca(antes, dados) {
  const guardado = S.cadastro.dados || {};
  const novo = { ...dados, empresa_anteriores: [...(guardado.empresa_anteriores || []), antes] };
  let base = "";
  for (const e of S.empresas || []) for (const k of e.campanhas || [])
    if (!base && k.mensagem_pt && k.idioma !== "en" && cadSemAcento(k.mensagem_pt).includes(cadSemAcento(antes))) base = k.mensagem_pt;
  base = base || `Olá, tudo bem? Aqui é da ${antes}. Posso mostrar, sem compromisso?`;
  return { antes: cadPessoalizar(cadTrocarNome(base, guardado, S.empresaNome), guardado, S.empresaNome), depois: cadPessoalizar(cadTrocarNome(base, novo, S.empresaNome), novo, S.empresaNome) };
}

function cadCampoHtml(k, d, dis, obrig) {
  const [rotulo, tipo, dica, auto] = CAD_CAMPOS[k], v = d[k] ?? "", id = "cad_" + k;
  const lbl = `${esc(rotulo)}${obrig ? ` <abbr class="cn-obr" title="Obrigatório">*</abbr>` : ""}`;
  const ajuda = `${dica ? `<small id="${id}_dica">${esc(dica)}</small>` : ""}<small class="cn-err" id="${id}_erro" data-erro="${k}" role="alert"></small>`;
  const a11y = `aria-describedby="${dica ? id + "_dica " : ""}${id}_erro" ${obrig ? 'aria-required="true"' : ""}`;
  if (tipo === "escolha") return `<div class="field"><label for="${id}">${lbl}</label><select class="select" id="${id}" data-cad="${k}" ${a11y} ${dis}>${[["", "Escolha"], ["sim", "Sim"], ["nao", "Não"], ["nao_sei", "Não sei"]].map(([val, n]) => `<option value="${val}" ${v === val ? "selected" : ""}>${n}</option>`).join("")}</select>${ajuda}</div>`;
  if (tipo === "area") return `<div class="field cn-larga"><label for="${id}">${lbl}</label><textarea class="input" id="${id}" data-cad="${k}" rows="3" maxlength="600" ${a11y} ${dis}>${esc(v)}</textarea>${ajuda}</div>`;
  return `<div class="field"><label for="${id}">${lbl}</label><input class="input" id="${id}" name="${k}" data-cad="${k}" type="${tipo}" value="${esc(v)}" maxlength="300" autocomplete="${auto}" ${a11y} ${dis}>${ajuda}</div>`;
}

async function cadCarregar() {
  try { S.cadastro = await rpc("nexo_meu_cadastro", { p_agente: S.agente }); if (S.cadastro && !S.cadastro.dados) S.cadastro = null; }
  catch { S.cadastro = null; }
}

async function cadastroTela(el) {
  const topo = `<div class="page-h"><div><h1>Meu cadastro</h1><p>Seus dados e os da empresa. É com eles que as suas mensagens se apresentam.</p></div></div>`;
  el.innerHTML = `${topo}<div class="sk" style="height:320px"></div>`;
  await cadCarregar();
  if (rotaAtual() !== "cadastro") return;
  if (!S.cadastro) { el.innerHTML = `${topo}<div class="alert warn">${ic("alert")}<div>Não deu para abrir o cadastro agora. Atualize a página em instantes.</div></div>`; return; }
  const pode = cadPode(), dis = pode ? "" : "disabled";
  const d = { ...(S.cadastro.dados || {}) };
  if (!d.tipo_conta) d.tipo_conta = "empresa";
  if (!d.empresa_nome && !d.dono_nome) d.empresa_nome = S.cadastro.empresa_conta || "";   // sugestão: o nome da conta, que a pessoa pode trocar

  const desenhar = () => {
    const empresa = d.tipo_conta !== "pessoa", obrig = cadObrigatorios(d);
    const campos = lista => lista.filter(k => empresa || !CAD_SO_EMPRESA.has(k)).map(k => cadCampoHtml(k, d, dis, obrig.includes(k))).join("");
    const mais = ["cidade_uf", "endereco", "site", "email_comercial", "telefone_comercial", "tem_cnpj", "cnpj"];
    const ex = cadExemplo(d);
    el.innerHTML = `<div class="cad">${topo}
      ${pode ? "" : `<div class="alert">${ic("info")}<div>Só o dono, um administrador ou um editor da empresa preenche esta tela.</div></div>`}
      <form class="card sdr-card" id="cadForm" novalidate>
        <div class="field"><span id="cadTipoRotulo">Como você trabalha?</span><div class="chips" role="group" aria-labelledby="cadTipoRotulo">${[["empresa", "Tenho uma empresa"], ["pessoa", "Trabalho por conta própria"]].map(([k, n]) => `<button type="button" class="chip" data-tipo="${k}" aria-pressed="${d.tipo_conta === k}" ${dis}>${n}</button>`).join("")}</div></div>
        <h2>Você</h2><div class="sdr-grade">${campos(["dono_nome", "nome_mensagem", "dono_celular", "dono_email"])}</div>
        <h2>${empresa ? "A empresa" : "O seu trabalho"}</h2><div class="sdr-grade">${campos(["empresa_nome", "atividade"])}</div>
        <details class="cn-mais" ${mais.some(k => cadTxt(d[k])) ? "open" : ""}><summary>Mais dados (pode deixar para depois)</summary><div class="sdr-grade">${campos(mais)}</div></details>
        <section class="cad-previa" aria-labelledby="cadPreviaH"><h3 id="cadPreviaH">Como a mensagem sai</h3><div class="peq muted" id="cadPreviaRotulo">${esc(ex.rotulo)}</div><div class="msg" id="cadPreviaTexto">${esc(ex.texto)}</div>
          <p class="peq muted">O seu nome entra na hora de enviar ou copiar, também nas mensagens já prontas. Quando a mensagem já se apresenta de outro jeito, o texto fica como está. No e-mail, entra a sua assinatura.</p></section>
        <p class="peq muted">Não coloque senha, código, CPF nem data de nascimento: o cadastro não guarda esses dados.</p>
        ${pode ? `<div class="cn-rodape"><span class="muted peq" id="cadEstado" aria-live="polite">${S.cadastro.dados?.tipo_conta ? "Cadastro salvo." : cadCompleto(S.cadastro.dados) ? "Confira os dados e clique em Salvar cadastro." : "Os campos com * são obrigatórios."}</span><button type="submit" class="btn pri" id="cadSalvar">Salvar cadastro</button></div>` : ""}
      </form></div>`;
    ligar();
  };
  const previa = () => { const ex = cadExemplo(d); el.querySelector("#cadPreviaRotulo").textContent = ex.rotulo; el.querySelector("#cadPreviaTexto").textContent = ex.texto; };
  const erro = (k, texto) => { const x = el.querySelector(`[data-erro="${k}"]`), campo = el.querySelector("#cad_" + k); if (x) x.textContent = texto; if (campo) campo.setAttribute("aria-invalid", texto ? "true" : "false"); };
  const ligar = () => {
    el.querySelectorAll("[data-tipo]").forEach(b => b.onclick = () => { d.tipo_conta = b.dataset.tipo; desenhar(); el.querySelector(`[data-tipo="${d.tipo_conta}"]`)?.focus(); });
    el.querySelectorAll("[data-cad]").forEach(x => {
      x.oninput = x.onchange = () => { d[x.dataset.cad] = x.value; erro(x.dataset.cad, ""); const s = el.querySelector("#cadEstado"); if (s) s.textContent = "Alterações ainda não salvas."; previa(); };
      x.onblur = () => erro(x.dataset.cad, cadErroCampo(x.dataset.cad, x.value));
    });
    el.querySelector("#cadForm").onsubmit = async ev => {
      ev.preventDefault();
      if (!pode) return;
      const visiveis = Object.keys(CAD_CAMPOS).filter(k => d.tipo_conta !== "pessoa" || !CAD_SO_EMPRESA.has(k));
      const erros = visiveis.map(k => [k, cadErroCampo(k, d[k]) || (cadFalta(d).includes(k) ? "Preencha este campo." : "")]).filter(([, e]) => e);
      visiveis.forEach(k => erro(k, ""));
      if (erros.length) {
        erros.forEach(([k, e]) => erro(k, e));
        const primeiro = el.querySelector("#cad_" + erros[0][0]);
        const dobra = primeiro?.closest("details"); if (dobra) dobra.open = true;
        primeiro?.focus(); toast(`Confira: ${erros.map(([k]) => CAD_CAMPOS[k][0]).join(", ")}.`, true); return;
      }
      const dados = Object.fromEntries([["tipo_conta", d.tipo_conta], ...visiveis.map(k => [k, (k === "empresa_nome" || k === "nome_mensagem" ? cadNome : cadTxt)(d[k])]).filter(([, v]) => v)]);
      const gravarCadastro = async () => {
        const botao = el.querySelector("#cadSalvar"); botao.disabled = true; botao.textContent = "Salvando…";
        try {
          await rpc("nexo_meu_cadastro_salvar", { p_agente: S.agente, p_dados: dados });
          S.cadastro = { ...S.cadastro, dados, atualizado_em: new Date().toISOString() };
          await cadCarregar();   // traz a lista de nomes anteriores, feita no banco
          botao.disabled = false; botao.textContent = "Salvar cadastro";
          el.querySelector("#cadEstado").textContent = "Cadastro salvo.";
          toast("Cadastro salvo. As mensagens já saem com estes dados.");
          pintarNav();
        } catch (e) { botao.disabled = false; botao.textContent = "Salvar cadastro"; toast(msgErro(e), true); }
      };
      // Pré-save: se o nome da empresa vai mudar nas mensagens, mostra antes e depois e só grava com a confirmação.
      const antes = S.cadastro.dados?.tipo_conta ? cadNome(S.cadastro.dados.empresa_nome) : cadNome(S.cadastro.empresa_conta);
      if (dados.tipo_conta === "empresa" && antes && cadSemAcento(antes) !== cadSemAcento(dados.empresa_nome)) {
        const exemplo = cadExemploDeTroca(antes, dados);
        confirmar("Confira antes de salvar", `O nome nas mensagens passa de <b>${esc(antes)}</b> para <b>${esc(dados.empresa_nome)}</b>, também nas que já estão prontas.</p>
          <div class="peq muted">Como sai hoje</div><div class="msg" id="cadAntes">${esc(exemplo.antes)}</div>
          <div class="peq muted" style="margin-top:8px">Como vai sair</div><div class="msg" id="cadDepois">${esc(exemplo.depois)}</div><p class="t2" style="margin:0">`, gravarCadastro, "Confirmar e salvar");
        document.querySelector("#modal [data-fechar]")?.focus();
        return;
      }
      await gravarCadastro();
    };
  };
  desenhar();
}
