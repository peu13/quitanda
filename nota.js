/* A nota do pedido: imagem (com QR Code do Pix) e texto para o WhatsApp.
   É um recibo da quitanda, NÃO é nota fiscal. */
(function () {
  const dinheiro = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const numero = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  const quando = iso => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  function quebrar(ctx, texto, largura) {
    const linhas = [''];
    for (const palavra of String(texto).split(' ')) {
      let atual = linhas[linhas.length - 1];
      const junto = atual ? atual + ' ' + palavra : palavra;
      if (ctx.measureText(junto).width <= largura) { linhas[linhas.length - 1] = junto; continue; }
      if (atual) linhas.push('');
      let resto = palavra;
      while (ctx.measureText(resto).width > largura) {
        let n = resto.length - 1;
        while (n > 1 && ctx.measureText(resto.slice(0, n)).width > largura) n--;
        linhas[linhas.length - 1] = resto.slice(0, n);
        linhas.push('');
        resto = resto.slice(n);
      }
      linhas[linhas.length - 1] = resto;
    }
    return linhas;
  }

  /* d = { loja, pedido, total, codigoPix } */
  function imagem(d) {
    const { loja, pedido, total, codigoPix } = d;
    const L = 720, M = 36;
    const tela = document.createElement('canvas');
    tela.width = L;
    tela.height = 1100 + pedido.itens.length * 90;
    const c = tela.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, L, tela.height);
    c.textBaseline = 'top';
    let y = M;

    const texto = (t, { tam = 24, forte = false, meio = false, cor = '#111' } = {}) => {
      c.font = `${forte ? 'bold ' : ''}${tam}px system-ui, sans-serif`;
      c.fillStyle = cor;
      c.textAlign = meio ? 'center' : 'left';
      for (const l of quebrar(c, t, L - 2 * M)) {
        c.fillText(l, meio ? L / 2 : M, y);
        y += tam * 1.35;
      }
    };
    const par = (a, b, tam = 24, forte = false) => {
      c.font = `${forte ? 'bold ' : ''}${tam}px system-ui, sans-serif`;
      c.fillStyle = '#111';
      c.textAlign = 'right';
      c.fillText(b, L - M, y);
      const folga = c.measureText(b).width + 16;
      c.textAlign = 'left';
      for (const l of quebrar(c, a, L - 2 * M - folga)) {
        c.fillText(l, M, y);
        y += tam * 1.35;
      }
    };
    const risco = () => { y += 10; c.fillStyle = '#ccc'; c.fillRect(M, y, L - 2 * M, 2); y += 16; };

    texto(loja.nome || 'Quitanda', { tam: 36, forte: true, meio: true });
    if (loja.telefone) texto(loja.telefone, { meio: true });
    texto(`Pedido nº ${pedido.num} — ${quando(pedido.data)}`, { meio: true });
    risco();
    if (pedido.cliente) texto('Cliente: ' + pedido.cliente);
    if (pedido.entrega) texto('Entrega: ' + pedido.entrega);
    if (pedido.cliente || pedido.entrega) risco();
    for (const i of pedido.itens) {
      par(i.nome, dinheiro(Math.round(i.qtd * i.preco * 100) / 100));
      texto(`${numero(i.qtd)} ${i.un} × ${dinheiro(i.preco)}`, { tam: 20, cor: '#666' });
    }
    risco();
    if (pedido.taxa) par('Taxa de entrega', dinheiro(pedido.taxa));
    if (pedido.desconto) par('Desconto', '- ' + dinheiro(pedido.desconto));
    par('TOTAL', dinheiro(total), 34, true);
    if (pedido.pago) texto(`PAGO (${pedido.forma})`, { tam: 30, forte: true, meio: true, cor: '#2e7d32' });
    if (codigoPix) {
      risco();
      texto('Pague com Pix', { tam: 28, forte: true, meio: true });
      QR.desenhar(c, codigoPix, (L - 420) / 2, y, 420);
      y += 430;
      texto('Pix copia e cola:', { tam: 18, cor: '#666' });
      texto(codigoPix, { tam: 18, cor: '#666' });
    }
    risco();
    texto('Obrigado pela preferência!', { meio: true });
    texto('Este recibo não é documento fiscal.', { tam: 18, meio: true, cor: '#666' });

    const final = document.createElement('canvas');
    final.width = L;
    final.height = y + M;
    final.getContext('2d').drawImage(tela, 0, 0);
    return final;
  }

  function mensagem(d) {
    const { loja, pedido, total, codigoPix } = d;
    const l = [`*${loja.nome || 'Quitanda'}*`, `Pedido nº ${pedido.num} — ${quando(pedido.data)}`, ''];
    for (const i of pedido.itens)
      l.push(`• ${numero(i.qtd)} ${i.un} ${i.nome}: ${dinheiro(Math.round(i.qtd * i.preco * 100) / 100)}`);
    l.push('');
    if (pedido.taxa) l.push('Entrega: ' + dinheiro(pedido.taxa));
    if (pedido.desconto) l.push('Desconto: - ' + dinheiro(pedido.desconto));
    l.push(`*Total: ${dinheiro(total)}*`);
    if (pedido.pago) l.push(`Pago (${pedido.forma}). Obrigado!`);
    else if (codigoPix) l.push('', 'Pix copia e cola:', codigoPix);
    l.push('', '_Recibo sem valor fiscal._');
    return l.join('\n');
  }

  window.Nota = { imagem, mensagem, dinheiro, numero, quando };
})();
