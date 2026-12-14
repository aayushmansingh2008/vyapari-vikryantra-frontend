import './style.css';
import { api, download } from './api.js';
import { fields, autoMap, readFile, recordsFrom, bounds, validDate, demo } from './data.js';

const $ = s => document.querySelector(s), app = $('#app');

const state = {
  user: null,
  page: 'dashboard',
  dataset: null,
  source: '',
  demo: false,
  raw: null,
  map: {},
  period: 'monthly',
  from: '',
  to: '',
  result: null,
  loading: false,
  version: 0,
  authMode: 'login',
  // Unified AI Forecast state (shared across Data Studio & AI Forecasting)
  salesFile: null,
  stockFile: null,
  forecastSourceType: 'standard',
  forecastMeta: { company_name: '', gstin: '', contact_number: '', email: '', address: '' },
  forecast: null,
  forecastLoading: false,
  forecastError: '',
};

const charts = {
  historical_sales: 'Historical sales',
  revenue_comparison: 'Revenue comparison',
  growth_decline: 'Growth & decline',
  cumulative_revenue: 'Cumulative revenue',
  product_revenue: 'Product revenue',
  product_quantity: 'Product quantity',
  category_distribution: 'Category distribution',
};

const sections = ['summary', 'historical', 'growth', 'products', 'categories'];

const nav = [
  ['dashboard', 'Overview', 'grid'],
  ['data', 'Data studio', 'upload'],
  ['sales', 'Sales analytics', 'trend'],
  ['products', 'Product performance', 'box'],
  ['forecast', 'AI forecasting', 'spark'],
  ['insights', 'Business insights', 'trend'],
  ['reports', 'Reports & exports', 'file'],
  ['settings', 'Account', 'user'],
];

const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  trend: 'M3 17l6-6 4 4 8-9m-6 0h6v6',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10',
  spark: 'M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z',
  file: 'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  logout: 'M10 4H4v16h6 M10 12h11m-5-5 5 5-5 5',
  check: 'M4 12l5 5L20 6',
};

const icon = n =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n] || paths.grid}"/></svg>`;

const esc = v =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const label = s => String(s).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

const brand = () =>
  `<div class="brand"><span class="mark">${icon('trend')}</span><span>Vyapari Vikryantra<span class="brand-dot">.</span><small>BUSINESS INTELLIGENCE</small></span></div>`;

const button = (text, action, cls = 'primary', symbol = '') =>
  `<button type="button" class="btn ${cls}" data-action="${action}">${symbol ? icon(symbol) : ''}${text}</button>`;

function notify(msg, isError = false) {
  const n = $('#notice');
  n.textContent = msg;
  n.className = 'visible ' + (isError ? 'error' : '');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (n.className = ''), 6500);
}

function error(e) {
  if (e.status === 401) {
    reset();
    state.user = null;
    render();
    notify('Your session has expired. Sign in again.', true);
  } else {
    notify(e.message || String(e), true);
  }
}

function reset() {
  Object.assign(state, {
    dataset: null,
    raw: null,
    result: null,
    source: '',
    demo: false,
    from: '',
    to: '',
    page: 'dashboard',
    loading: false,
    salesFile: null,
    stockFile: null,
    forecast: null,
    forecastLoading: false,
    forecastError: '',
  });
  state.version++;
}

function format(v, kind, currency = state.dataset?.currency || 'INR') {
  if (v === null || v === undefined || v === '') return '—';
  if (['currency', 'percent', 'number', 'integer', 'decimal'].includes(kind) && /^-?\d+(\.\d+)?$/.test(String(v))) {
    const [a, b] = String(v).split('.');
    const neg = a.startsWith('-');
    let digits = neg ? a.slice(1) : a;
    const end = digits.slice(-3), prefix = digits.slice(0, -3);
    digits = (prefix ? prefix.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + end;
    const dec = kind === 'currency' ? (b || '').padEnd(2, '0') : b;
    const num = (neg ? '-' : '') + digits + (dec ? '.' + dec : '');
    return kind === 'currency' ? (currency === 'INR' ? '₹' : currency + ' ') + num : kind === 'percent' ? num + '%' : num;
  }
  return String(v);
}

function numFmt(v) {
  if (v === null || v === undefined || v === '') return 'N/A';
  if (typeof v === 'number') return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v);
  return String(v);
}

function username() {
  return state.user?.username || state.user?.user?.username || 'Analyst';
}

function shell() {
  return `<div class="layout"><aside><div class="aside-top">${brand()}<div class="workspace"><span class="avatar small">V</span><div><b>Business workspace</b><small>Analytics &amp; AI suite</small></div></div><div class="nav-label">WORKSPACE</div><nav>${nav
    .map(
      ([id, name, symbol]) =>
        `<button class="nav ${state.page === id ? 'active' : ''}" data-page="${id}">${icon(symbol)}<span>${name}</span>${
          state.page === id ? '<span class="nav-dot"></span>' : ''
        }</button>`
    )
    .join('')}</nav></div><div class="aside-bottom"><div class="privacy"><span class="live-dot"></span> Secure session<small>Private, in-browser workspace</small></div><button class="nav" data-action="logout">${icon(
    'logout'
  )} Sign out</button></div></aside><main><header class="topbar"><button class="menu" data-action="menu" aria-label="Toggle navigation">☰</button><div class="crumb">Workspace <span>/</span> <b>${esc(
    nav.find(x => x[0] === state.page)?.[1]
  )}</b></div><div class="user"><span class="connection"><i></i> Connected</span><span class="avatar">${esc(
    username().slice(0, 1).toUpperCase()
  )}</span><span class="username">${esc(username())}</span></div></header><div class="content" id="content"></div><footer>Vyapari Vikryantra · Business Intelligence <span>Powered by your data</span></footer></main></div>`;
}

