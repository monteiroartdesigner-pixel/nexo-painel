/* Perguntas do questionário de implantação (onboarding, Fase 4, 15/12/2026). Usadas na página do cliente (questionario.html)
   e na Central (aba Questionário). As chaves são as mesmas que o banco aceita (nexo.perguntas360): mudar aqui exige mudar lá.
   [chave, pergunta, dica, campo do Cadastro que ela completa (quando existe)] */
"use strict";
const PERGUNTAS = [
  ["Sobre a empresa", [
    ["razao_social", "Razão social", "Como está no cartão CNPJ.", "razao_social"],
    ["cnpj", "CNPJ", "", "cnpj"],
    ["endereco", "Endereço completo", "Rua, número, bairro e cidade.", "endereco"],
    ["horario", "Horário de funcionamento", "Ex.: seg a sex, 8h às 18h; sábado até meio-dia.", "horario"],
    ["telefone", "Telefone comercial", "", "telefone"],
    ["email", "E-mail comercial", "", "email"],
    ["site", "Site", "Se tiver.", "site"],
    ["instagram", "Instagram da empresa", "O @ do perfil.", ""]]],
  ["O que vocês vendem", [
    ["produtos", "Quais são os principais produtos?", "", "produtos"],
    ["servicos", "E os principais serviços?", "", "servicos"],
    ["diferenciais", "O que faz a sua empresa ser diferente das outras?", "", "diferenciais"],
    ["publico", "Quem é o seu cliente?", "Idade, onde mora, o que procura.", "publico"],
    ["regioes", "Quais cidades ou bairros vocês atendem?", "", "regioes"],
    ["faixa_preco", "Qual é a faixa de preço?", "Do mais barato ao mais caro.", "faixa_preco"],
    ["concorrentes", "Quem são os principais concorrentes?", "", "concorrentes"]]],
  ["Divulgação e objetivos", [
    ["como_chegam", "Hoje, como os clientes chegam até vocês?", "Indicação, Google, Instagram, passando na frente…", ""],
    ["ja_fez", "O que já fizeram de divulgação?", "O que deu certo e o que não deu.", ""],
    ["objetivos", "O que vocês querem alcançar nos próximos meses?", "", "objetivos"],
    ["dificuldades", "Quais são as maiores dificuldades hoje?", "", "dificuldades"],
    ["nao_pode", "Tem algo que não pode aparecer nas redes?", "Assunto, foto, palavra, cor.", ""],
    ["referencias", "Alguma marca ou perfil que vocês admiram?", "", ""]]],
  ["Aprovação", [
    ["quem_aprova", "Quem vai aprovar os posts?", "Nome e WhatsApp.", ""],
    ["melhor_horario", "Qual o melhor horário para falar com vocês?", "", ""]]],
];
const PERGUNTAS_CHAVES = PERGUNTAS.flatMap(([, l]) => l.map(p => p[0]));
