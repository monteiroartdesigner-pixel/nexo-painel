/* Central Nexo 360 · Implantação numa aba só, com os pontos obrigatórios (16/12/2026, pedido do Ricardo:
   "uma aba separada para o cliente estar configurando, com pontos importantes que não pode ficar sem preencher").
   As 8 partes da implantação (Cadastro, Contrato, Acessos, Arquivos, Diagnóstico, Questionário, Estratégia, Checklist) ficam
   dentro da aba Implantação, em passos. No topo, o que ainda falta dos 12 obrigatórios; o banco (nexo.faltam360 e a trava
   trava_conclusao360) não deixa marcar "Implantação concluída" nem "Em atendimento" enquanto faltar algum.
   Usa implantacao.js, diagnostico.js, checklist.js e central.js. As chaves de OBRIG são as mesmas de nexo.faltam360(). */
"use strict";
// [chave, o que falta, passo onde se resolve ("" = no topo da aba)]
const OBRIG = [
  ["razao_social", "Razão social", "cadastro"],
  ["cnpj", "CNPJ", "cadastro"],
  ["endereco", "Endereço completo", "cadastro"],
  ["contato_comercial", "Telefone ou e-mail comercial", "cadastro"],
  ["aprova", "Quem aprova os posts, com WhatsApp", "cadastro"],
  ["servicos", "Serviços contratados", "contrato"],
  ["inicio", "Início do contrato", "contrato"],
  ["contrato", "Contrato assinado anexado", "contrato"],
  ["responsavel", "Responsável na NEXO", ""],
  ["acesso", "Pelo menos um acesso (ou o cliente diz que não tem contas)", "acessos"],
  ["logotipo", "Logotipo nos arquivos", "arquivos"],
  ["estrategia", "Objetivo e público da estratégia", "estrategia"],
];
const OBRIG_NOME = Object.fromEntries(OBRIG.map(([k, n]) => [k, n]));
const OBRIG_CAMPOS = ["razao_social", "cnpj", "endereco", "telefone", "email"];   // campos do Cadastro marcados como obrigatórios
const IMP_PASSOS = [["cadastro", "Cadastro"], ["contrato", "Contrato"], ["acessos", "Acessos"], ["arquivos", "Arquivos"], ["diagnostico", "Diagnóstico"],
  ["questionario", "Questionário"], ["estrategia", "Estratégia"], ["checklist", "Checklist"]];
Object.assign(ERROS_IMP, { inicie_a_implantacao: ERROS_IMP.inicie_a_implantacao || "Inicie a implantação deste cliente primeiro." });
const IMP_PASSO_FN = { cadastro: "abaCadastro", contrato: "abaContratoImp", acessos: "abaAcessos", arquivos: "abaArquivos", diagnostico: "abaDiagnostico",
  questionario: "abaQuestionario", estrategia: "abaEstrategia", checklist: "abaChecklist" };
const ehPasso = a => a in IMP_PASSO_FN;
let IMP_SEM_FAIXA = false;   // enquanto a aba Implantação desenha um passo, a faixa de status aparece uma vez só, no topo
Object.assign(ERROS_IMP, { faltam_obrigatorios: "Ainda faltam pontos obrigatórios. A lista está no topo da aba Implantação." });
const faltamDe = id => Array.isArray(IMP[id]?.faltam) ? IMP[id].faltam : null;

function painelObrig(c) {
  const f = faltamDe(c.id);
  if (!f) return "";
  const prontos = OBRIG.length - f.length, pct = Math.round(prontos / OBRIG.length * 100);
  return `<section class="folha obrig${f.length ? "" : " completo"}"><div class="topo"><div><h2>Obrigatórios: ${prontos} de ${OBRIG.length}</h2>
    <p class="peq">${f.length ? `Enquanto faltar algum, a implantação não pode ser marcada como concluída nem em atendimento.` : "Tudo preenchido. A implantação pode ser concluída pelo status acima."}</p></div></div>
    <div class="barra" role="img" aria-label="${prontos} de ${OBRIG.length} obrigatórios preenchidos"><span style="width:${pct}%"></span></div>
    ${f.length ? `<ul class="faltam">${f.map(k => { const [, n, passo] = OBRIG.find(o => o[0] === k) || [k, k, ""];
      return `<li>${passo ? `<button class="leve" data-aba="${passo}">${esc(n)}</button>` : `<span>${esc(n)} <small>(no campo acima)</small></span>`}</li>`; }).join("")}</ul>` : ""}</section>`;
}
function abaImplantacao(c) {
  const f = faltamDe(c.id);
  if (ABA === "implantacao") ABA = (f && OBRIG.find(o => f.includes(o[0]) && o[2])?.[2]) || "cadastro";
  const espera = impEsperar(c), i = espera ? null : IMP[c.id].implantacao, porPasso = p => f ? OBRIG.filter(o => o[2] === p && f.includes(o[0])).length : 0;
  const nav = `<nav class="passos" aria-label="Partes da implantação">${IMP_PASSOS.map(([k, n], x) => {
    const falta = porPasso(k);
    return `<button aria-current="${ABA === k ? "step" : "false"}" data-aba="${k}"><span class="num">${x + 1}</span>${n}${falta ? `<span class="falta" title="${falta} obrigatório${falta > 1 ? "s" : ""} faltando">${falta}</span>` : ""}</button>`;
  }).join("")}</nav>`;
  if (espera) return nav + (ABA === "contrato" ? abaContratoImp(c) : espera);   // sem o banco da implantação, o contrato antigo continua
  IMP_SEM_FAIXA = true;
  let corpo;
  try { corpo = window[IMP_PASSO_FN[ABA]](c); } finally { IMP_SEM_FAIXA = false; }
  return `${impFaixa(c, i)}${i ? painelObrig(c) + painelFicha(c) : ""}${nav}<div class="passo">${corpo}</div>`;
}
// Rótulo dos campos obrigatórios no Cadastro (o que ainda falta fica em vermelho).
function marcaObrig(c, k) {
  if (!OBRIG_CAMPOS.includes(k)) return "";
  const f = faltamDe(c.id) || [], falta = f.includes(k) || ((k === "telefone" || k === "email") && f.includes("contato_comercial"));
  return ` <span class="obrig${falta ? " falta" : ""}">${k === "telefone" || k === "email" ? "obrigatório: telefone ou e-mail" : "obrigatório"}</span>`;
}

