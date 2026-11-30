"use strict";
// ============================================================================
// AVISO DE BUSCA QUE NÃO RODOU (30/11/2026, pedido do Ricardo).
// Os horários continuam 06:10, 12:10 e 18:10. Se um não der certo, o aplicativo avisa; quem decide rodar de novo é a pessoa,
// pela Busca de emergência. O banco confere busca por busca de cada conta (nexo_busca_conferencia).
// Vermelho: as buscas desta conta não rodaram. Amarelo (só plataforma): contas de clientes sem nenhuma busca.
// Usa S, rpc, esc, ic, confirmar, pedirRodada, pintarNav, render, rotaAtual e FUSO do Prospect.
// O aviso aparece com o aplicativo aberto; com ele fechado, aparece ao abrir.
// ============================================================================

const AB = { dados: null, timer: null };
const abLer = k => { try { return localStorage.getItem(k); } catch { return null; } };
const abGravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento: o aviso volta a aparecer */ } };

async function abCarregar() {
  try {
    const d = await rpc("nexo_busca_conferencia", { p_agente: S.agente });
    AB.dados = d && d.horario && d.minhas ? d : null;
  } catch { AB.dados = null; }   // banco sem a função: o painel fica como antes
}
const abMinhaFalhou = () => !!AB.dados && AB.dados.minhas.previstas > 0 && AB.dados.minhas.feitas === 0;
const abClientes = () => (AB.dados && AB.dados.master && AB.dados.contas) || [];
const abFalhou = () => abMinhaFalhou() || abClientes().length > 0;

const abHora = iso => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
function abQuando() {
  const dia = x => new Date(x).toLocaleDateString("pt-BR", { timeZone: FUSO });
  return `das ${abHora(AB.dados.horario)}${dia(AB.dados.horario) === dia(Date.now()) ? "" : " de ontem"}`;
}
const abLista = nomes => nomes.length <= 3 ? nomes.join(nomes.length === 2 ? " e " : ", ") : `${nomes.slice(0, 3).join(", ")} e mais ${nomes.length - 3}`;
function abTitulo() { return abFalhou() ? "⚠ " : ""; }
function abAvisoNoMenu() {
  return abFalhou() ? `<b class="cnt ab-cnt" title="A busca ${esc(abQuando())} não foi feita">!</b>` : "";
}
function abTexto() {
  const nomes = abClientes().map(c => c.nome);
  if (abMinhaFalhou()) {
    const n = AB.dados.minhas.previstas;
    return { grave: true, titulo: `A busca ${abQuando()} não foi feita.`,
      texto: `${n === 1 ? "A sua busca deste horário não rodou" : `Nenhuma das suas ${n} buscas deste horário rodou`}.${nomes.length ? ` Também ficaram sem busca: ${abLista(nomes)}.` : ""}` };
  }
  return { grave: false, titulo: `A busca ${abQuando()} não rodou para ${nomes.length === 1 ? "1 cliente" : `${nomes.length} clientes`}.`, texto: `Sem nenhuma busca: ${abLista(nomes)}. As suas rodaram.` };
}

function abPintarTitulo() {
  const limpo = document.title.replace("⚠ ", ""), numero = (limpo.match(/^\(\d+\) /) || [""])[0];
  document.title = numero + abTitulo() + limpo.slice(numero.length);
}

// Faixa presa no alto, fora do conteúdo (assim ela não some quando uma tela se redesenha).
function abPintar() {
  abPintarTitulo();
  let faixa = document.getElementById("abFaixa");
  const escondida = AB.dados && abLer("prospect.abDepois") === AB.dados.horario;
  if (!abFalhou() || escondida || (typeof S !== "undefined" && S.vendedora)) { faixa?.remove(); return abNotificar(); }
  if (!faixa) { faixa = document.createElement("div"); faixa.id = "abFaixa"; document.querySelector(".app").before(faixa); }
  const { grave, titulo, texto } = abTexto(), d = AB.dados;
  const pedido = d.pedido_em ? Date.now() - new Date(d.pedido_em).getTime() : null, esperando = pedido !== null && pedido < 40 * 60000;
  const acao = !d.master ? `<span class="ab-obs">A NEXO precisa rodar esta busca. Avise pelo Suporte.</span>`
    : esperando ? `<span class="ab-obs">Busca pedida às ${esc(abHora(d.pedido_em))}. Os resultados chegam em uns 15 a 20 minutos.</span>`
    : `${pedido !== null ? `<span class="ab-obs">O pedido das ${esc(abHora(d.pedido_em))} ainda não trouxe resultado.</span>` : ""}<button type="button" class="btn emergencia" id="abBuscar">${ic("bolt")}Fazer a busca agora</button>`;
  const permitir = "Notification" in window && Notification.permission === "default";
  const html = `<div class="ab-aviso${grave ? " grave" : ""}">${ic("alert")}<div class="ab-txt" role="alert"><b>${esc(titulo)}</b><span>${esc(texto)}</span></div>
    <div class="ab-acoes">${acao}${permitir ? `<button type="button" class="btn sm ghost" id="abPermitir">Avisar também no computador</button>` : ""}<button type="button" class="btn sm ghost" id="abDepois" title="Esconde até a próxima busca; o sinal continua no menu">Agora não</button></div></div>`;
  if (faixa.dataset.html !== html) {   // só redesenha quando muda, para o leitor de tela não repetir o aviso
    faixa.innerHTML = html; faixa.dataset.html = html;
    const buscar = faixa.querySelector("#abBuscar");
    if (buscar) buscar.onclick = () => {
      confirmar("Fazer a busca agora?", "A equipe faz uma busca extra para você e para os clientes deste turno. Ela usa o limite do seu plano do Claude, como uma busca normal.", async () => {
        const b = faixa.querySelector("#abBuscar"); if (b) await pedirRodada("buscar", b);
        await abAtualizar();
      }, "Fazer a busca");
      document.querySelector("#modal [data-fechar]")?.focus();
    };
    const perm = faixa.querySelector("#abPermitir");
    if (perm) perm.onclick = () => Notification.requestPermission().then(() => abPintar()).catch(() => {});
    faixa.querySelector("#abDepois").onclick = () => { abGravar("prospect.abDepois", AB.dados.horario); abPintar(); };
  }
  abNotificar();
}

// Aviso do computador (com o aplicativo aberto ou minimizado): uma vez por horário que falhou.
function abNotificar() {
  if (!abFalhou() || !("Notification" in window) || Notification.permission !== "granted" || abLer("prospect.abAvisado") === AB.dados.horario) return;
  try {
    const n = new Notification("NEXO Prospect", { body: `${abTexto().titulo} Abra o painel para rodar a busca de emergência.`, tag: "busca-" + AB.dados.horario });
    n.onclick = () => { window.focus(); location.hash = "#/inicio"; n.close(); };
    abGravar("prospect.abAvisado", AB.dados.horario);
  } catch { /* celular sem notificação por esta via: a faixa continua na tela */ }
}

async function abAtualizar() {
  if (typeof S === "undefined" || !S.empresaId || S.vendedora) return;
  const antes = abFalhou();
  await abCarregar();
  if (antes !== abFalhou()) pintarNav();
  abPintar();
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") abAtualizar(); });
AB.timer = setInterval(abAtualizar, 5 * 60000);
