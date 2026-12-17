export const fields = ['date', 'revenue', 'product', 'category', 'quantity'];

const aliases = {
  date: [
    'date', 'timestamp', 'salesdate', 'transactiondate', 'orderdate',
    'invoicedate', 'billdate', 'day', 'period',
  ],
  revenue: [
    'revenue', 'totalsales', 'salesamount', 'totalrevenue', 'netrevenue',
    'netsales', 'totalamount', 'netamount', 'amount', 'total', 'sales',
    'value', 'credit', 'price', 'rate',
  ],
  product: [
    'productid', 'productname', 'product', 'itemid', 'itemname', 'item',
    'sku', 'itemcode', 'particulars', 'name',
  ],
  category: [
    'category', 'productcategory', 'segment', 'department', 'group',
    'storeid', 'store', 'branch', 'region',
  ],
  quantity: [
    'unitssold', 'quantity', 'qty', 'units', 'salesquantity', 'demand',
    'pieces', 'pices', 'pcs', 'sold',
  ],
};

const norm = x => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function autoMap(headers) {
  const normHeaders = headers.map(norm);
  const used = new Set();

  const findCol = field => {
    const list = aliases[field];
    // 1. Exact normalized match
    for (const a of list) {
      const idx = normHeaders.findIndex((h, i) => !used.has(i) && h === a);
      if (idx >= 0) {
        used.add(idx);
        return idx;
      }
    }
    // 2. Partial substring match
    for (const a of list) {
      const idx = normHeaders.findIndex((h, i) => !used.has(i) && h.includes(a));
      if (idx >= 0) {
        used.add(idx);
        return idx;
      }
    }
    return -1;
  };

  return Object.fromEntries(fields.map(f => [f, findCol(f)]));
}

export function parseCSV(text) {
  let out = [], row = [], cell = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"' && cell === '') {
      quoted = true;
    } else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (quoted) throw Error('Unclosed quoted CSV field.');
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out;
}

function value(c) {
  if (c === null || c === undefined) return '';
  if (c instanceof Date && !Number.isNaN(c.getTime())) return c.toISOString().slice(0, 10);
  if (typeof c === 'object') {
    if ('result' in c) return value(c.result);
    if ('text' in c) return c.text;
    if (c.richText) return c.richText.map(x => x.text).join('');
    return '';
  }
  return c;
}

function findHeaderRow(rows) {
  const keywords = ['date', 'timestamp', 'item', 'product', 'sku', 'unit', 'sales', 'qty', 'quantity', 'revenue', 'amount', 'store', 'category'];
  let bestRow = 0;
  let bestScore = -1;
  const limit = Math.min(20, rows.length);
  for (let i = 0; i < limit; i++) {
    const vals = rows[i].map(v => String(v ?? '').trim().toLowerCase()).filter(Boolean);
    if (vals.length < 2) continue;
    const score = vals.reduce((acc, v) => acc + (keywords.some(k => v.includes(k)) ? 3 : 0), 0) + vals.length;
    if (score > bestScore) {
      bestScore = score;
      bestRow = i;
    }
  }
  return bestRow;
}

export async function readFile(file) {
  if (file.size > 15 * 1024 * 1024) throw Error('Choose a file smaller than 15 MB.');
  let rows;
  if (/\.csv$/i.test(file.name)) {
    rows = parseCSV(await file.text());
  } else if (/\.xlsx$/i.test(file.name)) {
    const { default: ExcelJS } = await import('exceljs');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const ws = book.getWorksheet('Sales Register') || book.worksheets[0];
    if (!ws) throw Error('No worksheet found.');
    if (ws.rowCount > 50001 || ws.columnCount > 200) throw Error('Maximum 50,000 records and 200 columns.');
    rows = [];
    for (let i = 1; i <= ws.rowCount; i++) {
      rows.push(Array.from({ length: ws.columnCount }, (_, j) => value(ws.getRow(i).getCell(j + 1).value)));
    }
  } else {
    throw Error('Select a .csv or .xlsx file for browser analytics.');
  }

  rows = rows.filter(r => r.some(c => String(c ?? '').trim()));
  if (rows.length < 2) throw Error('Include a header and at least one record.');
  if (rows.length > 50001) throw Error('Maximum 50,000 records.');

  const headerIdx = findHeaderRow(rows);
  const headers = rows[headerIdx].map((v, i) => String(v ?? '').trim() || `Column ${i + 1}`);
  return { name: file.name, headers, rows: rows.slice(headerIdx + 1) };
}

