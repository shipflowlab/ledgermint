(function (global) {
  'use strict';

  const RULES_STORAGE_KEY = 'ledgermint_custom_rules';

  const CATEGORIES = [
    'Client Revenue',
    'Software & SaaS',
    'Cloud & Infra',
    'Marketing & Ads',
    'Payroll & Contractors',
    'Taxes & Government',
    'Rent & Mortgage',
    'Office & Utilities',
    'Travel & Dining',
    'Groceries & Retail',
    'Insurance & Health',
    'Transfers',
    'Bank Fees',
    'Uncategorized',
  ];

  const CATEGORY_RULES = [
    { cat: 'Client Revenue', rx: /\b(stripe|payout|gumroad|paddle|lemon\s*squeezy|invoice|client|deposit|ach\s*credit|wire\s*in|virement\s*recu|versement|e-transfer\s*received)\b/i },
    { cat: 'Cloud & Infra', rx: /\b(aws|amazon web services|google cloud|gcp|azure|vercel|netlify|cloudflare|digitalocean|hetzner)\b/i },
    { cat: 'Software & SaaS', rx: /\b(openai|anthropic|figma|notion|slack|github|linear|hubspot|zapier|n8n|adobe|loom|canva|zoom|google workspace)\b/i },
    { cat: 'Marketing & Ads', rx: /\b(meta ads|facebook ads|google ads|tiktok ads|linkedin ads|mailchimp|convertkit|beehiiv|semrush|ahrefs)\b/i },
    { cat: 'Payroll & Contractors', rx: /\b(gusto|rippling|deel|remote\.com|payroll|upwork|fiverr|contractor|salary|salaire|paie)\b/i },
    { cat: 'Taxes & Government', rx: /\b(irs|cra|hmrc|tax|impot|tva|vat|recette des finances|cnss|urssaf|treasury)\b/i },
    { cat: 'Rent & Mortgage', rx: /\b(rent|loyer|lease|mortgage|hypotheque|landlord|property mgmt)\b/i },
    { cat: 'Travel & Dining', rx: /\b(delta|united|air canada|airbnb|uber|lyft|hotel|airline|flight|restaurant|cafe|coffee|starbucks|tim hortons|presto|tunisair)\b/i },
    { cat: 'Groceries & Retail', rx: /\b(walmart|costco|target|carrefour|monoprix|loblaws|no frills|aldi|lidl|supermarket|grocery|ikea)\b/i },
    { cat: 'Insurance & Health', rx: /\b(insurance|assurance|pharmacy|pharmacie|clinic|medical|dental|health|mutuelle)\b/i },
    { cat: 'Bank Fees', rx: /\b(wire fee|monthly fee|overdraft|fx fee|service charge|interest charge|foreign transaction|frais|commission|agios|timbre)\b/i },
    { cat: 'Transfers', rx: /\b(transfer|interac|e-transfer|mercury savings|internal|sweep|wise|revolut|virement)\b/i },
    { cat: 'Office & Utilities', rx: /\b(verizon|at&t|comcast|rogers|bell|telus|hydro|electric|internet|wework|regus|office|amazon\.com|steg|sonede|tunisie telecom|ooredoo|orange)\b/i },
  ];

  const MONTHS = {
    jan: '01', janv: '01', ene: '01',
    feb: '02', fev: '02', 'févr': '02', fevr: '02',
    mar: '03', mars: '03', 'mär': '03', marz: '03',
    apr: '04', avr: '04', abr: '04',
    may: '05', mai: '05',
    jun: '06', juin: '06',
    jul: '07', juil: '07',
    aug: '08', aou: '08', 'août': '08', aout: '08', ago: '08',
    sep: '09', sept: '09',
    oct: '10', okt: '10',
    nov: '11',
    dec: '12', 'déc': '12', dic: '12', dez: '12',
  };

  function getCustomRules() {
    try {
      const raw = localStorage.getItem(RULES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomRules(rules) {
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules || []));
  }

  function categorize(description, amount) {
    const desc = String(description || '');
    const descLower = desc.toLowerCase();

    for (const r of getCustomRules()) {
      const kw = String(r.keyword || '').trim().toLowerCase();
      if (kw && descLower.includes(kw) && CATEGORIES.includes(r.category)) {
        return r.category;
      }
    }

    for (const rule of CATEGORY_RULES) {
      if (rule.rx.test(desc)) {
        return rule.cat;
      }
    }
    if (amount > 0 && /\b(credit|payment received|refund|recu)\b/i.test(desc)) {
      return 'Client Revenue';
    }
    return 'Uncategorized';
  }

  function recategorizeAll(transactions) {
    for (const tx of transactions) {
      tx.category = categorize(tx.description, tx.amount);
    }
    return transactions;
  }

  function inferStatementYear(lines) {
    for (const line of lines.slice(0, 40)) {
      const m = String(line || '').match(/\b(20[1-3]\d)\b/);
      if (m) return m[1];
    }
    return String(new Date().getFullYear());
  }

  function normalizeDate(raw, fallbackYear) {
    const s = String(raw || '').trim();
    if (!s) return '';

    // YYYY-MM-DD or YYYY/MM/DD
    let m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
    if (m) {
      return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    }

    // DD/MM/YYYY, MM/DD/YYYY, DD.MM.YYYY, DD-MM-YY
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) {
      const p1 = parseInt(m[1], 10);
      const p2 = parseInt(m[2], 10);
      const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
      if (p1 > 12 || s.includes('.')) {
        return `${yr}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`;
      }
      return `${yr}-${String(p1).padStart(2, '0')}-${String(p2).padStart(2, '0')}`;
    }

    // Short date: MM/DD or DD/MM or DD.MM (no year)
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})$/);
    if (m) {
      const p1 = parseInt(m[1], 10);
      const p2 = parseInt(m[2], 10);
      const yr = fallbackYear || String(new Date().getFullYear());
      if (p1 > 12 || s.includes('.')) {
        return `${yr}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`;
      }
      return `${yr}-${String(p1).padStart(2, '0')}-${String(p2).padStart(2, '0')}`;
    }

    // Month name: Nov 14, 2026 | Nov 14 | NOV14 | 14 Nov 2026 | 14-Nov-26 | 14 Nov | 14NOV
    m = s.match(/^([A-Za-zÀ-ÿ]{3,9})[\s\-]*(\d{1,2})(?:,?\s+(\d{2,4}))?$/);
    if (m) {
      const key = m[1].toLowerCase().slice(0, 4);
      const mon = MONTHS[key] || MONTHS[key.slice(0, 3)];
      if (mon) {
        const yr = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : (fallbackYear || String(new Date().getFullYear()));
        return `${yr}-${mon}-${m[2].padStart(2, '0')}`;
      }
    }

    m = s.match(/^(\d{1,2})[\s\-]*([A-Za-zÀ-ÿ]{3,9})(?:[\s\-]+(\d{2,4}))?$/);
    if (m) {
      const key = m[2].toLowerCase().slice(0, 4);
      const mon = MONTHS[key] || MONTHS[key.slice(0, 3)];
      if (mon) {
        const yr = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : (fallbackYear || String(new Date().getFullYear()));
        return `${yr}-${mon}-${m[1].padStart(2, '0')}`;
      }
    }

    return s;
  }

  function parseMoney(token) {
    let t = String(token || '').trim();
    if (!t) return null;
    let neg = false;
    if (/^\(.*\)$/.test(t)) {
      neg = true;
      t = t.slice(1, -1);
    }
    if (/DR$/i.test(t) || /^\s*-/.test(t)) {
      neg = true;
    }
    t = t.replace(/(?:TND|USD|EUR|GBP|CAD|C\$|CA\$|DT|[$€£]|CR|DR|\s|\+|-)/gi, '');
    // European / Tunisian comma decimals (2 or 3 decimal digits): 1.234,56 or 2500,000
    if (/,\d{2,3}$/.test(t) && (!t.includes('.') || t.lastIndexOf(',') > t.lastIndexOf('.'))) {
      t = t.replace(/\./g, '').replace(',', '.');
    } else {
      t = t.replace(/,/g, '');
    }
    if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
    const val = parseFloat(t);
    return neg ? -val : val;
  }

  const DATE_START_RX = /^(?:(?:\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2})|(?:\d{1,2}[\/\-.]\d{1,2}(?:[\/\-.]\d{2,4})?)|(?:[A-Za-zÀ-ÿ]{3,9}[\s\-]*\d{1,2}(?:,?\s+\d{2,4})?)|(?:\d{1,2}[\s\-]*[A-Za-zÀ-ÿ]{3,9}(?:[\s\-]+\d{2,4})?))(?=\s)/;
  const MONEY_TOKEN_RX = /(?:\(?[+-]?(?:[$€£]|CA\$|C\$|CAD|TND|USD|EUR|GBP|DT)?\s*(?:\d{1,3}(?:[ ,.]\d{3})+|\d+)(?:[.,]\d{2,3})\)?(?:\s*(?:CR|DR|CAD|TND|EUR|USD|GBP|DT))?)/gi;
  const NOISE_RX = /\b(opening balance|beginning balance|ending balance|closing balance|solde initial|solde final|solde precedent|ancien solde|nouveau solde|total mouvements|statement period|page \d+ of \d+|account number|routing number|total credits|total debits|rib\b|iban\b)\b/i;

  function parseTextRows(lines, sourceName) {
    const fallbackYear = inferStatementYear(lines);
    const txs = [];
    let prevBalance = null;

    for (const rawLine of lines) {
      const line = rawLine.replace(/\s+/g, ' ').trim();
      if (!line || NOISE_RX.test(line)) continue;

      const dm = line.match(DATE_START_RX);
      if (!dm) continue;

      const dateStr = normalizeDate(dm[0], fallbackYear);
      let rest = line.slice(dm[0].length).trim();

      // Strip optional second adjacent Value Date (Date Valeur)
      const dm2 = rest.match(DATE_START_RX);
      if (dm2) {
        rest = rest.slice(dm2[0].length).trim();
      }

      const moneyMatches = [...rest.matchAll(MONEY_TOKEN_RX)].filter((m) => /[.,]\d{2,3}/.test(m[0]));
      if (moneyMatches.length === 0) continue;

      const firstMoneyIdx = moneyMatches[0].index;
      const desc = rest.slice(0, firstMoneyIdx).trim().replace(/^[-–|]+\s*/, '');
      if (!desc) continue;

      let amount = null;
      let balance = null;

      if (moneyMatches.length >= 2) {
        amount = parseMoney(moneyMatches[moneyMatches.length - 2][0]);
        balance = parseMoney(moneyMatches[moneyMatches.length - 1][0]);
      } else {
        amount = parseMoney(moneyMatches[0][0]);
      }

      if (amount === null || Number.isNaN(amount)) continue;

      const amtToken = moneyMatches[moneyMatches.length >= 2 ? moneyMatches.length - 2 : 0][0];
      const hasExplicitSign = /^\s*[+-]/.test(amtToken) || /^\(.*\)$/.test(amtToken.trim()) || /(CR|DR)$/i.test(amtToken.trim());

      // Mathematical running-balance sign inference for unsigned Withdrawal/Deposit columns (RBC/TD/BMO/EU)
      if (!hasExplicitSign && amount > 0 && balance !== null && prevBalance !== null) {
        if (Math.abs((prevBalance - amount) - balance) < 0.05) {
          amount = -Math.abs(amount);
        } else if (Math.abs((prevBalance + amount) - balance) < 0.05) {
          amount = Math.abs(amount);
        }
      } else if (amount > 0 && !hasExplicitSign && /\b(debit|withdrawal|fee|purchase|aws|openai|figma|gusto|delta|uber|wework|wire out|frais|retrait|prelevement|paiement|sent|rogers|bell|telus|hydro|tim hortons)\b/i.test(desc)) {
        amount = -amount;
      }

      if (balance !== null && !Number.isNaN(balance)) {
        prevBalance = balance;
      }

      const debit = amount < 0 ? Math.abs(amount) : 0;
      const credit = amount > 0 ? amount : 0;

      txs.push({
        id: `${sourceName}-${txs.length}-${Math.random().toString(36).slice(2, 7)}`,
        date: dateStr,
        source: sourceName,
        description: desc,
        category: categorize(desc, amount),
        debit,
        credit,
        amount,
        balance,
        isDuplicate: false,
      });
    }
    return txs;
  }

  async function extractLinesFromPdf(arrayBuffer, password) {
    if (!global.pdfjsLib) {
      throw new Error('PDF.js library failed to load. Check internet connection.');
    }
    global.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const params = { data: arrayBuffer };
    if (password) params.password = password;

    const doc = await global.pdfjsLib.getDocument(params).promise;
    const allLines = [];

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const rows = [];

      for (const item of content.items) {
        const text = (item.str || '').trim();
        if (!text) continue;
        const x = item.transform[4];
        const y = item.transform[5];
        let row = rows.find((r) => Math.abs(r.y - y) <= 4.5);
        if (!row) {
          row = { y, items: [] };
          rows.push(row);
        }
        row.items.push({ x, text });
      }

      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        allLines.push(row.items.map((i) => i.text).join(' '));
      }
    }
    return { lines: allLines, pageCount: doc.numPages };
  }

  async function parsePdfFile(file, passwordProvider) {
    const buf = await file.arrayBuffer();
    try {
      const { lines, pageCount } = await extractLinesFromPdf(buf.slice(0));
      return { transactions: parseTextRows(lines, file.name), rawLines: lines, pageCount };
    } catch (err) {
      if (err && (err.name === 'PasswordException' || /password/i.test(err.message || '')) && typeof passwordProvider === 'function') {
        const pwd = await passwordProvider(file.name);
        if (!pwd) throw new Error('Password required to unlock PDF.');
        const { lines, pageCount } = await extractLinesFromPdf(buf.slice(0), pwd);
        return { transactions: parseTextRows(lines, file.name), rawLines: lines, pageCount };
      }
      throw err;
    }
  }

  function flagDuplicates(transactions) {
    const seen = new Set();
    for (const tx of transactions) {
      const key = `${tx.date}|${tx.description.toLowerCase().trim()}|${tx.amount.toFixed(2)}`;
      if (seen.has(key)) {
        tx.isDuplicate = true;
      } else {
        tx.isDuplicate = false;
        seen.add(key);
      }
    }
    return transactions;
  }

  global.LedgerMintParser = {
    CATEGORIES,
    categorize,
    getCustomRules,
    saveCustomRules,
    recategorizeAll,
    parsePdfFile,
    parseTextRows,
    flagDuplicates,
  };
})(window);
