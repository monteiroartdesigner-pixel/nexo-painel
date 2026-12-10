(() => {
  const S = window.SITE || {};
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const celular = matchMedia("(max-width: 760px)").matches;
  const estreito = matchMedia("(max-width: 860px)"); // mesmo corte do CSS do celular


  /* ── Abertura: a rolagem abre a loja ──────────────────────────────────────
     Tudo segue a rolagem (sem tempo próprio): o dia clareia, a porta sobe, a luz de dentro acende,
     a placa NEXO 360 liga, o pino, as estrelas e o celular sobem de trás do telhado.
     Depois o pino gira com a rolagem e o celular chacoalha quando chegam os avisos. */
  const cine = document.querySelector(".cine");
  const cena = cine && cine.querySelector(".cena");
  if (cine && cena) {
    const momentos = [...cine.querySelectorAll(".momento")];
    const objetos = [...cena.querySelectorAll(".obj")].map((el) => ({ el, k: (el.className.match(/obj--(\w+)/) || [])[1] }));
    const TEMPO = { pino: [0.34, 0.47], e1: [0.38, 0.5], e2: [0.41, 0.53], e3: [0.44, 0.56], cel: [0.47, 0.6] };
    const faixa = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
    const suave = (t) => t * t * (3 - 2 * t);
    const mola = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2)); // passa um pouco e volta
    const pino = cena.querySelector(".obj--pino");
    const estrelas = [...cena.querySelectorAll(".obj--e1, .obj--e2, .obj--e3")];
    let alvo = 0, atual = -1;

    const progresso = () => {
      const r = cine.getBoundingClientRect();
      const curso = cine.offsetHeight - innerHeight;
      return Math.min(1, Math.max(0, -r.top / (curso || 1)));
    };

    const atualizarMomentos = (p) => {
      for (const m of momentos) {
        // no celular alguns momentos têm tempo próprio
        const c = estreito.matches;
        const de = parseFloat((c && m.dataset.deCelular) || m.dataset.de || 0);
        const ate = parseFloat((c && m.dataset.ateCelular) || m.dataset.ate || 1);
        m.classList.toggle("ativo", p >= de && (p < ate || (ate >= 1 && p >= 1)));
      }
      cine.classList.toggle("andou", p > 0.02);
    };

    const aplicar = (p) => {
      const v = (n) => n.toFixed(4);
      cine.style.setProperty("--zoom", v(1.12 - 0.12 * suave(faixa(p, 0, 0.62))));
      cine.style.setProperty("--porta", v(1 - suave(faixa(p, 0.1, 0.3))));
      cine.style.setProperty("--luz", v(suave(faixa(p, 0.14, 0.36))));
      cine.classList.toggle("acesa", p >= 0.3);
      for (const o of objetos) {
        const t = TEMPO[o.k];
        if (t) o.el.style.setProperty("--sobe", v(mola(faixa(p, t[0], t[1]))));
      }
      if (pino) pino.style.setProperty("--gira", `${(faixa(p, 0.47, 1) * 720).toFixed(1)}deg`);
      estrelas.forEach((e, i) => e.style.setProperty("--giro", `${((p - 0.5) * (i % 2 ? -50 : 50)).toFixed(1)}deg`));
      cine.classList.toggle("chama", p >= 0.66 && p < 0.88);
      atualizarMomentos(p);
    };

    const quadro = () => {
      alvo = progresso();
      // suaviza a rolagem; com "reduzir movimento" segue direto, sem arrasto
      const antes = atual;
      atual = reduzir || atual < 0 ? alvo : atual + (alvo - atual) * 0.16;
      if (Math.abs(alvo - atual) < 0.0005) atual = alvo;
      if (atual !== antes) aplicar(atual);
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  /* ── Parallax leve nas artes ──────────────────────────────────────────── */
  const artes = reduzir ? [] : [...document.querySelectorAll(".arte")];
  if (artes.length) {
    const mover = () => {
      for (const a of artes) {
        const r = a.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const c = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
        a.style.transform = `translate3d(0, ${(c * -60).toFixed(1)}px, 0) scale(1.08)`;
      }
    };
    addEventListener("scroll", () => requestAnimationFrame(mover), { passive: true });
    mover();
  }

  /* ── Topo, revelar e ano ──────────────────────────────────────────────── */
  const topo = document.querySelector(".topo");
  const whats = document.querySelector(".whats");
  const raiox = document.querySelector(".raiox-flutua");
  const capa = document.querySelector("#inicio");
  let formNaTela = false; // os botões flutuantes se recolhem para não cobrir o "Enviar"
  const aoRolar = () => {
    // o topo fica transparente sobre a loja (não cobre o pino nem o celular) e ganha fundo depois dela
    topo && topo.classList.toggle("rolou", capa ? capa.getBoundingClientRect().bottom < 90 : scrollY > 40);
    whats && whats.classList.toggle("visivel", scrollY > innerHeight * 0.6 && !formNaTela);
    // "Pedir meu raio-x" desce para o lado do WhatsApp quando a capa sai da tela
    const capaAcabou = !capa || capa.getBoundingClientRect().bottom < innerHeight * 0.5;
    raiox && raiox.classList.toggle("visivel", capaAcabou && !formNaTela);
  };
  const formEl = document.querySelector(".form");
  if (formEl) new IntersectionObserver(([e]) => { formNaTela = e.isIntersecting; aoRolar(); }).observe(formEl);
  addEventListener("scroll", () => requestAnimationFrame(aoRolar), { passive: true });
  addEventListener("scrollend", aoRolar);
  addEventListener("resize", aoRolar);
  aoRolar();

  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); }
  }), { threshold: 0.18 });
  document.querySelectorAll(".revelar").forEach((el) => io.observe(el));
  document.querySelectorAll("[data-ano]").forEach((el) => (el.textContent = new Date().getFullYear()));

  /* ── De onde veio a pessoa (o link marcado de cada peça) ────────────── */
  // Cada post e anúncio usa um link com ?utm_..., por exemplo ?utm_medium=impulso&utm_content=reel1.
  // A origem fica guardada no navegador por 30 dias, para valer mesmo se a pessoa voltar depois.
  const NOMES = { reel1: "Reel 1", reel2: "Reel 2", reel3: "Reel 3", reel4: "Reel 4", carrossel: "Carrossel",
    story1: "Story 1", story2: "Story 2", story3: "Story 3" };
  const MEIOS = { impulso: "impulso", bio: "bio do Instagram", story: "story", comentario: "comentário 360",
    status: "status do WhatsApp", collab: "collab" };
  const origem = (() => {
    const q = new URLSearchParams(location.search);
    const u = { fonte: q.get("utm_source"), meio: q.get("utm_medium"), peca: q.get("utm_content"), campanha: q.get("utm_campaign") };
    const chave = "nexo360-origem";
    if (u.fonte || u.meio || u.peca) {
      try { localStorage.setItem(chave, JSON.stringify({ ...u, quando: Date.now() })); } catch (e) {}
    } else {
      try {
        const g = JSON.parse(localStorage.getItem(chave) || "null");
        if (g && Date.now() - g.quando < 30 * 864e5) Object.assign(u, g);
      } catch (e) {}
    }
    const peca = u.peca && (NOMES[u.peca] || u.peca);
    const meio = u.meio && (MEIOS[u.meio] || u.meio);
    const fonte = u.fonte === "cwk" ? "perfil da CWK" : u.fonte;
    let rotulo, curto;
    if (peca) { rotulo = meio ? `${peca} (${meio})` : peca; curto = peca; }
    else if (meio) { rotulo = curto = meio.charAt(0).toUpperCase() + meio.slice(1); }
    else if (fonte) { rotulo = curto = fonte.charAt(0).toUpperCase() + fonte.slice(1); }
    else {
      const ref = document.referrer;
      rotulo = /instagram|facebook|fb\.|l\.instagram/i.test(ref) ? "Instagram (link sem marca)"
        : /google\./i.test(ref) ? "Google" : ref && !ref.includes(location.host) ? `Outro site (${new URL(ref).host})` : "Direto";
      curto = "";
    }
    return { rotulo, curto, ...u };
  })();

  /* ── WhatsApp ─────────────────────────────────────────────────────────── */
  if (whats && S.whatsapp) {
    const num = String(S.whatsapp.numero || "").replace(/\D/g, "");
    const msg = (S.whatsapp.mensagem || "") + (origem.curto ? `\n\n(Origem: ${origem.curto})` : "");
    whats.href = `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
    document.querySelectorAll("[data-whats]").forEach((a) => {
      a.href = whats.href; a.target = "_blank"; a.rel = "noopener";
    });
  }

  /* ── Nota do pedido: quem responder primeiro ──────────────────────────── */
  // A = dono ou sócio que quer começar agora ou em até 3 meses · B = dono sem prazo ou quem ajuda a decidir · C = não decide
  const notaDo = (d) => {
    if (/não decido/i.test(d.decide || "")) return "C";
    if (/dono|sócio/i.test(d.decide || "") && /agora|até 3 meses/i.test(d.quando || "")) return "A";
    return "B";
  };

  /* ── Potencial do cliente (só para a equipe): qual plano tende a caber ── */
  // Pela resposta do caixa: 🔴 mais em conta · 🟡 médio · 🟢 mais alto. O Ricardo confirma na conversa.
  const potencialDo = (d) => {
    const c = d.caixa || "";
    if (/tem caixa/i.test(c)) return { bola: "🟢", nome: "verde · plano mais alto (tem caixa, falta direção)" };
    if (/gira/i.test(c)) return { bola: "🟡", nome: "amarelo · plano médio (gira, mas sobra pouco)" };
    return { bola: "🔴", nome: "vermelho · plano mais em conta (caixa apertado)" };
  };

  /* ── Formulário → WhatsApp do Ricardo (e cópia por e-mail) ──────────────────────────────────────────────── */
  const form = document.querySelector(".form");
  if (form && S.contato) {
    const status = form.querySelector(".form-status");
    const botao = form.querySelector("button[type=submit]");
    const avisar = (txt, tipo) => { status.textContent = txt; status.className = `form-status campo--inteiro ${tipo || ""}`; };

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (form.elements._honey.value) return; // robô
      let valido = true;
      form.querySelectorAll("[required]").forEach((c) => {
        const ok = c.type === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value) : c.value.trim().length > 1;
        c.closest(".campo").classList.toggle("erro", !ok);
        if (!ok) valido = false;
      });
      if (!valido) {
        const primeiro = form.querySelector(".campo.erro input, .campo.erro select");
        primeiro && primeiro.focus();
        return avisar("Confira os campos destacados e preencha o que falta.", "falha");
      }

      const respostas = Object.fromEntries(new FormData(form));
      delete respostas._honey;
      const nota = notaDo(respostas);
      const pot = potencialDo(respostas);

      // 1) O pedido vai pelo WhatsApp do Ricardo, já com as respostas (caminho garantido e grátis).
      //    Abre aqui, ainda dentro do clique, para o navegador não bloquear.
      const num = String((S.whatsapp && S.whatsapp.numero) || "").replace(/\D/g, "");
      const linhas = [
        "Oi, Ricardo! Quero o raio-x da minha empresa no Google.",
        "",
        `Nome: ${respostas.nome}`,
        `Empresa: ${respostas.empresa} · ${respostas.cidade}`,
        `Decido pela empresa: ${respostas.decide}`,
        `Aparece no Google com avaliações: ${respostas.google}`,
        `Caixa hoje: ${respostas.caixa}`,
        `Quando quero começar: ${respostas.quando}`,
      ];
      // a última linha é o resumo discreto para o Ricardo: cor do potencial, nota e origem
      linhas.push("", `${pot.bola} ${nota}${origem.curto ? ` · ${origem.curto}` : ""}`);
      const zap = `https://wa.me/${num}?text=${encodeURIComponent(linhas.join("\n"))}`;
      const aba = window.open(zap, "_blank");
      if (aba) aba.opener = null; else location.href = zap;      // sem janela nova (bloqueio), abre aqui mesmo

      status.textContent = "Abrimos o seu WhatsApp com as respostas. É só tocar em enviar. ";
      status.className = "form-status campo--inteiro ok";
      const link = document.createElement("a");
      link.href = zap; link.target = "_blank"; link.rel = "noopener";
      link.textContent = "Não abriu? Toque aqui.";
      status.append(link);

      // 2) O pedido entra no NEXO MASTER, na aba Raio-X (a bolinha e a nota são recalculadas lá).
      //    text/plain evita a pré-checagem de CORS; se falhar, o WhatsApp já garantiu o pedido.
      if (S.master && S.master.pedido) {
        const corta = (v) => String(v || "").slice(0, 120);
        fetch(S.master.pedido, {
          method: "POST", keepalive: true,
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify({ ...respostas, _honey: "",
            origem: { rotulo: corta(origem.rotulo), source: corta(origem.fonte), medium: corta(origem.meio), content: corta(origem.peca), campaign: corta(origem.campanha) } }),
        }).catch((e) => console.warn("O pedido não entrou no MASTER (seguiu pelo WhatsApp):", e));
      }

      // E no CRM do NEXO Prospect, marcado "Nexo 360", onde o raio-x é montado.
      if (S.prospect) {
        fetch(S.prospect, {
          method: "POST", keepalive: true,
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify({ ...respostas, _honey: "", origem: { rotulo: String(origem.rotulo || "").slice(0, 120) } }),
        }).catch((e) => console.warn("O pedido não entrou no Prospect (seguiu pelo WhatsApp):", e));
      }

      // 3) Cópia por e-mail, com a nota e a origem no assunto. Se o serviço de e-mail falhar, o WhatsApp já garantiu o pedido.
      const dados = { potencial: `${pot.bola} ${pot.nome}`, nota: `${nota} · ${{ A: "dono, quer começar em até 3 meses", B: "dono sem prazo ou ajuda a decidir", C: "não decide" }[nota]}`,
        origem: origem.rotulo, ...respostas };
      if (origem.campanha) dados.campanha = origem.campanha;
      const assunto = `Nexo 360 · ${pot.bola} Nota ${nota} · ${origem.rotulo} · ${respostas.empresa || ""}, ${respostas.cidade || ""}`;
      let url, corpo;
      if (S.contato.web3formsChave) {
        url = "https://api.web3forms.com/submit";
        corpo = { access_key: S.contato.web3formsChave, subject: assunto, from_name: S.nome, ...dados };
      } else {
        url = `https://formsubmit.co/ajax/${encodeURIComponent(S.contato.email)}`;
        corpo = { _subject: assunto, _template: "table", _captcha: "false", ...dados };
      }
      fetch(url, {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(corpo),
      }).catch((e) => console.warn("Cópia por e-mail não saiu (o pedido seguiu pelo WhatsApp):", e));
      form.reset();
    });
  }
  /* ── Vídeo explicativo: toca sozinho quando aparece na tela ──────────────
     O navegador só deixa tocar sozinho sem som. Então tenta com som; se for barrado, toca mudo
     (a legenda está no vídeo) e mostra "Ouvir com som", que volta ao começo já com áudio.
     Sai da tela, pausa; volta, continua. Se a pessoa pausar, não toca de novo sozinho.
     Toca mesmo com "reduzir movimento" (pedido do Ricardo): os controles deixam pausar. */
  const video = document.querySelector("#entenda video");
  const som = document.querySelector("#entenda .video-som");
  if (video && som && "IntersectionObserver" in window) {
    let pausaNossa = false, pessoaPausou = false;
    const mostrarSom = () => { som.hidden = !video.muted; };
    const tocar = () => {
      if (pessoaPausou || video.ended || !video.paused) return;
      video.play().catch(() => {
        video.muted = true;
        mostrarSom();
        return video.play();
      }).catch(() => {});
    };
    video.addEventListener("pause", () => {
      if (pausaNossa) { pausaNossa = false; return; }
      if (!video.ended) pessoaPausou = true;
    });
    video.addEventListener("play", () => { pessoaPausou = false; });
    video.addEventListener("volumechange", mostrarSom);
    som.addEventListener("click", () => {
      video.muted = false;
      video.volume = 1;
      video.currentTime = 0;
      pessoaPausou = false;
      video.play().catch(() => {});
      som.hidden = true;
    });
    new IntersectionObserver(([e]) => {
      if (e.intersectionRatio >= 0.5) tocar();
      else if (!video.paused) { pausaNossa = true; video.pause(); }
    }, { threshold: [0, 0.5] }).observe(video);
  }
})();
