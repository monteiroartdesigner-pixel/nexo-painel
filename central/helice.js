/* Hélice de luz nas cores da NEXO: azul royal, preto, branco e aço escovado.
   Qualquer seção com data-helice ganha o fundo; o mouse (ou o dedo) mexe com ela.
   data-helice="seletor" diz em qual elemento da seção a hélice fica centrada. */
(() => {
  const secoes = [...document.querySelectorAll("[data-helice]")];
  if (!secoes.length) return;
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
  const FS = `
precision highp float;
uniform vec2 res, centro, mouse;
uniform float t, forca, escala;

float ruido(vec2 p){
  vec3 a = fract(vec3(p.xyx) * .1031);
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y) * a.z);
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 p = (px - centro) / escala;
  vec2 m = (mouse - centro) / escala;

  /* a hélice cruza em diagonal; o mouse muda a inclinação */
  float ang = .66 + (mouse.x / res.x - .5) * .30;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 q = R * p;

  /* perto do cursor as fitas se abrem e acendem */
  float perto = exp(-dot(p - m, p - m) * 1.8) * forca;
  float amp = .40 + .17 * perto + .06 * (mouse.y / res.y - .5);

  vec3 azul   = vec3(.20, .42, 1.00);
  vec3 royal  = vec3(.07, .17, .70);
  vec3 aco    = vec3(.66, .73, .86);
  vec3 branco = vec3(.95, .97, 1.00);

  /* fundo: preto azulado com um clarão macio */
  vec3 cor = vec3(.014, .018, .042) + royal * .20 * exp(-dot(p, p) * .35);

  float inclin = amp * 1.9;
  for (int k = 0; k < 2; k++) {
    float f = q.y * 1.9 - t + float(k) * 3.14159 + .5;
    float frente = cos(f) * .5 + .5;                    /* 1 = fita na frente, 0 = atrás */
    frente = smoothstep(0., 1., frente);
    float x = sin(f) * amp;
    float d = (q.x - x) / sqrt(1. + pow(inclin * cos(f), 2.) * .8);
    /* fita larga e desfocada; a de trás é ainda mais difusa */
    float larg = mix(.150, .115, frente) * (1. + .12 * sin(q.y * 3.1 + float(k) * 2.));
    float miolo = exp(-pow(abs(d) / (larg * .78), 2.4 - 1.0 * (1. - frente)));
    float halo  = exp(-pow(d / (larg * 2.1), 2.));
    float nevoa = exp(-abs(d) / (larg * 3.4));
    /* um lado da fita puxa para o azul, o outro para o aço */
    float lado = smoothstep(-larg * 1.3, larg * 1.3, d);

    vec3 claro = mix(branco, mix(aco, azul, lado), .22 + .16 * sin(q.y * 1.4 - t * .5));
    vec3 fundo = mix(azul, aco, .28 + .28 * sin(q.y * 1.1 + float(k) * 2.2 - t * .4));
    vec3 tom = mix(fundo, claro, frente * frente);

    cor += tom * miolo * mix(.34, 1.02, frente);
    cor += mix(royal, azul, lado * .5 + frente * .5) * halo * (mix(.26, .62, frente) + .30 * perto);
    cor += royal * nevoa * (.13 + .12 * frente);
  }

  cor += azul * .22 * exp(-dot(p - m, p - m) * 4.) * forca;

  /* some antes das bordas da seção, para não cortar */
  vec2 uv = px / res;
  float borda = smoothstep(0., .14, uv.y) * smoothstep(0., .14, 1. - uv.y);
  float some = borda * exp(-pow(length(p) / 2.5, 4.));
  vec3 preto = vec3(.016, .019, .031);
  cor = preto + max(cor - preto, 0.) * some;

  /* grão de filme, trocando algumas vezes por segundo */
  float semente = mod(floor(t * 55.), 97.);
  float g1 = ruido(gl_FragCoord.xy + semente * 17.31);
  float g2 = ruido(gl_FragCoord.xy * 1.37 + semente * 5.77);
  float grao = g1 + g2 - 1.;
  float luz = clamp(dot(cor, vec3(.3, .5, .2)), 0., 1.);
  cor += grao * (.060 + .17 * luz * (1. - luz * .55));

  gl_FragColor = vec4(cor, 1.);
}`;

  secoes.forEach((secao) => {
    const tela = document.createElement("canvas");
    tela.className = "helice";
    tela.setAttribute("aria-hidden", "true");
    const gl = tela.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return; // sem WebGL a seção fica como era

    const compila = (tipo, fonte) => {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compila(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compila(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(["res", "centro", "mouse", "t", "forca", "escala"].map((n) => [n, gl.getUniformLocation(prog, n)]));

    secao.prepend(tela);
    secao.classList.add("tem-helice");

    const foco = secao.querySelector(secao.dataset.helice || null);
    let W = 1, H = 1, q = 1, cx = 0, cy = 0, esc = 300;
    const medir = () => {
      const r = secao.getBoundingClientRect();
      q = Math.min(devicePixelRatio || 1, 1.6) * 0.75; // abaixo disso o grão vira mancha
      W = r.width; H = r.height;
      tela.width = Math.max(1, Math.round(W * q));
      tela.height = Math.max(1, Math.round(H * q));
      const f = (foco || secao).getBoundingClientRect();
      cx = f.left - r.left + f.width / 2;
      cy = f.top - r.top + f.height / 2;
      const base = secao.dataset.escala ? W * Number(secao.dataset.escala) : f.width * 0.8;
      esc = Math.min(460, Math.max(200, base));
      gl.viewport(0, 0, tela.width, tela.height);
    };
    new ResizeObserver(medir).observe(secao);
    medir();

    // cursor: alvo e posição suavizada; a velocidade do movimento acelera o giro
    let alvoX = null, alvoY = null, mx = null, my = null, forca = 0, forcaAlvo = 0, impulso = 0;
    const mover = (e) => {
      const r = tela.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (alvoX !== null) impulso = Math.min(0.9, impulso + Math.hypot(x - alvoX, y - alvoY) * 0.0025);
      alvoX = x; alvoY = y; forcaAlvo = 1;
    };
    // na abertura os textos ficam por cima da hélice, então quem ouve o mouse é a seção inteira
    const area = secao.closest("section") || secao;
    area.addEventListener("pointermove", mover, { passive: true });
    area.addEventListener("pointerdown", mover, { passive: true });
    area.addEventListener("pointerleave", () => { forcaAlvo = 0; });
    area.addEventListener("pointercancel", () => { forcaAlvo = 0; });

    let tempo = 0, antes = 0, visivel = false, pedido = 0;
    const quadro = (agora) => {
      const dt = Math.min(0.05, (agora - antes) / 1000 || 0.016);
      antes = agora;
      tempo += dt * ((calmo ? 0.13 : 0.22) + impulso);
      impulso *= Math.pow(0.12, dt);
      const ax = forcaAlvo ? alvoX : cx, ay = forcaAlvo ? alvoY : cy;
      if (mx === null) { mx = cx; my = cy; }
      const k = 1 - Math.pow(0.12, dt);
      mx += (ax - mx) * k; my += (ay - my) * k;
      forca += (forcaAlvo - forca) * k;
      gl.uniform2f(u.res, tela.width, tela.height);
      gl.uniform2f(u.centro, cx * q, cy * q);
      gl.uniform2f(u.mouse, mx * q, my * q);
      gl.uniform1f(u.escala, esc * q);
      gl.uniform1f(u.t, tempo);
      gl.uniform1f(u.forca, forca);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      pedido = visivel ? requestAnimationFrame(quadro) : 0;
    };
    new IntersectionObserver(([e]) => {
      visivel = e.isIntersecting;
      if (visivel && !pedido) { antes = performance.now(); pedido = requestAnimationFrame(quadro); }
    }).observe(secao);
  });
})();
