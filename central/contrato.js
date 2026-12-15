/* Central Nexo 360 · Modelo de contrato do Nexo 360 (16/12/2026, pedido do Ricardo: "um modelo de contrato referente ao Nexo 360,
   de acordo com o plano que ele está contratando, para ... interpretar todo o projeto e fazer esse contrato").
   Monta um RASCUNHO a partir da ficha: serviços marcados (o nível só decide o que entra; o nome do nível nunca aparece),
   mensalidade, início, prazo, condições e observações do Contrato, dados do Cadastro e o dono nos Responsáveis.
   O que falta aparece marcado em amarelo para preencher. Dá para mexer no texto na tela antes de imprimir; nada é salvo.
   Não é documento jurídico validado: confira com um advogado antes de assinar. Rota: #/contrato/<cliente>. */
"use strict";
// Dados da NEXO como contratada. Vazios = aparecem para preencher no rascunho (o Ricardo passa uma vez e fica aqui).
const NEXO_EMPRESA = { razao: "", cnpj: "", endereco: "", representante: "Ricardo Monteiro", foro: "" };
// O que cada serviço é, no contrato (texto das propostas do Nexo 360).
const SERV_CONTRATO = {
  google: "Perfil da Empresa no Google: reivindicação e verificação do perfil, horário, serviços, descrição e fotos reais; resposta às avaliações, fotos novas e acompanhamento da nota; programa de avaliações, com mensagem pelo WhatsApp depois de cada atendimento e QR code no balcão.",
  site: "Site de uma página, rápido no celular, com serviços, mapa, horário e botão do WhatsApp, com manutenção durante o contrato.",
  prospect: "Licença de uso do NEXO Prospect: funil de contatos, orçamento em PDF com a marca do CONTRATANTE e lembretes de retorno.",
  relatorio: "Relatório mensal com contatos, orçamentos, agendamentos e avaliações novas, e reunião de resultados.",
  instagram: "Gestão do Instagram: perfil, bio com WhatsApp, destaques, padrão visual, 3 (três) posts por semana e stories.",
  prospeccao: "Prospecção ativa de empresas da região, com mensagem pessoal, uma por uma, sem disparo em massa.",
  anuncios: "Planejamento e gestão de anúncios no Google e no Instagram que levam ao WhatsApp, a partir do 31º (trigésimo primeiro) dia. A verba dos anúncios é paga pelo CONTRATANTE diretamente às plataformas e não está incluída na mensalidade.",
};
const preencher = t => `<span class="preencher" contenteditable="true">[${esc(t)}]</span>`;
const ou = (v, t) => v ? esc(v) : preencher(t);
const dataContrato = d => d ? new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "";
const porExtenso = n => ({ 1: "um", 2: "dois", 3: "três", 4: "quatro", 5: "cinco", 6: "seis", 7: "sete", 8: "oito", 9: "nove", 10: "dez", 11: "onze", 12: "doze", 18: "dezoito", 24: "vinte e quatro" }[n] || "");

