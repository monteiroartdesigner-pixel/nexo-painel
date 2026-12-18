/* Lista de projetos do portfólio NEXO.
 *
 * É AQUI que a atualização semanal mexe. A página monta as fichas sozinha a partir desta lista.
 *
 * Para incluir um projeto:
 *   1. Ponha o vídeo leve e a capa em assets/media/  (nome.mp4 e nome.jpg, mesmo nome).
 *   2. Copie um bloco abaixo, troque os textos e escolha o formato do vídeo:
 *        "horizontal" (16:9) · "vertical" (9:16) · "4x5" · "dupla" (dois vídeos verticais lado a lado)
 *   3. Troque a data em "atualizado".
 *   4. Para o app aparecer com "Acessar o app" na seção Apps, ponha o endereço em  link: "https://...".
 *      Sem link, a aba mostra "Pedir acesso pelo WhatsApp".
 *   5. Destaque (26/11/2026): os projetos com  destaque: true  sobem para "Projetos em destaque", no topo da página.
 *      Deixe só os três mais recentes com destaque; quando entrar um novo, tire o destaque do mais antigo.
 *      selo   = o que o projeto é ou em que pé está ("Protótipo", "Proposta", "Produto próprio · no ar").
 *      quando = mês em que ficou pronto ou foi lançado ("nov/2026"). Só preencha se souber.
 *   6. linkTexto (opcional) = texto do botão do link quando não é um app, por exemplo "Ver o site no ar".
 *
 * Regras (as mesmas do resto da NEXO):
 *   - Só entra o que aparece no vídeo. Nada de funcionalidade, número ou cliente inventado.
 *   - Protótipo é chamado de protótipo; proposta é chamada de proposta.
 *   - Vídeo que mostra dado de lead ou de cliente final não entra.
 *   - Projeto de cliente só entra com a autorização dele.
 */
