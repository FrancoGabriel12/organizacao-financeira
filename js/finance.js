/* Motor de cálculo financeiro: ledger mensal, status de metas, alertas */

var Finance = (function () {

  function computeTimelineRange(data) {
    var keys = [];
    data.incomes.forEach(function (i) { keys.push(Utils.monthKeyOf(i.data)); });
    data.bills.forEach(function (b) { keys.push(Utils.monthKeyOf(b.vencimento)); });
    data.goals.forEach(function (g) {
      if (g.mesAlvo) keys.push(g.mesAlvo);
      if (g.dataDesejada) keys.push(Utils.monthKeyOf(g.dataDesejada));
    });
    keys.push(Utils.currentMonthKey());
    keys = keys.filter(Boolean);
    if (keys.length === 0) {
      var cm = Utils.currentMonthKey();
      return { start: cm, end: Utils.monthKeyAdd(cm, 6) };
    }
    keys.sort();
    return { start: keys[0], end: keys[keys.length - 1] };
  }

  function computeMonthlyLedger(data) {
    var range = computeTimelineRange(data);
    var months = Utils.monthRange(range.start, range.end);
    var ledger = months.map(function (mk) {
      return { monthKey: mk, label: Utils.monthLabel(mk), entradas: 0, saidas: 0, sobra: 0, acumulado: 0, metas: [] };
    });
    var byKey = {};
    ledger.forEach(function (row) { byKey[row.monthKey] = row; });

    data.incomes.forEach(function (inc) {
      var mk = Utils.monthKeyOf(inc.data);
      if (byKey[mk]) byKey[mk].entradas += Number(inc.valor) || 0;
    });

    data.bills.forEach(function (b) {
      if (b.contarNoTotal === false) return;
      var mk = Utils.monthKeyOf(b.vencimento);
      if (byKey[mk]) byKey[mk].saidas += Number(b.valor) || 0;
    });

    var acumulado = 0;
    ledger.forEach(function (row) {
      row.sobra = row.entradas - row.saidas;
      acumulado += row.sobra;
      row.acumulado = acumulado;
    });

    data.goals.forEach(function (g) {
      if (g.mesAlvo && byKey[g.mesAlvo]) {
        byKey[g.mesAlvo].metas.push(g);
      }
    });

    return { range: range, months: ledger, byKey: byKey };
  }

  function ledgerAccumulatedAt(ledger, monthKey) {
    // Retorna o acumulado no mês pedido, ou o mais próximo anterior disponível (0 se antes do início)
    var rows = ledger.months;
    if (rows.length === 0) return 0;
    if (monthKey < rows[0].monthKey) return 0;
    var last = 0;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].monthKey > monthKey) break;
      last = rows[i].acumulado;
    }
    return last;
  }

  function computeGoalsStatus(data, ledger) {
    var hoje = Utils.currentMonthKey();
    var ativas = data.goals.filter(function (g) { return g.status !== 'concluida'; });

    var comMes = ativas.filter(function (g) { return !!g.mesAlvo; }).sort(function (a, b) {
      return a.mesAlvo < b.mesAlvo ? -1 : a.mesAlvo > b.mesAlvo ? 1 : 0;
    });
    var semMes = ativas.filter(function (g) { return !g.mesAlvo; }).sort(function (a, b) {
      return Utils.priorityRank(a.prioridade) - Utils.priorityRank(b.prioridade);
    });
    var ordenadas = comMes.concat(semMes);

    var reservado = 0;
    var resultados = {};
    ordenadas.forEach(function (g) {
      var refMes = g.mesAlvo || hoje;
      var disponivelNoMes = ledgerAccumulatedAt(ledger, refMes);
      var custoLiquido = (Number(g.valorAlvo) || 0) - (Number(g.entradaValor) || 0);
      var restanteAposReservas = disponivelNoMes - reservado;
      var cabe = restanteAposReservas >= custoLiquido;
      var falta = cabe ? 0 : (custoLiquido - restanteAposReservas);
      resultados[g.id] = {
        custoLiquido: custoLiquido,
        referenciaMes: refMes,
        disponivelNoMes: disponivelNoMes,
        cabe: cabe,
        falta: falta
      };
      reservado += custoLiquido;
    });

    data.goals.filter(function (g) { return g.status === 'concluida'; }).forEach(function (g) {
      resultados[g.id] = { custoLiquido: (Number(g.valorAlvo) || 0) - (Number(g.entradaValor) || 0), referenciaMes: g.mesAlvo || hoje, disponivelNoMes: 0, cabe: true, falta: 0 };
    });

    return resultados;
  }

  function computeAlerts(data, ledger) {
    var hoje = Utils.todayISO();
    var em7dias = Utils.addMonthsToISO(hoje, 0);
    var alerts = { vencendo: [], saldoNegativo: [] };

    data.bills.forEach(function (b) {
      if (b.paga) return;
      var dias = Utils.daysBetween(hoje, b.vencimento);
      if (dias >= 0 && dias <= 7) {
        alerts.vencendo.push({ bill: b, dias: dias });
      }
    });
    alerts.vencendo.sort(function (a, b) { return a.dias - b.dias; });

    ledger.months.forEach(function (row) {
      if (row.acumulado < 0) {
        alerts.saldoNegativo.push(row);
      }
    });

    return alerts;
  }

  function totals(data) {
    var totalReceber = data.incomes.reduce(function (s, i) { return s + (Number(i.valor) || 0); }, 0);
    var totalPagar = data.bills.filter(function (b) { return b.contarNoTotal !== false; })
      .reduce(function (s, b) { return s + (Number(b.valor) || 0); }, 0);
    return { totalReceber: totalReceber, totalPagar: totalPagar, saldoLivre: totalReceber - totalPagar };
  }

  return {
    computeTimelineRange: computeTimelineRange,
    computeMonthlyLedger: computeMonthlyLedger,
    computeGoalsStatus: computeGoalsStatus,
    computeAlerts: computeAlerts,
    totals: totals
  };
})();