function auth() {
  return `<div class="auth-layout"><section class="auth-hero">${brand()}<div class="hero-body"><span class="eyebrow light">YOUR BUSINESS, IN FOCUS</span><h1>Clarity today.<br>Confidence<br><em>tomorrow.</em></h1><p>Turn scattered sales data into decisions that move your business forward.</p><div class="hero-graphic"><div class="hero-graphic-top"><div><small>BUSINESS INTELLIGENCE</small><strong>Know your numbers.</strong></div><span class="tag">LIVE ANALYTICS</span></div><svg viewBox="0 0 420 125" aria-hidden="true"><defs><linearGradient id="grad" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FACC15" stop-opacity=".35"/><stop offset="1" stop-color="#EA580C" stop-opacity="0"/></linearGradient></defs><path d="M0 25H420M0 60H420M0 95H420" stroke="#ffffff" stroke-opacity=".12"/><path d="M0 106L52 93 105 99 157 61 210 69 262 37 315 46 367 14 420 4V125H0Z" fill="url(#grad)"/><path d="M0 106L52 93 105 99 157 61 210 69 262 37 315 46 367 14 420 4" fill="none" stroke="#FACC15" stroke-width="3"/></svg><small>Illustrative visualization · not actual business data</small></div></div><div class="hero-footer">ANALYZE &nbsp; / &nbsp; UNDERSTAND &nbsp; / &nbsp; GROW</div></section><section class="auth-side"><div class="auth-mobile">${brand()}</div><form id="authForm" class="auth-form"><span class="eyebrow">WELCOME ${
    state.authMode === 'login' ? 'BACK' : 'ABOARD'
  }</span><h2>${
    state.authMode === 'login' ? 'Sign in to Vyapari Vikryantra' : 'Create your account'
  }</h2><p>${
    state.authMode === 'login'
      ? 'Enter your credentials to access your workspace.'
      : 'Set up a secure business analytics workspace.'
  }</p><label>Username<input name="username" required minlength="3" maxlength="30" pattern="[A-Za-z0-9_]+" autocomplete="username" placeholder="Your username"></label><label>Password<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="${
    state.authMode === 'login' ? 'current-password' : 'new-password'
  }" placeholder="At least 8 characters"></label>${
    state.authMode === 'register'
      ? '<label>Confirm password<input name="confirmation" type="password" required autocomplete="new-password" placeholder="Repeat password"></label>'
      : ''
  }<p class="form-error" id="authError" role="alert"></p><button class="btn primary wide" type="submit">${
    state.authMode === 'login' ? 'Sign in' : 'Create account'
  } ${icon('arrow')}</button><p class="auth-switch">${
    state.authMode === 'login' ? 'New to Vyapari Vikryantra?' : 'Already registered?'
  } <button type="button" class="link" data-action="switch-auth">${
    state.authMode === 'login' ? 'Create an account' : 'Sign in'
  }</button></p><div class="auth-security">${icon('check')} Secure session-based authentication</div></form></section></div>`;
}

function heading(k, title, sub, action = '') {
  return `<div class="heading"><div><span class="eyebrow">${k}</span><h1>${title}</h1><p>${sub}</p></div>${action}</div>`;
}

function empty() {
  return `<div class="panel empty"><span class="empty-icon">${icon(
    'upload'
  )}</span><h2>Bring your data to life.</h2><p>Import your sales spreadsheet once to populate historical analytics, KPIs, and AI demand forecasts together.</p><div class="actions">${button(
    'Import sales data',
    'go-data',
    'primary',
    'upload'
  )}${button('Try sample data', 'demo', 'secondary')}</div></div>`;
}

function filters() {
  const d = state.dataset;
  return `<div class="panel filter"><div class="source"><span class="dataset-icon">${icon('file')}</span><div><b>${esc(
    state.source
  )}</b><small>${d.records.length.toLocaleString('en-IN')} records · ${esc(d.currency)}${
    state.demo ? ' · Sample data' : ''
  }</small></div></div><form id="filters"><label>From<input type="date" name="from" min="${
    d.coverage_start
  }" max="${d.coverage_end}" value="${state.from}" required></label><label>To<input type="date" name="to" min="${
    d.coverage_start
  }" max="${d.coverage_end}" value="${state.to}" required></label><label>Group by<select name="period">${[
    'daily',
    'weekly',
    'monthly',
    'yearly',
  ]
    .map(p => `<option ${p === state.period ? 'selected' : ''}>${p}</option>`)
    .join('')}</select></label><button class="btn primary" type="submit" ${
    state.loading ? 'disabled' : ''
  }>Apply</button></form></div>${
    !d.coverage_complete
      ? '<div class="inline-alert">Coverage is incomplete. Missing periods must not be interpreted as zero sales.</div>'
      : ''
  }${
    state.demo
      ? '<div class="inline-alert sample">Sample dataset · all displayed metrics are calculated from example records, not your business.</div>'
      : ''
  }`;
}

function chartCard(id) {
  const c = state.result?.charts?.[id];
  if (!c) return '';
  return `<article class="panel chart-card"><div class="panel-head"><div><span class="eyebrow">VISUAL ANALYSIS</span><h3>${esc(
    c.title || charts[id]
  )}</h3></div><button type="button" class="btn subtle" data-download="png" data-chart="${id}" title="Download PNG">PNG</button></div>${
    c.message ? `<p class="chart-note">${esc(c.message)}</p>` : ''
  }<div class="plot" data-plot="${id}" aria-label="${esc(c.title)}"></div></article>`;
}

function table(t) {
  if (!t) return '';
  return `<section class="panel table-panel"><div class="panel-head"><div><span class="eyebrow">DATA BREAKDOWN</span><h3>${esc(
    t.title || 'Results'
  )}</h3></div><span class="muted">${(t.rows || []).length.toLocaleString('en-IN')} rows</span></div>${
    t.message ? `<p class="chart-note">${esc(t.message)}</p>` : ''
  }<div class="table-scroll"><table><thead><tr>${(t.columns || [])
    .map(c => `<th>${esc(c.label || c.key)}</th>`)
    .join('')}</tr></thead><tbody>${(t.rows || [])
    .map(
      r =>
        `<tr>${(t.columns || [])
          .map(
            c =>
              `<td class="${c.format === 'percent' && Number(r[c.key]) < 0 ? 'negative' : ''}">${esc(
                format(r[c.key], c.format)
              )}</td>`
          )
          .join('')}</tr>`
    )
    .join('')}</tbody></table></div></section>`;
}

function kpis() {
  return `<div class="kpis">${Object.values(state.result?.kpis || {})
    .map(
      (k, i) =>
        `<article class="panel kpi"><div class="kpi-top"><span>${esc(k.label)}</span><span class="kpi-icon">${icon(
          ['trend', 'grid', 'trend', 'trend', 'spark'][i % 5]
        )}</span></div><strong class="${k.direction === 'negative' ? 'negative' : ''}">${esc(
          format(k.value, k.unit)
        )}</strong><small>${esc(k.subtitle || '')}${k.status === 'partial' ? ' · Partial coverage' : ''}</small></article>`
    )
    .join('')}</div>`;
}

