(function () {
  'use strict';

  const FREE_MAX_FILES = 1;
  const FREE_MAX_EXPORT_ROWS = 25;

  let allTransactions = [];
  let loadedFiles = [];
  let lastStatus = null;

  const $ = (id) => document.getElementById(id);
  const dropzone = $('dropzone');
  const fileInput = $('fileInput');
  const browseBtn = $('browseBtn');
  const demoBtn = $('demoBtn');
  const fileChips = $('fileChips');
  const parseStatus = $('parseStatus');
  const searchInput = $('searchInput');
  const categoryFilter = $('categoryFilter');
  const typeFilter = $('typeFilter');
  const currencySelect = $('currencySelect');
  const dateFormatSelect = $('dateFormatSelect');
  const langSelect = $('langSelect');
  const hideDupesToggle = $('hideDupesToggle');
  const txBody = $('txBody');

  const planPill = $('planPill');
  const openLicenseBtn = $('openLicenseBtn');
  const licenseModal = $('licenseModal');
  const licenseKeyInput = $('licenseKeyInput');
  const verifyKeyBtn = $('verifyKeyBtn');
  const licenseMsg = $('licenseMsg');
  const deactivateBtn = $('deactivateBtn');

  const privacyModal = $('privacyModal');
  const rulesModal = $('rulesModal');
  const ruleKeywordInput = $('ruleKeywordInput');
  const ruleCategorySelect = $('ruleCategorySelect');
  const rulesList = $('rulesList');

  function setStatus(msg, isError = false) {
    lastStatus = null;
    parseStatus.textContent = msg;
    parseStatus.classList.toggle('status-error', Boolean(isError));
  }

  function setStatusKey(key, params = {}, isError = false) {
    lastStatus = { key, params, isError };
    let msg = window.LedgerMintI18n.t(key);
    for (const [k, v] of Object.entries(params)) {
      msg = msg.replace(`{${k}}`, String(v));
    }
    parseStatus.textContent = msg;
    parseStatus.classList.toggle('status-error', Boolean(isError));
  }

  function refreshStatus() {
    if (lastStatus) {
      setStatusKey(lastStatus.key, lastStatus.params, lastStatus.isError);
    }
  }

  function formatMoney(num) {
    const sym = currencySelect ? currencySelect.value : '$';
    const abs = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return num < 0 ? `-${sym}${abs}` : `${sym}${abs}`;
  }

  function populateCategoryDropdowns() {
    const cur = categoryFilter.value;
    categoryFilter.innerHTML = `<option value="ALL">${window.LedgerMintI18n.t('all_cats')}</option>`;
    ruleCategorySelect.innerHTML = '';
    for (const cat of window.LedgerMintParser.CATEGORIES) {
      const label = window.LedgerMintI18n.catLabel(cat);
      const opt1 = document.createElement('option');
      opt1.value = cat;
      opt1.textContent = label;
      categoryFilter.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = cat;
      opt2.textContent = label;
      ruleCategorySelect.appendChild(opt2);
    }
    categoryFilter.value = cur || 'ALL';
  }

  function refreshPlanUI() {
    const pro = window.LedgerMintLicense.isPro();
    planPill.textContent = window.LedgerMintI18n.t(pro ? 'plan_pro' : 'plan_free');
    planPill.className = `plan-pill ${pro ? 'plan-pro' : 'plan-free'}`;
    openLicenseBtn.textContent = window.LedgerMintI18n.t(pro ? 'pro_active' : 'unlock_pro');
    deactivateBtn.classList.toggle('hidden', !pro);
  }

  function getFilteredRows() {
    const q = searchInput.value.trim().toLowerCase();
    const cat = categoryFilter.value;
    const typ = typeFilter.value;
    const hideDupes = hideDupesToggle.checked;

    return allTransactions.filter((tx) => {
      if (hideDupes && tx.isDuplicate) return false;
      if (cat !== 'ALL' && tx.category !== cat) return false;
      if (typ === 'CREDIT' && tx.amount <= 0) return false;
      if (typ === 'DEBIT' && tx.amount >= 0) return false;
      if (q && !tx.description.toLowerCase().includes(q) && !tx.source.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function updateKPIs(rows) {
    let credits = 0;
    let debits = 0;
    let dupes = 0;
    for (const r of rows) {
      credits += r.credit || 0;
      debits += r.debit || 0;
      if (r.isDuplicate) dupes += 1;
    }
    const net = credits - debits;
    $('kpiCount').textContent = String(rows.length);
    $('kpiFiles').textContent = window.LedgerMintI18n.t('statements_loaded').replace('{n}', String(loadedFiles.length));
    $('kpiCredits').textContent = formatMoney(credits);
    $('kpiDebits').textContent = formatMoney(debits);
    $('kpiNet').textContent = formatMoney(net);
    $('kpiNet').className = `kpi-value ${net >= 0 ? 'kpi-pos' : 'kpi-neg'}`;
    $('kpiDupes').textContent = String(dupes);
  }

  function renderSpendingBreakdown(rows) {
    const card = $('breakdownCard');
    const container = $('breakdownBars');
    const totals = {};
    let totalSpend = 0;
    for (const r of rows) {
      if (r.debit > 0) {
        totals[r.category] = (totals[r.category] || 0) + r.debit;
        totalSpend += r.debit;
      }
    }
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0 || totalSpend <= 0) {
      card.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
    card.classList.remove('hidden');
    container.innerHTML = '';
    for (const [cat, amt] of entries) {
      const pct = Math.round((amt / totalSpend) * 100);
      const item = document.createElement('div');
      item.className = 'bar-item';
      item.innerHTML = `
        <div class="bar-meta"><span>${window.LedgerMintI18n.catLabel(cat)}</span><span>${formatMoney(amt)} (${pct}%)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
      `;
      container.appendChild(item);
    }
  }

  function renderFileChips() {
    fileChips.innerHTML = '';
    for (const name of loadedFiles) {
      const span = document.createElement('span');
      span.className = 'file-chip';
      span.textContent = name;
      fileChips.appendChild(span);
    }
  }

  function render() {
    dropzone.classList.toggle('compact', loadedFiles.length > 0);
    window.LedgerMintParser.flagDuplicates(allTransactions);
    const rows = getFilteredRows();
    updateKPIs(rows);
    renderSpendingBreakdown(rows);
    renderFileChips();

    txBody.innerHTML = '';
    if (rows.length === 0) {
      const tr = document.createElement('tr');
      tr.className = 'empty-row';
      tr.innerHTML = `<td colspan="9">${window.LedgerMintI18n.t('empty_msg')}</td>`;
      txBody.appendChild(tr);
      return;
    }

    for (const tx of rows) {
      const tr = document.createElement('tr');
      if (tx.isDuplicate) tr.className = 'dupe-row';

      const tdDate = document.createElement('td');
      tdDate.textContent = tx.date;
      if (tx.isDuplicate) {
        const badge = document.createElement('span');
        badge.className = 'dupe-pill';
        badge.textContent = 'DUPE';
        tdDate.appendChild(badge);
      }

      const tdSource = document.createElement('td');
      tdSource.textContent = tx.source;

      const tdDesc = document.createElement('td');
      const descWrap = document.createElement('div');
      descWrap.className = 'desc-wrap';
      const descInput = document.createElement('input');
      descInput.type = 'text';
      descInput.className = 'cell-input';
      descInput.value = tx.description;
      const descPop = document.createElement('div');
      descPop.className = 'desc-popover';
      descPop.textContent = tx.description;
      descInput.addEventListener('change', (e) => {
        tx.description = e.target.value;
        descPop.textContent = e.target.value;
      });
      descWrap.append(descInput, descPop);
      tdDesc.appendChild(descWrap);

      const tdCat = document.createElement('td');
      const catSel = document.createElement('select');
      catSel.className = 'cat-select';
      for (const c of window.LedgerMintParser.CATEGORIES) {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = window.LedgerMintI18n.catLabel(c);
        catSel.appendChild(opt);
      }
      catSel.value = tx.category;
      catSel.addEventListener('change', (e) => {
        tx.category = e.target.value;
        renderSpendingBreakdown(getFilteredRows());
      });
      tdCat.appendChild(catSel);

      const tdDeb = document.createElement('td');
      tdDeb.className = 'num kpi-neg';
      tdDeb.textContent = tx.debit ? formatMoney(tx.debit) : '';

      const tdCred = document.createElement('td');
      tdCred.className = 'num kpi-pos';
      tdCred.textContent = tx.credit ? formatMoney(tx.credit) : '';

      const tdAmt = document.createElement('td');
      tdAmt.className = `num ${tx.amount >= 0 ? 'kpi-pos' : 'kpi-neg'}`;
      tdAmt.textContent = formatMoney(tx.amount);

      const tdBal = document.createElement('td');
      tdBal.className = 'num';
      tdBal.textContent = tx.balance !== null && tx.balance !== undefined ? formatMoney(tx.balance) : '—';

      const tdAct = document.createElement('td');
      const del = document.createElement('button');
      del.className = 'del-btn';
      del.title = 'Remove row';
      del.innerHTML = '&times;';
      del.addEventListener('click', () => {
        allTransactions = allTransactions.filter((t) => t.id !== tx.id);
        render();
      });
      tdAct.appendChild(del);

      tr.append(tdDate, tdSource, tdDesc, tdCat, tdDeb, tdCred, tdAmt, tdBal, tdAct);
      txBody.appendChild(tr);
    }
  }

  async function handleFiles(fileList) {
    const allowedExt = ['.pdf', '.xml', '.mt940', '.sta', '.940', '.txt'];
    const files = Array.from(fileList || []).filter((f) => {
      const lower = f.name.toLowerCase();
      return allowedExt.some((ext) => lower.endsWith(ext));
    });
    if (files.length === 0) return;

    const pro = window.LedgerMintLicense.isPro();
    if (!pro && loadedFiles.length + files.length > FREE_MAX_FILES) {
      setStatusKey('free_1pdf_msg', {}, true);
      openModal();
      return;
    }

    const debugBox = $('rawDebugBox');
    const debugPre = $('rawDebugPre');
    debugBox.classList.add('hidden');
    debugPre.textContent = '';

    setStatusKey('parsing_msg', { n: files.length }, false);
    let added = 0;
    let lastRawLines = [];
    let lastPages = 0;

    for (const file of files) {
      try {
        const res = await window.LedgerMintParser.parseStatementFile(file, (fname) =>
          window.prompt(`Enter password to unlock ${fname} (processed locally in browser):`)
        );
        if (!loadedFiles.includes(file.name)) {
          loadedFiles.push(file.name);
        }
        allTransactions.push(...res.transactions);
        added += res.transactions.length;
        lastRawLines = res.rawLines || [];
        lastPages = res.pageCount || 0;
      } catch (err) {
        setStatus(`Error reading ${file.name}: ${err.message}`, true);
        fileInput.value = '';
        return;
      }
    }

    fileInput.value = '';
    if (added === 0) {
      if (lastRawLines.length === 0) {
        setStatusKey('scanned_pdf_msg', { p: lastPages }, true);
      } else {
        setStatusKey('unmatched_pdf_msg', { l: lastRawLines.length, p: lastPages }, true);
        debugPre.textContent = lastRawLines.slice(0, 30).join('\n');
        debugBox.classList.remove('hidden');
      }
    } else {
      setStatusKey('extracted_msg', { n: added }, false);
    }
    render();
  }

  function loadDemoStatement() {
    const sampleLines = [
      '2026-11-01  STRIPE PAYOUT 88412             +$4,850.00   $24,850.00',
      '2026-11-02  AWS CLOUD SERVICES               -$218.40   $24,631.60',
      '2026-11-04  OPENAI API USAGE                  -$64.20   $24,567.40',
      '2026-11-06  GUSTO PAYROLL RUN              -$3,400.00   $21,167.40',
      '2026-11-09  FIGMA ORGANIZATION                -$45.00   $21,122.40',
      '2026-11-12  DELTA AIR LINES 00621            -$412.80   $20,709.60',
      '2026-11-15  GUMROAD PAYOUT                   +$1,920.00   $22,629.60',
      '2026-11-18  WIRE FEE DOMESTIC                 -$15.00   $22,614.60',
      '2026-11-22  NOTION LABS INC                   -$20.00   $22,594.60',
      '2026-11-26  CLIENT ACH CREDIT - ACME       +$2,500.00   $25,094.60',
    ];
    loadedFiles = ['Mercury_Sample_Nov_2026.pdf'];
    allTransactions = window.LedgerMintParser.parseTextRows(sampleLines, loadedFiles[0]);
    setStatusKey('sample_loaded_msg', { n: allTransactions.length }, false);
    render();
  }

  function renderRulesList() {
    const rules = window.LedgerMintParser.getCustomRules();
    rulesList.innerHTML = '';
    if (rules.length === 0) {
      rulesList.innerHTML = `<div style="font-size:0.8rem;color:#5B6B76;">${window.LedgerMintI18n.t('rules_empty')}</div>`;
      return;
    }
    rules.forEach((r, idx) => {
      const row = document.createElement('div');
      row.className = 'rule-row';
      row.innerHTML = `<span><strong>${r.keyword}</strong> &rarr; ${window.LedgerMintI18n.catLabel(r.category)}</span>`;
      const btn = document.createElement('button');
      btn.className = 'del-btn';
      btn.innerHTML = '&times;';
      btn.addEventListener('click', () => {
        const next = window.LedgerMintParser.getCustomRules().filter((_, i) => i !== idx);
        window.LedgerMintParser.saveCustomRules(next);
        window.LedgerMintParser.recategorizeAll(allTransactions);
        renderRulesList();
        render();
      });
      row.appendChild(btn);
      rulesList.appendChild(row);
    });
  }

  function openModal() {
    licenseMsg.textContent = '';
    licenseMsg.className = 'license-msg';
    licenseModal.classList.remove('hidden');
  }

  function closeModal() {
    licenseModal.classList.add('hidden');
  }

  function requireProOrExport(fn) {
    const rows = getFilteredRows();
    if (rows.length === 0) {
      setStatusKey('load_first_msg', {}, true);
      return;
    }
    if (!window.LedgerMintLicense.isPro()) {
      openModal();
      return;
    }
    fn(rows, dateFormatSelect.value);
  }

  browseBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => handleFiles(e.target.files));
  demoBtn.addEventListener('click', loadDemoStatement);

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });

  [searchInput, categoryFilter, typeFilter, currencySelect, hideDupesToggle].forEach((el) => {
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  $('flipSignsBtn').addEventListener('click', () => {
    if (allTransactions.length === 0) return;
    for (const tx of allTransactions) {
      tx.amount = -tx.amount;
      tx.debit = tx.amount < 0 ? Math.abs(tx.amount) : 0;
      tx.credit = tx.amount > 0 ? tx.amount : 0;
    }
    setStatusKey('flipped_msg', {}, false);
    render();
  });

  $('clearAllBtn').addEventListener('click', () => {
    allTransactions = [];
    loadedFiles = [];
    fileInput.value = '';
    setStatusKey('wiped_msg', {}, false);
    render();
  });

  $('exportCsvBtn').addEventListener('click', () => {
    const rows = getFilteredRows();
    if (rows.length === 0) {
      setStatusKey('load_first_msg', {}, true);
      return;
    }
    const pro = window.LedgerMintLicense.isPro();
    const out = pro ? rows : rows.slice(0, FREE_MAX_EXPORT_ROWS);
    window.LedgerMintExporter.exportStandardCSV(out, dateFormatSelect.value);
    if (!pro && rows.length > FREE_MAX_EXPORT_ROWS) {
      setStatusKey('free_export_cap_msg', { n: FREE_MAX_EXPORT_ROWS }, true);
    }
  });

  $('exportXlsxBtn').addEventListener('click', () => requireProOrExport(window.LedgerMintExporter.exportExcelXLSX));
  $('exportQbBtn').addEventListener('click', () => requireProOrExport(window.LedgerMintExporter.exportQuickBooksCSV));
  $('exportXeroBtn').addEventListener('click', () => requireProOrExport(window.LedgerMintExporter.exportXeroCSV));
  $('exportSageBtn').addEventListener('click', () => requireProOrExport(window.LedgerMintExporter.exportSageCSV));
  $('exportJsonBtn').addEventListener('click', () => requireProOrExport(window.LedgerMintExporter.exportJSON));

  $('openPrivacyBtn').addEventListener('click', () => privacyModal.classList.remove('hidden'));
  $('closePrivacyBtn').addEventListener('click', () => privacyModal.classList.add('hidden'));
  $('privacyOkBtn').addEventListener('click', () => privacyModal.classList.add('hidden'));
  privacyModal.addEventListener('click', (e) => {
    if (e.target === privacyModal) privacyModal.classList.add('hidden');
  });

  $('openRulesBtn').addEventListener('click', () => {
    renderRulesList();
    rulesModal.classList.remove('hidden');
  });
  $('closeRulesBtn').addEventListener('click', () => rulesModal.classList.add('hidden'));
  rulesModal.addEventListener('click', (e) => {
    if (e.target === rulesModal) rulesModal.classList.add('hidden');
  });
  $('addRuleBtn').addEventListener('click', () => {
    const kw = ruleKeywordInput.value.trim();
    const cat = ruleCategorySelect.value;
    if (!kw) return;
    const rules = window.LedgerMintParser.getCustomRules();
    rules.push({ keyword: kw, category: cat });
    window.LedgerMintParser.saveCustomRules(rules);
    window.LedgerMintParser.recategorizeAll(allTransactions);
    ruleKeywordInput.value = '';
    renderRulesList();
    render();
  });

  openLicenseBtn.addEventListener('click', openModal);
  $('closeModalBtn').addEventListener('click', closeModal);
  licenseModal.addEventListener('click', (e) => {
    if (e.target === licenseModal) closeModal();
  });

  verifyKeyBtn.addEventListener('click', async () => {
    licenseMsg.textContent = window.LedgerMintI18n.t('verifying_msg');
    licenseMsg.className = 'license-msg';
    const res = await window.LedgerMintLicense.verifyGumroadKey(licenseKeyInput.value);
    licenseMsg.textContent = res.message;
    licenseMsg.className = `license-msg ${res.ok ? 'ok' : 'err'}`;
    if (res.ok) refreshPlanUI();
  });

  deactivateBtn.addEventListener('click', () => {
    window.LedgerMintLicense.clearLicense();
    refreshPlanUI();
    closeModal();
  });

  const initialLang = window.LedgerMintI18n.getLang();
  langSelect.value = initialLang;
  window.LedgerMintI18n.applyTranslations(initialLang);

  langSelect.addEventListener('change', (e) => {
    window.LedgerMintI18n.setLang(e.target.value);
    populateCategoryDropdowns();
    refreshPlanUI();
    refreshStatus();
    render();
  });

  populateCategoryDropdowns();
  refreshPlanUI();
  render();
})();
