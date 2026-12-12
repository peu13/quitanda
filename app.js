/* Quitanda — estoque, compras, pedidos e nota. Os dados ficam no próprio celular. */
(function () {
  const CHAVE = 'quitanda-v1';
  const UNIDADES = ['kg', 'un', 'dúzia', 'maço', 'bandeja', 'caixa'];
  const SITUACOES = ['Novo', 'Separando', 'Pronto', 'Entregue', 'Cancelado'];
  const FORMAS = ['Pix', 'Dinheiro', 'Cartão', 'Fiado'];
  const { dinheiro, numero, quando } = Nota;

  const vazio = () => ({
    loja: { nome: '', cidade: '', telefone: '', tipoChave: 'telefone', chave: '', dias: 3 },
    produtos: [], pedidos: [], movimentos: [], proximo: 1,
  });
  let db = vazio();
  try { db = Object.assign(vazio(), JSON.parse(localStorage.getItem(CHAVE)) || {}); }
  catch (e) { alert('Não consegui ler os dados guardados. Restaure uma cópia em Ajustes.'); }

  let aba = 'inicio';
  let filtro = 'abertos';
  const marcas = {};

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const centavos = v => Math.round(v * 100) / 100;
  const mil = v => Math.round(v * 1000) / 1000;
  /* aceita "1.234,50", "1234,5" e "1234.5" */
  const ler = v => {
    let s = String(v ?? '').trim().replace(/[^\d.,-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    return Number(s) || 0;
  };
  const escrever = v => v ? String(v).replace('.', ',') : '';
  const produto = id => db.produtos.find(p => p.id === id);
  const total = p => centavos(Math.max(0, p.itens.reduce((s, i) => s + centavos(i.qtd * i.preco), 0) + p.taxa - p.desconto));
  const aberto = p => !['Entregue', 'Cancelado'].includes(p.status);
  const valido = p => p.status !== 'Cancelado';

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(db)); }
    catch (e) { alert('O celular não deixou gravar. Faça uma cópia dos dados em Ajustes.'); }
  }
  function aviso(t) {
    const a = $('#aviso');
    a.textContent = t;
    a.hidden = false;
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => a.hidden = true, 2600);
  }
  function mover(pid, qtd, tipo) {
    const p = produto(pid);
    if (!p || !qtd) return;
    p.estoque = mil(p.estoque + qtd);
    db.movimentos.push({ data: new Date().toISOString(), pid, qtd, tipo });
  }
  const baixar = (pedido, sinal) => pedido.itens.forEach(i => mover(i.pid, sinal * i.qtd, 'venda'));

  /* ---------- compras ---------- */
  function vendaPorDia(pid) {
    const agora = Date.now(), semana = agora - 7 * 864e5;
    let soma = 0, primeira = agora;
    for (const p of db.pedidos) {
      const t = Date.parse(p.data);
      if (!valido(p) || t < semana) continue;
      for (const i of p.itens) if (i.pid === pid) { soma += i.qtd; primeira = Math.min(primeira, t); }
    }
    return soma / Math.max(1, Math.min(7, Math.ceil((agora - primeira) / 864e5)));
  }
  /* Compra quando chega no mínimo ou quando não dá para os dias escolhidos nos Ajustes.
     A quantidade leva ao estoque ideal (ou ao giro, se for maior), em caixas fechadas. */
  function sugestoes() {
    return db.produtos.map(p => {
      const giro = vendaPorDia(p.id), necessario = giro * db.loja.dias;
      const precisa = p.estoque < 0 || (p.minimo > 0 && p.estoque <= p.minimo) || p.estoque < necessario;
      let qtd = precisa ? Math.max(p.ideal, p.minimo, necessario) - p.estoque : 0;
      if (qtd <= 0) return null;
      qtd = p.caixa > 0 ? Math.ceil(qtd / p.caixa - 1e-9) * p.caixa : p.un === 'kg' ? Math.ceil(qtd * 10) / 10 : Math.ceil(qtd);
      return { p, giro, qtd: mil(qtd) };
    }).filter(Boolean).sort((a, b) => (a.p.fornecedor || '').localeCompare(b.p.fornecedor || '') || a.p.nome.localeCompare(b.p.nome));
  }

  /* ---------- telas ---------- */
  const cartaoPedido = p => `
    <button class="cartao" data-pedido="${p.id}">
      <span><b>nº ${p.num} · ${esc(p.cliente || 'Balcão')}</b>
        <small>${quando(p.data)} · ${p.itens.length} ${p.itens.length === 1 ? 'item' : 'itens'}</small></span>
      <span class="direita"><b>${dinheiro(total(p))}</b>
        <small><span class="selo">${p.status}</span> <span class="${p.pago ? '' : 'falta'}">${p.pago ? 'pago' : valido(p) ? 'a receber' : ''}</span></small></span>
    </button>`;

  const telas = {
    inicio() {
      const hoje = new Date().toDateString();
      const doDia = db.pedidos.filter(p => valido(p) && new Date(p.data).toDateString() === hoje);
      const abertos = db.pedidos.filter(aberto);
      const receber = db.pedidos.filter(p => valido(p) && !p.pago).reduce((s, p) => s + total(p), 0);
      const comprar = sugestoes();
      return `
        <div class="numeros">
          <button data-ir="pedidos"><b>${dinheiro(doDia.reduce((s, p) => s + total(p), 0))}</b><small>vendido hoje (${doDia.length})</small></button>
          <button data-ir="pedidos"><b>${abertos.length}</b><small>pedidos em aberto</small></button>
          <button data-ir="pedidos"><b>${dinheiro(receber)}</b><small>a receber</small></button>
          <button data-ir="compras"><b class="${comprar.length ? 'alerta' : ''}">${comprar.length}</b><small>produtos para comprar</small></button>
        </div>
        <button class="botao" data-acao="novo-pedido">+ Nova venda ou pedido</button>
        ${db.produtos.length ? '' : `<p class="vazio">Comece cadastrando os produtos na aba Estoque e a chave Pix em Ajustes.</p>
          <button class="botao claro" data-acao="exemplo">Ver com produtos de exemplo</button>`}
        ${abertos.length ? '<h2>Pedidos em aberto</h2>' + abertos.map(cartaoPedido).join('') : ''}`;
    },

    pedidos() {
      const regra = { abertos: aberto, receber: p => valido(p) && !p.pago, todos: () => true }[filtro];
      const lista = db.pedidos.filter(regra).reverse();
      return `
        <button class="botao" data-acao="novo-pedido">+ Nova venda ou pedido</button>
        <select data-filtro>
          ${[['abertos', 'Em aberto'], ['receber', 'A receber'], ['todos', 'Todos']].map(([v, n]) =>
            `<option value="${v}" ${v === filtro ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        ${lista.map(cartaoPedido).join('') || '<p class="vazio">Nenhum pedido aqui.</p>'}`;
    },

    estoque() {
      const lista = [...db.produtos].sort((a, b) => a.nome.localeCompare(b.nome));
      return `
        <button class="botao" data-acao="novo-produto">+ Novo produto</button>
        <input type="search" data-busca placeholder="Procurar produto">
        ${lista.map(p => `
          <button class="cartao" data-produto="${p.id}" data-nome="${esc(p.nome.toLowerCase())}">
            <span><b>${esc(p.nome)}</b><small>${dinheiro(p.preco)} por ${p.un}</small></span>
            <span class="direita"><b class="${p.estoque <= p.minimo && (p.minimo || p.estoque < 0) ? 'alerta' : ''}">${numero(p.estoque)} ${p.un}</b>
              <small>mínimo ${numero(p.minimo)}</small></span>
          </button>`).join('') || '<p class="vazio">Nenhum produto cadastrado.</p>'}`;
    },

    compras() {
      const lista = sugestoes();
      if (!lista.length) return '<p class="vazio">Nada para comprar agora: o estoque está acima do mínimo.</p>';
      let fornecedor = null, custo = 0;
      const linhas = lista.map(({ p, giro, qtd }) => {
        const m = marcas[p.id] ||= { sim: true };
        const q = m.qtd ?? qtd;
        if (m.sim) custo += q * p.custo;
        const titulo = (p.fornecedor || 'Sem fornecedor') !== fornecedor ? `<h2>${esc(fornecedor = p.fornecedor || 'Sem fornecedor')}</h2>` : '';
        return `${titulo}
          <div class="cartao compra">
            <input type="checkbox" data-marca="${p.id}" ${m.sim ? 'checked' : ''} aria-label="Incluir ${esc(p.nome)}">
            <span><b>${esc(p.nome)}</b>
              <small>tem ${numero(p.estoque)} ${p.un}${giro ? ` · vende ${numero(Math.round(giro * 10) / 10)} por dia` : ''}</small>
              ${p.caixa ? `<small>${numero(q / p.caixa)} caixa(s) de ${numero(p.caixa)} ${p.un}</small>` : ''}</span>
            <input type="text" inputmode="decimal" data-qtd="${p.id}" value="${escrever(q)}" aria-label="Quantidade de ${esc(p.nome)}">
            <small>${p.un}</small>
          </div>`;
      }).join('');
      return `${linhas}
        <div class="total">Previsto: ${dinheiro(centavos(custo))}</div>
        <button class="botao" data-acao="enviar-compra">Enviar lista (WhatsApp)</button>
        <button class="botao claro" data-acao="receber-compra">Chegou: dar entrada no estoque</button>`;
    },

    ajustes() {
      const l = db.loja;
      return `
        <form id="loja">
          <label>Nome da quitanda<input name="nome" value="${esc(l.nome)}"></label>
          <label>Cidade<input name="cidade" value="${esc(l.cidade)}"></label>
          <label>Telefone da loja<input name="telefone" type="tel" value="${esc(l.telefone)}"></label>
          <label>Tipo da chave Pix<select name="tipoChave">
            ${[['telefone', 'Celular'], ['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['email', 'E-mail'], ['aleatoria', 'Chave aleatória']].map(([v, n]) =>
              `<option value="${v}" ${v === l.tipoChave ? 'selected' : ''}>${n}</option>`).join('')}
          </select></label>
          <label>Chave Pix<input name="chave" value="${esc(l.chave)}" autocapitalize="off"></label>
          <label>Comprar para quantos dias de venda<input name="dias" inputmode="numeric" value="${l.dias}"></label>
          <button class="botao">Guardar</button>
        </form>
        <h2>Cópia de segurança</h2>
        <p class="vazio">Os dados ficam só neste celular. Guarde uma cópia toda semana.</p>
        <button class="botao claro" data-acao="copiar-dados">Guardar cópia</button>
        <label>Restaurar uma cópia<input type="file" accept=".json,application/json" data-restaurar></label>`;
    },
  };

  function pintar() {
    const nomes = { inicio: db.loja.nome || 'Quitanda', pedidos: 'Pedidos', estoque: 'Estoque', compras: 'O que comprar', ajustes: 'Ajustes' };
    $('#titulo').textContent = nomes[aba];
    $('#tela').innerHTML = telas[aba]();
    $$('#menu button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
  }
  const ir = a => { aba = a; pintar(); scrollTo(0, 0); };

  /* ---------- janelas ---------- */
  function abrir(titulo, corpo) {
    const j = $('#janela');
    j.innerHTML = `<div><div class="topo"><h1>${esc(titulo)}</h1><button data-acao="fechar">Fechar</button></div>${corpo}</div>`;
    j.hidden = false;
    j.scrollTop = 0;
    return j.firstElementChild;
  }
  const fechar = () => { $('#janela').hidden = true; $('#janela').innerHTML = ''; pintar(); };

  function janelaProduto(id) {
    const p = produto(id) || { nome: '', un: 'kg', preco: 0, custo: 0, estoque: 0, minimo: 0, ideal: 0, caixa: 0, fornecedor: '' };
    const campo = (nome, rotulo, valor) => `<label>${rotulo}<input name="${nome}" inputmode="decimal" value="${escrever(valor)}"></label>`;
    const el = abrir(id ? p.nome : 'Novo produto', `
      <form>
        <label>Nome<input name="nome" required value="${esc(p.nome)}"></label>
        <label>Vendido por<select name="un">${UNIDADES.map(u => `<option ${u === p.un ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
        <div class="dupla">${campo('preco', 'Preço de venda', p.preco)}${campo('custo', 'Preço de compra', p.custo)}</div>
        <div class="dupla">${campo('estoque', 'Quantidade em estoque', p.estoque)}${campo('minimo', 'Mínimo', p.minimo)}</div>
        <div class="dupla">${campo('ideal', 'Estoque ideal', p.ideal)}${campo('caixa', 'Quanto vem na caixa', p.caixa)}</div>
        <label>Fornecedor<input name="fornecedor" value="${esc(p.fornecedor)}"></label>
        <button class="botao">Guardar</button>
      </form>
      ${id ? `<h2>Fruta estragada ou perdida</h2>
        <div class="dupla"><input inputmode="decimal" id="perda" placeholder="Quantidade" aria-label="Quantidade perdida"><button class="botao claro" id="perder">Registrar perda</button></div>
        <button class="botao perigo" id="excluir">Excluir produto</button>` : ''}`);

    $('form', el).onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const dados = { nome: f.nome.trim(), un: f.un, fornecedor: f.fornecedor.trim() };
      for (const k of ['preco', 'custo', 'minimo', 'ideal', 'caixa']) dados[k] = Math.max(0, ler(f[k]));
      if (!dados.nome) return aviso('Informe o nome.');
      let alvo = produto(id);
      if (!alvo) db.produtos.push(alvo = { id: novoId(), estoque: 0 });
      Object.assign(alvo, dados);
      mover(alvo.id, mil(ler(f.estoque) - alvo.estoque), 'ajuste');
      salvar(); fechar(); aviso('Produto guardado.');
    };
    if (!id) return;
    $('#perder', el).onclick = () => {
      const q = ler($('#perda', el).value);
      if (q <= 0) return aviso('Informe a quantidade perdida.');
      mover(id, -q, 'perda');
      salvar(); fechar(); aviso('Perda registrada.');
    };
    $('#excluir', el).onclick = () => {
      if (!confirm(`Excluir ${p.nome}? Os pedidos antigos continuam guardados.`)) return;
      db.produtos = db.produtos.filter(x => x.id !== id);
      salvar(); fechar();
    };
  }

  function janelaPedido(id) {
    if (!db.produtos.length) { aviso('Cadastre um produto primeiro.'); return ir('estoque'); }
    const antigo = db.pedidos.find(p => p.id === id);
    const p = antigo ? structuredClone(antigo) : {
      cliente: '', fone: '', entrega: '', itens: [], taxa: 0, desconto: 0, status: 'Entregue', pago: false, forma: 'Pix',
    };
    const clientes = new Map(db.pedidos.filter(x => x.cliente).map(x => [x.cliente, x]));
    const opcoes = [...db.produtos].sort((a, b) => a.nome.localeCompare(b.nome))
      .map(x => `<option value="${x.id}">${esc(x.nome)} — ${dinheiro(x.preco)}/${x.un} (tem ${numero(x.estoque)})</option>`).join('');
    const el = abrir(antigo ? `Pedido nº ${antigo.num}` : 'Nova venda ou pedido', `
      <label>Produto<select id="prod">${opcoes}</select></label>
      <div class="dupla">
        <label>Quantidade<input id="qtd" inputmode="decimal"></label>
        <button class="botao claro" id="juntar" type="button">Adicionar</button>
      </div>
      <div id="itens"></div>
      <form>
        <label>Cliente (vazio = balcão)<input name="cliente" list="clientes" value="${esc(p.cliente)}"></label>
        <datalist id="clientes">${[...clientes.keys()].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <label>WhatsApp do cliente<input name="fone" type="tel" value="${esc(p.fone)}" placeholder="(31) 90000-0000"></label>
        <label>Endereço de entrega<input name="entrega" value="${esc(p.entrega)}"></label>
        <div class="dupla">
          <label>Taxa de entrega<input name="taxa" inputmode="decimal" value="${escrever(p.taxa)}"></label>
          <label>Desconto<input name="desconto" inputmode="decimal" value="${escrever(p.desconto)}"></label>
        </div>
        <div class="dupla">
          <label>Situação<select name="status">${SITUACOES.map(s => `<option ${s === p.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
          <label>Pagamento<select name="forma">${FORMAS.map(s => `<option ${s === p.forma ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        </div>
        <label class="cartao"><span>Já recebi o pagamento</span><input type="checkbox" name="pago" ${p.pago ? 'checked' : ''}></label>
        <div class="total" id="total"></div>
        <button class="botao">Guardar e ver a nota</button>
      </form>`);
    const form = $('form', el);
    const somar = () => {
      p.taxa = Math.max(0, ler(form.taxa.value));
      p.desconto = Math.max(0, ler(form.desconto.value));
      $('#total', el).textContent = 'Total: ' + dinheiro(total(p));
    };
    const itens = () => {
      $('#itens', el).innerHTML = p.itens.map((i, n) => `
        <div class="cartao"><span><b>${esc(i.nome)}</b><small>${numero(i.qtd)} ${i.un} × ${dinheiro(i.preco)}</small></span>
          <span class="direita"><b>${dinheiro(centavos(i.qtd * i.preco))}</b> <button type="button" class="selo" data-tirar="${n}">tirar</button></span></div>`).join('');
      somar();
    };
    const juntar = () => {
      const x = produto($('#prod', el).value), q = mil(ler($('#qtd', el).value));
      if (!(q > 0)) return aviso('Informe a quantidade.');
      const ja = p.itens.find(i => i.pid === x.id);
      if (ja) ja.qtd = mil(ja.qtd + q);
      else p.itens.push({ pid: x.id, nome: x.nome, un: x.un, qtd: q, preco: x.preco });
      /* o estoque na tela ainda conta o que este pedido já tinha baixado */
      const reservado = antigo && valido(antigo) ? antigo.itens.filter(i => i.pid === x.id).reduce((s, i) => s + i.qtd, 0) : 0;
      if ((ja ? ja.qtd : q) > x.estoque + reservado) aviso(`Atenção: não há ${x.nome} suficiente no estoque.`);
      $('#qtd', el).value = '';
      itens();
    };
    $('#juntar', el).onclick = juntar;
    $('#qtd', el).onkeydown = e => { if (e.key === 'Enter') juntar(); };
    $('#itens', el).onclick = e => {
      const n = e.target.dataset.tirar;
      if (n !== undefined) { p.itens.splice(Number(n), 1); itens(); }
    };
    form.oninput = somar;
    form.cliente.onchange = () => {
      const c = clientes.get(form.cliente.value);
      if (!c) return;
      form.fone.value ||= c.fone;
      form.entrega.value ||= c.entrega;
    };
    form.onsubmit = e => {
      e.preventDefault();
      if (ler($('#qtd', el).value) > 0) juntar();
      if (!p.itens.length) return aviso('Adicione pelo menos um produto.');
      Object.assign(p, {
        cliente: form.cliente.value.trim(), fone: form.fone.value.trim(), entrega: form.entrega.value.trim(),
        status: form.status.value, forma: form.forma.value, pago: form.pago.checked,
      });
      somar();
      if (antigo && valido(antigo)) baixar(antigo, 1);
      if (valido(p)) baixar(p, -1);
      if (antigo) db.pedidos[db.pedidos.indexOf(antigo)] = p;
      else db.pedidos.push(Object.assign(p, { id: novoId(), num: db.proximo++, data: new Date().toISOString() }));
      salvar(); pintar(); janelaNota(p.id);
    };
    itens();
  }

  function janelaNota(id) {
    const p = db.pedidos.find(x => x.id === id), l = db.loja;
    const codigo = !p.pago && valido(p) && p.forma === 'Pix'
      ? Pix.gerar({ tipo: l.tipoChave, valorChave: l.chave, nome: l.nome, cidade: l.cidade, valor: total(p), id: 'PED' + p.num }) : '';
    const d = { loja: l, pedido: p, total: total(p), codigoPix: codigo };
    const tela = Nota.imagem(d);
    const semPix = !codigo && !p.pago && valido(p) && p.forma === 'Pix';
    const el = abrir(`Nota do pedido nº ${p.num}`, `
      ${semPix ? '<p class="alerta">Sem QR Code: preencha nome, cidade e uma chave Pix válida em Ajustes.</p>' : ''}
      <button class="botao" id="enviar">Enviar a imagem da nota</button>
      <button class="botao claro" id="zap">Enviar em texto pelo WhatsApp</button>
      ${codigo ? '<button class="botao claro" id="copiar">Copiar Pix copia e cola</button>' : ''}
      ${valido(p) && !p.pago ? '<button class="botao claro" id="pago">Recebi o pagamento</button>' : ''}
      <button class="botao claro" id="editar">Alterar o pedido</button>
      <img class="nota-img" alt="Nota do pedido" src="${tela.toDataURL('image/png')}">`);

    $('#enviar', el).onclick = () => tela.toBlob(async blob => {
      const arquivo = new File([blob], `pedido-${p.num}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [arquivo] })) {
        try { await navigator.share({ files: [arquivo] }); }
        catch (e) { if (e.name !== 'AbortError') baixarArquivo(arquivo); }
      } else baixarArquivo(arquivo);
    });
    $('#zap', el).onclick = () => whatsapp(Nota.mensagem(d), p.fone);
    $('#editar', el).onclick = () => janelaPedido(id);
    if (codigo) $('#copiar', el).onclick = () => navigator.clipboard.writeText(codigo)
      .then(() => aviso('Código Pix copiado.'), () => prompt('Copie o código:', codigo));
    const pago = $('#pago', el);
    if (pago) pago.onclick = () => {
      if (!confirm(`Confirma que recebeu ${dinheiro(total(p))}? Confira antes no aplicativo do banco.`)) return;
      p.pago = true;
      salvar(); pintar(); janelaNota(id);
    };
  }

  function whatsapp(texto, fone) {
    let n = (fone || '').replace(/\D/g, '');
    if (n.length === 10 || n.length === 11) n = '55' + n;
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }
  function baixarArquivo(arquivo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(arquivo);
    a.download = arquivo.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    aviso('Arquivo guardado nos downloads.');
  }

  /* ---------- ações ---------- */
  const marcadas = () => sugestoes().filter(s => marcas[s.p.id]?.sim)
    .map(s => ({ ...s, qtd: marcas[s.p.id].qtd ?? s.qtd })).filter(s => s.qtd > 0);

  const acoes = {
    'fechar': fechar,
    'novo-pedido': () => janelaPedido(),
    'novo-produto': () => janelaProduto(),
    'enviar-compra'() {
      const l = marcadas();
      if (!l.length) return aviso('Marque pelo menos um produto.');
      whatsapp(['*Lista de compras*', ...l.map(({ p, qtd }) =>
        `• ${p.nome}: ${numero(qtd)} ${p.un}${p.caixa ? ` (${numero(qtd / p.caixa)} cx)` : ''}`)].join('\n'));
    },
    'receber-compra'() {
      const l = marcadas();
      if (!l.length) return aviso('Marque o que chegou.');
      if (!confirm(`Dar entrada em ${l.length} produto(s) com as quantidades da lista?`)) return;
      l.forEach(({ p, qtd }) => { mover(p.id, qtd, 'entrada'); delete marcas[p.id]; });
      salvar(); pintar(); aviso('Estoque atualizado.');
    },
    'copiar-dados'() {
      baixarArquivo(new File([JSON.stringify(db)], `quitanda-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' }));
    },
    'exemplo'() {
      const ex = (nome, un, preco, custo, estoque, minimo, ideal, caixa, fornecedor) =>
        ({ id: novoId(), nome, un, preco, custo, estoque, minimo, ideal, caixa, fornecedor });
      db.produtos = [
        ex('Banana prata', 'kg', 6.99, 3.5, 8, 10, 40, 20, 'Ceasa'),
        ex('Maçã gala', 'kg', 11.9, 7, 25, 8, 30, 18, 'Ceasa'),
        ex('Laranja pera', 'kg', 4.99, 2.4, 6, 15, 50, 25, 'Sítio'),
        ex('Morango', 'bandeja', 8.5, 5, 12, 6, 20, 4, 'Sítio'),
        ex('Abacaxi', 'un', 7, 4, 15, 5, 20, 0, 'Ceasa'),
      ];
      salvar(); pintar();
    },
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.aba) ir(d.aba);
    else if (d.ir) { if (d.ir === 'pedidos') filtro = 'abertos'; ir(d.ir); }
    else if (d.acao) acoes[d.acao]();
    else if (d.produto) janelaProduto(d.produto);
    else if (d.pedido) janelaNota(d.pedido);
  });
  $('#tela').addEventListener('input', e => {
    if (e.target.matches('[data-busca]')) {
      const t = e.target.value.toLowerCase();
      $$('[data-nome]').forEach(c => c.hidden = !c.dataset.nome.includes(t));
    }
  });
  $('#tela').addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (d.filtro !== undefined) { filtro = t.value; pintar(); }
    if (d.marca) { marcas[d.marca].sim = t.checked; pintar(); }
    if (d.qtd) { marcas[d.qtd].qtd = Math.max(0, ler(t.value)); pintar(); }
    if (d.restaurar !== undefined && t.files[0]) t.files[0].text().then(s => {
      let novo;
      try { novo = JSON.parse(s); } catch (e) { novo = null; }
      if (!Array.isArray(novo?.produtos) || !Array.isArray(novo?.pedidos)) return aviso('Esse arquivo não é uma cópia da Quitanda.');
      if (!confirm('Trocar os dados atuais pelos da cópia?')) return;
      db = Object.assign(vazio(), novo);
      salvar(); pintar(); aviso('Cópia restaurada.');
    });
  });
  $('#tela').addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    f.dias = Math.max(1, Math.round(ler(f.dias)) || 3);
    Object.assign(db.loja, f);
    salvar(); pintar();
    aviso(f.chave && !Pix.chave(f.tipoChave, f.chave) ? 'Guardado, mas a chave Pix não parece válida.' : 'Guardado.');
  });

  pintar();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
