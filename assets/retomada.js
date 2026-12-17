"use strict";
/* Fila "Para retomar" (Ricardo, 17/12/2026: "não estou tendo resultado com o prospect"). O diagnóstico mostrou interessados
   largados depois de um vídeo e de um "fico à disposição", gente que nunca recebeu o 2º contato e robôs de atendimento
   contados como resposta. Esta fila mostra, dentro de "Para enviar", quem precisa do próximo passo hoje, com a mensagem pronta:
     interessado - respondeu e a conversa parou: propor dia e hora (nunca "fico à disposição");
     robo        - só a resposta automática da empresa respondeu: perguntar quem cuida, em horário comercial;
     segundo     - abordado sem resposta há 3 dias: 2º contato (aqui vai o link escolhido em Meus links);
     terceiro    - 2 contatos sem resposta há 4 dias (uma semana do primeiro): último contato.
   Lead com tarefa aberta ou retorno marcado fica fora: o próximo passo dele já existe.
   O painel NÃO envia: abre o WhatsApp com o texto, a pessoa envia e diz se saiu. "Sim, enviei" grava no histórico
   "Retomada: ..." (banco: 20261217100000_nexo_prospect_retomada.sql), e o contato sai da fila.
   Usa S, rpc, esc, ic, $$, hoje, somaDias, msgComLink, tarefaDe, filaFone, abrirFicha, copiarTexto, toast, msgErro,
   carregarTudo, hrefSeguro, campDe e S.tarefas do painel. */

const RT_DIA = 864e5;
const RT = { abertas: new Set() };
const rtMs = v => { const t = v ? Date.parse(v) : NaN; return isFinite(t) ? t : 0; };
const rtDias = t => (Date.now() - t) / RT_DIA;
const RT_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/* Os dois próximos dias úteis, para a mensagem propor horário: "amanhã" quando amanhã é dia útil. */
function rtDiasUteis(agora = new Date()) {
  const l = [];
  for (let i = 1; l.length < 2 && i < 8; i++) {
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i), w = d.getDay();
    if (w !== 0 && w !== 6) l.push(i === 1 ? "amanhã" : RT_SEMANA[w]);
  }
  return l;
}
/* Resposta automática conta só para o robô: é a última mensagem que chegou (o SDR marca o evento junto da mensagem). */
const rtAutoUltima = c => { const a = rtMs(c.ult_auto), en = rtMs(c.ult_entrada); return !!a && (!en || Math.abs(en - a) < 10 * 60 * 1000 || a > en); };
const rtHorarioComercial = (d = new Date()) => d.getDay() > 0 && d.getDay() < 6 && ((d.getHours() >= 9 && d.getHours() < 11) || (d.getHours() >= 14 && d.getHours() < 17));

function rtSituacao(e) {
  const c = e.contato;
  if (!c || filaFone(e.whatsapp).length < 12 || tarefaDe(e)) return null;   // banco sem a migração, sem WhatsApp, ou já tem próximo passo
  if (["perdido", "nao_contatar", "cliente", "proposta", "novo", "qualificado", "abordar"].includes(e.status)) return null;
  const saida = Math.max(rtMs(c.ult_saida), rtMs(c.ult_abordagem), rtMs(c.ult_retomada)), entrada = rtMs(c.ult_entrada);
  if (!saida && !entrada) return null;
  const toques = Math.max(Number(c.saidas) || 0, Number(c.abordagens) || 0, 1 + (Number(c.retomadas) || 0));
  // O SDR põe em "Respondeu" até quem só recebeu a resposta automática: esse segue a sequência de quem não respondeu.
  const soRobo = rtAutoUltima(c);
  if (soRobo && rtMs(c.ult_auto) > saida) {
    if (rtDias(rtMs(c.ult_auto)) < 0.4 || toques >= 3) return null;
    return { tipo: "robo", desde: rtMs(c.ult_auto), toques };
  }
  if (["respondeu", "quente"].includes(e.status) && !soRobo) {
    const ult = Math.max(saida, entrada);
    if (rtDias(ult) < (entrada > saida ? 1 : 2)) return null;
    return { tipo: "interessado", desde: ult, eleEscreveu: entrada > saida, toques };
  }
  if ((e.status !== "abordado" && !soRobo) || (entrada > saida && !soRobo)) return null;
  if (toques <= 1 && rtDias(saida) >= 3) return { tipo: "segundo", desde: saida, toques };
  if (toques === 2 && rtDias(saida) >= 4) return { tipo: "terceiro", desde: saida, toques };
  return null;
}

