/* Criador de arte da Central: monta a imagem do post do cliente no próprio navegador. Só vai para o banco quando ele salva no post.
   Usa funções de central.js. A cor, o estilo e o logo de cada cliente ficam guardados neste aparelho. */
"use strict";
const ESTILOS = { cor: "Cor da marca", foto: "Foto em tela cheia", claro: "Fundo claro" };
const ARTE = {};   // o que está na tela, por post (dura enquanto a Central estiver aberta)

const marcaGuardada = id => { try { return JSON.parse(localStorage.getItem("c360.marca." + id)) || {}; } catch { return {}; } };
const guardarMarca = (id, a) => { try { localStorage.setItem("c360.marca." + id, JSON.stringify({ cor: a.cor, estilo: a.estilo, logo: a.logoUrl })); } catch { /* sem espaço: segue sem guardar */ } };
const nomeDeArquivo = t => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "post";

function estadoDaArte(p, c) {
  if (!ARTE[p.id]) {
    const m = marcaGuardada(c.id);
    ARTE[p.id] = { titulo: p.titulo, texto: "", rodape: [c.nome, c.cidade].filter(Boolean).join(" · ").slice(0, 60), cor: corDe(c), estilo: m.estilo || "cor", foto: null, logo: null, logoUrl: m.logo || null };
  }
  return ARTE[p.id];
}

function vArte(id) {
  const p = D.posts.find(x => x.id === id), c = p && achar(p.cliente_id);
  if (!c) return `<h1>Post não encontrado</h1><p><a href="#/marketing">Voltar para Marketing</a></p>`;
  const a = estadoDaArte(p, c), alta = ["story", "reel"].includes(p.tipo);
  return `<a href="#/marketing">← Marketing</a><h1 style="margin-top:6px">Criar arte</h1><p class="sub">${esc(c.nome)} · ${TIPOS[p.tipo]}: ${esc(p.titulo)}</p>
  <div class="arte"><form class="folha" data-form="arte" data-id="${esc(p.id)}">
    <label>Frase principal<textarea name="titulo" maxlength="120">${esc(a.titulo)}</textarea></label>
    <label>Texto de apoio (opcional)<textarea name="texto" maxlength="200">${esc(a.texto)}</textarea></label>
    <label>Assinatura no rodapé<input type="text" name="rodape" maxlength="60" value="${esc(a.rodape)}"></label>
    <div class="par"><label>Estilo<select name="estilo">${Object.entries(ESTILOS).map(([k, n]) => opc(k, n, a.estilo)).join("")}</select></label><label>Cor do cliente<input type="color" name="cor" value="${esc(a.cor)}"></label></div>
    <div class="par"><label>Foto (opcional)<input type="file" name="foto" accept="image/*"></label><label>Logo do cliente<input type="file" name="logo" accept="image/*"></label></div>
    <label>Legenda do post<textarea name="legenda" maxlength="2200">${esc(p.legenda)}</textarea></label>
    <div class="fila"><button class="btn">Salvar legenda</button><button type="button" class="btn" data-copiar-legenda>Copiar legenda</button></div></form>
  <div class="previa"><canvas width="1080" height="${alta ? 1920 : 1350}" role="img" aria-label="Prévia da arte"></canvas>
    <div class="fila"><button class="btn pri" data-guardar>Salvar arte no post</button><button class="btn" data-baixar>Baixar imagem</button><button class="btn" data-enviar hidden>Enviar imagem</button></div>
    <p class="peq">${p.miniatura ? "Este post já tem uma arte guardada. Salvar troca por esta." : "Salve para a arte aparecer na aprovação."}</p></div></div>`;
}

