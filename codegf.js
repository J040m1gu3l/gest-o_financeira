const STORAGE_KEY = "notas_financeiras_v1";

let state = {
  salario: 0,
  rendaExtra: 0,
  investimento: 0,
  taxaAnual: 10,
  anosProjecao: 5,
  essenciais: [],
  naoEssenciais: [],
};

let chartDistribuicao = null;
let chartProjecao = null;

//utilitários

const formatarBRL = (valor) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const salvarEstado = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
};

const carregarEstado = () => {
  const salvo = localStorage.getItem(STORAGE_KEY);
  if (salvo) {
    state = { ...state, ...JSON.parse(salvo) };
  }
  document.getElementById("salario").value = state.salario || "";
  document.getElementById("rendaExtra").value = state.rendaExtra || "";
  document.getElementById("investimento").value = state.investimento || "";
  document.getElementById("taxaAnual").value = state.taxaAnual;
  document.getElementById("anosProjecao").value = state.anosProjecao;
};

//cálculo de juros compostos c/ aporte mensal

function calcularMontanteComposto(aporteMensal, taxaAnualPercent, meses) {
  const taxaMensal = Math.pow(1 + taxaAnualPercent / 100, 1 / 12) - 1;
  const totalAportado = aporteMensal * meses;

  if (taxaMensal === 0) {
    return { totalAportado, rendimento: 0, acumulado: totalAportado };
  }

  const acumulado = aporteMensal * ((Math.pow(1 + taxaMensal, meses) - 1) / taxaMensal);
  return {
    totalAportado,
    rendimento: acumulado - totalAportado,
    acumulado,
  };
}

// renderização das listas de gastos

function renderizarLista(tipo, ulId) {
  const ul = document.getElementById(ulId);
  ul.innerHTML = "";

  state[tipo].forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "expense-item";
    li.innerHTML = `
      <span>${item.nome}</span>
      <div>
        <strong>${formatarBRL(item.valor)}</strong>
        <button title="Remover" onclick="removerGasto('${tipo}', ${index})">✕</button>
      </div>
    `;
    ul.appendChild(li);
  });
}

function adicionarGasto(tipo, nomeId, valorId) {
  const nomeInput = document.getElementById(nomeId);
  const valorInput = document.getElementById(valorId);
  const nome = nomeInput.value.trim();
  const valor = parseFloat(valorInput.value);

  if (!nome || isNaN(valor) || valor <= 0) return;

  state[tipo].push({ nome, valor });
  nomeInput.value = "";
  valorInput.value = "";
  atualizarTudo();
}

window.removerGasto = (tipo, index) => {
  state[tipo].splice(index, 1);
  atualizarTudo();
};

//atualização geral (cálculos, DOM e gráficos)

function atualizarTudo() {
  const totalEssencial = state.essenciais.reduce((acc, g) => acc + g.valor, 0);
  const totalNaoEssencial = state.naoEssenciais.reduce((acc, g) => acc + g.valor, 0);
  const totalGastos = totalEssencial + totalNaoEssencial;
  const rendaTotal = state.salario + state.rendaExtra;
  const sobra = rendaTotal - totalGastos - state.investimento;

  renderizarLista("essenciais", "listaEssenciais");
  renderizarLista("naoEssenciais", "listaNaoEssenciais");

  document.getElementById("totalEssencial").textContent = formatarBRL(totalEssencial);
  document.getElementById("totalNaoEssencial").textContent = formatarBRL(totalNaoEssencial);
  document.getElementById("resumoRenda").textContent = formatarBRL(rendaTotal);
  document.getElementById("resumoGastos").textContent = formatarBRL(totalGastos);
  document.getElementById("resumoInvestido").textContent = formatarBRL(state.investimento);

  const sobraEl = document.getElementById("resumoSobra");
  sobraEl.textContent = formatarBRL(sobra);
  sobraEl.className = sobra >= 0 ? "positive" : "negative";

  atualizarGraficoDistribuicao(totalEssencial, totalNaoEssencial, state.investimento, Math.max(sobra, 0));
  atualizarProjecoes();
  salvarEstado();
}