window.PROJETOS = {
  atualizado: "2026-12-12",
  lista: [
    {
      id: "nexo-prospect",
      nome: "NEXO Prospect",
      tipo: "Produto próprio da NEXO: uma equipe de IA que procura clientes para a sua empresa e organiza tudo em um painel.",
      destaque: true,
      selo: "Produto próprio · no ar",
      quando: "nov/2026",
      formato: "horizontal",
      videos: [{ arquivo: "nexo-prospect", descricao: "Vídeo: apresentação do NEXO Prospect, com dados de exemplo" }],
      itens: [
        "Você conta três coisas: o que vende, onde e para quem.",
        "A onça Faro procura empresas três vezes por dia, sozinha.",
        "Cada empresa chega analisada, com nota de 0 a 100.",
        "Tudo cai no quadro de Clientes, do primeiro contato ao contrato.",
        "Nos planos Profissional e Completo, o WhatsApp com IA avisa a equipe quando o cliente está pronto.",
        "Nada é enviado sem a sua autorização.",
      ],
      serve: "empresas que procuram cliente à mão, anotam em planilha e esquecem de voltar a falar.",
      link: "https://nexoprospect.com/",
    },
    {
      id: "nexo-varzea",
      nome: "NEXO Várzea",
      tipo: "Produto próprio da NEXO para quem organiza time amador de campo, society ou futsal.",
      destaque: true,
      selo: "Produto próprio · no ar",
      quando: "lançado em nov/2026",
      formato: "4x5",
      videos: [{ arquivo: "nexo-varzea", descricao: "Vídeo: lançamento do NEXO Várzea" }],
      itens: [
        "Elenco pelo link: cada jogador se cadastra sozinho, sem baixar nada.",
        "Mensalidade no Pix: o app gera a cobrança do mês e marca quem pagou.",
        "Caixa do time: o que entrou, o que saiu e o motivo de cada lançamento.",
        "Pedido de uniforme com tamanho, número e nome, pronto para a confecção.",
      ],
      serve: "times, ligas e grupos que cobram mensalidade pelo grupo do WhatsApp. Tem 14 dias grátis.",
      link: "https://varzea.nexosportsapp.com.br/",
    },
    {
      id: "nexo-sport",
      nome: "NEXO Sport",
      tipo: "Plataforma própria da NEXO para escolinhas esportivas, com três perfis de acesso.",
      selo: "Produto próprio",
      formato: "horizontal",
      videos: [{ arquivo: "nexo-sport", descricao: "Vídeo: como usar o NEXO Sport" }],
      itens: [
        "Família: cadastro em dois minutos, documentos, comunicados com confirmação de leitura e mensalidades.",
        "Professor: chamada com um toque por aluno, que funciona mesmo sem internet.",
        "Frequência do mês com filtro para quem está abaixo de 75%.",
        "Área master: todas as escolinhas, planos, situação do contrato e chamados.",
      ],
      serve: "escolinhas, escolas de dança, música, idiomas e cursos com turmas.",
      link: "https://nexosportsapp.com.br/",
    },
    {
      id: "nexo-360",
      nome: "Nexo 360",
      tipo: "Projeto próprio da NEXO com a CWK: um ano de marketing para empresas locais.",
      selo: "Projeto próprio · site no ar",
      quando: "dez/2026",
      formato: "horizontal",
      videos: [{ arquivo: "nexo-360", descricao: "Vídeo: o que é o Nexo 360, explicado em um minuto e meio" }],
      itens: [
        "Google: perfil em ordem e avaliações reais.",
        "Redes sociais: 3 posts por semana e stories.",
        "Site e sistema: contatos com orçamento e lembrete.",
        "Prospecção: empresas que podem comprar de você.",
        "Primeiro a reputação, depois o anúncio. Relatório todo mês e uma reunião por mês.",
      ],
      serve: "empresas locais que o cliente procura no Google antes de ligar. O raio-x de como a empresa aparece hoje é grátis.",
      link: "https://nexoprospect.com/nexo360/",
      linkTexto: "Ver o site no ar",
    },
    {
      id: "meinerz",
      nome: "Meinerz Esportes",
      tipo: "Site de vitrine e sistema interno de orçamentos para uma marca de uniformes esportivos.",
      selo: "Site e sistema de orçamentos",
      formato: "horizontal",
      videos: [{ arquivo: "meinerz", descricao: "Vídeo: site e sistema de orçamentos da Meinerz Esportes" }],
      itens: [
        "O cliente monta o pedido no site e vê o total na hora.",
        "O pedido chega ao vendedor no WhatsApp, já descrito.",
        "A equipe consulta 188 produtos e alterna entre três tabelas de preço.",
        "A margem é conferida antes de enviar e o orçamento sai em PDF com a marca.",
        "O envio de cada pedido à fábrica é acompanhado por prazo e situação.",
      ],
      serve: "confecções, indústrias, distribuidoras e toda empresa que faz orçamento sob medida.",
    },
    {
      id: "scariot",
      nome: "Scariot Bike",
      tipo: "Loja online de bikes de grau, com oficina, em Toledo, no Paraná.",
      selo: "Loja online",
      formato: "vertical",
      videos: [{ arquivo: "scariot-loja", descricao: "Vídeo: a loja online da Scariot Bike, tela por tela" }],
      itens: [
        "Catálogo por tópicos: bikes, quadros, peças e acessórios.",
        "Frete calculado pelo CEP e pelo peso do produto, com pagamento no Pix ou em 12 vezes.",
        "Monte sua bike em 10 etapas, com o valor somando na hora.",
        "Oficina agendada pelo site, com o resumo pronto no WhatsApp.",
        "Painel do lojista para pedidos, produtos, peças e cupons.",
      ],
      serve: "lojas que vendem pelo Instagram e respondem preço e modelo um a um.",
    },
    {
      id: "fornari",
      nome: "Fornari Uniformes",
      tipo: "Site com catálogo de uma confecção de uniformes profissionais de Toledo, no Paraná.",
      destaque: true,
      selo: "Site no ar",
      quando: "no ar desde nov/2026",
      formato: "vertical",
      videos: [{ arquivo: "fornari-site", descricao: "Vídeo: o site novo da Fornari Uniformes no celular" }],
      itens: [
        "Catálogo de 201 modelos, com uma lupa que acha pelo nome.",
        "A foto de cada modelo abre grande, com o botão de pedir orçamento.",
        "O orçamento vai direto para o WhatsApp da vendedora.",
        "Agro e linha esportiva com páginas próprias.",
        "No painel, a equipe troca fotos, textos, capas e o filme da abertura.",
      ],
      serve: "empresas com catálogo grande e equipe de vendas: confecções, gráficas, distribuidoras, imobiliárias.",
      link: "https://fornariuniformes.com.br/",
      linkTexto: "Ver o site no ar",
    },
    {
      id: "nexo-resenha",
      nome: "Nexo Resenha",
      tipo: "Site de uma loja de camisas de time, com abertura em vídeo e pedido pelo WhatsApp.",
      selo: "Site de loja",
      formato: "vertical",
      videos: [{ arquivo: "nexo-resenha", descricao: "Vídeo: site da Nexo Resenha" }],
      itens: [
        "Abertura cinematográfica que acompanha a rolagem da página.",
        "Catálogo de lançamentos e retrôs, com filtro por liga.",
        "Foto ampliada de cada camisa e botão de pedido.",
        "Painel para trocar foto, preço, nome e ordem dos modelos.",
      ],
      serve: "lojas de artigos esportivos, moda e colecionáveis.",
    },
  ],
};
