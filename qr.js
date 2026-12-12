/* Gerador de QR Code (modo byte, correção M, versões 1 a 20). Sem internet. */
(function () {
  const ECC = [0,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26];
  const BLOCOS = [0,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16];

  const modulosBrutos = v => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) {
      const n = Math.floor(v / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (v >= 7) r -= 36;
    }
    return r;
  };
  const palavrasDados = v => Math.floor(modulosBrutos(v) / 8) - ECC[v] * BLOCOS[v];

  function mult(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function divisor(grau) {
    const r = new Array(grau).fill(0);
    r[grau - 1] = 1;
    let raiz = 1;
    for (let i = 0; i < grau; i++) {
      for (let j = 0; j < grau; j++) {
        r[j] = mult(r[j], raiz);
        if (j + 1 < grau) r[j] ^= r[j + 1];
      }
      raiz = mult(raiz, 2);
    }
    return r;
  }
  function resto(dados, div) {
    const r = div.map(() => 0);
    for (const b of dados) {
      const f = b ^ r.shift();
      r.push(0);
      div.forEach((c, i) => r[i] ^= mult(c, f));
    }
    return r;
  }

  function codificar(bytes, v) {
    const bits = [];
    const por = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    por(4, 4);
    por(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(b => por(b, 8));
    const cap = palavrasDados(v) * 8;
    por(0, Math.min(4, cap - bits.length));
    por(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) por(p, 8);
    const dados = [];
    for (let i = 0; i < bits.length; i += 8)
      dados.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

    const nb = BLOCOS[v], ecc = ECC[v];
    const total = Math.floor(modulosBrutos(v) / 8);
    const curtos = nb - total % nb;
    const tamCurto = Math.floor(total / nb);
    const div = divisor(ecc), blocos = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = dados.slice(k, k + tamCurto - ecc + (i < curtos ? 0 : 1));
      k += d.length;
      const e = resto(d, div);
      if (i < curtos) d.push(null);
      blocos.push(d.concat(e));
    }
    const saida = [];
    for (let i = 0; i < blocos[0].length; i++)
      blocos.forEach(b => { if (b[i] !== null) saida.push(b[i]); });
    return saida;
  }

  function montar(v, palavras, mascaraFixa) {
    const t = v * 4 + 17;
    const m = Array.from({ length: t }, () => new Array(t).fill(false));
    const fixo = Array.from({ length: t }, () => new Array(t).fill(false));
    const poe = (x, y, escuro) => { m[y][x] = !!escuro; fixo[y][x] = true; };

    for (let i = 0; i < t; i++) { poe(6, i, i % 2 === 0); poe(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [t - 4, 3], [3, t - 4]])
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
          if (x >= 0 && x < t && y >= 0 && y < t) poe(x, y, d !== 2 && d !== 4);
        }
    if (v >= 2) {
      const n = Math.floor(v / 7) + 2;
      const passo = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
      const pos = [6];
      for (let p = t - 7; pos.length < n; p -= passo) pos.splice(1, 0, p);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++)
              poe(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
    }
    const formato = mascara => {
      let r = mascara;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((mascara << 10) | r) ^ 0x5412;
      const bit = i => (b >>> i) & 1;
      for (let i = 0; i <= 5; i++) poe(8, i, bit(i));
      poe(8, 7, bit(6)); poe(8, 8, bit(7)); poe(7, 8, bit(8));
      for (let i = 9; i < 15; i++) poe(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) poe(t - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) poe(8, t - 15 + i, bit(i));
      poe(8, t - 8, true);
    };
    formato(0);
    if (v >= 7) {
      let r = v;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) {
        const c = (b >>> i) & 1, a = t - 11 + i % 3, l = Math.floor(i / 3);
        poe(a, l, c); poe(l, a, c);
      }
    }
    let i = 0;
    for (let dir = t - 1; dir >= 1; dir -= 2) {
      if (dir === 6) dir = 5;
      for (let vert = 0; vert < t; vert++)
        for (let j = 0; j < 2; j++) {
          const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? t - 1 - vert : vert;
          if (!fixo[y][x] && i < palavras.length * 8) {
            m[y][x] = !!((palavras[i >>> 3] >>> (7 - (i & 7))) & 1);
            i++;
          }
        }
    }
    const regras = [
      (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => (x * y) % 2 + (x * y) % 3 === 0, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
      (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
    ];
    const aplicar = k => {
      for (let y = 0; y < t; y++)
        for (let x = 0; x < t; x++)
          if (!fixo[y][x] && regras[k](x, y)) m[y][x] = !m[y][x];
    };
    const penalidade = () => {
      let p = 0, escuros = 0;
      const linhas = [];
      for (let a = 0; a < t; a++) {
        linhas.push(m[a].map(c => c ? '1' : '0').join(''));
        linhas.push(m.map(l => l[a] ? '1' : '0').join(''));
      }
      for (const l of linhas) {
        for (const s of l.match(/0{5,}|1{5,}/g) || []) p += s.length - 2;
        p += 40 * (l.match(/(?=10111010000|00001011101)/g) || []).length;
      }
      for (let y = 0; y < t; y++)
        for (let x = 0; x < t; x++) {
          if (m[y][x]) escuros++;
          if (x < t - 1 && y < t - 1 && m[y][x] === m[y][x + 1] &&
              m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
        }
      return p + 10 * Math.floor(Math.abs(escuros * 20 - t * t * 10) / (t * t));
    };
    let mascara = mascaraFixa;
    if (mascara === undefined) {
      let melhor = Infinity;
      for (let k = 0; k < 8; k++) {
        aplicar(k); formato(k);
        const p = penalidade();
        if (p < melhor) { melhor = p; mascara = k; }
        aplicar(k);
      }
    }
    aplicar(mascara); formato(mascara);
    return m;
  }

  /* Devolve a matriz (linhas de true/false) do QR Code do texto. */
  function gerarQR(texto, mascara) {
    const bytes = Array.from(new TextEncoder().encode(texto));
    let v = 1;
    while (v <= 20 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > palavrasDados(v) * 8) v++;
    if (v > 20) throw new Error('Texto grande demais para o QR Code');
    return montar(v, codificar(bytes, v), mascara);
  }

  /* Desenha num canvas, com a margem branca que o leitor precisa. */
  function desenharQR(ctx, texto, x, y, lado) {
    const m = gerarQR(texto), n = m.length + 8;
    const p = Math.floor(lado / n), folga = Math.floor((lado - p * n) / 2);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, lado, lado);
    ctx.fillStyle = '#000';
    m.forEach((linha, j) => linha.forEach((c, i) => {
      if (c) ctx.fillRect(x + folga + (i + 4) * p, y + folga + (j + 4) * p, p, p);
    }));
  }

  window.QR = { gerar: gerarQR, desenhar: desenharQR };
})();