function analytics() {
  const page = state.page;
  const titles = {
    dashboard: ['BUSINESS OVERVIEW', 'Overview', 'Your business performance at a glance.'],
    sales: ['SALES INTELLIGENCE', 'Sales analytics', 'Understand revenue trends and period-over-period growth.'],
    products: ['PERFORMANCE INTELLIGENCE', 'Product performance', 'Discover how products and categories contribute to revenue.'],
  };
  let html = heading(...titles[page], button('Import data', 'go-data', 'primary', 'upload'));
  if (!state.dataset) return html + empty();
  html += filters();
  if (state.loading)
    return (
      html +
      '<div class="panel empty"><div class="spinner"></div><h3>Analyzing your data…</h3><p>Calculating business metrics on the backend.</p></div>'
    );
  if (!state.result)
    return (
      html +
      `<div class="panel empty"><h3>No analysis available</h3><p>Check the error message, then retry.</p>${button(
        'Retry analysis',
        'refresh'
      )}</div>`
    );
  const r = state.result;
  if (r.warnings?.length) html += `<div class="inline-alert">${r.warnings.map(esc).join(' · ')}</div>`;
  if (page === 'dashboard') html += kpis();
  const ids =
    page === 'products'
      ? ['product_revenue', 'product_quantity', 'category_distribution']
      : page === 'sales'
        ? ['historical_sales', 'revenue_comparison', 'growth_decline', 'cumulative_revenue']
        : [
            'historical_sales',
            'category_distribution',
            'revenue_comparison',
            'growth_decline',
            'cumulative_revenue',
            'product_revenue',
            'product_quantity',
          ];
  html += `<div class="chart-grid">${ids.map(chartCard).join('')}</div>`;
  const tables = Object.entries(r.tables || {}).filter(([k]) =>
    page === 'products' ? k !== 'historical_comparison' : page === 'sales' ? k === 'historical_comparison' : true
  );
  return html + tables.map(([, t]) => table(t)).join('');
}

