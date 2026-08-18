/* Persistência local (localStorage) + dados iniciais (seed) + export/import JSON */

var Storage = (function () {
  var KEY = 'financas-organizacao-v1';

  function buildSeedData() {
    var hoje = Utils.todayISO();
    var data = { version: 1, incomes: [], bills: [], goals: [] };

    // ---- Receitas: 5 parcelas de R$6.500,00, Ago a Dez/2026 (dia 5) ----
    var rendaDatas = Utils.generateSeriesDates('2026-08-05', 5, 1, 5);
    rendaDatas.forEach(function (item) {
      data.incomes.push({
        id: Utils.uid('inc'),
        descricao: 'Renda parcelada',
        valor: 6500,
        data: item.data,
        recebido: item.data < hoje,
        grupoId: 'renda-1',
        parcelaAtual: item.parcelaAtual,
        parcelaTotal: item.parcelaTotal
      });
    });

    // ---- Contas fixas: Faturas Nubank ----
    var faturas = [
      { desc: 'Fatura Nubank Set/26', valor: 1215.31, venc: '2026-09-14' },
      { desc: 'Fatura Nubank Out/26', valor: 1047.01, venc: '2026-10-13', obs: 'Já incluindo assinaturas novas (Claude, TotalPass).' },
      { desc: 'Fatura Nubank Nov/26', valor: 1010.50, venc: '2026-11-12' },
      { desc: 'Fatura Nubank Dez/26', valor: 874.27, venc: '2026-12-14' },
      { desc: 'Fatura Nubank Jan/27', valor: 874.27, venc: '2027-01-12' },
      { desc: 'Fatura Nubank Fev/27', valor: 803.23, venc: '2027-02-12' },
      { desc: 'Fatura Nubank Mar/27', valor: 803.23, venc: '2027-03-12' },
      { desc: 'Fatura Nubank Abr/27', valor: 655.10, venc: '2027-04-12' },
      { desc: 'Fatura Nubank Mai/27', valor: 596.76, venc: '2027-05-12' },
      { desc: 'Fatura Nubank Jun/27', valor: 572.74, venc: '2027-06-14' },
      { desc: 'Fatura Nubank Jul/27', valor: 465.84, venc: '2027-07-12' },
      { desc: 'Fatura Nubank Ago/27', valor: 465.84, venc: '2027-08-12' }
    ];
    faturas.forEach(function (f) {
      data.bills.push({
        id: Utils.uid('bill'),
        tipo: 'fatura',
        descricao: f.desc,
        valor: f.valor,
        vencimento: f.venc,
        fechamento: null,
        paga: f.venc < hoje,
        contarNoTotal: true,
        recorrente: false,
        grupoId: 'nubank-fatura',
        parcelaAtual: null,
        parcelaTotal: null,
        observacao: f.obs || ''
      });
    });

    // ---- Assinaturas recorrentes (a partir de Out/26) — já incluídas na fatura acima ----
    var assinaturas = [
      { desc: 'Claude Sub', valor: 118.49, grupo: 'assinatura-claude' },
      { desc: 'TotalPass', valor: 109.90, grupo: 'assinatura-totalpass' }
    ];
    assinaturas.forEach(function (a) {
      var datas = Utils.generateSeriesDates('2026-10-12', 11, null, null); // Out/26 a Ago/27
      datas.forEach(function (item, idx) {
        data.bills.push({
          id: Utils.uid('bill'),
          tipo: 'assinatura',
          descricao: a.desc,
          valor: a.valor,
          vencimento: item.data,
          fechamento: null,
          paga: item.data < hoje,
          contarNoTotal: false, // já está embutido no valor da fatura do Nubank
          recorrente: true,
          grupoId: a.grupo,
          parcelaAtual: null,
          parcelaTotal: null,
          observacao: idx === 0 ? 'Valor já incluso na fatura do Nubank — não contado separadamente no total mensal.' : ''
        });
      });
    });

    // ---- Empréstimo "Dinheiro do negócio" ----
    data.bills.push({
      id: Utils.uid('bill'),
      tipo: 'emprestimo',
      descricao: 'Dinheiro do negócio',
      valor: 89.25,
      vencimento: '2026-09-05',
      fechamento: null,
      paga: '2026-09-05' < hoje,
      contarNoTotal: true,
      recorrente: false,
      grupoId: 'emprestimo-negocio',
      parcelaAtual: 11,
      parcelaTotal: 12,
      observacao: ''
    });
    data.bills.push({
      id: Utils.uid('bill'),
      tipo: 'emprestimo',
      descricao: 'Dinheiro do negócio',
      valor: 89.25,
      vencimento: '2026-10-05',
      fechamento: null,
      paga: false,
      contarNoTotal: true,
      recorrente: false,
      grupoId: 'emprestimo-negocio',
      parcelaAtual: 12,
      parcelaTotal: 12,
      observacao: ''
    });

    // ---- Metas ----
    data.goals.push({
      id: Utils.uid('goal'),
      nome: 'Viagem Cancún',
      valorAlvo: 8000,
      entradaValor: 0,
      dataDesejada: '2027-02-01',
      mesAlvo: '2026-09',
      prioridade: 'alta',
      status: 'planejada',
      observacao: 'Viagem prevista para Fevereiro/2027. Reservar passagens em Setembro/2026.'
    });
    data.goals.push({
      id: Utils.uid('goal'),
      nome: 'iPad A16',
      valorAlvo: 3000,
      entradaValor: 0,
      dataDesejada: null,
      mesAlvo: null,
      prioridade: 'alta',
      status: 'planejada',
      observacao: 'Necessário para faculdade/trabalho — comprar assim que possível.'
    });
    data.goals.push({
      id: Utils.uid('goal'),
      nome: 'Trocar iPhone 14 por iPhone 17',
      valorAlvo: 7999,
      entradaValor: 2500,
      dataDesejada: null,
      mesAlvo: null,
      prioridade: 'baixa',
      status: 'planejada',
      observacao: 'Sem pressa — comprar quando o preço cair. Custo líquido considerando troca do iPhone 14: R$ 5.499,00.'
    });

    return data;
  }

  function load() {
    var raw = localStorage.getItem(KEY);
    if (!raw) {
      var seed = buildSeedData();
      save(seed);
      return seed;
    }
    try {
      var parsed = JSON.parse(raw);
      if (!parsed.incomes) parsed.incomes = [];
      if (!parsed.bills) parsed.bills = [];
      if (!parsed.goals) parsed.goals = [];
      return parsed;
    } catch (e) {
      console.error('Erro ao ler dados salvos, restaurando seed.', e);
      var seed2 = buildSeedData();
      save(seed2);
      return seed2;
    }
  }

  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function resetToSeed() {
    var seed = buildSeedData();
    save(seed);
    return seed;
  }

  function exportJSON(data) {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    a.href = url;
    a.download = 'financas-backup-' + d.toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function importJSON(file, callback) {
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var parsed = JSON.parse(e.target.result);
        if (!parsed.incomes || !parsed.bills || !parsed.goals) {
          throw new Error('Arquivo não parece ser um backup válido.');
        }
        save(parsed);
        callback(null, parsed);
      } catch (err) {
        callback(err, null);
      }
    };
    reader.onerror = function () {
      callback(new Error('Falha ao ler o arquivo.'), null);
    };
    reader.readAsText(file);
  }

  return {
    load: load,
    save: save,
    resetToSeed: resetToSeed,
    exportJSON: exportJSON,
    importJSON: importJSON
  };
})();
