/* Código Pix "copia e cola" (padrão BR Code do Banco Central), com valor. */
(function () {
  const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const limpo = (s, max) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .-]/g, '').trim().slice(0, max);

  function crc16(s) {
    let c = 0xFFFF;
    for (let i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF;
    }
    return c.toString(16).toUpperCase().padStart(4, '0');
  }

  /* Deixa a chave no formato que o banco espera. Devolve '' se estiver errada. */
  function chave(tipo, valor) {
    const v = (valor || '').trim(), n = v.replace(/\D/g, '');
    if (tipo === 'cpf') return n.length === 11 ? n : '';
    if (tipo === 'cnpj') return n.length === 14 ? n : '';
    if (tipo === 'telefone') {
      const t = n.length > 11 && n.startsWith('55') ? n.slice(2) : n;
      return t.length === 10 || t.length === 11 ? '+55' + t : '';
    }
    if (tipo === 'email') return /^\S+@\S+\.\S+$/.test(v) ? v.toLowerCase() : '';
    return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? v.toLowerCase() : '';
  }

  function gerar({ tipo, valorChave, nome, cidade, valor, id }) {
    const k = chave(tipo, valorChave);
    if (!k || !limpo(nome, 25) || !limpo(cidade, 15) || !(valor > 0)) return '';
    const corpo = campo('00', '01') +
      campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', k)) +
      campo('52', '0000') + campo('53', '986') + campo('54', valor.toFixed(2)) +
      campo('58', 'BR') + campo('59', limpo(nome, 25)) + campo('60', limpo(cidade, 15)) +
      campo('62', campo('05', (id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) +
      '6304';
    return corpo + crc16(corpo);
  }

  window.Pix = { gerar, chave, crc16 };
})();