function dataPage() {
  const r = state.raw;
  return (
    heading(
      'DATA MANAGEMENT',
      'Data studio',
      'Upload your sales file once to power both Historical Analytics and Amazon Chronos-2 AI Forecasting.',
      button('Try sample data', 'demo', 'secondary')
    ) +
    `<div class="panel upload-panel"><label class="drop" id="drop"><span class="empty-icon">${icon(
      'upload'
    )}</span><strong>Choose or drop a sales file</strong><small>CSV or XLSX · powers Overview, Analytics &amp; AI Forecasting together</small><input type="file" id="file" accept=".csv,.xlsx,.xls"><span class="btn secondary">Browse files</span></label><div class="actions"><button type="button" class="link" data-action="template">Download CSV template ↓</button><button type="button" class="link" data-action="stock-template">Download stock &amp; pricing template ↓</button></div></div>${
      r
        ? `<form id="importForm" class="panel import-panel"><div class="panel-head"><div><span class="eyebrow">STEP 02 · UNIFIED PIPELINE</span><h3>${esc(
            r.name
          )}</h3><p>${r.rows.length.toLocaleString(
            'en-IN'
          )} records detected · will populate Analytics &amp; AI Forecast</p></div>${
            state.salesFile
              ? `${button('Auto-Detect & Analyze All', 'auto-analyze', 'primary', 'spark')}`
              : ''
          }</div><div class="mapping">${fields
            .map(
              f =>
                `<label>${label(f)} ${['date', 'revenue'].includes(f) ? '*' : '(optional)'}<select name="${f}"><option value="-1">Not mapped</option>${r.headers
                  .map((h, i) => `<option value="${i}" ${state.map[f] === i ? 'selected' : ''}>${esc(h)}</option>`)
                  .join('')}</select></label>`
            )
            .join('')}</div><div class="mapping"><label>Currency<select name="currency"><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select></label><label>Coverage start<input type="date" name="start"></label><label>Coverage end<input type="date" name="end"></label></div><p class="muted">Leave both dates blank to use first and last transaction dates. Specify the full reporting period if known.</p><label class="check"><input type="checkbox" name="complete" checked> I confirm all sales for this coverage period are included.</label><div class="table-scroll"><table><thead><tr>${r.headers
            .map(h => `<th>${esc(h)}</th>`)
            .join('')}</tr></thead><tbody>${r.rows
            .slice(0, 5)
            .map(row => `<tr>${r.headers.map((_, i) => `<td>${esc(row[i])}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div><p class="form-error" id="importError"></p><div class="actions"><button type="submit" class="btn primary">Validate &amp; Analyze Everything ${icon(
            'arrow'
          )}</button></div></form>`
        : ''
    }${
      state.dataset || state.forecast
        ? `<div class="panel current"><h3>Active workspace data</h3><p>${esc(
            state.source || state.salesFile?.name || 'Active file'
          )}${
            state.dataset ? ` · ${state.dataset.records.length.toLocaleString('en-IN')} historical records` : ''
          }${state.forecast ? ' · AI Forecast ready' : ''}</p>${button('Clear dataset', 'clear', 'secondary')}</div>`
        : ''
    }`
  );
}

function renderForecastResults() {
  const data = state.forecast;
  if (!data) return '';
  const user = data.user || {};
  const cfg = data.config || {};
  const k = data.kpis;
  const hasCompany = ['company_name', 'gstin', 'contact_number', 'email', 'address'].some(key => user[key]);
  const totalExpected = (data.store_weekly_forecast || []).reduce((sum, r) => sum + (Number(r.store_expected_sales) || 0), 0);
  const maxWeekVal = Math.max(
    1,
    ...(data.store_weekly_forecast || []).map(r => Math.max(Number(r.store_expected_sales) || 0, Number(r.store_safety_stock) || 0))
  );

  let html = '';
  if (hasCompany) {
    html += `<div class="forecast-company"><div><span class="eyebrow light">PREPARED FOR</span><h2>${esc(
      user.company_name || 'Business Forecast'
    )}</h2><p>${esc(
      [
        user.gstin && 'GSTIN: ' + user.gstin,
        user.contact_number && 'Contact: ' + user.contact_number,
        user.email && 'Email: ' + user.email,
        user.address,
      ]
        .filter(Boolean)
        .join(' · ')
    )}</p></div><span class="forecast-pill">AMAZON CHRONOS-2</span></div>`;
  }

  html += `<div class="actions forecast-downloads"><button type="button" class="btn primary" data-forecast-export="pdf">${icon(
    'file'
  )} Download Forecast PDF</button><button type="button" class="btn secondary" data-forecast-export="excel">Download Forecast Excel (.xlsx)</button><button type="button" class="btn secondary" data-action="forecast-ids-template">Stock template with forecasted IDs</button></div>`;

  // Forecast KPIs
  const cards = [
    ['Backtest Accuracy', cfg.backtest_accuracy_pct == null ? 'N/A' : numFmt(cfg.backtest_accuracy_pct) + '%', 'Historical validation'],
    ['Expected 4-Wk Demand', numFmt(totalExpected) + ' units', `${(data.reorder_plan || []).length} tracked SKUs`],
  ];
  if (k) {
    cards.push(
      ['Total Reorder Cost', format(k.total_reorder_cost, 'currency'), 'Working capital needed'],
      ['Expected Revenue', format(k.total_expected_revenue, 'currency'), 'Projected 28-day sales'],
      ['Expected Gross Profit', format(k.total_expected_profit, 'currency'), `Margin: ${k.overall_profit_margin_pct == null ? 'N/A' : numFmt(k.overall_profit_margin_pct) + '%'}`]
    );
  }
  html += `<div class="kpis forecast-financial">${cards
    .map(
      ([lbl, val, sub], i) =>
        `<article class="panel kpi"><div class="kpi-top"><span>${esc(lbl)}</span><span class="kpi-icon">${icon(
          ['spark', 'box', 'trend', 'trend', 'grid'][i % 5]
        )}</span></div><strong>${esc(val)}</strong><small>${esc(sub)}</small></article>`
    )
    .join('')}</div>`;

  if (!k) {
    html += `<div class="inline-alert">Financial &amp; reorder budget metrics require a matching Current Stock &amp; Pricing file. Download the ID template above, fill in stock/cost/sale prices, and re-run to unlock unit economics.</div>`;
  }

  // Weekly Demand Visual Bars
  if (data.store_weekly_forecast?.length) {
    html += `<div class="panel forecast-chart"><div class="panel-head"><div><span class="eyebrow">4-WEEK TRAJECTORY</span><h3>Weekly Expected Demand vs. P90 Safety Stock</h3></div><span class="forecast-pill">28-DAY HORIZON</span></div><div class="forecast-legend"><span><i class="series-0"></i> Expected Sales (Units)</span><span><i class="series-1"></i> 90th-Percentile Safety Stock</span></div><div class="forecast-bars">${data.store_weekly_forecast
      .map(w => {
        const expH = Math.round(((Number(w.store_expected_sales) || 0) / maxWeekVal) * 100);
        const safeH = Math.round(((Number(w.store_safety_stock) || 0) / maxWeekVal) * 100);
        return `<div class="forecast-week"><div class="forecast-bar-group"><div class="forecast-bar-wrap"><span>${numFmt(
          w.store_expected_sales
        )}</span><div class="forecast-bar series-0" style="height:${expH}%"></div></div><div class="forecast-bar-wrap"><span>${numFmt(
          w.store_safety_stock
        )}</span><div class="forecast-bar series-1" style="height:${safeH}%"></div></div></div><small>${esc(
          String(w.timestamp || '').slice(0, 10)
        )}</small></div>`;
      })
      .join('')}</div></div>`;
  }

  // Inventory & Profitability Table (when stock file provided)
  if (k && data.items?.length) {
    html += `<section class="panel table-panel"><div class="panel-head"><div><span class="eyebrow">UNIT ECONOMICS &amp; REORDER</span><h3>Inventory &amp; Profitability Plan</h3></div><span class="muted">${
      data.items.length
    } products</span></div><div class="table-scroll"><table><thead><tr><th>Product ID</th><th>Current Stock</th><th>Target Stock</th><th>Order Units</th><th>Decision</th><th>Order Cost</th><th>Expected Revenue</th><th>Gross Profit</th><th>Margin (%)</th></tr></thead><tbody>${data.items
      .map(r => {
        const isReorder = String(r.status || '').toLowerCase().includes('reorder') || Number(r.units_to_order) > 0;
        return `<tr><td><b>${esc(r.item_id)}</b></td><td>${esc(numFmt(r.current_stock))}</td><td>${esc(
          numFmt(r.target_stock)
        )}</td><td><b>${esc(numFmt(r.units_to_order))}</b></td><td><span class="forecast-status ${
          isReorder ? 'reorder' : 'hold'
        }">${esc(r.status || (isReorder ? 'REORDER NOW' : 'HOLD'))}</span></td><td>${esc(
          format(r.order_cost, 'currency')
        )}</td><td>${esc(format(r.expected_revenue, 'currency'))}</td><td>${esc(
          format(r.expected_profit, 'currency')
        )}</td><td>${esc(numFmt(r.profit_margin_pct))}%</td></tr>`;
      })
      .join('')}</tbody></table></div></section>`;
  }

  // Reorder Demand Table
  if (data.reorder_plan?.length) {
    html += `<section class="panel table-panel"><div class="panel-head"><div><span class="eyebrow">CHRONOS-2 DEMAND</span><h3>4-Week Reorder Demand by Product</h3></div><span class="muted">${
      data.reorder_plan.length
    } products</span></div><div class="table-scroll"><table><thead><tr><th>Product ID</th><th>Expected 4-Wk Demand</th><th>90th-Percentile Safety Stock</th></tr></thead><tbody>${data.reorder_plan
      .map(
        r =>
          `<tr><td><b>${esc(r.item_id)}</b></td><td>${esc(numFmt(r.Expected_4Wk_Demand))}</td><td>${esc(
            numFmt(r.Safe_stock90pct)
          )}</td></tr>`
      )
      .join('')}</tbody></table></div></section>`;
  }

  // Backtesting Table
  if (data.backtest?.length) {
    html += `<section class="panel table-panel"><div class="panel-head"><div><span class="eyebrow">MODEL VALIDATION</span><h3>Historical Backtest Accuracy</h3></div><span class="muted">${
      data.backtest.length
    } products</span></div><div class="table-scroll"><table><thead><tr><th>Product ID</th><th>Actual Sales</th><th>Chronos Predicted</th><th>Accuracy (%)</th></tr></thead><tbody>${data.backtest
      .map(
        r =>
          `<tr><td><b>${esc(r.item_id)}</b></td><td>${esc(numFmt(r.Actual_Sales))}</td><td>${esc(
            numFmt(r.Chronos_Pred)
          )}</td><td>${esc(numFmt(r['accuracy_%']))}%</td></tr>`
      )
      .join('')}</tbody></table></div></section>`;
  }

  return html;
}

