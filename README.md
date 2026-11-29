# FBA Toolkit

A free, private toolkit for Amazon FBA sellers in the **US and Canada**, with an AI advisor that works even on small local models.

It runs entirely in your browser. There is no server, no sign-up, and your numbers and reports never leave your computer.

**Live app:** https://punch-k.github.io/fba-toolkit/

## What it does

| # | Module | What you get |
|---|---|---|
| 01 | **Profit and fee calculator** | Size tier from your dimensions, 2026 FBA fulfilment fee (price bands, dimensional weight, peak, 3.5% surcharge), referral fee, storage, returns and ads. Gives net profit, margin, ROI, break-even ACoS and break-even price. |
| 02 | **Product research scorecard** | Scores an idea out of 100 on demand, review barrier, margin, price, size, seasonality and risk. Weights are adjustable and saved ideas are ranked. |
| 03 | **Inventory and reorder planner** | Safety stock, reorder point, EOQ and order quantity per SKU, plus a 120-day projection. Flags Amazon's low-inventory fee and aged-inventory surcharge thresholds. |
| 04 | **Landed cost and shipment planner** | Cost per unit delivered to Amazon (freight, duty, extra tariffs, brokerage, insurance, prep), cartons, CBM, pallets and container fill. Checks Amazon carton limits. |
| 05 | **PPC calculator** | Break-even and target ACoS, the highest bid you can afford, TACoS, and a verdict for each keyword: raise, lower, hold or pause. |
| 06 | **Launch checklist** | From seller account to first reorder, with separate compliance steps for the US (CPSC, FDA, Prop 65) and Canada (CCPSA, bilingual labelling, Health Canada). |
| 07 | **Report import** | Reads Seller Central reports (FBA fee preview, FBA inventory, restock, business report) and fills the other modules with your real numbers. |
| 08 | **Money recovery and automations** | Seven tools, described below. |

### Money recovery and automations

These fill gaps found in a November 2026 survey of 48 open-source Amazon seller projects.

| Tool | Reports it reads | What it finds |
|---|---|---|
| **Fee overcharge detector** | FBA fee preview (+ settlement) | SKUs charged more than the 2026 rate card for their size tier. It compares each charge with the rate for the season it was charged in, and with your own measurements if you enter them. Estimates the yearly impact. *No open-source tool did this.* |
| **Lost and damaged claims** | Inventory ledger (detailed) + reimbursements | Units lost or damaged in Amazon's warehouses minus units found and reimbursed. Gives the claim window status and a ready-to-edit support case (it never invents IDs). Also flags low reimbursement payouts. |
| **Refunds without a return** | Settlement + customer returns (+ reimbursements) | Refunded orders where nothing came back and nothing was reimbursed, past the wait period. |
| **Settlement profit by SKU** | Settlement flat file V2 | True profit per SKU after fees, refunds, promotions, shared storage and subscription costs, and your unit cost. Reconciles to the deposit total. |
| **Search-term harvest** | Sponsored Products search term report | Terms to promote to exact match (with a starting bid), product targets, and terms to add as negatives. Exports a CSV action list. |
| **US ↔ Canada parity** | (uses your profit inputs) | Margin side by side for Amazon.com and Amazon.ca with real fees for both, and the Canadian price that matches your US margin. *No open-source tool did this.* |
| **Cash-flow planner** | (uses your inputs + reorder plan) | 26-week cash balance with Amazon payouts, PO deposits and balances, freight, duty and ads. Gives the lowest point and your cash conversion cycle. *No open-source tool did this.* |

Findings are presented as **worth checking**, never as money owed. Amazon decides every claim, and policy windows change, so the windows are editable.

## AI advisor

- **Built in, no setup:** rule-based recommendations on every module.
- **Chat with your numbers:** connect a model in *Settings, AI and data*:
  - **Ollama** on your own computer: free, private and offline. Works with small models such as `llama3.2:3b`, `qwen2.5:3b` or `phi3.5`.
  - Any **OpenAI-compatible** server (LM Studio, etc.).
  - **Claude**, **OpenAI** or **Gemini** with your own API key. Keys stay in your browser.

**Built for small models:** the AI never does arithmetic. Every figure is calculated by the toolkit first. The model only gets a short fact sheet (well under 1,000 tokens) and is asked to explain and recommend in a few bullet points. That's why a 3B model gives sound advice.

**Using Ollama:**

```bash
ollama pull llama3.2:3b
# let the toolkit talk to Ollama (use your site's address, or * for local files)
OLLAMA_ORIGINS=https://punch-k.github.io ollama serve
```

## Fee data

All rates live in [`assets/fees.js`](assets/fees.js), so a yearly update is a one-file change. Every table is labelled in the app:

- **2026 rate card:** US small and large standard fulfilment fees for all three price bands. These match the published 2026 card and are checked by the tests.
- **Estimate (verify):** US bulky and extra-large (2025 figures until the 2026 card is restated), Canada fulfilment (interpolated between published weight steps), referral fees and storage.

For any decision that matters, paste the exact fee from Amazon's **Revenue Calculator** into *Fee override*.

**Sources (checked 29 Nov 2026):**
- Amazon's announcement of the 2026 US referral and FBA fees (effective 15 January 2026)
- Amazon.ca's 2026 fee update (no 2026 increase)
- Independent 2026 rate tables

The 3.5% fuel and logistics surcharge (from 17 April 2026) comes from several secondary sources.

## Try it with sample data

The [`samples`](samples) folder has demo Seller Central reports (fictional `DEMO-*` SKUs) for every importer. Drop them into *Report import* or *Money recovery* to see each tool work. The demo includes one real fee overcharge, four lost units worth claiming, and one refund with no return.

## Run locally

There is no build step:

```bash
python -m http.server 8000   # then open http://localhost:8000
node tests/run-tests.js      # 36 checks: fee engine, calculations and recovery tools
```

## Privacy

- **Settings and saved work:** stay in your browser's local storage. Export and import a backup from Settings.
- **Report files:** read in memory and never saved or uploaded.
- **AI:** with a model connected, only the short fact sheet of your numbers is sent, and only to the provider you choose.

## Disclaimer

Not affiliated with or endorsed by Amazon. The fee tables, policy windows and compliance notes are a starting point, not financial, legal or tax advice. Confirm with Seller Central, your regulator or a customs broker before acting.

## Licence

[MIT](LICENSE)