export function validDate(s) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
    new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s
  );
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function dateValue(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  // Excel serial date number
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(v ?? '').trim();
  if (!s) return null;

  // YYYY-MM-DD (with optional time)
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const out = `${iso[1]}-${pad2(iso[2])}-${pad2(iso[3])}`;
    if (validDate(out)) return out;
  }

  // DD-MM-YYYY or DD/MM/YYYY (default to DD-MM-YYYY for Indian/Tally formats unless middle > 12)
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmy) {
    let a = Number(dmy[1]), b = Number(dmy[2]), y = Number(dmy[3]);
    if (y < 100) y += 2000;
    let day = a, month = b;
    if (b > 12 && a <= 12) {
      month = a;
      day = b;
    }
    const out = `${y}-${pad2(month)}-${pad2(day)}`;
    if (validDate(out)) return out;
  }

  // Fallback: natural language dates like "15 Jan 2026"
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const out = `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
    if (validDate(out)) return out;
  }

  return null;
}

function cleanNumber(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = String(v ?? '')
    .replace(/[$₹€£,]/g, '')
    .replace(/\b(rs\.?|inr|usd|pcs|nos|units|mtr|kgs?|fts?|ft|ltr|litre|pieces|pices)\b/gi, '')
    .trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function recordsFrom(raw, map) {
  const effectiveMap = { ...map };
  if (effectiveMap.revenue < 0 && effectiveMap.quantity >= 0) {
    effectiveMap.revenue = effectiveMap.quantity;
  }
  if (effectiveMap.date < 0 || effectiveMap.revenue < 0) {
    throw Error('Could not detect Date and Sales/Revenue columns.');
  }

  const records = [];
  for (const row of raw.rows) {
    const get = f => (effectiveMap[f] >= 0 ? row[effectiveMap[f]] : null);
    const dt = dateValue(get('date'));
    const revNum = cleanNumber(get('revenue'));
    if (!dt || revNum === null) continue;

    const r = { date: dt, revenue: revNum.toFixed(2) };

    for (const f of ['product', 'category']) {
      const val = String(get(f) ?? '').trim();
      if (val) r[f] = val;
    }

    const qtyNum = cleanNumber(get('quantity'));
    if (qtyNum !== null && Number.isSafeInteger(Math.round(qtyNum))) {
      r.quantity = Math.round(qtyNum);
    }

    records.push(r);
  }

  if (!records.length) {
    throw Error('No valid sales rows found in this file.');
  }

  return records;
}

export function bounds(records) {
  return records.reduce(
    (a, r) => [r.date < a[0] ? r.date : a[0], r.date > a[1] ? r.date : a[1]],
    [records[0].date, records[0].date]
  );
}

export const demo = {
  currency: 'INR',
  coverage_start: '2026-01-01',
  coverage_end: '2026-03-31',
  coverage_complete: true,
  records: [
    { date: '2026-01-15', revenue: '130000.00', product: 'Laptop', category: 'Electronics', quantity: 2 },
    { date: '2026-02-15', revenue: '170000.00', product: 'Laptop', category: 'Electronics', quantity: 3 },
    { date: '2026-03-15', revenue: '180000.00', product: 'Furniture', category: 'Office', quantity: 5 },
  ],
};