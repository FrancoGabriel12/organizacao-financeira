/* Funções utilitárias: datas, moeda, geração de séries de parcelas/recorrências */

var Utils = (function () {
  var MONTH_ABBR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var _uidCounter = 0;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function uid(prefix) {
    _uidCounter++;
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + _uidCounter + '_' + Math.random().toString(36).slice(2, 7);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function currentMonthKey() {
    return todayISO().slice(0, 7);
  }

  function monthKeyOf(iso) {
    return iso ? iso.slice(0, 7) : null;
  }

  function monthLabel(monthKey) {
    var parts = monthKey.split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    return MONTH_ABBR[m - 1] + '/' + y;
  }

  function formatDateBR(iso) {
    if (!iso) return '—';
    var parts = iso.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function formatCurrency(value) {
    var n = Number(value) || 0;
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatCurrencyCompact(value) {
    return formatCurrency(value);
  }

  // Adiciona n meses a uma data ISO (YYYY-MM-DD), preservando o dia (com clamp para meses curtos)
  function addMonthsToISO(iso, n) {
    var parts = iso.split('-').map(Number);
    var y = parts[0], m = parts[1], d = parts[2];
    var total = (m - 1) + n;
    var ny = y + Math.floor(total / 12);
    var nm = ((total % 12) + 12) % 12; // 0-11
    var daysInMonth = new Date(ny, nm + 1, 0).getDate();
    var nd = Math.min(d, daysInMonth);
    return ny + '-' + pad2(nm + 1) + '-' + pad2(nd);
  }

  function monthKeyAdd(monthKey, n) {
    var parts = monthKey.split('-').map(Number);
    var y = parts[0], m = parts[1];
    var total = (m - 1) + n;
    var ny = y + Math.floor(total / 12);
    var nm = ((total % 12) + 12) % 12;
    return ny + '-' + pad2(nm + 1);
  }

  // Lista de monthKeys de start (inclusive) a end (inclusive)
  function monthRange(startKey, endKey) {
    var out = [];
    var cur = startKey;
    var guard = 0;
    while (cur <= endKey && guard < 600) {
      out.push(cur);
      cur = monthKeyAdd(cur, 1);
      guard++;
    }
    return out;
  }

  function daysBetween(isoA, isoB) {
    var a = isoA.split('-').map(Number);
    var b = isoB.split('-').map(Number);
    var ta = Date.UTC(a[0], a[1] - 1, a[2]);
    var tb = Date.UTC(b[0], b[1] - 1, b[2]);
    return Math.round((tb - ta) / 86400000);
  }

  function priorityLabel(p) {
    return { alta: 'Alta', media: 'Média', baixa: 'Baixa' }[p] || p;
  }

  function priorityRank(p) {
    return { alta: 0, media: 1, baixa: 2 }[p];
  }

  function statusLabel(s) {
    return { planejada: 'Planejada', andamento: 'Em andamento', concluida: 'Concluída' }[s] || s;
  }

  function tipoContaLabel(t) {
    return { fatura: 'Fatura de Cartão', assinatura: 'Assinatura', emprestimo: 'Empréstimo', outro: 'Outro' }[t] || t;
  }

  /**
   * Gera uma série de registros mensais (parcelas ou recorrência) a partir de um template.
   * opts: { dataInicio, quantidade, parcelaInicial, comParcelas }
   * Retorna array de { data, parcelaAtual, parcelaTotal } para mesclar com o restante do registro.
   */
  function generateSeriesDates(dataInicio, quantidade, parcelaInicial, parcelaTotal) {
    var out = [];
    for (var i = 0; i < quantidade; i++) {
      var data = addMonthsToISO(dataInicio, i);
      var item = { data: data };
      if (parcelaTotal) {
        item.parcelaAtual = (parcelaInicial || 1) + i;
        item.parcelaTotal = parcelaTotal;
      }
      out.push(item);
    }
    return out;
  }

  return {
    pad2: pad2,
    uid: uid,
    todayISO: todayISO,
    currentMonthKey: currentMonthKey,
    monthKeyOf: monthKeyOf,
    monthLabel: monthLabel,
    formatDateBR: formatDateBR,
    formatCurrency: formatCurrency,
    formatCurrencyCompact: formatCurrencyCompact,
    addMonthsToISO: addMonthsToISO,
    monthKeyAdd: monthKeyAdd,
    monthRange: monthRange,
    daysBetween: daysBetween,
    priorityLabel: priorityLabel,
    priorityRank: priorityRank,
    statusLabel: statusLabel,
    tipoContaLabel: tipoContaLabel,
    generateSeriesDates: generateSeriesDates
  };
})();
