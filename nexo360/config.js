window.SITE = {
  nome: "Nexo 360",

  whatsapp: {
    numero: "5545988057280", // Ricardo · NEXO
    mensagem: "Oi, Ricardo! Vi o Nexo 360 e quero o raio-x da minha empresa no Google.",
  },

  contato: {
    email: "monteiro.artdesigner@gmail.com",
    // Opcional: chave do Web3Forms (https://web3forms.com). Se vazio, usa FormSubmit.
    web3formsChave: "",
    assunto: "Nexo 360: novo pedido de raio-x pelo site",
  },

  // NEXO Prospect: o mesmo pedido entra no CRM marcado "Nexo 360" e o raio-x é montado lá.
  prospect: "https://rtjcvvjmmljizkjnztlb.supabase.co/functions/v1/nexo-360-raiox",

  // NEXO MASTER: os pedidos do raio-x entram na aba Raio-X; o login fica no rodapé ("Acesso da equipe").
  master: {
    pedido: "https://powderblue-fish-614576.hostingersite.com/_api/raiox/submit",
    login: "https://powderblue-fish-614576.hostingersite.com/login",
  },

};
