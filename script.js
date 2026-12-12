// Mock Data inicial
const INITIAL_DATA_RAW = [];

const DEFAULT_CATEGORIES = [
    "Moradia", "Cartão de Crédito", "Transporte", "Serviços", "Lazer", "Outros", "Alimentação", "Saúde"
];

const MONTHLY_GOAL = 6000.00;

// Estado
let expenses = [];
let categories = [];
let currentDate = new Date();
let dashboardScope = 'monthly'; // 'monthly' or 'annual'
let monthlySettings = {};
let monthLocks = {};
let githubToken = '';
let githubRepo = '';
let suppressAutoSync = false;
let autoSyncInProgress = false;
let autoSyncQueued = false;
let autoUploadTimer = null;
let syncActivityCount = 0;
let syncHadError = false;
let syncIndicatorTimer = null;

// Elementos DOM
const expenseListEl = document.getElementById('expense-list');
const currentBalanceEl = document.getElementById('current-balance');
const totalExpensesEl = document.getElementById('total-expenses');
const modal = document.getElementById('modal');
const form = document.getElementById('expense-form');
const addBtn = document.getElementById('add-btn');
const closeBtn = document.getElementById('close-modal');
const deleteBtn = document.getElementById('delete-btn');
const prevMonthBtn = document.getElementById('prev-month');
const nextMonthBtn = document.getElementById('next-month');
const currentMonthDisplay = document.getElementById('current-month-display');
const currentUserDisplayEl = document.getElementById('current-user-display');
const userNameDisplayEl = document.getElementById('user-name-display');
const emptyStateEl = document.getElementById('empty-state');
const copyPrevMonthBtn = document.getElementById('copy-prev-month-btn');
const lockMonthBtn = document.getElementById('lock-month-btn');

// View Control
const navItems = document.querySelectorAll('.nav-item[data-tab]');
const views = document.querySelectorAll('.content');
const categoryChartEl = document.getElementById('category-chart');
const dashboardTitleEl = document.getElementById('dashboard-chart-title');
const dashboardTotalValueEl = document.getElementById('dashboard-total-value');
const dashboardDeficitValueEl = document.getElementById('dashboard-deficit-value');
const dashboardAveragesEl = document.getElementById('dashboard-averages');
const dashboardAverageIncomeValueEl = document.getElementById('dashboard-average-income-value');
const dashboardAverageExpenseValueEl = document.getElementById('dashboard-average-expense-value');
const dashboardAverageWageValueEl = document.getElementById('dashboard-average-wage-value');
const deficitTrendEl = document.getElementById('deficit-trend');
const scopeBtns = document.querySelectorAll('.scope-btn[data-scope]');

// Settings Elements
const settingsCategoryListEl = document.getElementById('settings-category-list');
const addCategoryBtn = document.getElementById('add-category-btn');
const resetBtn = document.getElementById('reset-data-btn');
const monthlyGoalInput = document.getElementById('monthly-goal-input');
const incomeEntryListEl = document.getElementById('income-entry-list');
const incomeEmptyEl = document.getElementById('income-empty');
const incomeTotalValueEl = document.getElementById('income-total-value');
const incomeSalaryValueEl = document.getElementById('income-salary-value');
const incomeExtraValueEl = document.getElementById('income-extra-value');
const incomeNameInput = document.getElementById('income-name-input');
const incomeTypeInput = document.getElementById('income-type-input');
const incomeExpectedInput = document.getElementById('income-expected-input');
const incomeReceivedInput = document.getElementById('income-received-input');
const incomePendingValueEl = document.getElementById('income-pending-value');
const incomeNoteInput = document.getElementById('income-note-input');
const incomeFormTitleEl = document.getElementById('income-form-title');
const saveIncomeEntryBtn = document.getElementById('save-income-entry-btn');
const cancelIncomeEditBtn = document.getElementById('cancel-income-edit-btn');
const saveMonthSettingsBtn = document.getElementById('save-month-settings-btn');
let editingIncomeEntryId = null;
const cumulativeDeficitEl = document.getElementById('cumulative-deficit');

// Formatação
const formatCurrency = (value) => {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    }).format(value);
};

// Data Helpers
const getMonthKey = (date) => `${date.getFullYear()}-${date.getMonth()}`;
const getMonthName = (date) => {
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};

function formatDisplayName(name) {
    return (name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
}

function deriveProfileName(profile = {}) {
    const explicitName = profile.name || profile.userName || profile.username || '';
    if (explicitName.trim()) {
        return formatDisplayName(explicitName);
    }

    const filename = profile.filename || '';
    if (filename) {
        const derivedFromFile = filename
            .replace(/\.json$/i, '')
            .replace(/^dados[_-]?/i, '')
            .replace(/[_-]+/g, ' ')
            .trim();

        if (derivedFromFile) {
            return formatDisplayName(derivedFromFile);
        }
    }

    if (Object.keys(profile).length === 0) {
        const storedName = localStorage.getItem('currentProfileName') || '';
        if (storedName.trim()) {
            return formatDisplayName(storedName);
        }

        const storedFilename = localStorage.getItem('githubFileName') || '';
        if (storedFilename) {
            return deriveProfileName({ filename: storedFilename });
        }
    }

    return (profile.isAdmin || localStorage.getItem('profileIsAdmin') === 'true') ? 'Administrador' : 'Usuário';
}

function updateCurrentUserUI() {
    if (!userNameDisplayEl) return;

    const hasProfileContext = !!(localStorage.getItem('githubToken') || localStorage.getItem('githubRepo') || localStorage.getItem('githubFileName') || localStorage.getItem('currentProfileName'));
    
    let displayName = 'Não identificado';
    if (hasProfileContext) {
        const profileName = localStorage.getItem('currentProfileName');
        if (profileName) {
            displayName = formatDisplayName(profileName);
        } else {
            // Fallback: tenta derivar do filename
            const filename = localStorage.getItem('githubFileName');
            if (filename) {
                displayName = deriveProfileName({ filename });
            } else {
                displayName = 'Usuário';
            }
        }
    }
    
    userNameDisplayEl.textContent = displayName;
}

function parseMoneyValue(value) {
    let text = String(value ?? '0').trim().replace(/[^\d,.-]/g, '');
    if (text.includes(',')) {
        text = text.replace(/\./g, '').replace(',', '.');
    }
    const number = parseFloat(text);
    return Number.isFinite(number) ? number : 0;
}

function legacyIncomeEntries(settings) {
    const entries = [];
    const add = (id, name, type, amount, note = '') => {
        const value = Number(amount) || 0;
        if (value !== 0) entries.push({ id, name, type, amount: value, expectedAmount: value, receivedAmount: value, note });
    };
    add('legacy-salary', 'Salário', 'Salário', settings.salary);
    add('legacy-other-income', 'Outras receitas', 'Outra receita', settings.otherIncome);
    add('legacy-card-reimburse', 'Devolução de cartão', 'Devolução', settings.cardReimburse, 'Cartão');
    add('legacy-loan-return', 'Devolução de empréstimos', 'Devolução', settings.loanReturn, 'Empréstimos');
    return entries;
}

function getIncomeEntries(settings) {
    if (!settings) return [];
    if (Array.isArray(settings.incomeEntries)) {
        return settings.incomeEntries.map(entry => {
            const expectedAmount = Number(entry.expectedAmount ?? entry.amount) || 0;
            const receivedAmount = Number(entry.receivedAmount ?? entry.amount) || 0;
            return {
                id: entry.id,
                name: entry.name || 'Receita',
                type: entry.type || 'Outra receita',
                amount: receivedAmount,
                expectedAmount,
                receivedAmount,
                note: entry.note || '',
                carriedToMonthKey: entry.carriedToMonthKey || '',
                carriedEntryId: entry.carriedEntryId || ''
            };
        });
    }
    return legacyIncomeEntries(settings);
}

function syncLegacyIncomeFields(settings) {
    const entries = getIncomeEntries(settings);
    settings.incomeEntries = entries;
    settings.salary = entries.filter(e => e.type === 'Salário').reduce((sum, e) => sum + e.receivedAmount, 0);
    settings.loanReturn = entries.filter(e => e.type === 'Devolução').reduce((sum, e) => sum + e.receivedAmount, 0);
    settings.cardReimburse = 0;
    settings.otherIncome = entries
        .filter(e => e.type !== 'Salário' && e.type !== 'Devolução')
        .reduce((sum, e) => sum + e.receivedAmount, 0);
    return settings;
}

function ensureMonthSettings(key) {
    if (!monthlySettings[key]) {
        monthlySettings[key] = { goal: MONTHLY_GOAL, salary: 0, otherIncome: 0, cardReimburse: 0, loanReturn: 0, incomeEntries: [] };
    }
    if (!Array.isArray(monthlySettings[key].incomeEntries)) {
        syncLegacyIncomeFields(monthlySettings[key]);
    }
    return monthlySettings[key];
}

function computeIncomeForMonthKey(key) {
    const s = monthlySettings[key] || {};
    return getIncomeEntries(s).reduce((sum, entry) => sum + entry.receivedAmount, 0);
}

function computeMonthlyExpensesTotal(key) {
    return expenses.filter(e => e.monthKey === key).reduce((acc, curr) => acc + curr.amount, 0);
}

function computeCumulativeDeficit() {
    const year = currentDate.getFullYear();
    let sum = 0;
    for (let m = 0; m <= currentDate.getMonth(); m++) {
        const key = `${year}-${m}`;
        sum += computeMonthlyExpensesTotal(key) - computeIncomeForMonthKey(key);
    }
    return -sum;
}

function computeYearlyDeficit(year) {
    let expensesTotal = 0, incomeTotal = 0;
    for (let m = 0; m < 12; m++) {
        const key = `${year}-${m}`;
        expensesTotal += computeMonthlyExpensesTotal(key);
        incomeTotal += computeIncomeForMonthKey(key);
    }
    return Math.max(0, expensesTotal - incomeTotal);
}

function renderDeficitTrend(year) {
    if (!deficitTrendEl) return;
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const values = [];
    for (let m = 0; m < 12; m++) {
        const key = `${year}-${m}`;
        const netResult = computeIncomeForMonthKey(key) - computeMonthlyExpensesTotal(key);
        values.push(netResult);
    }
    const max = Math.max(...values.map(v => Math.abs(v)), 0.01);
    deficitTrendEl.innerHTML = '';
    values.forEach((v, i) => {
        const magnitude = Math.abs(v);
        const state = v > 0 ? 'positive' : v < 0 ? 'negative' : 'neutral';
        const item = document.createElement('div');
        item.className = 'trend-item';
        const percent = document.createElement('span');
        percent.className = `trend-percent ${state}`;
        percent.textContent = magnitude === 0
            ? '0%'
            : `${Math.round((magnitude / max) * 100)}%`;
        const bar = document.createElement('div');
        bar.className = 'trend-bar';
        const fill = document.createElement('div');
        fill.className = `trend-bar-fill ${state}`;
        fill.style.height = `${Math.round((magnitude / max) * 100)}%`;
        fill.title = v > 0
            ? `Saldo positivo: ${formatCurrency(v)}`
            : v < 0
                ? `Prejuízo: ${formatCurrency(Math.abs(v))}`
                : 'Mês equilibrado';
        bar.appendChild(fill);
        item.appendChild(percent);
        const label = document.createElement('span');
        label.className = 'trend-label';
        label.textContent = months[i];
        item.appendChild(bar);
        item.appendChild(label);
        deficitTrendEl.appendChild(item);
    });
}

// Inicialização
function init() {
    loadData();
    updateMonthDisplay();
    render();
    setupEventListeners();

    // Se o perfil já foi aberto neste aparelho, o token/repo ficam salvos.
    // Assim, ao reabrir o app, ele busca a versão mais nova sem pedir a senha.
    autoSyncFromGithub();
    window.addEventListener('online', () => autoSyncFromGithub());
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') autoSyncFromGithub();
    });
}