function forecast() {
  const m = state.forecastMeta;
  let html = heading(
    'PREDICTIVE INTELLIGENCE',
    'AI forecasting',
    'Amazon Chronos-2 foundation model demand projections, P90 safety stock, and working capital optimization.'
  );

  html += `<form id="forecastForm" class="panel report-form forecast-form"><fieldset ${
    state.forecastLoading ? 'disabled' : ''
  }><div class="panel-head"><div><span class="eyebrow">01 · INPUT DATASETS</span><h3>Configure Forecast Run</h3></div>${
    state.salesFile
      ? `<span class="forecast-pill">Loaded: ${esc(state.salesFile.name)}</span>`
      : '<span class="muted">Upload sales file here or in Data Studio</span>'
  }</div><div class="mapping two"><label>Sales file format<select name="source_type"><option value="standard" ${
    state.forecastSourceType === 'standard' ? 'selected' : ''
  }>Standard CSV / Excel</option><option value="tally" ${
    state.forecastSourceType === 'tally' ? 'selected' : ''
  }>Tally ERP Excel</option></select></label><label>Historical sales file ${
    state.salesFile ? `(Active: ${esc(state.salesFile.name)})` : '*'
  }<input type="file" name="sales" accept=".csv,.xlsx,.xls"><small>${
    state.salesFile
      ? 'Already loaded from workspace — choose a file only to replace it.'
      : 'Date, Product ID, Units Sold (or Tally sales register).'
  }</small></label></div><div class="mapping two"><label>Current stock &amp; pricing (optional)<input type="file" name="stock" accept=".csv,.xlsx,.xls"><small>${
    state.stockFile
      ? `Active: ${esc(state.stockFile.name)}`
      : 'Product ID, Current Stock, Cost Price, Sale Price for Rupee reorder & profit math.'
  }</small></label><div class="actions" style="margin-top:24px"><button type="button" class="btn secondary" data-action="stock-template">Download blank stock template</button></div></div><div class="forecast-divider"></div><div class="panel-head"><div><span class="eyebrow">02 · OPTIONAL REPORT HEADER</span><h3>Company Details</h3></div></div><div class="mapping"><label>Company name<input name="company_name" maxlength="100" value="${esc(
    m.company_name
  )}" placeholder="Your business name"></label><label>GSTIN<input name="gstin" maxlength="15" value="${esc(
    m.gstin
  )}" placeholder="15-character GSTIN"></label><label>Contact number<input name="contact_number" maxlength="32" value="${esc(
    m.contact_number
  )}"></label><label>Email<input name="email" type="email" maxlength="100" value="${esc(
    m.email
  )}"></label><label>Business address<input name="address" maxlength="150" value="${esc(
    m.address
  )}"></label></div><div class="actions"><button type="submit" class="btn primary">${icon(
    'spark'
  )} ${state.forecast ? 'Re-run AI Forecast' : 'Generate AI Forecast'}</button></div></fieldset>${
    state.forecastLoading
      ? '<div class="forecast-progress"><div class="spinner"></div><p>Running Amazon Chronos-2 forecasting &amp; historical analytics…</p></div>'
      : ''
  }${state.forecastError ? `<p class="form-error">${esc(state.forecastError)}</p>` : ''}</form>`;

  if (state.forecastLoading && !state.forecast) {
    html += `<div class="panel empty"><div class="spinner"></div><h3>Generating 4-week demand forecast…</h3><p>Running Chronos-2 inference on your historical series. This typically takes 10–25 seconds.</p></div>`;
  } else if (state.forecast) {
    html += renderForecastResults();
  }

  return html;
}

function insights() {
  let html = heading(
    'DECISION SUPPORT',
    'Business insights',
    'Review evidence-based observations from your historical analytics.'
  );
  if (!state.dataset) return html + empty();
  if (state.loading) return html + '<div class="panel empty"><div class="spinner"></div><h3>Preparing insights…</h3></div>';
  if (!state.result)
    return html + `<div class="panel empty"><h3>Analyze your dataset first</h3>${button('Run analysis', 'refresh')}</div>`;
  const cards = Object.values(state.result.kpis || {});
  const growth = cards.find(k => k.unit === 'percent');
  const high = cards.find(k => k.kpi_id === 'highest_sales');
  const low = cards.find(k => k.kpi_id === 'lowest_sales');
  const items = [];
  if (growth?.value != null) {
    const n = Number(growth.value);
    items.push([
      n > 0 ? 'Revenue increased' : n < 0 ? 'Revenue declined' : 'Revenue held steady',
      `${format(growth.value, 'percent')} across the comparable periods. ${
        n > 0
          ? 'Review the products and periods contributing to this improvement.'
          : n < 0
            ? 'Investigate demand, pricing and stock availability before changing strategy.'
            : 'Review the product mix for opportunities to grow.'
      }`,
    ]);
  }
  if (high?.value != null)
    items.push([
      'Strongest complete period',
      `${format(high.value, 'currency')} · ${high.subtitle || ''}. Review what contributed to this result.`,
    ]);
  if (low?.value != null)
    items.push([
      'Weakest complete period',
      `${format(low.value, 'currency')} · ${low.subtitle || ''}. Investigate the causes before drawing conclusions.`,
    ]);
  if (!state.result.coverage_complete || state.result.warnings?.length)
    items.push([
      'Check data quality',
      'Coverage or classification may be incomplete. Verify the source records before treating observed differences as business trends.',
    ]);
  return (
    html +
    `<div class="inline-alert sample">Rule-based observations using backend results · see AI Forecasting for Chronos-2 predictions.</div><div class="chart-grid">${
      items.length
        ? items
            .map(
              ([title, body]) =>
                `<article class="panel report-form"><span class="eyebrow">OBSERVATION</span><h3>${esc(title)}</h3><p>${esc(
                  body
                )}</p></article>`
            )
            .join('')
        : '<div class="panel report-form"><p>No comparable metrics are available for the selected period.</p></div>'
    }</div>`
  );
}

