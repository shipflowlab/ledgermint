(function (global) {
  'use strict';

  function csvEscape(val) {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function formatDate(isoDate, dateFormat) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate || '';
    if (dateFormat === 'MM/DD/YYYY') return `${m[2]}/${m[3]}/${m[1]}`;
    if (dateFormat === 'DD/MM/YYYY') return `${m[3]}/${m[2]}/${m[1]}`;
    return isoDate;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportStandardCSV(rows, dateFormat = 'YYYY-MM-DD') {
    const headers = ['Date', 'Source', 'Description', 'Category', 'Debit', 'Credit', 'Amount', 'Balance'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push([
        csvEscape(formatDate(r.date, dateFormat)),
        csvEscape(r.source),
        csvEscape(r.description),
        csvEscape(r.category),
        r.debit ? r.debit.toFixed(2) : '',
        r.credit ? r.credit.toFixed(2) : '',
        r.amount.toFixed(2),
        r.balance !== null && r.balance !== undefined ? r.balance.toFixed(2) : '',
      ].join(','));
    }
    downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), 'ledgermint_transactions.csv');
  }

  function exportQuickBooksCSV(rows, dateFormat = 'MM/DD/YYYY') {
    const lines = ['Date,Description,Amount'];
    for (const r of rows) {
      lines.push([
        csvEscape(formatDate(r.date, dateFormat)),
        csvEscape(r.description),
        r.amount.toFixed(2),
      ].join(','));
    }
    downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), 'ledgermint_quickbooks.csv');
  }

  function exportXeroCSV(rows, dateFormat = 'DD/MM/YYYY') {
    const lines = ['*Date,*Amount,Payee,Description,Reference'];
    for (const r of rows) {
      lines.push([
        csvEscape(formatDate(r.date, dateFormat)),
        r.amount.toFixed(2),
        csvEscape(r.description.split(' - ')[0]),
        csvEscape(r.description),
        csvEscape(r.category),
      ].join(','));
    }
    downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), 'ledgermint_xero.csv');
  }

  function exportSageCSV(rows, dateFormat = 'DD/MM/YYYY') {
    const lines = ['Date,Description,Amount,Reference'];
    for (const r of rows) {
      lines.push([
        csvEscape(formatDate(r.date, dateFormat)),
        csvEscape(r.description),
        r.amount.toFixed(2),
        csvEscape(r.category),
      ].join(','));
    }
    downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), 'ledgermint_sage.csv');
  }

  function exportJSON(rows, dateFormat = 'YYYY-MM-DD') {
    const payload = {
      exportedAt: new Date().toISOString(),
      count: rows.length,
      transactions: rows.map((r) => ({
        date: formatDate(r.date, dateFormat),
        source: r.source || '',
        description: r.description || '',
        category: r.category || '',
        debit: r.debit ? Number(r.debit.toFixed(2)) : 0,
        credit: r.credit ? Number(r.credit.toFixed(2)) : 0,
        amount: Number(r.amount.toFixed(2)),
        balance: r.balance !== null && r.balance !== undefined ? Number(r.balance.toFixed(2)) : null,
      })),
    };
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' }),
      'ledgermint_transactions.json'
    );
  }

  function exportExcelXLSX(rows, dateFormat = 'YYYY-MM-DD') {
    if (!global.XLSX) {
      throw new Error('SheetJS library failed to load.');
    }
    const txData = rows.map((r) => ({
      Date: formatDate(r.date, dateFormat),
      Source: r.source,
      Description: r.description,
      Category: r.category,
      Debit: r.debit || 0,
      Credit: r.credit || 0,
      Amount: r.amount,
      Balance: r.balance !== null && r.balance !== undefined ? r.balance : '',
    }));

    const catMap = {};
    for (const r of rows) {
      if (!catMap[r.category]) {
        catMap[r.category] = { Category: r.category, Count: 0, Credits: 0, Debits: 0, Net: 0 };
      }
      catMap[r.category].Count += 1;
      catMap[r.category].Credits += r.credit || 0;
      catMap[r.category].Debits += r.debit || 0;
      catMap[r.category].Net += r.amount;
    }

    const wb = global.XLSX.utils.book_new();
    const wsTx = global.XLSX.utils.json_to_sheet(txData);
    const wsCat = global.XLSX.utils.json_to_sheet(Object.values(catMap));
    global.XLSX.utils.book_append_sheet(wb, wsTx, 'Transactions');
    global.XLSX.utils.book_append_sheet(wb, wsCat, 'Category Summary');
    global.XLSX.writeFile(wb, 'ledgermint_statements.xlsx');
  }

  global.LedgerMintExporter = {
    exportStandardCSV,
    exportQuickBooksCSV,
    exportXeroCSV,
    exportSageCSV,
    exportJSON,
    exportExcelXLSX,
  };
})(window);