// Migração e Carregamento
function loadData() {
    suppressAutoSync = true;
    const savedExpenses = localStorage.getItem('expenses');
    const savedCategories = localStorage.getItem('categories');
    const savedSettings = localStorage.getItem('monthlySettings');
    const savedLocks = localStorage.getItem('monthLocks');

    // Carregar Categorias
    if (savedCategories) {
        categories = JSON.parse(savedCategories);
    } else {
        categories = [...DEFAULT_CATEGORIES];
        saveCategories();
    }

    if (savedSettings) {
        monthlySettings = JSON.parse(savedSettings);
    } else {
        monthlySettings = {};
        saveMonthlySettings();
    }

    if (savedLocks) {
        try {
            monthLocks = JSON.parse(savedLocks) || {};
        } catch {
            monthLocks = {};
        }
    } else {
        monthLocks = {};
        localStorage.setItem('monthLocks', JSON.stringify(monthLocks));
    }

    // Carregar Config GitHub
    githubToken = localStorage.getItem('githubToken') || '';
    githubRepo = localStorage.getItem('githubRepo') || '';

    // Limpeza de estado antigo (opcional, mas bom para garantir)
    localStorage.removeItem('accordionState');

    // Tentar carregar do .env se não estiver no localStorage
    if (!githubToken || !githubRepo) {
        fetch('.env')
            .then(response => {
                if (response.ok) return response.text();
                return null;
            })
            .then(text => {
                if (text) {
                    const lines = text.split('\n');
                    lines.forEach(line => {
                        const [key, value] = line.split('=');
                        if (key && value) {
                            const cleanValue = value.trim();
                            if (key.trim() === 'GITHUB_TOKEN' && !githubToken) {
                                githubToken = cleanValue;
                                // Salvar no localStorage para persistência futura
                                localStorage.setItem('githubToken', cleanValue);
                            }
                            if (key.trim() === 'GITHUB_REPO' && !githubRepo) {
                                githubRepo = cleanValue;
                                localStorage.setItem('githubRepo', cleanValue);
                            }
                        }
                    });
                    // Atualizar UI se carregar
                    if (document.getElementById('github-token')) document.getElementById('github-token').value = githubToken;
                    if (document.getElementById('github-repo')) document.getElementById('github-repo').value = githubRepo;
                }
            })
            .catch(console.error);
    }

    if (document.getElementById('github-token')) document.getElementById('github-token').value = githubToken;
    if (document.getElementById('github-repo')) document.getElementById('github-repo').value = githubRepo;
    updateCurrentUserUI();

    // Carregar Despesas
    if (savedExpenses) {
        let rawData = JSON.parse(savedExpenses);

        // Migração simples
        if (rawData.length > 0 && !rawData[0].monthKey) {
            expenses = rawData.map(e => ({
                ...e,
                monthKey: '2026-0',
                category: e.category || 'Outros'
            }));
            saveData();
        } else {
            expenses = rawData;
        }
    } else {
        // Dados iniciais para Jan 2026
        expenses = INITIAL_DATA_RAW.map(e => ({
            ...e,
            monthKey: '2026-0'
        }));
        saveData();
    }
    suppressAutoSync = false;
}

function saveData() {
    localStorage.setItem('expenses', JSON.stringify(expenses));
    render();
    markLocalDataChanged();
}

function saveCategories() {
    localStorage.setItem('categories', JSON.stringify(categories));
    renderSettings(); // Atualizar lista nas configs
    markLocalDataChanged();
}

function saveMonthlySettings() {
    localStorage.setItem('monthlySettings', JSON.stringify(monthlySettings));
    markLocalDataChanged();
}

function getSettingsForCurrentMonth() {
    const key = getMonthKey(currentDate);
    const defaults = { goal: MONTHLY_GOAL, salary: 0, otherIncome: 0, cardReimburse: 0, loanReturn: 0, incomeEntries: [] };
    return monthlySettings[key] ? { ...defaults, ...monthlySettings[key] } : defaults;
}

// Renderização Principal
function render() {
    const currentKey = getMonthKey(currentDate);
    const currentExpenses = expenses.filter(e => e.monthKey === currentKey);

    renderExpenses(currentExpenses);
    renderSummary(currentExpenses);
    renderDashboard(currentExpenses);
    updateMarketRates();
    renderSettings();

    // Botão copiar mês anterior
    const prevDate = new Date(currentDate);
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevKey = getMonthKey(prevDate);
    const hasPrevData = expenses.some(e => e.monthKey === prevKey);

    if (currentExpenses.length === 0 && hasPrevData) {
        copyPrevMonthBtn.classList.remove('hidden');
        emptyStateEl.classList.add('hidden');
    } else {
        copyPrevMonthBtn.classList.add('hidden');
        if (currentExpenses.length === 0) emptyStateEl.classList.remove('hidden');
    }
}

function renderExpenses(list) {
    expenseListEl.innerHTML = '';

    if (list.length === 0) return;

    emptyStateEl.classList.add('hidden');
    list.sort((a, b) => a.day - b.day);

    list.forEach(expense => {
        const li = document.createElement('li');
        li.className = `expense-item ${expense.paid ? 'paid' : 'unpaid'}`;
        li.onclick = () => openModal(expense);

        li.innerHTML = `
            <div class="item-left">
                <span class="item-desc">${expense.description}</span>
                <div class="item-meta">
                    <span class="item-category">${expense.category || 'Outros'}</span>
                    <span>Dia ${expense.day}</span>
                </div>
            </div>
            <div class="item-right">
                <div class="item-amount">${formatCurrency(expense.amount)}</div>
                <div class="item-status ${expense.paid ? 'status-paid' : 'status-pending'}">
                    ${expense.paid ? 'Pago' : 'Pendente'}
                </div>
            </div>
        `;
        expenseListEl.appendChild(li);
    });
}

function renderSummary(list) {
    const total = list.reduce((acc, curr) => acc + curr.amount, 0);
    const pendingTotal = list.filter(e => !e.paid).reduce((acc, curr) => acc + curr.amount, 0);
    const paidTotal = list.filter(e => e.paid).reduce((acc, curr) => acc + curr.amount, 0);
    const s = getSettingsForCurrentMonth();
    const incomeTotal = computeIncomeForMonthKey(getMonthKey(currentDate));
    const balance = incomeTotal - total;

    totalExpensesEl.textContent = formatCurrency(total);
    totalExpensesEl.className = `card-value ${total > (s.goal || 0) ? 'value-negative' : 'value-positive'}`;
    const totalPendingEl = document.getElementById('total-pending');
    if (totalPendingEl) {
        totalPendingEl.textContent = formatCurrency(pendingTotal);
        totalPendingEl.className = `card-value ${pendingTotal > 0 ? 'value-negative' : 'value-positive'}`;
    }

    const totalPaidEl = document.getElementById('total-paid');
    if (totalPaidEl) {
        totalPaidEl.textContent = formatCurrency(paidTotal);
    }

    currentBalanceEl.textContent = formatCurrency(balance);
    const monthlyGoalEl = document.getElementById('monthly-goal');
    if (monthlyGoalEl) monthlyGoalEl.textContent = formatCurrency(s.goal);

    if (balance >= 0) {
        currentBalanceEl.className = 'card-value value-positive';
    } else {
        currentBalanceEl.className = 'card-value value-negative';
    }
    if (cumulativeDeficitEl) {
        const cumulative = computeCumulativeDeficit();
        const cumulativeLabelEl = document.getElementById('cumulative-label');
        if (cumulativeLabelEl) cumulativeLabelEl.textContent = cumulative >= 0 ? 'Superávit Acumulado' : 'Prejuízo Acumulado';
        cumulativeDeficitEl.textContent = formatCurrency(cumulative);
        cumulativeDeficitEl.className = `card-value ${cumulative >= 0 ? 'value-positive' : 'value-negative'}`;
    }
}

function normalizeCategoryName(category) {
    const name = String(category || 'Outros').trim().replace(/\s+/g, ' ');
    if (name !== name.toUpperCase()) return name;
    return name.toLowerCase().replace(/(^|\s)(\S)/g, (match, space, letter) => space + letter.toUpperCase())
        .replace(/\b(De|Da|Do|Das|Dos)\b/g, word => word.toLowerCase());
}

function downloadDashboardPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert('Não foi possível carregar o gerador de PDF. Confira a internet e tente de novo.');
        return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const annual = dashboardScope === 'annual';
    const year = currentDate.getFullYear();
    const monthKey = getMonthKey(currentDate);
    const monthName = getMonthName(currentDate);
    const period = annual ? `Ano de ${year}` : `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} de ${year}`;
    const list = annual
        ? expenses.filter(e => parseInt(e.monthKey.split('-')[0]) === year)
        : expenses.filter(e => e.monthKey === monthKey);
    const incomeKeys = annual ? Array.from({ length: 12 }, (_, m) => `${year}-${m}`) : [monthKey];
    const incomeEntries = incomeKeys.flatMap(key => getIncomeEntries(monthlySettings[key] || {}).map(entry => ({ ...entry, monthKey: key })));
    const incomeTotal = incomeEntries.reduce((sum, e) => sum + e.receivedAmount, 0);
    const incomePending = incomeEntries.reduce((sum, e) => sum + Math.max(0, e.expectedAmount - e.receivedAmount), 0);
    const expenseTotal = list.reduce((sum, e) => sum + e.amount, 0);
    const paidTotal = list.filter(e => e.paid).reduce((sum, e) => sum + e.amount, 0);
    const balance = incomeTotal - expenseTotal;
    const categories = {};
    list.forEach(e => {
        const cat = normalizeCategoryName(e.category);
        categories[cat] = (categories[cat] || 0) + e.amount;
    });
    const sortedCategories = Object.entries(categories).sort(([, a], [, b]) => b - a);
    const colors = [[79,70,229],[59,130,246],[236,72,153],[139,92,246],[16,185,129],[239,68,68],[100,116,139],[245,158,11]];
    let y = 0;
    const ensureSpace = height => {
        if (y + height > 282) { doc.addPage(); y = 16; }
    };
    const section = title => {
        ensureSpace(14);
        doc.setFillColor(79, 70, 229);
        doc.roundedRect(14, y, 182, 9, 2, 2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text(title, 18, y + 6.2);
        y += 14;
        doc.setTextColor(30, 41, 59);
    };
    const row = (left, right, bold = false) => {
        ensureSpace(7);
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(String(left).slice(0, 72), 16, y);
        doc.text(String(right), 194, y, { align: 'right' });
        y += 6;
    };

    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, 210, 38, 'F');
    doc.setFillColor(59, 130, 246);
    doc.rect(140, 0, 70, 38, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('Controle Financeiro', 14, 16);
    doc.setFontSize(13);
    doc.text(`Relatório ${annual ? 'anual' : 'mensal'} — ${period}`, 14, 25);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')}`, 14, 32);
    y = 48;

    section('Resumo');
    row('Receitas recebidas', formatCurrency(incomeTotal), true);
    if (incomePending > 0) row('Falta receber', formatCurrency(incomePending));
    row('Total de despesas', formatCurrency(expenseTotal), true);
    row('Despesas pagas', formatCurrency(paidTotal));
    row('Despesas pendentes', formatCurrency(expenseTotal - paidTotal));
    ensureSpace(10);
    doc.setFillColor(balance >= 0 ? 16 : 239, balance >= 0 ? 185 : 68, balance >= 0 ? 129 : 68);
    doc.roundedRect(14, y - 4, 182, 10, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(balance >= 0 ? 'Superávit do período' : 'Déficit do período', 18, y + 2.5);
    doc.text(formatCurrency(balance), 192, y + 2.5, { align: 'right' });
    y += 12;

    if (annual) {
        const salaryTotal = incomeEntries.filter(e => e.type === 'Salário').reduce((sum, e) => sum + e.receivedAmount, 0);
        section('Médias por Ano');
        const averageRow = (label, value, color) => {
            ensureSpace(7);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(30, 41, 59);
            doc.text(label, 16, y);
            doc.setFont('helvetica', 'bold'); doc.setTextColor(color[0], color[1], color[2]);
            doc.text(formatCurrency(value), 194, y, { align: 'right' });
            y += 6;
        };
        averageRow('Média de Receitas', incomeTotal / 12, [16, 185, 129]);
        averageRow('Média de Despesas', expenseTotal / 12, [239, 68, 68]);
        averageRow('Média de Salários', salaryTotal / 12, salaryTotal >= expenseTotal ? [16, 185, 129] : [239, 68, 68]);
    }

    section('Gastos por categoria');
    sortedCategories.forEach(([name, value], index) => {
        ensureSpace(11);
        const percent = expenseTotal > 0 ? (value / expenseTotal) * 100 : 0;
        row(name, `${formatCurrency(value)}  (${percent.toFixed(1).replace('.', ',')}%)`);
        doc.setFillColor(226, 232, 240);
        doc.roundedRect(16, y - 4, 178, 3, 1.5, 1.5, 'F');
        const color = colors[index % colors.length];
        doc.setFillColor(color[0], color[1], color[2]);
        if (percent > 0) doc.roundedRect(16, y - 4, Math.max(3, 178 * percent / 100), 3, 1.5, 1.5, 'F');
        y += 4;
    });

    section('Receitas detalhadas');
    if (!incomeEntries.length) row('Nenhuma receita lançada', '');
    incomeEntries.forEach(entry => {
        const pending = Math.max(0, entry.expectedAmount - entry.receivedAmount);
        const monthLabel = annual ? ` (${getMonthName(new Date(year, parseInt(entry.monthKey.split('-')[1]), 1))})` : '';
        row(`${entry.name}${monthLabel} — ${entry.type}${entry.note ? ' • ' + entry.note : ''}`, formatCurrency(entry.receivedAmount));
        if (pending > 0) row(`   Esperado ${formatCurrency(entry.expectedAmount)} • Falta ${formatCurrency(pending)}`, '');
    });

    section('Despesas detalhadas');
    const sortedExpenses = [...list].sort((a, b) => String(a.monthKey).localeCompare(String(b.monthKey)) || (a.day || 0) - (b.day || 0));
    if (!sortedExpenses.length) row('Nenhuma despesa lançada', '');
    sortedExpenses.forEach(e => {
        const monthLabel = annual ? `${getMonthName(new Date(year, parseInt(e.monthKey.split('-')[1]), 1))} • ` : '';
        row(`${monthLabel}Dia ${e.day || '-'} — ${e.description} (${normalizeCategoryName(e.category)}) ${e.paid ? '• Pago' : '• Pendente'}`, formatCurrency(e.amount));
    });

    section(`Tendência de ${year} mês a mês`);
    const monthNames = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    for (let m = 0; m < 12; m++) {
        const key = `${year}-${m}`;
        const net = computeIncomeForMonthKey(key) - computeMonthlyExpensesTotal(key);
        ensureSpace(7);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(monthNames[m], 16, y);
        doc.setTextColor(net >= 0 ? 5 : 220, net >= 0 ? 150 : 38, net >= 0 ? 105 : 38);
        doc.setFont('helvetica', 'bold');
        doc.text(formatCurrency(net), 194, y, { align: 'right' });
        y += 6;
    }

    const filePeriod = annual ? String(year) : `${year}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
    doc.save(`HomeFinance-${annual ? 'anual' : 'mensal'}-${filePeriod}.pdf`);
}

function renderDashboard(monthlyList) {
    let listToRender = monthlyList;

    if (dashboardScope === 'annual') {
        const year = currentDate.getFullYear();
        listToRender = expenses.filter(e => {
            const [eYear] = e.monthKey.split('-');
            return parseInt(eYear) === year;
        });
        dashboardTitleEl.textContent = `Gastos em ${year} (Total)`;
    } else {
        const monthName = getMonthName(currentDate);
        const formattedMonthName = monthName.charAt(0).toUpperCase() + monthName.slice(1);
        dashboardTitleEl.textContent = `Gastos de ${formattedMonthName}`;
    }

    const categoriesSum = {};
    let total = 0;

    listToRender.forEach(e => {
        const cat = normalizeCategoryName(e.category);
        categoriesSum[cat] = (categoriesSum[cat] || 0) + e.amount;
        total += e.amount;
    });

    dashboardTotalValueEl.textContent = formatCurrency(total);
    if (dashboardAveragesEl) {
        const isAnnual = dashboardScope === 'annual';
        dashboardAveragesEl.classList.toggle('hidden', !isAnnual);
        let incomeTotal = 0, salaryTotal = 0;
        if (isAnnual) {
            const year = currentDate.getFullYear();
            for (let m = 0; m < 12; m++) {
                const entries = getIncomeEntries(monthlySettings[`${year}-${m}`] || {});
                incomeTotal += entries.reduce((sum, e) => sum + e.receivedAmount, 0);
                salaryTotal += entries.filter(e => e.type === 'Salário').reduce((sum, e) => sum + e.receivedAmount, 0);
            }
        }
        if (dashboardAverageIncomeValueEl) dashboardAverageIncomeValueEl.textContent = formatCurrency(incomeTotal / 12);
        if (dashboardAverageExpenseValueEl) dashboardAverageExpenseValueEl.textContent = formatCurrency(total / 12);
        if (dashboardAverageWageValueEl) {
            dashboardAverageWageValueEl.textContent = formatCurrency(salaryTotal / 12);
            dashboardAverageWageValueEl.className = salaryTotal >= total ? 'average-positive' : 'average-negative';
        }
    }

    if (dashboardDeficitValueEl) {
        let balance = 0;
        if (dashboardScope === 'annual') {
            const year = currentDate.getFullYear();
            let incomeTotal = 0;
            for (let m = 0; m < 12; m++) incomeTotal += computeIncomeForMonthKey(`${year}-${m}`);
            balance = incomeTotal - total;
        } else {
            balance = computeIncomeForMonthKey(getMonthKey(currentDate)) - total;
        }
        const labelEl = document.getElementById('dashboard-deficit-label');
        if (labelEl) labelEl.textContent = balance >= 0 ? 'Superávit:' : 'Déficit:';
        dashboardDeficitValueEl.textContent = formatCurrency(balance);
        dashboardDeficitValueEl.className = `card-value ${balance >= 0 ? 'value-positive' : 'value-negative'}`;
    }

    renderDeficitTrend(currentDate.getFullYear());
    updateMarketRates();

    const sortedCats = Object.entries(categoriesSum)
        .sort(([, a], [, b]) => b - a);

    categoryChartEl.innerHTML = '';

    if (sortedCats.length === 0) {
        categoryChartEl.innerHTML = '<p class="empty-state">Sem dados para exibir.</p>';
        return;
    }

    sortedCats.forEach(([name, value], idx) => {
        const percentage = total > 0 ? (value / total) * 100 : 0;
        const gradClass = (idx % 3 === 1) ? 'secondary' : (idx % 3 === 2) ? 'tertiary' : 'primary';

        const div = document.createElement('div');
        div.className = 'category-row';
        div.innerHTML = `
            <div class="cat-header">
                <span class="cat-name">${name}</span>
                <span class="cat-value">${formatCurrency(value)}</span>
            </div>
            <div class="cat-bar-row">
                <div class="cat-bar-bg">
                    <div class="cat-bar-fill ${gradClass}" style="width: ${percentage}%"></div>
                </div>
                <span class="cat-bar-percent">${String(percentage.toFixed(1)).replace('.', ',')}%</span>
            </div>
        `;
        categoryChartEl.appendChild(div);
    });
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
}

function renderIncomeEntries() {
    if (!incomeEntryListEl) return;
    const key = getMonthKey(currentDate);
    const settings = ensureMonthSettings(key);
    const entries = getIncomeEntries(settings);
    const total = entries.reduce((sum, entry) => sum + entry.receivedAmount, 0);
    const pendingTotal = entries.reduce((sum, entry) => sum + Math.max(0, entry.expectedAmount - entry.receivedAmount), 0);
    const salaryTotal = entries.filter(e => e.type === 'Salário').reduce((sum, e) => sum + e.receivedAmount, 0);

    if (incomeTotalValueEl) incomeTotalValueEl.textContent = formatCurrency(total);
    if (incomeSalaryValueEl) incomeSalaryValueEl.textContent = formatCurrency(salaryTotal);
    if (incomeExtraValueEl) incomeExtraValueEl.textContent = formatCurrency(total - salaryTotal);
    if (incomeEmptyEl) incomeEmptyEl.classList.toggle('hidden', entries.length > 0);
    if (incomePendingValueEl) {
        incomePendingValueEl.textContent = pendingTotal > 0 ? `Falta receber: ${formatCurrency(pendingTotal)}` : '';
        incomePendingValueEl.classList.toggle('hidden', pendingTotal <= 0);
    }

    incomeEntryListEl.innerHTML = '';
    entries.forEach(entry => {
        const li = document.createElement('li');
        li.className = 'settings-item';
        const pending = Math.max(0, entry.expectedAmount - entry.receivedAmount);
        const meta = [entry.type, entry.note].filter(Boolean).join(' • ');
        const pendingMeta = pending > 0 ? `<span class="income-entry-meta">Esperado ${formatCurrency(entry.expectedAmount)}</span><span class="income-entry-meta">Falta ${formatCurrency(pending)}</span>` : '';
        const carryButton = pending > 0
            ? (entry.carriedToMonthKey
                ? '<span class="income-entry-meta">Diferença já lançada no mês seguinte</span>'
                : `<button class="income-carry-btn" data-id="${escapeHtml(entry.id)}">Lançar diferença no mês seguinte →</button>`)
            : '';
        li.innerHTML = `
            <div class="income-entry-main">
                <span class="income-entry-name">${escapeHtml(entry.name)}</span>
                <span class="income-entry-meta">${escapeHtml(meta)}</span>
                ${pendingMeta}
                ${carryButton}
            </div>
            <div class="income-entry-side">
                <span class="income-entry-amount">${formatCurrency(entry.receivedAmount)}</span>
                <div class="settings-actions">
                    <button class="icon-btn edit-income-btn" data-id="${escapeHtml(entry.id)}" title="Editar receita"><i class="fas fa-edit"></i></button>
                    <button class="icon-btn del-income-btn" data-id="${escapeHtml(entry.id)}" title="Excluir receita"><i class="fas fa-trash"></i></button>
                </div>
            </div>
        `;
        incomeEntryListEl.appendChild(li);
    });

    incomeEntryListEl.querySelectorAll('.edit-income-btn').forEach(btn => {
        btn.onclick = () => editIncomeEntry(btn.dataset.id);
    });
    incomeEntryListEl.querySelectorAll('.del-income-btn').forEach(btn => {
        btn.onclick = () => deleteIncomeEntry(btn.dataset.id);
    });
    incomeEntryListEl.querySelectorAll('.income-carry-btn').forEach(btn => {
        btn.onclick = () => carryIncomeDifference(btn.dataset.id);
    });
}

function resetIncomeForm() {
    editingIncomeEntryId = null;
    if (incomeNameInput) incomeNameInput.value = '';
    if (incomeTypeInput) incomeTypeInput.value = 'Salário';
    if (incomeExpectedInput) incomeExpectedInput.value = '';
    if (incomeReceivedInput) incomeReceivedInput.value = '';
    if (incomeNoteInput) incomeNoteInput.value = '';
    if (incomeFormTitleEl) incomeFormTitleEl.textContent = 'Adicionar receita';
    if (saveIncomeEntryBtn) saveIncomeEntryBtn.textContent = 'Adicionar receita';
    if (cancelIncomeEditBtn) cancelIncomeEditBtn.classList.add('hidden');
}

function editIncomeEntry(id) {
    const settings = ensureMonthSettings(getMonthKey(currentDate));
    const entry = getIncomeEntries(settings).find(item => String(item.id) === String(id));
    if (!entry) return;
    editingIncomeEntryId = entry.id;
    incomeNameInput.value = entry.name;
    incomeTypeInput.value = entry.type;
    incomeExpectedInput.value = Number(entry.expectedAmount || 0).toFixed(2).replace('.', ',');
    incomeReceivedInput.value = Number(entry.receivedAmount || 0).toFixed(2).replace('.', ',');
    incomeNoteInput.value = entry.note || '';
    incomeFormTitleEl.textContent = 'Editar receita';
    saveIncomeEntryBtn.textContent = 'Salvar receita';
    cancelIncomeEditBtn.classList.remove('hidden');
    incomeNameInput.focus();
}

function deleteIncomeEntry(id) {
    const settings = ensureMonthSettings(getMonthKey(currentDate));
    const entry = getIncomeEntries(settings).find(item => String(item.id) === String(id));
    if (!entry || !confirm(`Excluir a receita "${entry.name}" de ${formatCurrency(entry.receivedAmount)}?`)) return;
    settings.incomeEntries = getIncomeEntries(settings).filter(item => String(item.id) !== String(id));
    syncLegacyIncomeFields(settings);
    if (String(editingIncomeEntryId) === String(id)) resetIncomeForm();
    saveMonthlySettings();
    render();
}

function saveIncomeEntry() {
    const name = incomeNameInput.value.trim();
    const expectedAmount = parseMoneyValue(incomeExpectedInput.value);
    const receivedAmount = incomeReceivedInput.value.trim() ? parseMoneyValue(incomeReceivedInput.value) : expectedAmount;
    if (!name) {
        alert('Informe o nome ou a origem da receita.');
        incomeNameInput.focus();
        return;
    }
    if (expectedAmount <= 0) {
        alert('Informe o valor esperado.');
        incomeExpectedInput.focus();
        return;
    }
    if (receivedAmount < 0 || receivedAmount > expectedAmount) {
        alert('O valor recebido deve estar entre zero e o valor esperado.');
        incomeReceivedInput.focus();
        return;
    }

    const settings = ensureMonthSettings(getMonthKey(currentDate));
    const entries = getIncomeEntries(settings);
    const previous = entries.find(item => String(item.id) === String(editingIncomeEntryId));
    const entry = {
        id: editingIncomeEntryId || Date.now(),
        name,
        type: incomeTypeInput.value,
        amount: receivedAmount,
        expectedAmount,
        receivedAmount,
        note: incomeNoteInput.value.trim(),
        carriedToMonthKey: previous ? previous.carriedToMonthKey : '',
        carriedEntryId: previous ? previous.carriedEntryId : ''
    };
    const index = entries.findIndex(item => String(item.id) === String(entry.id));
    if (index >= 0) entries[index] = entry;
    else entries.push(entry);

    settings.incomeEntries = entries;
    syncLegacyIncomeFields(settings);
    resetIncomeForm();
    saveMonthlySettings();
    render();
}

function carryIncomeDifference(id) {
    const settings = ensureMonthSettings(getMonthKey(currentDate));
    const entries = getIncomeEntries(settings);
    const entry = entries.find(item => String(item.id) === String(id));
    if (!entry) return;
    const pending = Math.max(0, entry.expectedAmount - entry.receivedAmount);
    if (pending <= 0 || entry.carriedToMonthKey) return;

    const nextDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
    const nextKey = getMonthKey(nextDate);
    const nextSettings = ensureMonthSettings(nextKey);
    const nextEntries = getIncomeEntries(nextSettings);
    const carriedEntry = {
        id: Date.now(),
        name: entry.name,
        type: entry.type,
        amount: 0,
        expectedAmount: pending,
        receivedAmount: 0,
        note: [entry.note, `Diferença de ${getMonthName(currentDate)}`].filter(Boolean).join(' • '),
        carriedToMonthKey: '',
        carriedEntryId: ''
    };
    nextEntries.push(carriedEntry);
    nextSettings.incomeEntries = nextEntries;
    syncLegacyIncomeFields(nextSettings);

    entry.carriedToMonthKey = nextKey;
    entry.carriedEntryId = carriedEntry.id;
    settings.incomeEntries = entries;
    syncLegacyIncomeFields(settings);
    saveMonthlySettings();
    render();
    alert(`Diferença de ${formatCurrency(pending)} lançada em ${getMonthName(nextDate)}.`);
}

function renderSettings() {
    settingsCategoryListEl.innerHTML = '';

    categories.forEach((cat, index) => {
        const li = document.createElement('li');
        li.className = 'settings-item';
        li.innerHTML = `
            <span>${cat}</span>
            <div class="settings-actions">
                <button class="icon-btn edit-cat-btn" data-index="${index}"><i class="fas fa-edit"></i></button>
                <button class="icon-btn del-cat-btn" data-index="${index}"><i class="fas fa-trash"></i></button>
            </div>
        `;
        settingsCategoryListEl.appendChild(li);
    });

    // Attach events dynamically
    document.querySelectorAll('.edit-cat-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            editCategory(btn.dataset.index);
        };
    });
    document.querySelectorAll('.del-cat-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            deleteCategory(btn.dataset.index);
        };
    });

    const s = getSettingsForCurrentMonth();
    if (monthlyGoalInput && document.activeElement !== monthlyGoalInput) {
        monthlyGoalInput.value = Number(s.goal || 0).toFixed(2).replace('.', ',');
    }
    renderIncomeEntries();
}

// Category Management
function addCategory() {
    const name = prompt("Nome da nova categoria:");
    if (name && name.trim()) {
        if (categories.includes(name.trim())) {
            alert("Categoria já existe!");
            return;
        }
        categories.push(name.trim());
        saveCategories();
    }
}

function editCategory(index) {
    const oldName = categories[index];
    const newName = prompt("Editar nome da categoria:", oldName);

    if (newName && newName.trim() && newName !== oldName) {
        if (categories.includes(newName.trim())) {
            alert("Categoria já existe!");
            return;
        }
        categories[index] = newName.trim();

        // Atualizar despesas que usavam o nome antigo
        // Opcional: Perguntar se quer atualizar. Aqui faremos automático.
        expenses = expenses.map(e => {
            if (e.category === oldName) {
                return { ...e, category: newName.trim() };
            }
            return e;
        });

        saveCategories(); // Salva categorias e renderiza lista
        saveData(); // Salva despesas atualizadas
    }
}

function deleteCategory(index) {
    const catName = categories[index];
    if (confirm(`Excluir a categoria "${catName}"?`)) {
        categories.splice(index, 1);
        saveCategories();
    }
}

// Navegação de Meses
function changeMonth(delta) {
    currentDate.setMonth(currentDate.getMonth() + delta);
    updateMonthDisplay();
    render();
    refreshLockUI();
}

function updateMonthDisplay() {
    const name = getMonthName(currentDate);
    currentMonthDisplay.textContent = name.charAt(0).toUpperCase() + name.slice(1);
    const today = new Date();
    const isCurrent = currentDate.getFullYear() === today.getFullYear() && currentDate.getMonth() === today.getMonth();
    currentMonthDisplay.classList.toggle('current-month', isCurrent);
    refreshLockUI();
}

// Copiar Mês Anterior
function copyPreviousMonth() {
    if (isCurrentMonthLocked()) return;
    if (!confirm('Deseja copiar todas as despesas do mês anterior?')) return;

    const prevDate = new Date(currentDate);
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevKey = getMonthKey(prevDate);
    const currentKey = getMonthKey(currentDate);

    const prevExpenses = expenses.filter(e => e.monthKey === prevKey);

    const newExpenses = prevExpenses.map(e => ({
        ...e,
        id: Date.now() + Math.random(),
        monthKey: currentKey,
        paid: false
    }));

    expenses = [...expenses, ...newExpenses];
    saveData();
}

// Modal e Form
function updateCategorySelect(selectedCategory = null) {
    const select = document.getElementById('category');
    select.innerHTML = '';

    // Se a categoria da despesa não estiver na lista (foi excluída?), adiciona temporariamente
    let listToRender = [...categories];
    if (selectedCategory && !listToRender.includes(selectedCategory)) {
        listToRender.push(selectedCategory);
    }

    listToRender.sort().forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        if (cat === selectedCategory) option.selected = true;
        select.appendChild(option);
    });
}

function openModal(expense = null) {
    if (isCurrentMonthLocked()) return;
    modal.classList.remove('hidden');

    if (expense) {
        document.getElementById('modal-title').textContent = 'Editar Despesa';
        document.getElementById('expense-id').value = expense.id;
        document.getElementById('description').value = expense.description;
        document.getElementById('amount').value = expense.amount.toFixed(2).replace('.', ',');
        document.getElementById('due-day').value = expense.day;
        document.getElementById('is-paid').checked = expense.paid;

        // Definir mês de referência
        if (expense.monthKey) {
            const [y, m] = expense.monthKey.split('-');
            const formattedMonth = `${y}-${String(parseInt(m) + 1).padStart(2, '0')}`;
            document.getElementById('expense-month').value = formattedMonth;
        }

        updateCategorySelect(expense.category);

        deleteBtn.classList.remove('hidden');
    } else {
        document.getElementById('modal-title').textContent = 'Nova Despesa';
        form.reset();
        document.getElementById('expense-id').value = '';
        document.getElementById('amount').value = '';

        // Definir mês padrão (mês da visualização atual)
        const y = currentDate.getFullYear();
        const m = currentDate.getMonth() + 1;
        document.getElementById('expense-month').value = `${y}-${String(m).padStart(2, '0')}`;

        updateCategorySelect(categories[0] || 'Outros');

        deleteBtn.classList.add('hidden');
    }

    // Focar no campo descrição automaticamente
    setTimeout(() => document.getElementById('description').focus(), 50);
}

function closeModal() {
    modal.classList.add('hidden');
    render();
}

// Event Listeners
function setupEventListeners() {
    prevMonthBtn.addEventListener('click', () => changeMonth(-1));
    nextMonthBtn.addEventListener('click', () => changeMonth(1));

    copyPrevMonthBtn.addEventListener('click', copyPreviousMonth);

    addBtn.addEventListener('click', () => {
        if (isCurrentMonthLocked()) return;
        openModal();
    });
    closeBtn.addEventListener('click', closeModal);

    // Listener do Botão Excluir (Simplificado e Robusto)
    deleteBtn.onclick = () => { // Sem necessidade de 'e'
        // (preventDefault removido pois type="button" fora do form já é seguro)

        if (isCurrentMonthLocked()) return;

        const id = document.getElementById('expense-id').value;
        if (!id) return;

        showCustomModal('Excluir despesa', 'Tem certeza que deseja excluir esta despesa?', () => {
            const index = expenses.findIndex(e => e.id == id);
            if (index !== -1) {
                expenses.splice(index, 1);
                saveData();
                render();
                closeModal();
            }
        }, true);
    };

    currentMonthDisplay.setAttribute('title', 'Voltar para o mês atual');
    currentMonthDisplay.setAttribute('tabindex', '0');
    currentMonthDisplay.addEventListener('click', () => {
        currentDate = new Date();
        updateMonthDisplay();
        render();
    });
    currentMonthDisplay.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            currentDate = new Date();
            updateMonthDisplay();
            render();
        }
    });

    if (lockMonthBtn) {
        lockMonthBtn.addEventListener('click', () => {
            const key = getMonthKey(currentDate);
            const nowLocked = !isCurrentMonthLocked();
            monthLocks[key] = nowLocked;
            localStorage.setItem('monthLocks', JSON.stringify(monthLocks));
            refreshLockUI();
            markLocalDataChanged();
        });
    }

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    // Settings
    addCategoryBtn.addEventListener('click', addCategory);
    resetBtn.addEventListener('click', () => {
        if (confirm('ATENÇÃO: Isso apagará TODOS os seus dados locais. Continuar?')) {
            localStorage.clear();
            location.reload();
        }
    });

    if (saveMonthSettingsBtn) {
        saveMonthSettingsBtn.addEventListener('click', () => {
            const settings = ensureMonthSettings(getMonthKey(currentDate));
            settings.goal = parseMoneyValue(monthlyGoalInput.value);
            syncLegacyIncomeFields(settings);
            saveMonthlySettings();
            render();
            alert('Meta do mês salva!');
        });
    }

    if (saveIncomeEntryBtn) saveIncomeEntryBtn.addEventListener('click', saveIncomeEntry);
    if (cancelIncomeEditBtn) cancelIncomeEditBtn.addEventListener('click', resetIncomeForm);

    [monthlyGoalInput, incomeExpectedInput, incomeReceivedInput].forEach(el => {
        if (!el) return;
        el.addEventListener('blur', () => {
            if (!el.value.trim()) return;
            el.value = parseMoneyValue(el.value).toFixed(2).replace('.', ',');
        });
    });

    // Dashboard Scope
    scopeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            scopeBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            dashboardScope = btn.dataset.scope;
            render();
        });
    });
    const downloadPdfBtn = document.getElementById('download-pdf-btn');
    if (downloadPdfBtn) downloadPdfBtn.addEventListener('click', downloadDashboardPdf);

    const accordionToggles = document.querySelectorAll('.accordion-toggle');
    accordionToggles.forEach(btn => {
        // Remover listeners antigos para evitar duplicação em caso de re-init (raro, mas seguro)
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);

        newBtn.addEventListener('click', () => {
            const targetId = newBtn.dataset.target;
            const content = document.getElementById(targetId);
            if (!content) return;
            const nowHidden = content.classList.toggle('hidden');
            const icon = newBtn.querySelector('i');
            if (icon) {
                icon.classList.toggle('fa-chevron-down', nowHidden);
                icon.classList.toggle('fa-chevron-up', !nowHidden);
            }
        });
    });

    // Abas de Navegação
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');

            const tabId = item.getAttribute('data-tab');
            views.forEach(v => v.classList.remove('active-view'));
            const view = document.getElementById(`view-${tabId}`);
            if (view) view.classList.add('active-view');

            // Botão Adicionar permanece visível em todas as abas
            addBtn.style.display = 'flex';
        });
    });

    // GitHub Sync Listeners
    const btnSaveGithubConfig = document.getElementById('github-save-config-btn');
    const btnUploadGithub = document.getElementById('github-sync-upload-btn');
    const btnDownloadGithub = document.getElementById('github-sync-download-btn');

    if (btnSaveGithubConfig) btnSaveGithubConfig.onclick = saveGithubConfig; // Usar onclick para limpar anteriores

    if (btnUploadGithub) {
        btnUploadGithub.onclick = () => {
            // Atualizar globais antes de chamar a função
            const t = document.getElementById('github-token').value.trim();
            const r = document.getElementById('github-repo').value.trim();
            if (t) githubToken = t;
            if (r) githubRepo = r;
            uploadToGithub();
        };
    }

    if (btnDownloadGithub) {
        btnDownloadGithub.onclick = () => {
            // Atualizar globais antes de chamar a função
            const t = document.getElementById('github-token').value.trim();
            const r = document.getElementById('github-repo').value.trim();
            if (t) githubToken = t;
            if (r) githubRepo = r;
            downloadFromGithub();
        };
    }

    // Profile Management Listeners
    const btnProfileLogin = document.getElementById('profile-login-btn');
    const inputProfilePwd = document.getElementById('profile-password-input');
    
    if (btnProfileLogin) {
        btnProfileLogin.addEventListener('click', handleProfileLogin);
    }
    if (inputProfilePwd) {
        inputProfilePwd.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleProfileLogin();
        });
    }

    const btnGenerateProfile = document.getElementById('generate-profile-code-btn');
    const inputNewProfilePwd = document.getElementById('new-profile-password');

    if (btnGenerateProfile) {
        btnGenerateProfile.addEventListener('click', handleGenerateProfileCode);
    }
    if (inputNewProfilePwd) {
        inputNewProfilePwd.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleGenerateProfileCode();
        });
    }

    const btnCopyProfileCode = document.getElementById('copy-profile-code-btn');
    if (btnCopyProfileCode) {
        btnCopyProfileCode.addEventListener('click', () => {
            const codeArea = document.getElementById('generated-profile-code');
            if (codeArea && codeArea.value) {
                codeArea.select();
                document.execCommand('copy');
                
                const originalText = btnCopyProfileCode.innerHTML;
                btnCopyProfileCode.innerHTML = '<i class="fas fa-check"></i> Copiado!';
                setTimeout(() => btnCopyProfileCode.innerHTML = originalText, 2000);
            }
        });
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (isCurrentMonthLocked()) return;

        const id = document.getElementById('expense-id').value;
        const description = document.getElementById('description').value;
        const amount = parseFloat(document.getElementById('amount').value.replace(',', '.'));
        const day = parseInt(document.getElementById('due-day').value);
        const category = document.getElementById('category').value;
        const paid = document.getElementById('is-paid').checked;
        
        // Obter Mês Selecionado
        const monthInput = document.getElementById('expense-month').value; // YYYY-MM
        let selectedKey = getMonthKey(currentDate); // Fallback
        if (monthInput) {
            const [y, m] = monthInput.split('-');
            selectedKey = `${y}-${parseInt(m) - 1}`;
        }

        if (id) {
            const index = expenses.findIndex(e => e.id == id);
            if (index !== -1) {
                expenses[index] = { ...expenses[index], description, amount, day, category, paid, monthKey: selectedKey };
            }
        } else {
            const newExpense = {
                id: Date.now(),
                monthKey: selectedKey,
                description,
                amount,
                day,
                category,
                paid
            };
            expenses.push(newExpense);
        }

        saveData();
        closeModal();
    });
}

function isCurrentMonthLocked() {
    const key = getMonthKey(currentDate);
    return !!monthLocks[key];
}

function refreshLockUI() {
    const locked = isCurrentMonthLocked();
    if (lockMonthBtn) {
        lockMonthBtn.classList.toggle('locked', locked);
        const icon = lockMonthBtn.querySelector('i');
        if (icon) {
            icon.classList.toggle('fa-lock-open', !locked);
            icon.classList.toggle('fa-lock', locked);
        }
        lockMonthBtn.setAttribute('title', locked ? 'Desbloquear edição deste mês' : 'Bloquear edição deste mês');
    }
    if (addBtn) addBtn.classList.toggle('disabled', locked);
    if (saveMonthSettingsBtn) saveMonthSettingsBtn.disabled = locked;
    if (saveIncomeEntryBtn) saveIncomeEntryBtn.disabled = locked;
    if (copyPrevMonthBtn) {
        if (locked) copyPrevMonthBtn.classList.add('hidden');
    }
}

// --- Helper para Modal Genérico ---
function showCustomModal(title, message, onConfirm = null, showCancel = false) {
    const modal = document.getElementById('message-modal');
    const titleEl = document.getElementById('msg-modal-title');
    const textEl = document.getElementById('msg-modal-text');
    const confirmBtn = document.getElementById('msg-modal-confirm');
    const cancelBtn = document.getElementById('msg-modal-cancel');
    const closeBtn = document.getElementById('msg-modal-close');

    if (!modal) {
        alert(`${title}\n\n${message}`);
        if (onConfirm) onConfirm();
        return;
    }

    titleEl.textContent = title;
    textEl.innerHTML = message.replace(/\n/g, '<br>');

    // Configura botões
    cancelBtn.classList.toggle('hidden', !showCancel);
    
    // Limpa listeners antigos
    const newConfirm = confirmBtn.cloneNode(true);
    const newCancel = cancelBtn.cloneNode(true);
    confirmBtn.parentNode.replaceChild(newConfirm, confirmBtn);
    cancelBtn.parentNode.replaceChild(newCancel, cancelBtn);

    // Configura Close Button se existir
    if (closeBtn) {
        const newClose = closeBtn.cloneNode(true);
        closeBtn.parentNode.replaceChild(newClose, closeBtn);
        newClose.addEventListener('click', () => modal.classList.add('hidden'));
    }

    // Adiciona novos listeners
    newConfirm.addEventListener('click', () => {
        modal.classList.add('hidden');
        if (onConfirm) onConfirm();
    });

    newCancel.addEventListener('click', () => {
        modal.classList.add('hidden');
    });

    modal.classList.remove('hidden');
}

// --- GitHub Integration ---
function saveGithubConfig() {
    const token = document.getElementById('github-token').value.trim();
    const repo = document.getElementById('github-repo').value.trim();

    if (!token || !repo) {
        showCustomModal('Erro', 'Preencha Token e Repositório!');
        return;
    }

    githubToken = token;
    githubRepo = repo;
    localStorage.setItem('githubToken', token);
    localStorage.setItem('githubRepo', repo);
    localStorage.removeItem('githubLastSyncSha');
    localStorage.removeItem('githubLastSyncBackupDate');
    updateCurrentUserUI();
    showCustomModal('Sucesso', 'Configuração salva com sucesso!');
    autoSyncFromGithub();
}

function hasGithubSyncConfig() {
    return !!(githubToken && githubRepo);
}

function getGithubDataPath() {
    const filename = localStorage.getItem('githubFileName') || 'dados_financeiros.json';
    return `https://api.github.com/repos/${githubRepo}/contents/${filename}`;
}

function githubHeaders() {
    return {
        'Authorization': `token ${githubToken}`,
        'Accept': 'application/vnd.github.v3+json'
    };
}

function localDataSnapshot() {
    return {
        expenses,
        categories,
        monthlySettings,
        monthLocks
    };
}

function normalizedDataSnapshot(data) {
    return JSON.stringify({
        expenses: data.expenses || [],
        categories: data.categories || [],
        monthlySettings: data.monthlySettings || {},
        monthLocks: data.monthLocks || {}
    });
}

function setSyncIndicator(state, label) {
    const indicator = document.getElementById('sync-indicator');
    const labelEl = document.getElementById('sync-indicator-label');
    if (!indicator || !labelEl) return;
    clearTimeout(syncIndicatorTimer);
    indicator.className = `sync-indicator visible ${state}`;
    indicator.setAttribute('aria-hidden', 'false');
    labelEl.textContent = label;
    if (state !== 'syncing') {
        syncIndicatorTimer = setTimeout(() => {
            indicator.classList.remove('visible');
            indicator.setAttribute('aria-hidden', 'true');
        }, state === 'error' ? 5000 : 2500);
    }
}

function beginSyncActivity() {
    syncActivityCount++;
    setSyncIndicator('syncing', 'Sincronizando...');
}

function endSyncActivity() {
    syncActivityCount = Math.max(0, syncActivityCount - 1);
    if (syncActivityCount > 0) return;
    if (syncHadError) {
        setSyncIndicator('error', 'Não sincronizou');
    } else {
        setSyncIndicator('success', 'Sincronizado ✓');
    }
    syncHadError = false;
}

function markLocalDataChanged() {
    if (suppressAutoSync || !hasGithubSyncConfig()) return;
    setSyncIndicator('syncing', 'Sincronizando...');
    localStorage.setItem('githubLocalDirty', 'true');
    localStorage.setItem('githubLocalUpdatedAt', new Date().toISOString());
    scheduleAutoUpload();
}

function scheduleAutoUpload() {
    if (!hasGithubSyncConfig()) return;
    clearTimeout(autoUploadTimer);
    autoUploadTimer = setTimeout(() => {
        uploadToGithub({ automatic: true });
    }, 1500);
}

function decodeGithubContent(content) {
    const binaryString = atob(String(content || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
}

async function fetchRemoteGithubData() {
    const response = await fetch(getGithubDataPath(), { headers: githubHeaders() });
    if (response.status === 404) return null;
    if (!response.ok) {
        throw new Error('Erro de acesso ao GitHub (' + response.status + '). Verifique Token/Repo.');
    }
    const data = await response.json();
    const parsed = JSON.parse(decodeGithubContent(data.content));
    if (!parsed.expenses || !parsed.categories) {
        throw new Error('Formato de arquivo inválido.');
    }
    return { sha: data.sha, parsed };
}

function rememberSyncedRemote(sha, backupDate) {
    if (sha) localStorage.setItem('githubLastSyncSha', sha);
    if (backupDate) localStorage.setItem('githubLastSyncBackupDate', backupDate);
    localStorage.removeItem('githubLocalDirty');
}

function applyRemoteGithubData(parsed, sha) {
    suppressAutoSync = true;
    try {
        expenses = parsed.expenses || [];
        categories = parsed.categories || [...DEFAULT_CATEGORIES];
        monthlySettings = parsed.monthlySettings || {};
        monthLocks = parsed.monthLocks || {};

        localStorage.setItem('expenses', JSON.stringify(expenses));
        localStorage.setItem('categories', JSON.stringify(categories));
        localStorage.setItem('monthlySettings', JSON.stringify(monthlySettings));
        localStorage.setItem('monthLocks', JSON.stringify(monthLocks));
        rememberSyncedRemote(sha, parsed.backupDate);
        updateCurrentUserUI();
        render();
        renderSettings();
        refreshLockUI();
    } finally {
        suppressAutoSync = false;
    }
}

async function autoSyncFromGithub() {
    if (!hasGithubSyncConfig()) return;
    if (autoSyncInProgress) {
        autoSyncQueued = true;
        return;
    }

    autoSyncInProgress = true;
    beginSyncActivity();
    try {
        const remote = await fetchRemoteGithubData();
        const localDirty = localStorage.getItem('githubLocalDirty') === 'true';
        const lastSyncSha = localStorage.getItem('githubLastSyncSha') || '';

        if (!remote) {
            if (localDirty) await uploadToGithub({ automatic: true, skipAutoSyncLock: true });
            return;
        }

        const sameContent = normalizedDataSnapshot(localDataSnapshot()) === normalizedDataSnapshot(remote.parsed);
        if (sameContent) {
            rememberSyncedRemote(remote.sha, remote.parsed.backupDate);
            return;
        }

        if (localDirty && lastSyncSha && remote.sha !== lastSyncSha) {
            showGithubStatus('Há alterações neste aparelho e no GitHub. Nada foi sobrescrito.', 'error');
            showCustomModal(
                'Sincronização pausada',
                'Há alterações neste aparelho e também uma versão diferente no GitHub.\n\nNada foi sobrescrito. Use Baixar ou Enviar manualmente para escolher qual versão fica.'
            );
            return;
        }

        if (localDirty) {
            await uploadToGithub({ automatic: true, skipAutoSyncLock: true, remote });
            return;
        }

        // Sem alteração local pendente, o GitHub é a fonte mais nova.
        // Isso também cobre a primeira abertura após atualizar o app.
        applyRemoteGithubData(remote.parsed, remote.sha);
        showGithubStatus('Dados atualizados do GitHub.', 'success');
    } catch (error) {
        console.warn('Sincronização automática não concluída:', error);
        showGithubStatus('Não foi possível sincronizar agora. Tentaremos de novo ao reabrir.', 'error');
    } finally {
        autoSyncInProgress = false;
        endSyncActivity();
        if (autoSyncQueued) {
            autoSyncQueued = false;
            autoSyncFromGithub();
        }
    }
}

async function uploadToGithub(options = {}) {
    const automatic = !!options.automatic;
    if (!hasGithubSyncConfig()) {
        if (!automatic) showCustomModal('Atenção', 'Configure o Token e Repositório primeiro.');
        return false;
    }
    if (autoSyncInProgress && !options.skipAutoSyncLock) {
        autoSyncQueued = true;
        return false;
    }

    const btn = document.getElementById('github-sync-upload-btn');
    const originalText = btn ? btn.innerHTML : '';
    if (btn) {
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enviando...';
        btn.disabled = true;
    }
    if (!options.skipAutoSyncLock) autoSyncInProgress = true;
    beginSyncActivity();

    try {
        const remote = Object.prototype.hasOwnProperty.call(options, 'remote')
            ? options.remote
            : await fetchRemoteGithubData();
        const lastSyncSha = localStorage.getItem('githubLastSyncSha') || '';

        if (remote && normalizedDataSnapshot(localDataSnapshot()) === normalizedDataSnapshot(remote.parsed)) {
            rememberSyncedRemote(remote.sha, remote.parsed.backupDate);
            if (!automatic) showCustomModal('Sucesso', 'Dados já estavam sincronizados com o GitHub. ✅');
            return true;
        }

        // No envio automático, nunca sobrescreve uma versão remota que
        // mudou desde a última sincronização deste aparelho.
        if (automatic && remote && lastSyncSha && remote.sha !== lastSyncSha) {
            showGithubStatus('Há uma versão diferente no GitHub. Nada foi sobrescrito.', 'error');
            showCustomModal(
                'Sincronização pausada',
                'Há alterações neste aparelho e também uma versão diferente no GitHub.\n\nNada foi sobrescrito. Use Baixar ou Enviar manualmente para escolher qual versão fica.'
            );
            return false;
        }

        const backupDate = new Date().toISOString();
        const data = {
            expenses,
            categories,
            monthlySettings,
            monthLocks,
            backupDate
        };

        const jsonContent = JSON.stringify(data, null, 2);
        const dataArray = new TextEncoder().encode(jsonContent);
        let binaryContent = '';
        for (let i = 0; i < dataArray.byteLength; i++) {
            binaryContent += String.fromCharCode(dataArray[i]);
        }

        const body = {
            message: `Backup HomeFinance: ${new Date().toLocaleString()}`,
            content: btoa(binaryContent)
        };
        if (remote && remote.sha) body.sha = remote.sha;

        const response = await fetch(getGithubDataPath(), {
            method: 'PUT',
            headers: {
                ...githubHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Erro no upload');
        }

        const result = await response.json().catch(() => ({}));
        rememberSyncedRemote(result.content && result.content.sha, backupDate);
        showGithubStatus('Dados sincronizados com o GitHub.', 'success');
        if (!automatic) showCustomModal('Sucesso', 'Dados sincronizados com o GitHub. ✅');
        return true;
    } catch (error) {
        console.warn('Envio para o GitHub não concluído:', error);
        showGithubStatus('Não foi possível enviar agora. A alteração ficou salva neste aparelho.', 'error');
        if (!automatic) showCustomModal('Erro', `Erro: ${error.message}`);
        return false;
    } finally {
        endSyncActivity();
        if (!options.skipAutoSyncLock) {
            autoSyncInProgress = false;
            if (autoSyncQueued) {
                autoSyncQueued = false;
                autoSyncFromGithub();
            }
        }
        if (btn) {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    }
}

async function downloadFromGithub(options = {}) {
    const automatic = !!options.automatic;
    if (!hasGithubSyncConfig()) {
        if (!automatic) showCustomModal('Atenção', 'Configure o Token e Repositório primeiro.');
        return false;
    }

    const doDownload = async () => {
        beginSyncActivity();
        const btn = document.getElementById('github-sync-download-btn');
        const originalText = btn ? btn.innerHTML : '';
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Baixando...';
            btn.disabled = true;
        }

        try {
            const remote = await fetchRemoteGithubData();
            if (!remote) {
                if (!automatic) {
                    showCustomModal('Novo Perfil', 'Nenhum arquivo de dados encontrado para este usuário.\nO sistema iniciará vazio e criará o arquivo ao salvar.');
                }
                return false;
            }

            applyRemoteGithubData(remote.parsed, remote.sha);
            showGithubStatus('Dados atualizados do GitHub.', 'success');
            if (!automatic) showCustomModal('Sucesso', 'Dados atualizados do GitHub. ✅');
            return true;
        } catch (error) {
            console.warn('Download do GitHub não concluído:', error);
            showGithubStatus('Não foi possível baixar agora.', 'error');
            if (!automatic) showCustomModal('Erro', `Erro: ${error.message}`);
            return false;
        } finally {
            endSyncActivity();
            if (btn) {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }
    };

    if (automatic) return doDownload();

    showCustomModal(
        'Atenção',
        'Isso substituirá seus dados locais pelos do GitHub.\nTem certeza que deseja continuar?',
        doDownload,
        true
    );
    return false;
}

function showGithubStatus(msg, type) {
    if (type === 'error') {
        syncHadError = true;
        if (syncActivityCount === 0) {
            setSyncIndicator('error', 'Não sincronizou');
            syncHadError = false;
        }
    }
    const el = document.getElementById('github-status');
    if (el) {
        el.textContent = msg;
        el.style.color = type === 'error' ? '#ef4444' : '#10b981';
        // Clear after 5 seconds
        if (type !== 'error') {
            setTimeout(() => el.textContent = '', 5000);
        }
    }
}

// --- Crypto Helpers ---

async function generateKey(password, salt) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        enc.encode(password),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
    );
    return window.crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: salt,
            iterations: 100000,
            hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
    );
}

function bufferToBase64(buf) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function base64ToBuffer(b64) {
    return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

async function encryptData(data, password) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await generateKey(password, salt);
    const enc = new TextEncoder();
    const encrypted = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv },
        key,
        enc.encode(JSON.stringify(data))
    );

    return {
        salt: bufferToBase64(salt),
        iv: bufferToBase64(iv),
        data: bufferToBase64(encrypted)
    };
}

async function decryptData(encryptedObj, password) {
    try {
        const salt = base64ToBuffer(encryptedObj.salt);
        const iv = base64ToBuffer(encryptedObj.iv);
        const data = base64ToBuffer(encryptedObj.data);
        const key = await generateKey(password, salt);
        
        const decrypted = await window.crypto.subtle.decrypt(
            { name: "AES-GCM", iv: iv },
            key,
            data
        );
        
        const dec = new TextDecoder();
        return JSON.parse(dec.decode(decrypted));
    } catch (e) {
        return null; // Senha incorreta ou dados corrompidos
    }
}

// --- Profile Management ---

async function handleProfileLogin() {
    const pwdInput = document.getElementById('profile-password-input');
    const pwd = pwdInput.value.trim();
    if (!pwd) {
        showGithubStatus('Digite sua senha.', 'error');
        return;
    }

    if (!USER_PROFILES || USER_PROFILES.length === 0) {
        showGithubStatus('Nenhum perfil cadastrado no sistema (profiles.js vazio).', 'error');
        return;
    }

    const btn = document.getElementById('profile-login-btn');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    btn.disabled = true;

    let foundProfile = null;
    let foundProfileData = null;

    // Tentar desencriptar cada perfil com a senha fornecida
    for (const profile of USER_PROFILES) {
        const result = await decryptData(profile, pwd);
        if (result && result.token && result.repo) {
            foundProfile = profile;
            foundProfileData = result;
            break;
        }
    }

    if (foundProfileData) {
        // Sucesso!
        const profileName = foundProfileData.name || deriveProfileName(foundProfileData);
        const filename = foundProfileData.filename || 'dados_financeiros.json';
        
        showCustomModal(
            'Perfil encontrado',
            `Usuário: ${profileName}\nPerfil: ${foundProfileData.repo}\nArquivo de Dados: ${filename}\n\nDeseja carregar este perfil?\n(Isso limpará os dados locais atuais)`,
            () => {
                // 1. Set Config
                githubToken = foundProfileData.token;
                githubRepo = foundProfileData.repo;
                const isAdmin = !!foundProfileData.isAdmin;
                const finalFilename = foundProfileData.filename || 'dados_financeiros.json';

                localStorage.setItem('githubToken', githubToken);
                localStorage.setItem('githubRepo', githubRepo);
                localStorage.setItem('profileIsAdmin', isAdmin ? 'true' : 'false');
                localStorage.setItem('githubFileName', finalFilename);
                localStorage.setItem('currentProfileName', profileName);
                updateCurrentUserUI();
                
                // 2. Limpar dados locais (Factory Reset)
                localStorage.removeItem('expenses');
                localStorage.removeItem('categories');
                localStorage.removeItem('monthlySettings');
                localStorage.removeItem('monthLocks');
                localStorage.removeItem('accordionState');
                localStorage.removeItem('githubLastSyncSha');
                localStorage.removeItem('githubLastSyncBackupDate');
                localStorage.removeItem('githubLocalDirty');
                localStorage.removeItem('githubLocalUpdatedAt');

                // 3. Baixar direto, sem outra confirmação. Nas próximas
                // aberturas, a configuração salva permite sincronizar
                // automaticamente sem digitar a senha novamente.
                showGithubStatus(`${profileName} carregado. Baixando dados...`, 'success');
                downloadFromGithub({ automatic: true });
            },
            true // Show Cancel button
        );
        
    } else {
        showCustomModal('Erro', 'Senha incorreta ou perfil não encontrado.');
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

async function handleGenerateProfileCode() {
    const token = document.getElementById('github-token').value.trim();
    const repo = document.getElementById('github-repo').value.trim();
    const pwd = document.getElementById('new-profile-password').value.trim();
    const profileNameInput = document.getElementById('new-profile-name');
    const isAdmin = document.getElementById('is-new-profile-admin').checked;
    const filenameInput = document.getElementById('new-profile-filename');
    let filename = filenameInput && filenameInput.value.trim() ? filenameInput.value.trim() : 'dados_financeiros.json';

    // Auto-append .json if missing
    if (filename && !filename.toLowerCase().endsWith('.json')) {
        filename += '.json';
    }

    const profileName = profileNameInput && profileNameInput.value.trim()
        ? formatDisplayName(profileNameInput.value)
        : deriveProfileName({ filename, repo, isAdmin });

    if (!token || !repo || !pwd) {
        showCustomModal('Erro', 'Preencha Token, Repositório e Senha para gerar o perfil!');
        return;
    }

    const encrypted = await encryptData({ token, repo, isAdmin, filename, name: profileName }, pwd);
    
    const code = `    {
        "iv": "${encrypted.iv}",
        "salt": "${encrypted.salt}",
        "data": "${encrypted.data}"
    },`;

    const codeArea = document.getElementById('generated-profile-code');
    codeArea.value = code;
    codeArea.style.display = 'block';
    document.getElementById('copy-profile-code-btn').style.display = 'inline-block';
}

function checkAdminUI() {
    const isAdmin = localStorage.getItem('profileIsAdmin') === 'true';
    const hasToken = !!localStorage.getItem('githubToken');

    const adminGenerator = document.getElementById('admin-profile-generator');
    const configArea = document.getElementById('github-config-area');

    if (adminGenerator) {
        if (isAdmin) {
            adminGenerator.classList.remove('hidden');
        } else {
            adminGenerator.classList.add('hidden');
        }
    }

    if (configArea) {
        // Lógica de Emergência/Inicialização:
        // Mostra a config se:
        // 1. For admin (isAdmin == true)
        // 2. OU se não tiver nenhum Token salvo no navegador (primeira vez)
        // 3. OU se o Token estiver salvo mas não tivermos perfil logado (para permitir criar o primeiro perfil)
        
        // Vamos simplificar: Sempre mostrar a config se não tivermos certeza que é um "usuário comum logado".
        // Se tem token mas não tem flag de admin, assume usuário comum -> esconde.
        // Se não tem token, assume setup inicial -> mostra.
        
        const isStandardUser = hasToken && !isAdmin;
        
        if (!isStandardUser) {
             configArea.classList.remove('hidden');
             // Se estivermos no modo "Setup" (tem token mas não logou como admin), libera o gerador também para criar o primeiro perfil
             if (hasToken && !isAdmin) { 
                 // Ops, lógica acima conflita. Vamos forçar:
                 // Se você tem o token no localStorage (porque já usava o app), eu vou deixar você ver o gerador
                 // para poder criar seu primeiro perfil Admin.
                 if (adminGenerator) adminGenerator.classList.remove('hidden');
             }
        } else {
             configArea.classList.add('hidden');
        }

        // CORREÇÃO FINAL PARA O SEU CASO AGORA:
        // Você já tem o token salvo (hasToken = true), mas não tem a flag isAdmin (porque nunca logou).
        // Nesse limbo, você precisa ver as coisas.
        
        if (hasToken && localStorage.getItem('profileIsAdmin') === null) {
            // Caso de migração: Usuário antigo que já tinha token. Considerar Admin temporário.
            configArea.classList.remove('hidden');
            if (adminGenerator) adminGenerator.classList.remove('hidden');
        }
    }
    // Display Current Filename
    const currentFileDisplay = document.getElementById('current-file-display');
    if (currentFileDisplay) {
        const currentFile = localStorage.getItem('githubFileName');
        const currentName = localStorage.getItem('currentProfileName') || deriveProfileName();
        if (currentFile) {
            currentFileDisplay.textContent = `Usuário Atual: ${currentName} | Arquivo Atual: ${currentFile}`;
        } else {
            currentFileDisplay.textContent = currentName ? `Usuário Atual: ${currentName}` : '';
        }
    }
    updateCurrentUserUI();
}

// --- Password Change Logic ---
function initPasswordChangeUI() {
    const changeBtn = document.getElementById('change-password-btn');
    const modal = document.getElementById('change-pass-modal');
    const closeBtn = document.getElementById('close-change-pass');
    const generateBtn = document.getElementById('generate-new-pass-code');
    const copyBtn = document.getElementById('copy-new-pass-btn');
    const input = document.getElementById('new-pass-input');
    const codeArea = document.getElementById('new-pass-code-area');
    const resultArea = document.getElementById('new-pass-result');

    if (!changeBtn || !modal) return;

    changeBtn.addEventListener('click', () => {
        // Limpa estado anterior
        input.value = '';
        codeArea.value = '';
        resultArea.classList.add('hidden');
        modal.classList.remove('hidden');
    });

    closeBtn.addEventListener('click', () => {
        modal.classList.add('hidden');
    });

    generateBtn.addEventListener('click', async () => {
        const newPass = input.value.trim();
        if (!newPass) {
            showCustomModal('Erro', 'Digite a nova senha.');
            return;
        }
        
        if (!githubToken || !githubRepo) {
            showCustomModal('Erro', 'Configuração inválida. Não é possível gerar código de troca sem Token/Repo carregados.');
            return;
        }

        const isAdmin = localStorage.getItem('profileIsAdmin') === 'true';
        const currentFilename = localStorage.getItem('githubFileName') || 'dados_financeiros.json';
        const currentName = localStorage.getItem('currentProfileName') || deriveProfileName();

        // Gera o payload criptografado com a NOVA senha
        // Importante: Mantemos o token e repo atuais, e o status de admin atual.
        const encrypted = await encryptData({ 
            token: githubToken, 
            repo: githubRepo, 
            isAdmin: isAdmin,
            filename: currentFilename,
            name: currentName
        }, newPass);

        const code = `    {
        "iv": "${encrypted.iv}",
        "salt": "${encrypted.salt}",
        "data": "${encrypted.data}"
    },`;

        codeArea.value = code;
        resultArea.classList.remove('hidden');
    });

    copyBtn.addEventListener('click', () => {
        codeArea.select();
        document.execCommand('copy'); // Fallback para mobile antigo, ou navigator.clipboard
        if (navigator.clipboard) {
            navigator.clipboard.writeText(codeArea.value);
        }
        showCustomModal('Copiado', 'Código copiado! Envie para o administrador atualizar seu cadastro.');
    });
}

// Start
init();
initPasswordChangeUI(); // Init new UI
checkAdminUI(); // Check UI permissions on load
if ('serviceWorker' in navigator) {
    // REMOVENDO Service Workers antigos para garantir atualização do cache
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
        for (let registration of registrations) {
            registration.unregister().then(() => {
                console.log('Service Worker desregistrado para limpar cache.');
            });
        }
    });
}
let marketRatesLoaded = false;
async function updateMarketRates() {
    if (marketRatesLoaded) return;
    marketRatesLoaded = true;
    const dollarEl = document.getElementById('bubble-dollar-value');
    const selicEl = document.getElementById('bubble-selic-value');
    try {
        const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL');
        const j = await r.json();
        const bid = parseFloat(j.USDBRL.bid);
        if (dollarEl && bid) dollarEl.textContent = formatCurrency(bid);
    } catch (e) { if (dollarEl) dollarEl.textContent = '—'; }
    try {
        const r = await fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json');
        const j = await r.json();
        const v = parseFloat(j[0].valor);
        if (selicEl && v) selicEl.textContent = v.toLocaleString('pt-BR', {minimumFractionDigits: 2}) + '% a.a.';
    } catch (e) { if (selicEl) selicEl.textContent = '—'; }
}

document.querySelectorAll('.market-bubble').forEach(function (bubble) {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem('bubble-pos-' + bubble.id)); } catch (e) {}
    if (saved) { bubble.style.position = 'fixed'; bubble.style.left = saved.x + 'px'; bubble.style.top = saved.y + 'px'; bubble.style.right = 'auto'; bubble.style.bottom = 'auto'; bubble.style.margin = '0'; }
    var startX, startY, origX, origY, dragging = false; bubble.classList.remove('dragging');
    bubble.addEventListener('pointerdown', function (ev) {
        dragging = true; bubble.classList.add('dragging');
        var r = bubble.getBoundingClientRect();
        startX = ev.clientX; startY = ev.clientY; origX = r.left; origY = r.top;
        bubble.style.position = 'fixed'; bubble.style.left = origX + 'px'; bubble.style.top = origY + 'px'; bubble.style.right = 'auto'; bubble.style.bottom = 'auto'; bubble.style.margin = '0';
        bubble.setPointerCapture(ev.pointerId);
        ev.preventDefault();
    });
    bubble.addEventListener('pointermove', function (ev) {
        if (!dragging) return;
        var x = Math.min(Math.max(0, origX + ev.clientX - startX), window.innerWidth - bubble.offsetWidth);
        var y = Math.min(Math.max(0, origY + ev.clientY - startY), window.innerHeight - bubble.offsetHeight);
        bubble.style.left = x + 'px'; bubble.style.top = y + 'px';
    });
    function endDrag() {
        if (!dragging) return;
        dragging = false; bubble.classList.remove('dragging');
        try { localStorage.setItem('bubble-pos-' + bubble.id, JSON.stringify({ x: parseFloat(bubble.style.left), y: parseFloat(bubble.style.top) })); } catch (e) {}
    }
    bubble.addEventListener('pointerup', endDrag);
    bubble.addEventListener('pointercancel', endDrag);
});