let CONTRATO_MEXIDO = false;   // você já corrigiu o texto na tela: o financeiro chegando depois não redesenha por cima
function vContratoDoc(id) {
  CONTRATO_MEXIDO = false;
  const c = achar(id);
  if (!c) return `<h1>Cliente não encontrado</h1><p><a href="#/clientes">Voltar para Clientes</a></p>`;
  if (!IMP[id]) { impCarregar(id).then(() => { if (rota().t === "contrato" && rota().id === id) desenhar(); }); return `<p class="carregando">Montando o contrato…</p>`; }
  if (IMP[id].erro || !IMP[id].implantacao) return `<a href="#/cliente/${esc(id)}">← ${esc(c.nome)}</a><div class="vazio-tela"><p>Inicie a implantação deste cliente para gerar o contrato.</p></div>`;
  const i = IMP[id].implantacao, cad = i.cadastro || {}, k = i.contrato || {}, contatos = IMP[id].contatos || [];
  const dono = contatos.find(x => x.papeis?.includes("proprietario")) || contatos[0];
  const prazo = Number(k.prazo_meses || 12);
  let fim = k.vencimento;
  if (!fim && c.inicio) { const d = new Date(c.inicio + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + prazo); d.setUTCDate(d.getUTCDate() - 1); fim = d.toISOString().slice(0, 10); }
  const serv = SERVICOS.filter(([s]) => c.servicos?.includes(s)), fora = SERVICOS.filter(([s]) => !c.servicos?.includes(s));
  const temAnuncio = c.servicos?.includes("anuncios"), mensal = c.mensal_centavos ?? (typeof finDe === "function" ? finDe(id)?.mensalidade_centavos || null : null);
  const N = NEXO_EMPRESA;
  let n = 0;
  const cl = (titulo, corpo) => `<section><h2>Cláusula ${++n}ª · ${titulo}</h2>${corpo}</section>`;
  const faltas = [!cad.razao_social && "razão social do cliente", !cad.cnpj && "CNPJ do cliente", !cad.endereco && "endereço do cliente", !c.inicio && "início do contrato",
    mensal == null && "mensalidade", !serv.length && "serviços contratados", (!N.razao || !N.cnpj) && "dados da NEXO"].filter(Boolean);
  return `<div class="contrato-barra sem-imprimir"><a href="#/cliente/${esc(id)}">← ${esc(c.nome)}</a>
    <div class="fila"><button class="btn pri" data-imprimir>Imprimir ou salvar em PDF</button></div></div>
  <div class="contrato-aviso sem-imprimir"><b>Rascunho para revisão.</b> Montado com os dados da ficha. Não é documento jurídico validado: confira com um advogado antes de assinar.
    Você pode corrigir o texto direto aqui antes de imprimir; o que mudar aqui não fica salvo.${faltas.length ? `<br><b>Falta preencher:</b> ${faltas.join(", ")} (em amarelo no texto).` : ""}</div>
  <article class="contrato-doc" contenteditable="true" spellcheck="true">
    <h1>Contrato de prestação de serviços · Nexo 360</h1>
    <p class="partes"><b>CONTRATADA:</b> ${ou(N.razao, "razão social da NEXO")}, inscrita no CNPJ sob o nº ${ou(N.cnpj, "CNPJ da NEXO")}, com sede em ${ou(N.endereco, "endereço da NEXO")}, neste ato representada por ${ou(N.representante, "representante da NEXO")}.</p>
    <p class="partes"><b>CONTRATANTE:</b> ${ou(cad.razao_social, "razão social do cliente")}${cad.razao_social && c.nome && cad.razao_social !== c.nome ? ` (nome fantasia ${esc(c.nome)})` : ""}, inscrita no CNPJ sob o nº ${ou(cad.cnpj, "CNPJ do cliente")}, com sede em ${ou(cad.endereco, "endereço do cliente")}${cad.uf ? ` - ${esc(cad.uf)}` : ""}, neste ato representada por ${ou(dono?.nome, "nome do representante do cliente")}${dono?.cargo ? `, ${esc(dono.cargo)}` : ""}.</p>
    <p>As partes acima ajustam o presente contrato de prestação de serviços, que se regerá pelas cláusulas a seguir.</p>
    ${cl("Do objeto", `<p>O objeto deste contrato é a prestação, pela CONTRATADA, dos serviços do projeto <b>Nexo 360</b> à CONTRATANTE, com o objetivo de transformar buscas locais em conversas no WhatsApp e conversas em clientes, conforme os serviços descritos na cláusula seguinte.</p>`)}
    ${cl("Dos serviços incluídos", serv.length ? `<p>Estão incluídos neste contrato os seguintes serviços:</p><ol class="serv">${serv.map(([s, nome]) => `<li><b>${esc(nome.split(":")[0])}.</b> ${esc(SERV_CONTRATO[s] || nome)}</li>`).join("")}</ol>
      ${fora.length ? `<p>Não estão incluídos, e podem ser contratados à parte por aditivo: ${fora.map(([, nome]) => esc(nome.split(":")[0])).join("; ")}.</p>` : ""}
      <p>Também não estão incluídos: a compra de avaliações ou seguidores, disparo de mensagens em massa${temAnuncio ? "" : ", verba de anúncios"} e serviços não descritos neste contrato.</p>` : `<p>${preencher("serviços contratados: marque na aba Contrato da ficha")}</p>`)}
    ${cl("Das etapas", `<p>O projeto segue a ordem: primeiro a reputação, depois a divulgação paga.</p><ol>
      <li><b>Implantação (dias 1 a 30):</b> diagnóstico, cadastro, configuração das contas e dos serviços contratados.</li>
      <li><b>Gestão (dias 31 a 180):</b> execução dos serviços contratados${temAnuncio ? ", com os anúncios a partir do 31º dia" : ""}.</li>
      <li><b>Acompanhamento (dia 181 até o fim do contrato):</b> manutenção, ajuste pelo relatório mensal e reunião de resultados.</li></ol>`)}
    ${cl("Do prazo", `<p>Este contrato tem prazo de ${prazo} (${porExtenso(prazo) || preencher("por extenso")}) meses, com início em ${ou(dataContrato(c.inicio), "data de início")} e término em ${ou(dataContrato(fim), "data de término")}${k.inicio_atendimento ? `, e o atendimento começa em ${esc(dataContrato(k.inicio_atendimento))}` : ""}.</p>
      <p>Ao fim do prazo, o contrato pode ser renovado por novo acordo escrito entre as partes.</p>`)}
    ${cl("Do valor e do pagamento", `<p>Pelos serviços, a CONTRATANTE pagará à CONTRATADA a mensalidade de ${mensal != null ? `<b>${reais(mensal)}</b>` : preencher("valor da mensalidade")}.</p>
      <p>Condições de pagamento: ${ou(k.condicoes_pagamento, "forma, vencimento e meio de pagamento")}.</p>
      <p>O atraso no pagamento sujeita a CONTRATANTE a multa de ${preencher("2%")} e juros de ${preencher("1% ao mês")} sobre o valor em atraso. Atraso superior a ${preencher("30 dias")} permite à CONTRATADA suspender os serviços até a regularização.</p>
      ${temAnuncio ? `<p>A verba dos anúncios é paga pela CONTRATANTE diretamente ao Google e à Meta, no valor que ela aprovar, e não integra a mensalidade.</p>` : ""}`)}
    ${cl("Das obrigações da CONTRATADA", `<ol><li>Executar os serviços contratados com cuidado profissional e dentro das etapas acima.</li>
      <li>Enviar os posts e campanhas para aprovação da CONTRATANTE antes de publicar.</li>
      <li>Entregar o relatório mensal e manter a CONTRATANTE informada do andamento.</li>
      <li>Usar os acessos e as informações da CONTRATANTE somente para os fins deste contrato.</li></ol>`)}
    ${cl("Das obrigações da CONTRATANTE", `<ol><li>Fornecer as informações, fotos e materiais necessários, e informar mudanças de horário, serviços ou preços.</li>
      <li>Liberar o acesso às contas por convite das próprias plataformas, sem repassar senhas.</li>
      <li>Indicar quem aprova os posts e responder às aprovações em até ${preencher("2 dias úteis")}; sem resposta nesse prazo, o cronograma daquele conteúdo fica adiado.</li>
      <li>Pagar a mensalidade em dia${temAnuncio ? " e a verba dos anúncios diretamente às plataformas" : ""}.</li></ol>`)}
    ${cl("Dos resultados", `<p>A CONTRATADA se obriga a executar os serviços, e não a um resultado de vendas. As metas do projeto são de entrega (por exemplo: perfil verificado, avaliações pedidas, posts publicados e empresas abordadas) e não garantem número de clientes nem faturamento, que dependem também do atendimento, do preço e da operação da CONTRATANTE.</p>`)}
    ${cl("Das contas, dos dados e da confidencialidade", `<p>As contas (Google, Instagram, Facebook, site e domínio) pertencem à CONTRATANTE. Ao fim do contrato, a CONTRATADA remove os próprios acessos.</p>
      <p>As partes tratam os dados pessoais deste contrato conforme a Lei nº 13.709/2018 (LGPD), somente para executar os serviços, e mantêm em sigilo as informações uma da outra.</p>`)}
    ${cl("Da propriedade dos materiais", `<p>Textos, artes e o conteúdo do site produzidos para a CONTRATANTE e pagos passam a ser dela. O sistema NEXO Prospect é licenciado durante o contrato e continua sendo da CONTRATADA.</p>
      <p>A CONTRATADA só mostra o trabalho feito para a CONTRATANTE em seu portfólio com autorização por escrito da CONTRATANTE.</p>`)}
    ${cl("Da rescisão", `<p>Qualquer parte pode encerrar este contrato com aviso por escrito de ${preencher("30 dias")}. Em caso de encerramento antes do prazo por iniciativa da CONTRATANTE, aplica-se ${preencher("multa ou condição de saída a definir")}.</p>
      <p>O descumprimento de cláusula deste contrato, não corrigido em ${preencher("10 dias")} após aviso por escrito, permite o encerramento imediato pela parte prejudicada.</p>`)}
    ${k.observacoes ? cl("Das condições especiais", `<p>${esc(k.observacoes)}</p>`) : ""}
    ${cl("Do foro", `<p>As partes elegem o foro da comarca de ${ou(N.foro, "cidade/UF do foro")} para resolver questões deste contrato.</p>`)}
    <p>E, por estarem de acordo, assinam este contrato em 2 (duas) vias de igual teor, na presença de 2 (duas) testemunhas.</p>
    <p class="local">${preencher("Cidade")}, ${preencher("data")}.</p>
    <div class="assinaturas"><div><span></span>CONTRATADA<br>${ou(N.razao, "razão social da NEXO")}</div><div><span></span>CONTRATANTE<br>${ou(cad.razao_social || c.nome, "razão social do cliente")}</div>
      <div><span></span>Testemunha 1<br>Nome e CPF:</div><div><span></span>Testemunha 2<br>Nome e CPF:</div></div>
  </article>`;
}
document.addEventListener("click", ev => { if (ev.target.closest("[data-imprimir]")) window.print(); });
document.addEventListener("input", ev => { if (ev.target.closest?.(".contrato-doc")) CONTRATO_MEXIDO = true; });