function reports() {
  return (
    heading('REPORTING CENTRE', 'Reports & exports', 'Generate professional business reports and share your insights.') +
    (!state.dataset
      ? empty()
      : filters() +
        `<form id="reportForm" class="panel report-form"><div class="panel-head"><div><span class="eyebrow">CUSTOMIZE REPORT</span><h3>Business performance report</h3></div></div><div class="mapping two"><label>Report title<input name="title" value="Business Performance Report" required maxlength="100"></label><label>Business name<input name="business_name" value="My Business" required maxlength="100"></label></div><h3>Report sections</h3><div class="checks">${sections
          .map(s => `<label class="check"><input type="checkbox" name="sections" value="${s}" checked>${label(s)}</label>`)
          .join('')}</div><h3>Include charts</h3><div class="checks">${Object.entries(charts)
          .map(
            ([id, name]) =>
              `<label class="check"><input type="checkbox" name="charts" value="${id}" ${
                id !== 'product_quantity' ? 'checked' : ''
              }>${esc(name)}</label>`
          )
          .join(
            ''
          )}</div><div class="actions"><button type="button" class="btn primary" data-download="pdf">${icon(
          'file'
        )} Download PDF</button><button type="button" class="btn secondary" data-download="excel">Download Excel (.xlsx)</button></div></form><div class="panel report-form"><h3>Export individual charts</h3><p class="muted">Download backend-generated visuals in high-quality PNG or PDF.</p><div class="export-list">${Object.entries(
          charts
        )
          .map(
            ([id, name]) =>
              `<div><span>${esc(name)}</span><button type="button" class="btn subtle" data-download="png" data-chart="${id}">PNG</button><button type="button" class="btn subtle" data-download="pdf" data-chart="${id}">PDF</button></div>`
          )
          .join('')}</div></div>`)
  );
}

function settings() {
  return (
    heading('WORKSPACE SETTINGS', 'Account', 'Manage your current session and data.') +
    `<section class="panel report-form"><div class="profile"><span class="avatar large">${esc(
      username().charAt(0).toUpperCase()
    )}</span><div><h3>${esc(username())}</h3><p class="muted">Authenticated account</p></div></div><p>Your imported sales file stays in memory until you clear it, sign out or reload. Data is sent to the FastAPI backend for analysis, forecasting, and exports.</p><div class="actions">${button(
      'Clear dataset',
      'clear',
      'secondary'
    )}${button('Sign out', 'logout', 'primary', 'logout')}</div></section>`
  );
}

let plotPromise;
async function draw() {
  const nodes = [...document.querySelectorAll('[data-plot]')];
  if (!nodes.length) return;
  try {
    plotPromise ??= import('plotly.js-dist-min').then(m => m.default);
    const Plotly = await plotPromise;
    for (const el of nodes) {
      if (!el.isConnected) continue;
      const c = state.result?.charts?.[el.dataset.plot];
      if (!c) continue;
      // Matched to International Orange, Solar Amber & Matte Carbon palette
      const colorway = ['#EA580C', '#F59E0B', '#1C1917', '#D97706', '#FB923C', '#78350F'];
      const layout = {
        ...c.layout,
        title: { text: '' },
        autosize: true,
        height: 290,
        paper_bgcolor: 'transparent',
        plot_bgcolor: 'transparent',
        font: { family: 'Plus Jakarta Sans, Inter, system-ui, sans-serif', color: '#57534E', size: 11 },
        margin: { l: 72, r: 25, t: 22, b: 65, ...c.layout?.margin },
        colorway,
      };
      const traces = (c.data || []).map((t, i) => {
        const col = el.dataset.plot === 'growth_decline' ? null : ['#EA580C', '#F59E0B', '#1C1917'][i % 3];
        if (t.type === 'pie') return { ...t, marker: { ...t.marker, colors: colorway } };
        if (t.type === 'bar' && el.dataset.plot !== 'growth_decline') {
          if (el.dataset.plot === 'revenue_comparison') {
            const rankColors = {
              Highest: '#EA580C',
              Lowest: '#78716C',
              'Other / tied': '#F59E0B',
              Incomplete: '#D6D3D1',
            };
            const legendColors = new Map(
              (c.data || [])
                .filter(s => rankColors[s.name] && typeof s.marker?.color === 'string')
                .map(s => [s.marker.color, rankColors[s.name]])
            );
            const ranks = {
              'Highest complete period': '#EA580C',
              'Lowest complete period': '#78716C',
              'Complete period': '#F59E0B',
              'Highest and lowest (tie)': '#F59E0B',
              'Incomplete period': '#D6D3D1',
            };
            const original = t.marker?.color;
            const mapped = Array.isArray(original)
              ? original.map((v, j) => legendColors.get(v) || ranks[t.customdata?.[j]?.[2]] || v)
              : legendColors.get(original) || original || col;
            return { ...t, marker: { ...t.marker, color: mapped } };
          }
          return {
            ...t,
            marker: {
              ...t.marker,
              color: Array.isArray(t.marker?.color)
                ? t.marker.color.map((_, j) => colorway[j % colorway.length])
                : col,
            },
          };
        }
        if (t.type === 'scatter' && col)
          return { ...t, line: { ...t.line, color: col }, marker: { ...t.marker, color: col }, fillcolor: 'rgba(234,88,12,.12)' };
        return t;
      });
      await Plotly.newPlot(el, traces, layout, { ...c.config, responsive: true, displaylogo: false });
    }
  } catch {
    nodes.forEach(n => {
      if (n.isConnected) n.textContent = 'Chart renderer could not load. Use the data table or chart export.';
    });
  }
}

function purge() {
  if (plotPromise) {
    const old = [...document.querySelectorAll('[data-plot]')];
    plotPromise.then(p => old.forEach(n => { try { p.purge(n); } catch {} })).catch(() => {});
  }
}

function render() {
  purge();
  if (!state.user) {
    app.innerHTML = auth();
    return;
  }
  app.innerHTML = shell();
  $('#content').innerHTML =
    state.page === 'data'
      ? dataPage()
      : state.page === 'reports'
        ? reports()
        : state.page === 'forecast'
          ? forecast()
          : state.page === 'insights'
            ? insights()
            : state.page === 'settings'
              ? settings()
              : analytics();
  draw();
}

function filtered() {
  const d = state.dataset;
  if (!d) throw Error('Import sales data first.');
  return {
    ...d,
    coverage_start: state.from,
    coverage_end: state.to,
    records: d.records.filter(r => r.date >= state.from && r.date <= state.to),
  };
}

async function refresh(targetPage = null) {
  if (!state.dataset) return;
  const version = ++state.version;
  state.loading = true;
  state.result = null;
  if (targetPage) state.page = targetPage;
  render();
  try {
    const d = filtered();
    if (!d.records.length)
      throw Error('No transaction records within the selected dates. Choose a range containing records.');
    const r = await api.dashboard(d, state.period);
    if (version !== state.version) return;
    state.result = r;
  } catch (e) {
    if (version !== state.version) return;
    error(e);
  } finally {
    if (version === state.version) {
      state.loading = false;
      render();
    }
  }
}