/* Link para o cliente preencher (ficha.html, 16/12/2026). O que ele salva já entra no Cadastro, Responsáveis, Acessos e Arquivos. */
const linkFicha = f => f?.token ? new URL("ficha.html", location.href).href + "#" + f.token : "";
function zapFicha(c, f) {
  const l = IMP[c.id]?.contatos || [], quem = l.find(x => x.papeis?.includes("proprietario") && x.whatsapp) || l.find(x => x.whatsapp);
  const numero = quem?.whatsapp || c.whatsapp;
  if (!numero) return "";
  const nome = (quem?.nome || c.contato || "").split(" ")[0];
  const texto = `Oi${nome ? ", " + nome : ""}! Para começarmos a implantação da ${c.nome}, preciso de alguns dados da empresa: CNPJ, endereço, quem aprova os posts, as contas (sem senha) e o logotipo. Dá para preencher pelo celular e salvar aos poucos: ${linkFicha(f)}`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}
function painelFicha(c) {
  const f = IMP[c.id]?.ficha;
  if (!f) return `<section class="folha ficha-link"><div class="topo"><div><h2>Link para o cliente preencher</h2>
    <p class="peq">O cliente preenche pelo celular, sem senha: dados da empresa, responsáveis, contas (sem senha) e logotipo. O que ele salva já entra aqui na ficha.</p></div>
    <button class="btn pri" data-ficha-criar="${esc(c.id)}">Criar o link</button></div></section>`;
  const zap = zapFicha(c, f), contas = IMP[c.id]?.implantacao?.cadastro?.contas || {};
  const RESP_T = { tem: "tem", nao_tem: "não tem", nao_sei: "não sabe" }, nomes = typeof PLAT === "object" ? PLAT : {};
  const resp = Object.entries(contas).map(([k, v]) => `${esc(nomes[k] || k)}: <b>${RESP_T[v] || v}</b>`).join(" · ");
  const estado = f.status === "enviada" ? selo(`Cliente terminou em ${quando(f.enviado_em)}`, "ok") : f.salvo_em ? selo(`Cliente salvou em ${quando(f.salvo_em)}`, "azul") : selo("Esperando o cliente", "warn");
  return `<section class="folha ficha-link"><div class="topo"><div><h2>Link para o cliente preencher</h2><div class="fila selos">${estado}</div></div></div>
    <label>Link<input readonly value="${esc(linkFicha(f))}" data-ficha-link></label>
    <div class="fila"><button class="btn pri" data-ficha-copiar>Copiar o link</button>${zap ? `<a class="btn" target="_blank" rel="noopener" href="${esc(zap)}">Mandar no WhatsApp</a>` : ""}
      <button class="leve" data-ficha-novo="${esc(c.id)}">Trocar o link</button>${f.status === "enviada" ? `<button class="leve" data-ficha-reabrir="${esc(c.id)}">Reabrir para o cliente</button>` : ""}</div>
    ${resp ? `<p class="contas-cliente">Contas, segundo o cliente: ${resp}</p>` : ""}
    <p class="peq">O WhatsApp abre com a mensagem pronta; quem envia é você. O que o cliente salva entra na hora: Cadastro, Responsáveis, Acessos (como pendentes) e Arquivos (logotipo).</p></section>`;
}
document.addEventListener("click", async ev => {
  const q = s => ev.target.closest(s);
  let el;
  const faz = async (el, fn, ok) => { el.disabled = true; try { await fn(); await impDepois(rota().id, ok); } catch (e) { avisar(msgImp(e), true); el.disabled = false; } };
  if ((el = q("[data-ficha-criar]"))) return faz(el, () => rpc("nexo360_ficha_link", { p_cliente: el.dataset.fichaCriar }), "Link criado. Copie ou mande no WhatsApp.");
  if ((el = q("[data-ficha-novo]"))) {
    if (!confirm("Trocar o link? O antigo para de funcionar. O que o cliente já preencheu continua.")) return;
    return faz(el, () => rpc("nexo360_ficha_link", { p_cliente: el.dataset.fichaNovo, p_novo: true }), "Link novo criado. O antigo parou de funcionar.");
  }
  if ((el = q("[data-ficha-reabrir]"))) return faz(el, () => rpc("nexo360_ficha_link", { p_cliente: el.dataset.fichaReabrir, p_reabrir: true }), "Reaberto. O cliente pode mexer de novo pelo mesmo link.");
  if (q("[data-ficha-copiar]")) {
    try { await navigator.clipboard.writeText($("[data-ficha-link]").value); avisar("Link copiado. Cole na conversa com o cliente."); }
    catch { $("[data-ficha-link]").select(); avisar("Copie o link selecionado com Ctrl+C.", true); }
  }
});
