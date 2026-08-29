# Pink Loom Home — Inventory & Billing System

A fully operational inventory and billing system for **Pink Loom Home** (pinkloomhome.com),
built for Jaipuri hand block-print home textiles. Tracks landing cost, selling price,
profit/loss, and full accounting history.

**Stack:** React (frontend) · Node.js + Express (backend) · SQLite (file-based database, keeps full history)

## Features

- **Dashboard** — revenue, net profit, inventory value, potential profit, 30-day sales/profit chart, top products, low-stock alerts.
- **Inventory** — add/edit/delete products, categories, SKUs, landing cost, selling price, live margin %, stock levels, reorder points.
- **Purchases (Stock In)** — record each lot with unit cost + freight + duty + misc. System computes **landed cost per unit** and updates each product's cost as a **weighted average**.
- **Billing (POS)** — build a bill, apply discount & tax (VAT), see estimated profit live, complete the sale (stock auto-deducts).
- **Sales History** — every invoice with total & profit, printable invoice view.
- **Accounting history** — every stock movement, purchase, and sale is stored permanently for auditing.

## Run locally

Requires **Node.js 22.5+** (uses Node's built-in SQLite — no Python or build tools needed).

```bash
# from the project root
npm install --prefix server
npm install --prefix client

# seed sample Pink Loom products (run once)
npm run seed --prefix server

# Option A — production style (build UI, serve everything on :4000)
npm run build --prefix client
npm start --prefix server
# open http://localhost:4000

# Option B — dev mode with hot reload
npm install            # installs 'concurrently' at root
npm run dev            # server on :4000, React on :3000
# open http://localhost:3000
```

## Deploy with Docker

```bash
docker build -t pinkloom .
docker run -p 4000:4000 -v $(pwd)/data:/app/server/data pinkloom
# open http://localhost:4000
```

The `-v` volume keeps your database on the host so data survives container restarts.

## Deploy to a host (Render / Railway / Fly.io / VPS)

- Any platform that runs a Dockerfile works out of the box.
- Or run directly: build the client, then `node server/index.js`. Set `PORT` via env if needed.
- The SQLite file lives at `server/data/pinkloom.db` — back this file up regularly, or mount it on a persistent volume.

## Data model (SQLite)

- `products` — catalog with current weighted-average `landing_cost`, `selling_price`, `stock_qty`.
- `purchases` — every stock-in lot with landed-cost breakdown.
- `invoices` / `invoice_items` — every sale, with cost and profit captured at sale time.
- `stock_movements` — full audit trail of every quantity change.
- `categories`, `settings` (currency, tax rate, brand).

## Customising

- **Products & prices:** edit directly in the Inventory screen — no code needed.
- **Currency / tax:** stored in `settings` (default AED, 5% VAT). Change the seed or via `PUT /api/settings`.
- **Real logo/products:** the seed uses representative Jaipuri products. Replace them in the app, and swap `client/src/Logo.js` with your actual brand mark.