function setDataset(d, source, isDemo = false, targetPage = 'dashboard') {
  state.dataset = d;
  state.source = source;
  state.demo = isDemo;
  state.from = d.coverage_start;
  state.to = d.coverage_end;
  state.raw = null;
  refresh(targetPage);
}

// Helper: parse a File into a historical dataset (falls back to quantity if revenue column isn't present)
async function buildDatasetFromFile(file, overrideMap = null, opts = {}) {
  const raw = state.raw && state.raw.name === file.name ? state.raw : await readFile(file);
  const map = overrideMap || autoMap(raw.headers);
  if (map.revenue < 0 && map.quantity >= 0) {
    map.revenue = map.quantity;
  }
  const records = recordsFrom(raw, map);
  const [min, max] = bounds(records);
  const start = String(opts.start || min);
  const end = String(opts.end || max);
  if (!validDate(start) || !validDate(end) || start > min || end < max || start > end) {
    throw Error('Coverage must include every imported transaction.');
  }
  if ((Date.parse(end) - Date.parse(start)) / 86400000 + 1 > 3660) {
    throw Error('Coverage cannot exceed 3,660 days.');
  }
  const dataset = {
    currency: opts.currency || 'INR',
    coverage_start: start,
    coverage_end: end,
    coverage_complete: opts.complete ?? true,
    records,
  };
  if (new Blob([JSON.stringify(dataset)]).size > 15 * 1024 * 1024) {
    throw Error('Dataset exceeds the safe request size.');
  }
  return dataset;
}

// Unified runner: executes Chronos-2 AI Forecast AND Historical Analytics from a single upload
async function executeUnifiedPipeline({ file, stockFile = null, sourceType = 'standard', meta = null, overrideMap = null, opts = {}, navigateTo = 'forecast' }) {
  if (!file) {
    notify('Please upload a sales file first.', true);
    return;
  }
  state.salesFile = file;
  if (stockFile) state.stockFile = stockFile;
  state.forecastSourceType = sourceType;
  if (meta) state.forecastMeta = { ...state.forecastMeta, ...meta };

  state.forecastLoading = true;
  state.forecastError = '';
  if (navigateTo) state.page = navigateTo;
  render();

  // 1. Kick off historical dataset parsing & dashboard analytics in parallel
  const analyticsPromise = (async () => {
    try {
      const dataset = await buildDatasetFromFile(file, overrideMap, opts);
      state.dataset = dataset;
      state.source = file.name;
      state.demo = false;
      state.from = dataset.coverage_start;
      state.to = dataset.coverage_end;
      state.raw = null;
      const version = ++state.version;
      state.loading = true;
      const dash = await api.dashboard(filtered(), state.period);
      if (version === state.version) {
        state.result = dash;
        state.loading = false;
      }
    } catch (e) {
      state.loading = false;
      console.warn('Historical analytics auto-parse skipped:', e.message);
    }
  })();

  // 2. Run Amazon Chronos-2 AI Forecast on the exact same file
  const forecastPromise = (async () => {
    try {
      const fd = new FormData();
      fd.append('sales', file);
      fd.append('source_type', sourceType);
      if (state.stockFile) fd.append('stock', state.stockFile);
      const m = state.forecastMeta;
      if (m.company_name) fd.append('company_name', m.company_name);
      if (m.gstin) fd.append('gstin', m.gstin);
      if (m.contact_number) fd.append('contact_number', m.contact_number);
      if (m.email) fd.append('email', m.email);
      if (m.address) fd.append('address', m.address);

      const res = await api.forecast(fd);
      state.forecast = res;
      notify('AI Forecast & historical analytics ready across all tabs.');
    } catch (e) {
      state.forecastError = e.message || String(e);
      error(e);
    } finally {
      state.forecastLoading = false;
    }
  })();

  await Promise.allSettled([analyticsPromise, forecastPromise]);
  render();
}

function page(p) {
  state.page = p;
  render();
}

function reportPayload(chart) {
  if (!state.dataset) throw Error('Import sales data first.');
  const form = $('#reportForm'), fd = form ? new FormData(form) : null;
  const options = {
    title: fd?.get('title') || 'Business Performance Report',
    business_name: fd?.get('business_name') || 'My Business',
    period: state.period,
    start_date: state.from,
    end_date: state.to,
  };
  if (chart) options.charts = [chart];
  if (fd && !chart) {
    options.sections = fd.getAll('sections');
    options.charts = fd.getAll('charts');
    if (!options.sections.length) throw Error('Select at least one report section.');
  }
  return { dataset: state.dataset, options, ...(chart ? { chart_id: chart } : {}) };
}

async function exportFile(btn) {
  const type = btn.dataset.download, chart = btn.dataset.chart;
  btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = 'Generating…';
  try {
    const p = reportPayload(chart);
    const path = chart ? `/reports/chart/${type}` : `/reports/${type}`;
    await download(path, p, `${chart || 'business-report'}.${type === 'excel' ? 'xlsx' : type}`);
    notify('Download ready.');
  } catch (e) {
    error(e);
  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }
}

async function exportForecastFile(btn) {
  if (!state.forecast) return;
  const ext = btn.dataset.forecastExport;
  btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = 'Generating…';
  try {
    await download(`/forecast/export/${ext}`, state.forecast, `forecast_report.${ext === 'excel' ? 'xlsx' : 'pdf'}`);
    notify('Forecast report ready.');
  } catch (e) {
    error(e);
  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }
}

function downloadStockTemplate(ids = []) {
  if (ids.some(id => /^[=+\-@\t\r\n]/.test(String(id)))) {
    notify('Cannot safely put these IDs in a spreadsheet template.', true);
    return;
  }
  const quote = v => '"' + String(v).replaceAll('"', '""') + '"';
  const csv = ['Product ID,Current Stock,Cost Price,Sale Price', ...ids.map(id => `${quote(id)},,,`)].join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'stock_template.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function acceptFile(file) {
  if (!file) return;
  const user = state.user;
  state.salesFile = file;
  try {
    notify('Reading spreadsheet…');
    const raw = await readFile(file);
    if (state.user !== user || state.page !== 'data') return;
    state.raw = raw;
    state.map = autoMap(state.raw.headers);
    render();
    notify('File loaded. Click "Auto-Detect & Analyze All" or confirm mapping.');
  } catch (e) {
    if (state.user === user) {
      // Even if tabular preview fails (e.g., complex multi-header Tally XLS), keep salesFile ready for AI Forecast
      render();
      notify('File attached for AI Forecast. Click "AI forecasting" or map columns below.');
    }
  }
}