const RT_TIPO = {
  interessado: { ordem: 0, rotulo: "Interessado parado", tom: "warn", feito: "Proposta de horário" },
  robo: { ordem: 1, rotulo: "Só o robô respondeu", tom: "info", feito: "Pergunta para uma pessoa (depois do robô)" },
  segundo: { ordem: 2, rotulo: "2º contato", tom: "", feito: "2º contato" },
  terceiro: { ordem: 3, rotulo: "Último contato", tom: "", feito: "3º e último contato" }
};

function rtMensagem(e, s) {
  const [d1, d2] = rtDiasUteis();
  if (s.tipo === "interessado") return `Oi! Retomando nossa conversa: consigo te mostrar tudo em 10 minutos, por aqui mesmo ou numa ligação rápida. Fica melhor ${d1} às 10h ou ${d2} às 15h?`;
  if (s.tipo === "robo") return "Oi! Recebi a resposta automática. Quem cuida da divulgação e do atendimento aí? Queria mostrar uma coisa rápida, que leva 2 minutos.";
  if (s.tipo === "terceiro") return "Oi! Última mensagem por aqui, prometo. Se fizer sentido para vocês, é só responder \"sim\" que eu te mando. Se não for o momento, tudo bem também.";
  const base = e.tem_raiox
    ? "Oi, tudo bem? Te mandei uma mensagem há alguns dias. Montei um raio-x rápido de como vocês aparecem no Google. Posso te mandar por aqui?"
    : "Oi, tudo bem? Te mandei uma mensagem há alguns dias. Posso te mostrar em 2 minutos o que encontrei sobre vocês? É sem compromisso.";
  return msgComLink(base, e.campanhas || []);   // o link escolhido em Meus links vai no 2º contato, não no primeiro
}

function rtLista() {
  return (S.empresas || []).map(e => ({ e, s: rtSituacao(e) })).filter(x => x.s)
    .sort((a, b) => RT_TIPO[a.s.tipo].ordem - RT_TIPO[b.s.tipo].ordem || b.s.desde - a.s.desde);
}

const rtQuando = t => { const d = Math.floor(rtDias(t)); return d <= 0 ? "hoje" : d === 1 ? "há 1 dia" : `há ${d} dias`; };
function rtDetalhe(s) {
  if (s.tipo === "interessado") return s.eleEscreveu ? `Respondeu ${rtQuando(s.desde)} e ficou sem resposta.` : `A conversa parou ${rtQuando(s.desde)}, depois da sua mensagem.`;
  if (s.tipo === "robo") return `A resposta automática chegou ${rtQuando(s.desde)}. Envie em horário comercial (9h às 11h ou 14h às 17h).`;
  return `Sem resposta. Último contato ${rtQuando(s.desde)}.`;
}

function rtCartao({ e, s }) {
  const msg = rtMensagem(e, s), aberta = RT.abertas.has(e.id), T = RT_TIPO[s.tipo];
  const url = `https://wa.me/${filaFone(e.whatsapp)}?text=${encodeURIComponent(msg)}`;
  const foraHora = s.tipo === "robo" && !rtHorarioComercial();
  const acoes = aberta
    ? `<div class="fila-conf" role="group" aria-label="A mensagem saiu?"><b>Enviou a mensagem?</b>
         <button type="button" class="btn pri" data-rt-sim="${esc(e.id)}">Sim, enviei</button>
         <button type="button" class="btn" data-rt-nao="${esc(e.id)}">Não enviei</button></div>`
    : `<a class="btn pri fila-enviar" data-rt-abrir="${esc(e.id)}" target="_blank" rel="noopener" href="${hrefSeguro(url)}">${ic("wa")}Enviar no WhatsApp</a>
       <button type="button" class="btn" data-rt-ficha="${esc(e.id)}">Ver conversa e ficha</button>`;
  return `<article class="card fila-card rt-card" data-rt="${esc(e.id)}">
    <div class="fila-topo"><div class="grow"><h2>${esc(e.nome)}</h2>
      <div class="peq muted">${esc([e.segmento, e.cidade].filter(Boolean).join(" · "))}</div></div>
      <span class="badge ${T.tom}">${esc(T.rotulo)}</span></div>
    <p class="peq rt-detalhe">${esc(rtDetalhe(s))}${foraHora ? " <b>Agora está fora desse horário.</b>" : ""}</p>
    ${s.tipo === "segundo" && e.tem_raiox ? `<p class="peq muted" style="margin:0">Se ele disser sim, mande a imagem do raio-x: ela está na ficha.</p>` : ""}
    <div class="msg fila-msg">${esc(msg)}</div>
    <div class="fila-acoes">${acoes}</div></article>`;
}

