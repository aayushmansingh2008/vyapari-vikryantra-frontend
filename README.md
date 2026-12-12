# Vyapari Vikryantra — Business Intelligence

Ready-to-run Vite frontend for the existing FastAPI business analytics backend. Vyapari Vikryantra branding and Royal Analytics palette. No backend files are overwritten.

## Windows PowerShell: terminal 1 (existing backend root)

```powershell
.\.venv\Scripts\Activate.ps1
$env:TRUSTED_ORIGINS = 'http://127.0.0.1:8000,http://127.0.0.1:5173'
$env:COOKIE_SECURE = 'false'
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

`COOKIE_SECURE=false` is for local HTTP only. Use HTTPS and secure cookies in production. Use 127.0.0.1 for both services; don't mix localhost and 127.0.0.1.

## Terminal 2 (this folder)

Install Node.js 22 LTS or another supported Node version if necessary.

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://127.0.0.1:5173. Swagger: http://127.0.0.1:8000/docs.

To configure another API URL, copy `.env.example` to `.env.local`, edit VITE_API_URL, restart Vite. For production, deploy on the same site or configure cross-site cookie behavior intentionally. `npm.cmd run build` produces `dist/`.

## Demo checklist

1. Register or sign in with your existing account. The app uses the server's HttpOnly cookie, not local storage.
2. Click Try sample data. Expected sample total revenue ₹4,80,000.00, average monthly ₹1,60,000.00, growth 38.46% (backend results).
3. Switch to Sales analytics / Product performance. Explore the seven charts and historical table. Test a monthly-to-daily filter or a date range containing transactions.
4. Open Data studio, download the CSV template, upload it and check the mapping. Confirm complete coverage only if known; for the provided template, explicitly set 2026-01-01 to 2026-03-31 and confirm coverage. Import your real spreadsheet using ISO dates or Excel date cells and decimal revenue (negative amounts allowed subject to backend validation).
5. Reports: download PDF, Excel and individual chart PNG/PDF. These are actual backend files, not generated browser placeholders. Backend Kaleido requires Chrome for chart exports.
6. View Business insights, which are explicitly rule-based and not ML. Open AI forecasting to run the real Chronos-2 model with Standard or Tally sales data and optional stock/pricing.
7. Sign out and check authentication. Reload clears the in-memory dataset by design.

## Integration contracts

- /auth/register, /auth/login, /auth/me, /auth/logout
- POST /visualization/dashboard?period=monthly (SalesDataset JSON); frontend displays kpis, charts and tables returned by backend.
- Other documented routes /visualization/historical, /visualization/performance and /analytics/report are available in api.js. The dashboard call supplies all views without extra calls.
- POST /reports/pdf, /reports/excel, /reports/chart/png, /reports/chart/pdf with dataset, options and optional chart_id.

- POST /forecast/run (multipart: sales, source_type, optional stock, company_name, gstin, contact_number, email, address).
- POST /forecast/export/pdf and /forecast/export/excel (the unchanged forecast response JSON).

## Quick forecast test

Use the backend with the latest forecast workspace patch already installed. Sign in, open **AI forecasting**, choose Standard and **Forecast + financial / stock plan**. Select `ml_samples/retail_store_inventory.csv` and `ml_samples/stock_demo.csv` from the backend directory. Enter optional company details, then generate. Test both export buttons. For Tally, use `DayBook.xlsx` from the original ML archive and choose sales-only unless you have matching stock/pricing. Stock templates are available, including forecast-specific IDs after a sales-only run. Fill in the real stock and prices before uploading. Historical analytics uses its existing separate Data studio workflow.

The forecast covers four weeks and up to five selected IDs; totals do not necessarily represent the whole catalogue. Demo stock prices are illustrative. Gross profit excludes overhead and taxes. Financial currency is displayed as INR. Uploaded files and results are retained only in memory for the current workspace. No model or backend files are modified by this frontend patch.

Run `npm.cmd test` for the frontend unit/contract tests; run `npm.cmd run build` to verify Vite compilation. The generation environment verified JS syntax and mock HTTP contracts but lacked npm dependencies and a full browser test. Real model and full site testing must be completed locally. No production deployment has been performed.