app.addEventListener('click', async e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.page) {
    page(btn.dataset.page);
    return;
  }
  if (btn.dataset.download) {
    await exportFile(btn);
    return;
  }
  if (btn.dataset.forecastExport) {
    await exportForecastFile(btn);
    return;
  }
  switch (btn.dataset.action) {
    case 'switch-auth':
      state.authMode = state.authMode === 'login' ? 'register' : 'login';
      render();
      break;
    case 'menu':
      $('.layout').classList.toggle('menu-open');
      break;
    case 'go-data':
      page('data');
      break;
    case 'go-sales':
      page('sales');
      break;
    case 'demo':
      setDataset(structuredClone(demo), 'Quarterly sample · Jan–Mar 2026', true, 'dashboard');
      break;
    case 'refresh':
      refresh();
      break;
    case 'auto-analyze':
      await executeUnifiedPipeline({
        file: state.salesFile,
        sourceType: /\.xls$/i.test(state.salesFile?.name || '') ? 'tally' : 'standard',
        navigateTo: 'forecast',
      });
      break;
    case 'stock-template':
      downloadStockTemplate([]);
      break;
    case 'forecast-ids-template':
      downloadStockTemplate((state.forecast?.reorder_plan || []).map(r => r.item_id));
      break;
    case 'clear':
      if (confirm('Clear the active dataset and forecast?')) {
        reset();
        render();
        notify('Workspace cleared.');
      }
      break;
    case 'logout':
      btn.disabled = true;
      try {
        await api.logout();
        reset();
        state.user = null;
        render();
      } catch (err) {
        error(err);
        btn.disabled = false;
      }
      break;
    case 'template': {
      const a = document.createElement('a');
      const url = URL.createObjectURL(
        new Blob(
          [
            'date,revenue,product,category,quantity\n2026-01-15,130000.00,Laptop,Electronics,2\n2026-02-15,170000.00,Laptop,Electronics,3\n2026-03-15,180000.00,Furniture,Office,5\n',
          ],
          { type: 'text/csv' }
        )
      );
      a.href = url;
      a.download = 'sales-template.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
  }
});

app.addEventListener('change', e => {
  if (e.target.id === 'file') acceptFile(e.target.files[0]);
});
app.addEventListener('dragover', e => {
  if (e.target.closest('#drop')) {
    e.preventDefault();
    $('#drop').classList.add('drag');
  }
});
app.addEventListener('dragleave', e => {
  if (e.target.closest('#drop')) $('#drop').classList.remove('drag');
});
app.addEventListener('drop', e => {
  if (e.target.closest('#drop')) {
    e.preventDefault();
    $('#drop').classList.remove('drag');
    acceptFile(e.dataTransfer.files[0]);
  }
});

app.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, fd = new FormData(f);

  if (f.id === 'authForm') {
    const submitBtn = f.querySelector('[type=submit]');
    submitBtn.disabled = true;
    $('#authError').textContent = '';
    try {
      const body = {
        username: String(fd.get('username')).trim().toLowerCase(),
        password: String(fd.get('password')),
      };
      if (state.authMode === 'register') {
        if (body.password !== fd.get('confirmation')) throw Error('Passwords do not match.');
        await api.register(body);
        state.authMode = 'login';
        render();
        notify('Account created. Sign in to continue.');
        return;
      }
      await api.login(body);
      state.user = await api.me();
      if (!state.user) throw Error('Session could not be verified.');
      render();
    } catch (err) {
      $('#authError').textContent = err.message;
    } finally {
      submitBtn.disabled = false;
    }
  } else if (f.id === 'filters') {
    const from = String(fd.get('from')), to = String(fd.get('to'));
    if (
      !validDate(from) ||
      !validDate(to) ||
      from > to ||
      from < state.dataset.coverage_start ||
      to > state.dataset.coverage_end
    ) {
      notify('Select a valid date range inside dataset coverage.', true);
      return;
    }
    state.from = from;
    state.to = to;
    state.period = String(fd.get('period'));
    if (state.page === 'reports') {
      state.result = null;
      state.version++;
      state.loading = false;
      render();
      notify('Report filters updated.');
    } else {
      refresh();
    }
  } else if (f.id === 'importForm') {
    $('#importError').textContent = '';
    try {
      const mapping = Object.fromEntries(fields.map(k => [k, Number(fd.get(k))]));
      const opts = {
        currency: String(fd.get('currency')),
        start: String(fd.get('start') || ''),
        end: String(fd.get('end') || ''),
        complete: fd.has('complete'),
      };
      // Validate mapping immediately before running unified pipeline
      await buildDatasetFromFile(state.salesFile, mapping, opts);
      await executeUnifiedPipeline({
        file: state.salesFile,
        overrideMap: mapping,
        opts,
        navigateTo: 'dashboard',
      });
    } catch (err) {
      $('#importError').textContent = err.message;
    }
  } else if (f.id === 'forecastForm') {
    const pickedSales = f.querySelector('input[name="sales"]')?.files?.[0];
    const pickedStock = f.querySelector('input[name="stock"]')?.files?.[0];
    const activeSales = pickedSales || state.salesFile;
    if (!activeSales) {
      state.forecastError = 'Please select a historical sales file.';
      render();
      return;
    }
    await executeUnifiedPipeline({
      file: activeSales,
      stockFile: pickedStock || state.stockFile,
      sourceType: String(fd.get('source_type') || 'standard'),
      meta: {
        company_name: String(fd.get('company_name') || '').trim(),
        gstin: String(fd.get('gstin') || '').trim(),
        contact_number: String(fd.get('contact_number') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        address: String(fd.get('address') || '').trim(),
      },
      navigateTo: 'forecast',
    });
  }
});

// Restore only the server-managed HttpOnly session; never persist credentials or datasets.
(async () => {
  try {
    state.user = await api.me();
  } catch (e) {
    if (e.status !== 401) notify(e.message, true);
  }
  render();
})();

// Re-fetch analysis after a report-only filter change, when returning to analytics.
app.addEventListener('click', e => {
  const p = e.target.closest('[data-page]')?.dataset.page;
  if (['dashboard', 'sales', 'products', 'insights'].includes(p) && state.dataset && !state.result && !state.loading)
    refresh();
});