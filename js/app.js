/* Controlador principal do SPA */

(function () {
  var state = { data: null, billFilter: 'todos' };
  var els = {};
  var toastTimer = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    state.data = Storage.load();
    cacheEls();
    wireHeader();
    wireTabs();
    wireForms();
    rerenderAll();
  }

  function cacheEls() {
    els.alertsBar = document.getElementById('alerts-bar');
    els.dashboardCards = document.getElementById('dashboard-cards');
    els.chartContainer = document.getElementById('chart-container');
    els.dashboardGoals = document.getElementById('dashboard-goals');
    els.incomeList = document.getElementById('income-list');
    els.billList = document.getElementById('bill-list');
    els.billFilters = document.getElementById('bill-filters');
    els.goalList = document.getElementById('goal-list');
    els.timelineContainer = document.getElementById('timeline-container');
    els.timelineUnallocated = document.getElementById('timeline-unallocated');
    els.toast = document.getElementById('toast');
  }

  function save() {
    Storage.save(state.data);
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 2400);
  }

  function recompute() {
    var ledger = Finance.computeMonthlyLedger(state.data);
    var goalsStatus = Finance.computeGoalsStatus(state.data, ledger);
    var alerts = Finance.computeAlerts(state.data, ledger);
    var totals = Finance.totals(state.data);
    return { ledger: ledger, goalsStatus: goalsStatus, alerts: alerts, totals: totals };
  }

  function rerenderAll() {
    var ctx = recompute();
    renderAlerts(ctx);
    renderDashboard(ctx);
    renderIncomes();
    renderBills(ctx);
    renderGoals(ctx);
    renderTimeline(ctx);
  }

  /* ---------------- Header actions ---------------- */
  function wireHeader() {
    document.getElementById('btn-export').addEventListener('click', function () {
      Storage.exportJSON(state.data);
      showToast('Backup exportado.');
    });
    document.getElementById('btn-reset').addEventListener('click', function () {
      if (confirm('Isso vai substituir todos os dados atuais pelos dados de exemplo. Continuar?')) {
        state.data = Storage.resetToSeed();
        rerenderAll();
        showToast('Dados de exemplo restaurados.');
      }
    });
    document.getElementById('input-import').addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      Storage.importJSON(file, function (err, parsed) {
        if (err) {
          alert('Erro ao importar: ' + err.message);
          return;
        }
        state.data = parsed;
        rerenderAll();
        showToast('Backup importado com sucesso.');
      });
      e.target.value = '';
    });
  }

  /* ---------------- Tabs ---------------- */
  function wireTabs() {
    var btns = document.querySelectorAll('.tab-btn');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        btns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        document.querySelectorAll('.tab-panel').forEach(function (p) { p.classList.remove('active'); });
        document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
      });
    });
  }

  /* ---------------- Alerts ---------------- */
  function renderAlerts(ctx) {
    var html = '';
    ctx.alerts.vencendo.forEach(function (a) {
      var cls = a.dias <= 2 ? 'danger' : 'warning';
      var quando = a.dias === 0 ? 'vence hoje' : (a.dias === 1 ? 'vence amanhã' : 'vence em ' + a.dias + ' dias');
      html += '<div class="alert-item ' + cls + '">⏰ <b>' + escapeHtml(a.bill.descricao) + '</b> ' + quando + ' (' + Utils.formatDateBR(a.bill.vencimento) + ') — ' + Utils.formatCurrency(a.bill.valor) + '</div>';
    });
    ctx.alerts.saldoNegativo.forEach(function (row) {
      html += '<div class="alert-item danger">🔴 Saldo projetado fica <b>negativo</b> em ' + row.label + ' (' + Utils.formatCurrency(row.acumulado) + ')</div>';
    });
    els.alertsBar.innerHTML = html;
  }

  /* ---------------- Dashboard ---------------- */
  function renderDashboard(ctx) {
    var t = ctx.totals;
    els.dashboardCards.innerHTML =
      statCard('Total a receber no período', Utils.formatCurrency(t.totalReceber), 'positive') +
      statCard('Total de contas a pagar', Utils.formatCurrency(t.totalPagar), 'negative') +
      statCard('Saldo livre total', Utils.formatCurrency(t.saldoLivre), t.saldoLivre >= 0 ? 'positive' : 'negative');

    els.chartContainer.innerHTML = renderBarChartSVG(ctx.ledger.months);

    var goals = state.data.goals.slice().sort(function (a, b) {
      return Utils.priorityRank(a.prioridade) - Utils.priorityRank(b.prioridade);
    });
    els.dashboardGoals.innerHTML = goals.map(function (g) {
      return renderGoalCard(g, ctx.goalsStatus[g.id], false);
    }).join('') || '<p>Nenhuma meta cadastrada ainda.</p>';
  }

  function statCard(label, value, cls) {
    return '<div class="stat-card ' + cls + '"><div class="label">' + label + '</div><div class="value">' + value + '</div></div>';
  }

  function renderBarChartSVG(months) {
    if (months.length === 0) return '<p>Sem dados suficientes para exibir o gráfico.</p>';
    var barW = 56, gap = 10, plotH = 170, labelH = 46, topPad = 16;
    var svgW = months.length * (barW + gap) + gap;
    var svgH = plotH + labelH + topPad;

    var maxPos = 1, maxNeg = 1;
    months.forEach(function (m) {
      if (m.sobra > maxPos) maxPos = m.sobra;
      if (-m.sobra > maxNeg) maxNeg = -m.sobra;
    });
    var totalRange = maxPos + maxNeg;
    var baselineY = topPad + (maxPos / totalRange) * plotH;

    var bars = '';
    months.forEach(function (m, i) {
      var x = gap + i * (barW + gap);
      var h = Math.abs(m.sobra) / totalRange * plotH;
      var y = m.sobra >= 0 ? baselineY - h : baselineY;
      var color = m.sobra >= 0 ? 'var(--positive)' : 'var(--negative)';
      bars += '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + Math.max(h, 1) + '" fill="' + color + '" rx="3"><title>' + m.label + ': ' + Utils.formatCurrency(m.sobra) + '</title></rect>';
      var valY = m.sobra >= 0 ? (y - 5) : (y + h + 12);
      bars += '<text x="' + (x + barW / 2) + '" y="' + valY + '" text-anchor="middle" font-size="9" fill="var(--text-muted)">' + shortCurrency(m.sobra) + '</text>';
      bars += '<text x="' + (x + barW / 2) + '" y="' + (topPad + plotH + 18) + '" text-anchor="middle" font-size="10" fill="var(--text-muted)">' + m.label + '</text>';
    });

    var baseline = '<line x1="0" y1="' + baselineY + '" x2="' + svgW + '" y2="' + baselineY + '" stroke="var(--border)" stroke-width="1" />';

    return '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" width="' + svgW + '" height="' + svgH + '">' + baseline + bars + '</svg>';
  }

  function shortCurrency(v) {
    var sign = v < 0 ? '-' : '';
    var abs = Math.abs(v);
    if (abs >= 1000) return sign + (abs / 1000).toFixed(1).replace('.', ',') + 'k';
    return sign + abs.toFixed(0);
  }

  /* ---------------- Receitas ---------------- */
  function wireForms() {
    var formIncome = document.getElementById('form-income');
    var tipoRecebimento = formIncome.querySelector('[name=tipoRecebimento]');
    toggleField(formIncome.querySelector('.only-parcelada'), tipoRecebimento.value === 'parcelada');
    tipoRecebimento.addEventListener('change', function () {
      toggleField(formIncome.querySelector('.only-parcelada'), tipoRecebimento.value === 'parcelada');
    });
    formIncome.addEventListener('submit', onSubmitIncome);

    var formBill = document.getElementById('form-bill');
    var tipoConta = formBill.querySelector('[name=tipo]');
    var recorrencia = formBill.querySelector('[name=recorrencia]');
    updateBillFieldVisibility(formBill);
    tipoConta.addEventListener('change', function () { updateBillFieldVisibility(formBill); });
    recorrencia.addEventListener('change', function () { updateBillFieldVisibility(formBill); });
    formBill.addEventListener('submit', onSubmitBill);

    document.getElementById('form-goal').addEventListener('submit', onSubmitGoal);

    els.incomeList.addEventListener('click', onIncomeListClick);
    els.incomeList.addEventListener('change', onIncomeListChange);
    els.billList.addEventListener('click', onBillListClick);
    els.billList.addEventListener('change', onBillListChange);
    els.goalList.addEventListener('click', onGoalListClick);
    els.goalList.addEventListener('change', onGoalListChange);
  }

  function toggleField(el, show) {
    if (!el) return;
    el.style.display = show ? 'flex' : 'none';
  }

  function toggleFields(nodeList, show) {
    nodeList.forEach(function (el) { toggleField(el, show); });
  }

  function updateBillFieldVisibility(form) {
    var tipo = form.querySelector('[name=tipo]').value;
    var recorrencia = form.querySelector('[name=recorrencia]').value;
    toggleFields(form.querySelectorAll('.only-fatura'), tipo === 'fatura');
    toggleFields(form.querySelectorAll('.only-parcelada-conta'), recorrencia === 'parcelada');
    toggleFields(form.querySelectorAll('.only-recorrente-conta'), recorrencia === 'recorrente');
  }

  function onSubmitIncome(e) {
    e.preventDefault();
    var form = e.target;
    var fd = new FormData(form);
    var descricao = fd.get('descricao').trim();
    var valor = parseFloat(fd.get('valor'));
    var data = fd.get('data');
    var tipoRecebimento = fd.get('tipoRecebimento');
    var recebido = !!fd.get('recebido');

    if (!descricao || !isFinite(valor) || !data) return;

    if (tipoRecebimento === 'unica') {
      state.data.incomes.push({
        id: Utils.uid('inc'), descricao: descricao, valor: valor, data: data,
        recebido: recebido, grupoId: null, parcelaAtual: null, parcelaTotal: null
      });
    } else {
      var quantidade = Math.max(2, parseInt(fd.get('quantidade'), 10) || 2);
      var grupoId = Utils.uid('grp');
      var series = Utils.generateSeriesDates(data, quantidade, 1, quantidade);
      series.forEach(function (item, idx) {
        state.data.incomes.push({
          id: Utils.uid('inc'), descricao: descricao, valor: valor, data: item.data,
          recebido: idx === 0 ? recebido : false, grupoId: grupoId,
          parcelaAtual: item.parcelaAtual, parcelaTotal: item.parcelaTotal
        });
      });
    }
    save();
    form.reset();
    toggleField(form.querySelector('.only-parcelada'), false);
    rerenderAll();
    showToast('Receita adicionada.');
  }

  function renderIncomes() {
    var list = state.data.incomes.slice().sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
    if (list.length === 0) { els.incomeList.innerHTML = '<p>Nenhuma receita cadastrada.</p>'; return; }
    els.incomeList.innerHTML = list.map(function (inc) {
      var groupCount = inc.grupoId ? state.data.incomes.filter(function (i) { return i.grupoId === inc.grupoId; }).length : 0;
      var sub = Utils.formatDateBR(inc.data);
      if (inc.parcelaTotal) sub += ' · Parcela ' + inc.parcelaAtual + '/' + inc.parcelaTotal;
      return '<div class="item-row ' + (inc.recebido ? 'is-paid' : '') + '" data-id="' + inc.id + '">' +
        '<div class="item-main"><div class="item-title">' + escapeHtml(inc.descricao) + '</div><div class="item-sub">' + sub + '</div></div>' +
        '<div class="item-value">' + Utils.formatCurrency(inc.valor) + '</div>' +
        '<div class="item-actions">' +
          '<label class="checkbox-line"><input type="checkbox" data-field="recebido" ' + (inc.recebido ? 'checked' : '') + '> Recebida</label>' +
          '<button class="btn btn-small btn-danger" data-action="delete">🗑</button>' +
          (groupCount > 1 ? '<button class="btn btn-small btn-danger" data-action="delete-group">🗑 série (' + groupCount + ')</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function onIncomeListClick(e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var row = btn.closest('.item-row');
    var id = row.dataset.id;
    if (btn.dataset.action === 'delete') {
      state.data.incomes = state.data.incomes.filter(function (i) { return i.id !== id; });
    } else if (btn.dataset.action === 'delete-group') {
      var inc = state.data.incomes.find(function (i) { return i.id === id; });
      if (inc && confirm('Excluir todas as ' + inc.parcelaTotal + ' parcelas desta série?')) {
        state.data.incomes = state.data.incomes.filter(function (i) { return i.grupoId !== inc.grupoId; });
      } else { return; }
    }
    save();
    rerenderAll();
  }

  function onIncomeListChange(e) {
    if (e.target.dataset.field !== 'recebido') return;
    var row = e.target.closest('.item-row');
    var id = row.dataset.id;
    var inc = state.data.incomes.find(function (i) { return i.id === id; });
    if (!inc) return;
    inc.recebido = e.target.checked;
    save();
    rerenderAll();
  }

  /* ---------------- Contas ---------------- */
  function onSubmitBill(e) {
    e.preventDefault();
    var form = e.target;
    var fd = new FormData(form);
    var tipo = fd.get('tipo');
    var descricao = fd.get('descricao').trim();
    var valor = parseFloat(fd.get('valor'));
    var vencimento = fd.get('vencimento');
    var fechamento = tipo === 'fatura' ? (fd.get('fechamento') || null) : null;
    var recorrencia = fd.get('recorrencia');
    var contarNoTotal = !!fd.get('contarNoTotal');
    var observacao = (fd.get('observacao') || '').trim();

    if (!descricao || !isFinite(valor) || !vencimento) return;

    if (recorrencia === 'unica') {
      state.data.bills.push({
        id: Utils.uid('bill'), tipo: tipo, descricao: descricao, valor: valor, vencimento: vencimento,
        fechamento: fechamento, paga: false, contarNoTotal: contarNoTotal, recorrente: false,
        grupoId: null, parcelaAtual: null, parcelaTotal: null, observacao: observacao
      });
    } else if (recorrencia === 'parcelada') {
      var parcelaInicial = Math.max(1, parseInt(fd.get('parcelaInicial'), 10) || 1);
      var parcelaTotal = Math.max(parcelaInicial, parseInt(fd.get('parcelaTotal'), 10) || parcelaInicial);
      var quantidade = parcelaTotal - parcelaInicial + 1;
      var grupoId = Utils.uid('grp');
      var series = Utils.generateSeriesDates(vencimento, quantidade, parcelaInicial, parcelaTotal);
      series.forEach(function (item, idx) {
        state.data.bills.push({
          id: Utils.uid('bill'), tipo: tipo, descricao: descricao, valor: valor, vencimento: item.data,
          fechamento: fechamento, paga: false, contarNoTotal: contarNoTotal, recorrente: false,
          grupoId: grupoId, parcelaAtual: item.parcelaAtual, parcelaTotal: item.parcelaTotal,
          observacao: idx === 0 ? observacao : ''
        });
      });
    } else { // recorrente
      var quantidadeMeses = Math.max(1, parseInt(fd.get('quantidadeMeses'), 10) || 12);
      var grupoId2 = Utils.uid('grp');
      var series2 = Utils.generateSeriesDates(vencimento, quantidadeMeses, null, null);
      series2.forEach(function (item, idx) {
        state.data.bills.push({
          id: Utils.uid('bill'), tipo: tipo, descricao: descricao, valor: valor, vencimento: item.data,
          fechamento: fechamento, paga: false, contarNoTotal: contarNoTotal, recorrente: true,
          grupoId: grupoId2, parcelaAtual: null, parcelaTotal: null,
          observacao: idx === 0 ? observacao : ''
        });
      });
    }
    save();
    form.reset();
    updateBillFieldVisibility(form);
    rerenderAll();
    showToast('Conta adicionada.');
  }

  function renderBillFilters() {
    var tipos = [
      { key: 'todos', label: 'Todos' },
      { key: 'fatura', label: 'Faturas' },
      { key: 'assinatura', label: 'Assinaturas' },
      { key: 'emprestimo', label: 'Empréstimos' },
      { key: 'outro', label: 'Outros' }
    ];
    els.billFilters.innerHTML = tipos.map(function (t) {
      return '<button class="filter-btn ' + (state.billFilter === t.key ? 'active' : '') + '" data-filter="' + t.key + '">' + t.label + '</button>';
    }).join('');
    els.billFilters.querySelectorAll('.filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.billFilter = btn.dataset.filter;
        renderBills(recompute());
      });
    });
  }

  function renderBills(ctx) {
    if (!els.billFilters.dataset.wired) {
      renderBillFilters();
      els.billFilters.dataset.wired = '1';
    }
    var hoje = Utils.todayISO();
    var list = state.data.bills
      .filter(function (b) { return state.billFilter === 'todos' || b.tipo === state.billFilter; })
      .slice()
      .sort(function (a, b) { return a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0; });

    if (list.length === 0) { els.billList.innerHTML = '<p>Nenhuma conta cadastrada.</p>'; return; }

    els.billList.innerHTML = list.map(function (b) {
      var groupCount = b.grupoId ? state.data.bills.filter(function (x) { return x.grupoId === b.grupoId; }).length : 0;
      var dias = Utils.daysBetween(hoje, b.vencimento);
      var dueSoon = !b.paga && dias >= 0 && dias <= 7;
      var sub = 'Vence ' + Utils.formatDateBR(b.vencimento);
      if (b.fechamento) sub += ' · Fecha ' + Utils.formatDateBR(b.fechamento);
      if (b.parcelaTotal) sub += ' · Parcela ' + b.parcelaAtual + '/' + b.parcelaTotal;
      if (b.recorrente) sub += ' · Recorrente';
      if (b.observacao) sub += ' · ' + escapeHtml(b.observacao);
      return '<div class="item-row ' + (b.paga ? 'is-paid' : '') + '" data-id="' + b.id + '">' +
        '<div class="item-main">' +
          '<div class="item-title">' + escapeHtml(b.descricao) + ' <span class="badge tipo-' + b.tipo + '">' + Utils.tipoContaLabel(b.tipo) + '</span>' +
            (dueSoon ? ' <span class="badge due-soon">vence em breve</span>' : '') +
            (b.contarNoTotal === false ? ' <span class="badge not-counted">não conta no total</span>' : '') +
          '</div>' +
          '<div class="item-sub">' + sub + '</div>' +
        '</div>' +
        '<div class="item-value">' + Utils.formatCurrency(b.valor) + '</div>' +
        '<div class="item-actions">' +
          '<label class="checkbox-line"><input type="checkbox" data-field="paga" ' + (b.paga ? 'checked' : '') + '> Paga</label>' +
          '<button class="btn btn-small btn-danger" data-action="delete">🗑</button>' +
          (groupCount > 1 ? '<button class="btn btn-small btn-danger" data-action="delete-group">🗑 série (' + groupCount + ')</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function onBillListClick(e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var row = btn.closest('.item-row');
    var id = row.dataset.id;
    if (btn.dataset.action === 'delete') {
      state.data.bills = state.data.bills.filter(function (b) { return b.id !== id; });
    } else if (btn.dataset.action === 'delete-group') {
      var bill = state.data.bills.find(function (b) { return b.id === id; });
      if (bill && confirm('Excluir todos os itens desta série?')) {
        state.data.bills = state.data.bills.filter(function (b) { return b.grupoId !== bill.grupoId; });
      } else { return; }
    }
    save();
    rerenderAll();
  }

  function onBillListChange(e) {
    if (e.target.dataset.field !== 'paga') return;
    var row = e.target.closest('.item-row');
    var id = row.dataset.id;
    var bill = state.data.bills.find(function (b) { return b.id === id; });
    if (!bill) return;
    bill.paga = e.target.checked;
    save();
    rerenderAll();
  }

  /* ---------------- Metas ---------------- */
  function onSubmitGoal(e) {
    e.preventDefault();
    var form = e.target;
    var fd = new FormData(form);
    var nome = fd.get('nome').trim();
    var valorAlvo = parseFloat(fd.get('valorAlvo'));
    if (!nome || !isFinite(valorAlvo)) return;
    state.data.goals.push({
      id: Utils.uid('goal'),
      nome: nome,
      valorAlvo: valorAlvo,
      entradaValor: parseFloat(fd.get('entradaValor')) || 0,
      dataDesejada: fd.get('dataDesejada') || null,
      mesAlvo: fd.get('mesAlvo') || null,
      prioridade: fd.get('prioridade'),
      status: fd.get('status'),
      observacao: (fd.get('observacao') || '').trim()
    });
    save();
    form.reset();
    rerenderAll();
    showToast('Meta adicionada.');
  }

  function monthOptionsHtml(selected) {
    var start = Utils.monthKeyAdd(Utils.currentMonthKey(), -2);
    var end = Utils.monthKeyAdd(Utils.currentMonthKey(), 24);
    var months = Utils.monthRange(start, end);
    var html = '<option value="">Sem mês definido</option>';
    months.forEach(function (mk) {
      html += '<option value="' + mk + '" ' + (mk === selected ? 'selected' : '') + '>' + Utils.monthLabel(mk) + '</option>';
    });
    return html;
  }

  function renderGoalCard(g, statusInfo, editable) {
    var statusCls = statusInfo && statusInfo.cabe ? 'cabe' : 'nao-cabe';
    var statusTxt = statusInfo
      ? (statusInfo.cabe
          ? '✅ Cabe no orçamento (referência: ' + Utils.monthLabel(statusInfo.referenciaMes) + ')'
          : '⚠️ Não cabe ainda — faltam ' + Utils.formatCurrency(statusInfo.falta) + ' até ' + Utils.monthLabel(statusInfo.referenciaMes))
      : '';
    var custoLiquido = statusInfo ? statusInfo.custoLiquido : (g.valorAlvo - (g.entradaValor || 0));

    var head = '<div class="goal-head"><span class="name">' + escapeHtml(g.nome) + '</span>' +
      '<span class="badge">' + Utils.priorityLabel(g.prioridade) + '</span>' +
      '<span class="badge">' + Utils.statusLabel(g.status) + '</span></div>';

    var metaRow = '<div class="goal-meta-row">' +
      '<span>Alvo: ' + Utils.formatCurrency(g.valorAlvo) + '</span>' +
      (g.entradaValor ? '<span>Entrada/troca: -' + Utils.formatCurrency(g.entradaValor) + '</span>' : '') +
      '<span>Custo líquido: ' + Utils.formatCurrency(custoLiquido) + '</span>' +
      (g.dataDesejada ? '<span>Data desejada: ' + Utils.formatDateBR(g.dataDesejada) + '</span>' : '') +
      '</div>';

    var obs = g.observacao ? '<p class="item-sub">' + escapeHtml(g.observacao) + '</p>' : '';
    var status = g.status !== 'concluida' ? '<div class="goal-status ' + statusCls + '">' + statusTxt + '</div>' : '<div class="goal-status cabe">🎉 Meta concluída</div>';

    if (!editable) {
      return '<div class="goal-card" data-prioridade="' + g.prioridade + '">' + head + metaRow + status + obs + '</div>';
    }

    var actions = '<div class="goal-actions">' +
      '<label>Mês alvo: <select data-field="mesAlvo">' + monthOptionsHtml(g.mesAlvo) + '</select></label>' +
      '<label>Prioridade: <select data-field="prioridade">' +
        ['alta', 'media', 'baixa'].map(function (p) { return '<option value="' + p + '" ' + (p === g.prioridade ? 'selected' : '') + '>' + Utils.priorityLabel(p) + '</option>'; }).join('') +
      '</select></label>' +
      '<label>Status: <select data-field="status">' +
        ['planejada', 'andamento', 'concluida'].map(function (s) { return '<option value="' + s + '" ' + (s === g.status ? 'selected' : '') + '>' + Utils.statusLabel(s) + '</option>'; }).join('') +
      '</select></label>' +
      '<button class="btn btn-small btn-danger" data-action="delete">🗑 Excluir</button>' +
    '</div>';

    return '<div class="goal-card" data-prioridade="' + g.prioridade + '" data-id="' + g.id + '">' + head + metaRow + status + obs + actions + '</div>';
  }

  function renderGoals(ctx) {
    var list = state.data.goals.slice().sort(function (a, b) {
      return Utils.priorityRank(a.prioridade) - Utils.priorityRank(b.prioridade);
    });
    els.goalList.innerHTML = list.map(function (g) {
      return renderGoalCard(g, ctx.goalsStatus[g.id], true);
    }).join('') || '<p>Nenhuma meta cadastrada ainda.</p>';
  }

  function onGoalListClick(e) {
    var btn = e.target.closest('button[data-action="delete"]');
    if (!btn) return;
    var card = btn.closest('.goal-card');
    var id = card.dataset.id;
    var g = state.data.goals.find(function (x) { return x.id === id; });
    if (g && confirm('Excluir a meta "' + g.nome + '"?')) {
      state.data.goals = state.data.goals.filter(function (x) { return x.id !== id; });
      save();
      rerenderAll();
    }
  }

  function onGoalListChange(e) {
    var field = e.target.dataset.field;
    if (!field) return;
    var card = e.target.closest('.goal-card');
    var id = card.dataset.id;
    var g = state.data.goals.find(function (x) { return x.id === id; });
    if (!g) return;
    if (field === 'mesAlvo') g.mesAlvo = e.target.value || null;
    else g[field] = e.target.value;
    save();
    rerenderAll();
  }

  /* ---------------- Timeline ---------------- */
  function renderTimeline(ctx) {
    var unallocated = state.data.goals.filter(function (g) { return !g.mesAlvo && g.status !== 'concluida'; });
    els.timelineUnallocated.innerHTML = unallocated.map(function (g) {
      return renderGoalChip(g, ctx.goalsStatus[g.id]);
    }).join('');
    wireDropzone(els.timelineUnallocated, null);

    els.timelineContainer.innerHTML = ctx.ledger.months.map(function (row) {
      var negCls = row.acumulado < 0 ? 'negative' : '';
      var chips = row.metas.map(function (g) { return renderGoalChip(g, ctx.goalsStatus[g.id]); }).join('');
      return '<div class="timeline-month ' + negCls + '" data-month="' + row.monthKey + '">' +
        '<div class="timeline-month-head"><span class="month-name">' + row.label + '</span></div>' +
        '<div class="timeline-figures">' +
          '<span class="fig-in">Entra: <b>' + Utils.formatCurrency(row.entradas) + '</b></span>' +
          '<span class="fig-out">Sai: <b>' + Utils.formatCurrency(row.saidas) + '</b></span>' +
          '<span>Sobra: <b>' + Utils.formatCurrency(row.sobra) + '</b></span>' +
          '<span>Acumulado: <b>' + Utils.formatCurrency(row.acumulado) + '</b></span>' +
        '</div>' +
        '<div class="timeline-goals">' + chips + '</div>' +
      '</div>';
    }).join('');

    els.timelineContainer.querySelectorAll('.timeline-month').forEach(function (el) {
      wireDropzone(el, el.dataset.month);
    });

    els.timelineContainer.querySelectorAll('select[data-field=mesAlvo]').forEach(wireChipSelect);
    els.timelineUnallocated.querySelectorAll('select[data-field=mesAlvo]').forEach(wireChipSelect);

    els.timelineContainer.querySelectorAll('.goal-chip').forEach(wireChipDrag);
    els.timelineUnallocated.querySelectorAll('.goal-chip').forEach(wireChipDrag);
  }

  function renderGoalChip(g, statusInfo) {
    var cls = statusInfo && statusInfo.cabe ? 'cabe' : 'nao-cabe';
    return '<div class="goal-chip ' + cls + '" draggable="true" data-goal-id="' + g.id + '" title="' + escapeHtml(g.nome) + '">' +
      '🎯 ' + escapeHtml(g.nome) +
      '<select data-field="mesAlvo" data-goal-id="' + g.id + '">' + monthOptionsHtml(g.mesAlvo) + '</select>' +
    '</div>';
  }

  function wireChipSelect(sel) {
    sel.addEventListener('click', function (e) { e.stopPropagation(); });
    sel.addEventListener('change', function () {
      var id = sel.dataset.goalId;
      var g = state.data.goals.find(function (x) { return x.id === id; });
      if (!g) return;
      g.mesAlvo = sel.value || null;
      save();
      rerenderAll();
    });
  }

  function wireChipDrag(chip) {
    chip.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData('text/plain', chip.dataset.goalId);
      e.dataTransfer.effectAllowed = 'move';
    });
  }

  function wireDropzone(el, monthKey) {
    el.addEventListener('dragover', function (e) {
      e.preventDefault();
      el.classList.add('dropzone-active');
    });
    el.addEventListener('dragleave', function () {
      el.classList.remove('dropzone-active');
    });
    el.addEventListener('drop', function (e) {
      e.preventDefault();
      el.classList.remove('dropzone-active');
      var id = e.dataTransfer.getData('text/plain');
      var g = state.data.goals.find(function (x) { return x.id === id; });
      if (!g) return;
      g.mesAlvo = monthKey;
      save();
      rerenderAll();
    });
  }

  /* ---------------- Utils ---------------- */
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
})();