/* Seção dentro de "Para enviar" (vEnviar chama). Devolve o HTML; rtLigar liga os botões depois. */
/* 10 por vez: no primeiro dia a fila do Ricardo teria mais de 100. Os interessados vêm antes; o resto aparece conforme sai. */
const RT_POR_VEZ = 10;
function rtSecao() {
  const l = rtLista();
  if (!l.length) return "";
  const mais = l.length - RT_POR_VEZ;
  return `<section class="rt-secao" aria-labelledby="rtTit">
    <div class="rt-cab"><h2 id="rtTit">Para retomar <span class="badge">${l.length}</span></h2>
      <p class="muted peq">Quem já recebeu a primeira mensagem e precisa do próximo passo. Comece por aqui: quem respondeu vale mais que um contato novo.</p></div>
    <div class="fila-lista">${l.slice(0, RT_POR_VEZ).map(rtCartao).join("")}</div>
    ${mais > 0 ? `<p class="muted peq rt-mais">Mostrando ${RT_POR_VEZ} de ${l.length}. ${mais === 1 ? "O próximo aparece" : `Os outros ${mais} aparecem`} conforme você envia.</p>` : ""}</section>`;
}

function rtLigar(el, redesenhar) {
  $$("[data-rt-abrir]", el).forEach(a => a.addEventListener("click", () => {
    const x = rtLista().find(i => i.e.id === a.dataset.rtAbrir);
    if (x) copiarTexto(rtMensagem(x.e, x.s));   /* se o WhatsApp abrir sem o texto, é só colar */
    RT.abertas.add(a.dataset.rtAbrir);
    setTimeout(redesenhar, 400);
  }));
  $$("[data-rt-nao]", el).forEach(b => b.onclick = () => { RT.abertas.delete(b.dataset.rtNao); redesenhar(); });
  $$("[data-rt-ficha]", el).forEach(b => b.onclick = () => abrirFicha(b.dataset.rtFicha));
  $$("[data-rt-sim]", el).forEach(b => b.onclick = async () => {
    const id = b.dataset.rtSim, x = rtLista().find(i => i.e.id === id);
    if (!x) { RT.abertas.delete(id); redesenhar(); return; }
    b.disabled = true;
    const k = campDe(x.e) || {};
    try {
      // 2º e 3º contato de quem está em Abordado contam como contato; os outros entram como anotação (o status não muda).
      await rpc("nexo_prospect_registrar", { p_empresa: id, p_campanha: k.id || null, p_tipo: ["segundo", "terceiro"].includes(x.s.tipo) ? "abordagem" : "nota",
        p_canal: "whatsapp", p_texto: `Retomada: ${RT_TIPO[x.s.tipo].feito}`, p_valor_centavos: null, p_moeda: null });
      // Interessado: o horário proposto vira tarefa, para confirmar se ele não responder.
      if (x.s.tipo === "interessado" && !S.faltaCrm)
        await rpc("nexo_prospect_salvar_tarefa", { p_empresa: id, p_id: null, p_titulo: "Confirmar o horário proposto", p_vence_em: somaDias(2), p_campanha: k.id || null });
      RT.abertas.delete(id);
      toast(`${x.e.nome}: retomada registrada.`);
      await carregarTudo();
    } catch (err) { b.disabled = false; toast(msgErro(err), true); return; }
    redesenhar();
  });
}