function atualizarGraficoDistribuicao(essencial, naoEssencial, investimento, sobra) {
  const ctx = document.getElementById("graficoDistribuicao").getContext("2d");
  const data = [essencial, naoEssencial, investimento, sobra];

  if (chartDistribuicao) chartDistribuicao.destroy();

  chartDistribuicao = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Essenciais", "Não essenciais", "Investimento", "Sobra livre"],
      datasets: [
        {
          data,
          backgroundColor: ["#3b82f6", "#f97316", "#8b5cf6", "#22c55e"],
          borderWidth: 2,
          borderColor: "#fffdf8",
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom" },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label}: ${formatarBRL(ctx.raw)}`,
          },
        },
      },
    },
  });
}

function atualizarProjecoes() {
  const nAnos = Math.max(1, parseInt(state.anosProjecao) || 5);
  const marcosBase = [
    { label: "6 meses", meses: 6 },
    { label: "1 ano", meses: 12 },
    { label: "2 anos", meses: 24 },
    { label: "5 anos", meses: 60 },
  ];

  //garante que o prazo N escolhido pelo usuário apareça na tabela

  if (!marcosBase.some((m) => m.meses === nAnos * 12)) {
    marcosBase.push({ label: `${nAnos} anos`, meses: nAnos * 12 });
    marcosBase.sort((a, b) => a.meses - b.meses);
  }

  const tbody = document.getElementById("tabelaProjecao");
  tbody.innerHTML = "";

  marcosBase.forEach((marco) => {
    const res = calcularMontanteComposto(state.investimento, state.taxaAnual, marco.meses);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${marco.label}</strong></td>
      <td>${formatarBRL(res.totalAportado)}</td>
      <td class="positive">${formatarBRL(res.rendimento)}</td>
      <td><strong>${formatarBRL(res.acumulado)}</strong></td>
    `;
    tbody.appendChild(tr);
  });

  //info p/ grafico em N ano(s)

  const labels = [];
  const serieAportado = [];
  const serieAcumulado = [];

  for (let ano = 1; ano <= nAnos; ano++) {
    const res = calcularMontanteComposto(state.investimento, state.taxaAnual, ano * 12);
    labels.push(`Ano ${ano}`);
    serieAportado.push(Number(res.totalAportado.toFixed(2)));
    serieAcumulado.push(Number(res.acumulado.toFixed(2)));
  }

  const ctx = document.getElementById("graficoProjecao").getContext("2d");
  if (chartProjecao) chartProjecao.destroy();

  chartProjecao = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Total acumulado",
          data: serieAcumulado,
          borderColor: "#8b5cf6",
          backgroundColor: "rgba(139, 92, 246, 0.15)",
          fill: true,
          tension: 0.25,
        },
        {
          label: "Total aportado",
          data: serieAportado,
          borderColor: "#3b82f6",
          borderDash: [5, 5],
          fill: false,
          tension: 0.25,
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom" },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatarBRL(ctx.raw)}`,
          },
        },
      },
    },
  });
}

//inputs principais

["salario", "rendaExtra", "investimento", "taxaAnual", "anosProjecao"].forEach((id) => {
  document.getElementById(id).addEventListener("input", (e) => {
    state[id] = parseFloat(e.target.value) || 0;
    atualizarTudo();
  });
});

document.getElementById("btnAddEssencial").addEventListener("click", () => {
  adicionarGasto("essenciais", "essencialNome", "essencialValor");
});

document.getElementById("btnAddNaoEssencial").addEventListener("click", () => {
  adicionarGasto("naoEssenciais", "naoEssencialNome", "naoEssencialValor");
});

document.getElementById("btnExemplo").addEventListener("click", () => {
  state = {
    salario: 3800,
    rendaExtra: 600,
    investimento: 800,
    taxaAnual: 10.5,
    anosProjecao: 5,
    essenciais: [
      { nome: "Aluguel", valor: 1200 },
      { nome: "Mercado", valor: 700 },
      { nome: "Energia e Internet", valor: 260 },
    ],
    naoEssenciais: [
      { nome: "Delivery / Lazer", valor: 420 },
      { nome: "Assinaturas", valor: 90 },
    ],
  };
  salvarEstado();
  carregarEstado();
  atualizarTudo();
});

document.getElementById("btnLimpar").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  state = {
    salario: 0,
    rendaExtra: 0,
    investimento: 0,
    taxaAnual: 10,
    anosProjecao: 5,
    essenciais: [],
    naoEssenciais: [],
  };
  carregarEstado();
  atualizarTudo();
});

carregarEstado();
atualizarTudo();