/* ---------------------------------------------------------------- imagem para guardar */
function emJpg(fonte, largura, limite) {
  const e = Math.min(1, largura / fonte.width, 1920 / fonte.height), m = document.createElement("canvas");
  m.width = Math.max(1, Math.round(fonte.width * e)); m.height = Math.max(1, Math.round(fonte.height * e));
  const x = m.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, m.width, m.height); x.drawImage(fonte, 0, 0, m.width, m.height);
  let r;
  for (let q = .9; q >= .3; q -= .12) { r = m.toDataURL("image/jpeg", q); if (r.length <= limite) break; }
  return r;
}
// A arte em JPG e uma miniatura para as listas, nos tamanhos que o banco aceita.
const imagensDaArte = fonte => ({ arte: emJpg(fonte, 1080, 1900000), miniatura: emJpg(fonte, 360, 140000) });

/* ---------------------------------------------------------------- desenho */
const tintaSobre = cor => { const [r, g, b] = [1, 3, 5].map(i => parseInt(cor.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b > .3 ? "#11141d" : "#ffffff"; };
const letra = (peso, tam) => `${peso} ${tam}px Archivo, system-ui, sans-serif`;
function quebrar(x, texto, largura) {
  const linhas = [];
  for (const par of String(texto).split("\n")) {
    let l = "";
    for (const palavra of par.split(/\s+/).filter(Boolean)) {
      const t = l ? l + " " + palavra : palavra;
      if (!l || x.measureText(t).width <= largura) l = t;
      else { linhas.push(l); l = palavra; }
    }
    if (l) linhas.push(l);
  }
  return linhas;
}
// Diminui a letra até a frase e o texto de apoio caberem no espaço.
function ajustar(x, a, largura, altura) {
  let r;
  for (let tam = 112; tam >= 32; tam -= 4) {
    x.font = letra(850, tam);
    const t = quebrar(x, a.titulo, largura), larga = t.some(l => x.measureText(l).width > largura);
    const sub = Math.max(28, Math.round(tam * .42));
    x.font = letra(500, sub);
    const s = quebrar(x, a.texto, largura);
    r = { t, tam, s, sub, alto: t.length * tam * 1.1 + (s.length ? 28 + s.length * sub * 1.35 : 0) };
    if (!larga && r.alto <= altura) break;
  }
  return r;
}
function cobrir(x, img, dx, dy, dw, dh) {
  const e = Math.max(dw / img.width, dh / img.height), sw = dw / e, sh = dh / e;
  x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, dx, dy, dw, dh);
}
function desenharArte(tela, a) {
  const x = tela.getContext("2d"), W = tela.width, H = tela.height, M = 84, largura = W - M * 2;
  const cheia = a.estilo === "foto", claro = a.estilo === "claro", sobreFoto = cheia && a.foto, meia = a.foto && !cheia;
  const tinta = sobreFoto ? "#ffffff" : claro ? "#11141d" : tintaSobre(a.cor);
  x.fillStyle = claro ? "#f4f3ef" : a.cor; x.fillRect(0, 0, W, H);
  const fimFoto = meia ? Math.round(H * .5) : 0;
  if (sobreFoto) {
    cobrir(x, a.foto, 0, 0, W, H);
    const g = x.createLinearGradient(0, H * .25, 0, H);
    g.addColorStop(0, "rgba(5,6,11,0)"); g.addColorStop(.55, "rgba(5,6,11,.78)"); g.addColorStop(1, "rgba(5,6,11,.94)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  } else if (meia) cobrir(x, a.foto, 0, 0, W, fimFoto);
  const topo = meia ? fimFoto + 110 : 320, base = H - M - 100;
  const r = ajustar(x, a, largura, sobreFoto ? H * .5 : base - topo);
  let y = meia ? topo : sobreFoto ? base - r.alto : topo + Math.max(0, (base - topo - r.alto) / 2);
  x.textBaseline = "top"; x.textAlign = "left";
  x.fillStyle = claro || sobreFoto ? a.cor : tinta; x.fillRect(M, y - 48, 140, 14);
  x.fillStyle = tinta; x.font = letra(850, r.tam);
  for (const l of r.t) { x.fillText(l, M, y); y += r.tam * 1.1; }
  y += 28; x.font = letra(500, r.sub);
  for (const l of r.s) { x.fillText(l, M, y); y += r.sub * 1.35; }
  x.font = letra(700, 34); x.fillText(a.rodape, M, H - M - 34, largura);
  if (a.logo) {
    const e = Math.min(260 / a.logo.width, 130 / a.logo.height), w = a.logo.width * e, h = a.logo.height * e;
    x.fillStyle = "#ffffff"; x.beginPath(); x.roundRect(M - 8, M - 8, w + 40, h + 40, 18); x.fill();
    x.drawImage(a.logo, M + 12, M + 12, w, h);
  }
}

/* ---------------------------------------------------------------- tela */
function montarArte(id) {
  const p = D.posts.find(x => x.id === id), c = p && achar(p.cliente_id), tela = document.querySelector(".previa canvas");
  if (!c || !tela) return;
  const a = estadoDaArte(p, c), form = document.querySelector('[data-form="arte"]');
  const pintar = () => desenharArte(tela, a);
  pintar();
  document.fonts?.load(letra(850, 100)).then(pintar, () => {});
  if (a.logoUrl && !a.logo) { const i = new Image(); i.onload = () => { a.logo = i; pintar(); }; i.src = a.logoUrl; }
  form.addEventListener("input", ev => {
    const n = ev.target.name;
    if (!["titulo", "texto", "rodape", "estilo", "cor"].includes(n)) return;
    a[n] = ev.target.value; pintar();
    if (n === "estilo" || n === "cor") guardarMarca(c.id, a);
  });
  form.addEventListener("change", async ev => {
    const n = ev.target.name, arquivo = ev.target.files?.[0];
    if (!arquivo || (n !== "foto" && n !== "logo")) return;
    let img;
    try { img = await createImageBitmap(arquivo); }
    catch { return avisar("Não consegui abrir essa imagem. Use JPG ou PNG.", true); }
    if (n === "foto") a.foto = img;
    else {   // o logo é reduzido para caber na memória do navegador
      const e = Math.min(1, 400 / Math.max(img.width, img.height)), m = document.createElement("canvas");
      m.width = Math.round(img.width * e); m.height = Math.round(img.height * e);
      m.getContext("2d").drawImage(img, 0, 0, m.width, m.height);
      a.logo = m; a.logoUrl = m.toDataURL("image/png"); guardarMarca(c.id, a);
    }
    pintar();
  });
  const arquivo = () => new Promise(ok => tela.toBlob(b => ok(new File([b], `${nomeDeArquivo(c.nome)}-${p.data || nomeDeArquivo(p.titulo)}.png`, { type: "image/png" })), "image/png"));
  document.querySelector("[data-guardar]").onclick = async ev => {
    const salvo = await guardarArte(p.id, tela, ev.target);
    if (salvo) irPara(rumoMkt(abaDe(salvo.status)));
  };
  document.querySelector("[data-baixar]").onclick = async () => {
    const f = await arquivo(), l = document.createElement("a");
    l.href = URL.createObjectURL(f); l.download = f.name; document.body.append(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(l.href), 10000);
    avisar("Imagem baixada.");
  };
  const enviar = document.querySelector("[data-enviar]");
  if (navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] })) {   // celular: manda direto para o WhatsApp
    enviar.hidden = false;
    enviar.onclick = async () => { try { await navigator.share({ files: [await arquivo()], text: form.elements.legenda.value }); } catch { /* ele fechou a janela */ } };
  }
  document.querySelector("[data-copiar-legenda]").onclick = async () => {
    try { await navigator.clipboard.writeText(form.elements.legenda.value); avisar("Legenda copiada."); }
    catch { avisar("Não deu para copiar. Selecione o texto e copie.", true); }
  };
}
