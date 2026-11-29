/* FBA Toolkit - "Money recovery and automations" view. Uses the helpers app.js passes in.
 * Report files are read in the browser and kept in memory only (never saved or uploaded). */
(function () {
  'use strict';
  var A = window.FBAAudits, F = window.FBAFees, C = window.FBACalc;
  var REPORTS = {};                                 // type -> { name, rows }
  var LABELS = { feePreview: 'FBA fee preview', settlement: 'Settlement (flat file V2)', ledger: 'Inventory ledger (detailed)', reimbursements: 'Reimbursements',
                 returns: 'FBA customer returns', searchTerms: 'Sponsored Products search terms' };
  var TABS = [['fees', 'Fee overcharges', 'New: no open-source tool does this'], ['claims', 'Lost and damaged'], ['refunds', 'Refunds without return'], ['pnl', 'Settlement profit by SKU'],
              ['terms', 'Search-term harvest'], ['parity', 'US ↔ Canada parity', 'New'], ['cash', 'Cash flow', 'New']];
  var summary = {};
  var WHERE = {
    feePreview: 'Reports → Fulfillment → Payments → Fee Preview → Request download.',
    settlement: 'Reports → Payments → All Statements → choose a period → Download Flat File V2.',
    ledger: 'Reports → Fulfillment → Inventory → Inventory Ledger → Detailed View, last 18 months.',
    reimbursements: 'Reports → Fulfillment → Payments → Reimbursements.',
    returns: 'Reports → Fulfillment → Customer Concessions → FBA customer returns.',
    searchTerms: 'Advertising console → Measurement and reporting → Sponsored Products → Search term report.'
  };
  window.FBARecoverySummary = function () { return summary; };

  window.FBARecoveryView = function (app) {
    var S = app.S, $ = app.$, $$ = app.$$, esc = app.esc, money = app.money, pctf = app.pctf, kpi = app.kpi;
    var R = S.recovery || (S.recovery = { tab: 'fees', measured: {}, cogs: {}, annual: {}, windowDays: 60, waitDays: 45, deadlineDays: 105, tolerance: '0.10',
      targetAcos: '', stopClicks: '', parity: { priceCa: '', fx: '1.38', extraDutyCaPct: '0', brokerageCa: '0.30', inboundCa: '0.80' },
      cash: { startCash: '5000', monthlyRevenue: '', amazonFeePct: '', monthlyAds: '', monthlyOpex: '300', payoutDays: '14', reservePct: '0', supplierTermsDays: '0', daysInventory: '90', pos: [] } });
    var v = $('#view-recovery');
    v.innerHTML = '<div class="vh"><div><span class="eyebrow">Module 08</span><h1 id="h-recovery">Money recovery and automations</h1></div>' +
      '<p>Drop Seller Central reports to find fee overcharges, unreimbursed losses and refunds with no return, see true profit per SKU, harvest search terms, and plan prices and cash. Findings are "worth checking", not "owed".</p></div>' +
      '<div class="card"><label class="drop" id="rdrop" tabindex="0">Drop one or more reports here, or click to choose<input type="file" id="rfile" accept=".txt,.tsv,.csv" multiple hidden></label>' +
      '<div class="row" id="rchips" style="margin-top:10px"></div><p class="note">Files are read in this browser only and are not saved; drop them again next visit. Recognised: ' + Object.keys(LABELS).map(function (k) { return LABELS[k]; }).join(', ') + '.</p></div>' +
      '<div class="tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (R.tab === t[0]) + '">' + esc(t[1]) + (t[2] ? ' <span class="tag good">' + esc(t[2].split(':')[0]) + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div id="rout"></div>';
    var drop = $('#rdrop'), file = $('#rfile');
    drop.onclick = function () { file.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = function () { drop.classList.remove('over'); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files); };
    file.onchange = function () { load(file.files); file.value = ''; };
    $$('.tabs [data-tab]', v).forEach(function (b) { b.onclick = function () { R.tab = b.dataset.tab; app.save(); $$('.tabs [data-tab]', v).forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); draw(); }; });
    chips(); draw();

    function load(files) {
      Array.prototype.forEach.call(files, function (f) {
        var rd = new FileReader();
        rd.onload = function () {
          var p = A.parse(String(rd.result)), t = A.detect(p);
          if (!t) { alert('"' + f.name + '" was not recognised. Columns: ' + p.headers.slice(0, 12).join(', ')); return; }
          if (t === 'settlement' && REPORTS.settlement) REPORTS.settlement.rows = REPORTS.settlement.rows.concat(p.rows), REPORTS.settlement.name += ' + ' + f.name;   // several settlements combine
          else REPORTS[t] = { name: f.name, rows: p.rows };
          chips(); draw();
        };
        rd.readAsText(f);
      });
    }
    function chips() {
      $('#rchips').innerHTML = Object.keys(REPORTS).map(function (t) { return '<span class="tag good" title="' + esc(REPORTS[t].name) + '">✓ ' + esc(LABELS[t]) + ' · ' + REPORTS[t].rows.length + ' rows</span>'; }).join('') ||
        '<span class="note">No reports loaded yet. Try the files in the samples folder.</span>';
    }
    function need(types) {
      var missing = types.filter(function (t) { return !REPORTS[t]; });
      return missing.length ? '<div class="card"><h2>Reports needed</h2><ul class="advice">' + missing.map(function (t) { return '<li class="info">' + esc(LABELS[t]) + ': ' + esc(WHERE[t]) + '</li>'; }).join('') + '</ul></div>' : '';
    }
    function table(cols, rows) {
      return '<div class="tbl-wrap"><table><tr>' + cols.map(function (c) { return '<th' + (c[2] ? ' class="num"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr>' +
        rows.map(function (r) { return '<tr>' + cols.map(function (c) { var val = c[1](r); return '<td' + (c[2] ? ' class="num"' : '') + '>' + val + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    }
    function statusTag(s) { var cls = /worth|check/i.test(s) ? 'bad' : /wait|early|below/i.test(s) ? 'warn' : /settled|ok/i.test(s) ? 'good' : ''; return '<span class="tag ' + cls + '">' + esc(s) + '</span>'; }
    function inputs(defs, obj, cb) { var box = document.createElement('div'); box.className = 'fields'; box.innerHTML = defs.map(function (d) { return app.field(d, obj[d[0]]); }).join(''); app.bindFields(box, obj, cb); return box; }
    function download(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/csv' })); a.download = name; a.click(); }
    function annualUnits() { var out = {}; var im = S.imported; if (im && im.type === 'restock') im.rows.forEach(function (r) { out[r.sku] = Math.round(r.dailySales * 365); }); Object.keys(R.annual).forEach(function (k) { if (R.annual[k]) out[k] = +R.annual[k]; }); return out; }

    function draw() {
      var out = $('#rout'), t = R.tab, mkt = S.mkt, html = '';
      if (t === 'fees') {
        html = need(['feePreview']);
        if (REPORTS.feePreview) {
          var res = A.feeOvercharge(mkt, REPORTS.feePreview.rows, { tolerance: +R.tolerance || 0.1, measured: R.measured, annualUnits: annualUnits(), settlementRows: REPORTS.settlement && REPORTS.settlement.rows });
          var flagged = res.filter(function (x) { return x.status === 'Check'; }), yearly = flagged.reduce(function (s, x) { return s + (x.annualImpact || 0); }, 0);
          summary.fees = { checked: res.length, flagged: flagged.length, yearly: yearly };
          html += '<div class="card"><div class="kpis">' + kpi('SKUs checked', res.length) + kpi('Worth checking', flagged.length, flagged.length ? 'warn' : 'good') + kpi('Possible overcharge / year', yearly ? money(yearly) : '—', yearly ? 'bad' : '') + '</div>' +
            '<p class="note">Compares Amazon\'s fee with the 2026 rate card for the size tier its stored dimensions (or your own measurements) imply' + (REPORTS.settlement ? ', and with the fee actually charged per unit in your settlement (checked against the rate for the season it was charged in)' : '') + '. Enter your own measurements to catch wrong dimensions on file.</p></div>' +
            '<div class="card"><h2>By SKU</h2>' + table([['SKU', function (r) { return esc(r.sku) + '<br><span class="note">' + esc(String(r.name).slice(0, 50)) + '</span>'; }], ['Amazon tier', function (r) { return esc(r.amazonTier || '—'); }],
              ['Expected tier', function (r) { return esc(r.computedTier) + ' ' + (r.confidence === 'estimate' ? '<span class="tag estimate">estimate</span>' : ''); }], ['Amazon fee', function (r) { return money(r.amazonFee); }, 1],
              ['Charged / unit', function (r) { return r.charged == null ? '—' : money(r.charged); }, 1], ['Expected', function (r) { return money(r.expected); }, 1], ['Gap', function (r) { return money(r.gap); }, 1],
              ['Status', function (r) { return statusTag(r.status) + (r.flags.length ? '<br><span class="note">' + r.flags.map(esc).join('<br>') + '</span>' : ''); }],
              ['Your measurements (L W H wt)', function (r) { var m = R.measured[r.sku] || {}; return ['l', 'w', 'h', 'weight'].map(function (k) { return '<input data-ms="' + esc(r.sku) + '" data-mk="' + k + '" value="' + esc(m[k] || '') + '" aria-label="' + k + '" style="width:58px;padding:5px">'; }).join(' '); }],
              ['Units / yr', function (r) { return '<input data-au="' + esc(r.sku) + '" value="' + esc(R.annual[r.sku] || annualUnits()[r.sku] || '') + '" aria-label="Units per year" style="width:70px;padding:5px">'; }]], res) +
            '<p class="note">Units: ' + (mkt === 'US' ? 'inches and pounds' : 'cm and grams') + '. Fix a real overcharge by asking Seller Support to remeasure the item (FBA dimension review), then request a refund of past overcharges.</p></div>';
        }
      } else if (t === 'claims') {
        html = need(['ledger', 'reimbursements']);
        if (REPORTS.ledger) {
          var cl = A.claims(REPORTS.ledger.rows, REPORTS.reimbursements ? REPORTS.reimbursements.rows : [], { windowDays: +R.windowDays || 60, unitCost: R.cogs });
          var now = cl.filter(function (x) { return x.status === 'Worth a claim now'; }), val = now.reduce(function (s, x) { return s + x.estValue; }, 0);
          var allUnits = cl.reduce(function (s, x) { return s + x.claimable; }, 0), waiting = cl.filter(function (x) { return /^Wait/.test(x.status); }).length;
          summary.claims = { units: now.reduce(function (s, x) { return s + x.claimable; }, 0), value: val, rows: cl.length, allUnits: allUnits };
          html += '<div class="card"><div class="kpis">' + kpi('Worth a claim now', now.length + ' SKUs', now.length ? 'bad' : 'good', money(val)) +
            kpi('Units unaccounted', allUnits, allUnits ? 'warn' : 'good', waiting ? waiting + ' SKU(s) still in the 30-day wait' : '') +
            kpi('Low payouts to dispute', cl.reduce(function (s, x) { return s + x.lowReimbursements.length; }, 0)) + '</div>' +
            '<div class="fields" id="clIn" style="margin-top:12px"></div><p class="note">Lost (M) minus found (F), plus damaged at Amazon (E, H, K, Q, 6, 7, U), minus units already reimbursed. Claim windows change; set the window to Amazon\'s current policy for your marketplace.</p></div>' +
            '<div class="card"><h2>By FNSKU</h2>' + table([['FNSKU / SKU', function (r) { return esc(r.fnsku) + '<br><span class="note">' + esc(r.msku) + '</span>'; }], ['Lost', function (r) { return r.lost; }, 1], ['Found', function (r) { return r.found; }, 1],
              ['Damaged', function (r) { return r.damaged; }, 1], ['Reimbursed', function (r) { return r.reimbursedUnits; }, 1], ['Unaccounted', function (r) { return '<b>' + r.claimable + '</b>'; }, 1], ['Est. value', function (r) { return money(r.estValue); }, 1],
              ['Last event', function (r) { return esc(r.lastEvent || '—') + (r.ageDays != null ? '<br><span class="note">' + r.ageDays + ' days ago</span>' : ''); }], ['Status', function (r) { return statusTag(r.status) + (r.lowReimbursements.length ? '<br><span class="tag warn">' + r.lowReimbursements.length + ' low payout(s)</span>' : ''); }],
              ['', function (r, k) { return r.claimable ? '<button class="btn sm ghost" data-case="' + esc(r.fnsku) + '">Draft case</button>' : ''; }]], cl) + '</div>';
          html += '<div class="card" id="caseBox" hidden><h2>Draft support case</h2><textarea id="caseText" rows="12"></textarea><div class="row" style="margin-top:8px"><button class="btn sm" id="copyCase">Copy</button></div><p class="note">Check every number against Seller Central before sending. Never include IDs you have not verified.</p></div>';
          out.innerHTML = html;
          $('#clIn').appendChild(inputs([['windowDays', 'Claim window (days)']], R, draw));
          $$('[data-case]', out).forEach(function (b) { b.onclick = function () { var row = cl.filter(function (x) { return x.fnsku === b.dataset.case; })[0]; $('#caseBox').hidden = false; $('#caseText').value = A.claimText(row, mkt); $('#caseBox').scrollIntoView({ behavior: 'smooth' }); }; });
          var cc = $('#copyCase'); if (cc) cc.onclick = function () { navigator.clipboard.writeText($('#caseText').value); cc.textContent = 'Copied'; };
          return;
        }
      } else if (t === 'refunds') {
        html = need(['settlement', 'returns']);
        if (REPORTS.settlement) {
          var rf = A.refundsWithoutReturn(REPORTS.settlement.rows, REPORTS.returns ? REPORTS.returns.rows : [], REPORTS.reimbursements ? REPORTS.reimbursements.rows : [], { waitDays: +R.waitDays, deadlineDays: +R.deadlineDays });
          var due = rf.filter(function (x) { return x.status === 'Worth a claim now'; }), dv = due.reduce(function (s, x) { return s + x.refunded; }, 0);
          summary.refunds = { count: due.length, value: dv };
          html += '<div class="card"><div class="kpis">' + kpi('Refunds with no return', rf.length) + kpi('Worth a claim now', due.length, due.length ? 'bad' : 'good') + kpi('Refunded value', money(dv), dv ? 'bad' : '') + '</div>' +
            (REPORTS.returns ? '' : '<p class="note">Without the customer returns report every refund looks unreturned. Load it for real results.</p>') +
            '<div class="fields" id="rfIn" style="margin-top:12px"></div><p class="note">A refund is worth checking when no return arrived within the wait period and no reimbursement was paid for that order. Policy windows were changed in 2025; confirm current ones in Seller Central.</p></div>' +
            '<div class="card"><h2>Orders</h2>' + table([['Order', function (r) { return esc(r.orderId); }], ['SKU', function (r) { return esc(r.sku); }], ['Refunded', function (r) { return money(r.refunded); }, 1],
              ['Refund date', function (r) { return esc(r.refundDate || '—'); }], ['Days', function (r) { return r.ageDays == null ? '—' : r.ageDays; }, 1], ['Status', function (r) { return statusTag(r.status); }]], rf.slice(0, 300)) + '</div>';
          out.innerHTML = html; $('#rfIn').appendChild(inputs([['waitDays', 'Wait for the return (days)'], ['deadlineDays', 'Claim deadline (days)']], R, draw)); return;
        }
      } else if (t === 'pnl') {
        html = need(['settlement']);
        if (REPORTS.settlement) {
          var skus = {}; REPORTS.settlement.rows.forEach(function (o) { if (o.sku) skus[o.sku] = 1; });
          Object.keys(skus).forEach(function (k) { if (R.cogs[k] == null) R.cogs[k] = app.pIn().landedCost || ''; });
          var pn = A.settlementPnl(REPORTS.settlement.rows, R.cogs), tot = pn.totals, losers = pn.rows.filter(function (x) { return x.net < 0; });
          summary.pnl = { sales: tot.sales, net: tot.net, losers: losers.map(function (x) { return x.sku; }) };
          html += '<div class="card"><div class="kpis">' + kpi('Sales', money(tot.sales), '', tot.units + ' units') + kpi('Amazon paid you', money(tot.amazonNet)) + kpi('True profit', money(tot.net), tot.net < 0 ? 'bad' : 'good', tot.sales ? pctf(tot.net / tot.sales * 100) + ' margin' : '') +
            kpi('Losing SKUs', losers.length, losers.length ? 'bad' : 'good') + kpi('Reconciliation', pn.reconDiff == null ? '—' : pn.reconDiff === 0 ? '✓ matches deposit' : money(pn.reconDiff) + ' off', pn.reconDiff ? 'warn' : 'good') + '</div>' +
            '<p class="note">Sales tax collected and remitted by Amazon is left out. Lines with no SKU (storage, subscription and similar: ' + money(pn.unallocated) + ') are shared by units sold. Edit unit cost (COGS) per SKU below.</p></div>' +
            '<div class="card"><h2>Profit by SKU (worst first)</h2>' + table([['SKU', function (r) { return esc(r.sku); }], ['Units', function (r) { return r.units; }, 1], ['Sales', function (r) { return money(r.sales); }, 1], ['Fees', function (r) { return money(r.fees); }, 1],
              ['Refunds', function (r) { return money(r.refunds); }, 1], ['Promos', function (r) { return money(r.promos); }, 1], ['Shared', function (r) { return money(r.allocated); }, 1], ['Amazon net', function (r) { return money(r.amazonNet); }, 1],
              ['Unit cost', function (r) { return '<input data-cogs="' + esc(r.sku) + '" value="' + esc(R.cogs[r.sku]) + '" aria-label="Unit cost" style="width:70px;padding:5px">'; }], ['True profit', function (r) { return '<b class="' + (r.net < 0 ? 'bad' : '') + '">' + money(r.net) + '</b>'; }, 1], ['Margin', function (r) { return pctf(r.margin); }, 1]], pn.rows) +
            (pn.otherLines.length ? '<h3>Lines with no SKU</h3>' + table([['Description', function (r) { return esc(r.desc); }], ['Amount', function (r) { return money(r.amount); }, 1]], pn.otherLines) : '') + '</div>';
        }
      } else if (t === 'terms') {
        html = need(['searchTerms']);
        if (REPORTS.searchTerms) {
          var pp = C.ppc(S.ppc), tgt = +R.targetAcos || pp.targetAcos || 30, stop = +R.stopClicks || pp.stopLossClicks || 15;
          var hv = A.harvest(REPORTS.searchTerms.rows, { targetAcos: tgt, stopClicks: stop, breakEvenCpa: +S.ppc.profitBeforeAds || 0 });
          summary.terms = { promote: hv.promote.length, negate: hv.negate.length, wasted: hv.wasted };
          html += '<div class="card"><div class="kpis">' + kpi('Promote to exact', hv.promote.length, hv.promote.length ? 'good' : '') + kpi('Product targets (ASINs)', hv.asins.length) + kpi('Negate', hv.negate.length, hv.negate.length ? 'warn' : '') + kpi('Wasted spend', money(hv.wasted), hv.wasted ? 'bad' : '') + '</div>' +
            '<div class="fields" id="tIn" style="margin-top:12px"></div><div class="row" style="margin-top:10px"><button class="btn sm" id="dlTerms">Download action list (CSV)</button></div>' +
            '<p class="note">Promote: at least 2 orders at or under target ACoS, not already an exact keyword. Negate: ' + stop + '+ clicks with no order, or cost per order far above your profit per unit. Starting bid = sales per click × target ACoS.</p></div>' +
            '<div class="card"><h2>Promote to exact match</h2>' + termTable(hv.promote.concat(hv.asins), true) + '</div><div class="card"><h2>Add as negative exact</h2>' + termTable(hv.negate, false) + '</div>';
          out.innerHTML = html;
          var tIn = { targetAcos: R.targetAcos || String(tgt), stopClicks: R.stopClicks || String(stop) };
          $('#tIn').appendChild(inputs([['targetAcos', 'Target ACoS %'], ['stopClicks', 'Clicks without a sale before negating']], tIn, function () { R.targetAcos = tIn.targetAcos; R.stopClicks = tIn.stopClicks; app.save(); draw(); }));
          $('#dlTerms').onclick = function () { download('search-term-actions.csv', A.harvestCsv(hv)); };
          return;
        }
      } else if (t === 'parity') {
        var us = S.profit.US, P = R.parity;
        if (!P.priceCa) P.priceCa = (Math.ceil((+us.price || 0) * (+P.fx || 1.38)) - 0.01).toFixed(2);
        var pr = A.parity({ l: us.l, w: us.w, h: us.h, weight: us.weight, category: us.category, priceUs: us.price, priceCa: P.priceCa, fx: P.fx, landedUs: us.landedCost,
          inboundUs: us.inboundPerUnit, inboundCa: P.inboundCa, returnRate: us.returnRate, tacos: us.tacos, extraDutyCaPct: P.extraDutyCaPct, brokerageCa: P.brokerageCa });
        summary.parity = { us: pr.us.margin, ca: pr.ca.margin, parityPrice: pr.parityPrice };
        html = '<div class="grid"><div class="card"><h2>Canada inputs for "' + esc(us.name) + '"</h2><div id="pIn"></div><p class="note">US price, size, weight and costs come from the profit calculator (US). FX is Canadian dollars per 1 US dollar.</p></div>' +
          '<div><div class="card"><div class="kpis">' + kpi('US margin', pctf(pr.us.margin), '', '$' + pr.us.net.toFixed(2) + ' / unit') + kpi('Canada margin', pctf(pr.ca.margin), pr.ca.margin < pr.us.margin - 5 ? 'warn' : 'good', 'C$' + pr.ca.net.toFixed(2) + ' / unit') +
          kpi('Canada price in USD', '$' + pr.caInUsd.toFixed(2)) + kpi('Price for equal margin', 'C$' + pr.parityPrice.toFixed(2)) + '</div></div>' +
          '<div class="card"><h2>Side by side</h2>' + table([['', function (r) { return r[0]; }], ['US', function (r) { return r[1]; }, 1], ['Canada', function (r) { return r[2]; }, 1]],
            [['Price', '$' + pr.us.price.toFixed(2), 'C$' + pr.ca.price.toFixed(2)], ['Size tier', esc(pr.us.tier), esc(pr.ca.tier)], ['FBA fee', '$' + pr.us.fee.toFixed(2), 'C$' + pr.ca.fee.toFixed(2)],
             ['Referral', '$' + pr.us.referral.toFixed(2), 'C$' + pr.ca.referral.toFixed(2)], ['Landed cost', '$' + (+us.landedCost).toFixed(2), 'C$' + pr.ca.landed.toFixed(2)], ['Net / unit', '$' + pr.us.net.toFixed(2), 'C$' + pr.ca.net.toFixed(2)]]) + '</div>' +
          (pr.flags.length ? '<div class="card ai-card"><h2>✦ AI advisor</h2><ul class="advice">' + pr.flags.map(function (f) { return '<li class="warn">' + esc(f) + '</li>'; }).join('') + '</ul></div>' : '<div class="card ai-card"><h2>✦ AI advisor</h2><ul class="advice"><li class="good">Canadian pricing keeps a margin close to the US.</li></ul></div>') + '</div></div>';
        out.innerHTML = html;
        $('#pIn').appendChild(inputs([['priceCa', 'Canada price (C$)'], ['fx', 'FX: C$ per US$1'], ['inboundCa', 'Inbound to Amazon.ca / unit (C$)'], ['extraDutyCaPct', 'Extra Canadian duty %'], ['brokerageCa', 'Brokerage / unit (C$)']], P, draw));
        return;
      } else if (t === 'cash') {
        var cfg = R.cash, pr2 = C.profit(S.mkt, app.pIn());
        if (!cfg.monthlyRevenue) cfg.monthlyRevenue = String(pr2.monthlyRevenue);
        if (!cfg.amazonFeePct) cfg.amazonFeePct = String(pr2.amazonTakePct);
        if (!cfg.monthlyAds) cfg.monthlyAds = String(Math.round(pr2.monthlyRevenue * (+app.pIn().tacos || 0) / 100));
        var cf = A.cashflow(cfg);
        summary.cash = { lowest: cf.lowest, negativeWeeks: cf.negativeWeeks.length, ccc: cf.ccc };
        html = '<div class="grid"><div><div class="card"><h2>Cash inputs</h2><div id="cIn"></div></div><div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Purchase orders</h2><div class="row"><button class="btn sm ghost" id="poFromInv">From reorder planner</button><button class="btn sm ghost" id="poAdd">+ PO</button></div></div><div id="poList"></div></div></div>' +
          '<div><div class="card"><div class="kpis">' + kpi('Lowest cash', money(cf.lowest.cash), cf.lowest.cash < 0 ? 'bad' : '', 'week ' + cf.lowest.week) + kpi('Weeks below zero', cf.negativeWeeks.length, cf.negativeWeeks.length ? 'bad' : 'good') +
          kpi('Cash conversion cycle', cf.ccc + ' days', '', 'inventory days + payout lag - supplier terms') + '</div></div><div class="card"><h2>Cash balance, next 26 weeks</h2>' + cashChart(cf) + '</div>' +
          '<div class="card ai-card"><h2>✦ AI advisor</h2><ul class="advice">' + cashAdvice(cf).map(function (a) { return '<li class="' + a[0] + '">' + esc(a[1]) + '</li>'; }).join('') + '</ul></div></div></div>';
        out.innerHTML = html;
        $('#cIn').appendChild(inputs([['startCash', 'Cash today'], ['monthlyRevenue', 'Monthly sales'], ['amazonFeePct', 'Amazon fees % of sales'], ['monthlyAds', 'Monthly ad spend'], ['monthlyOpex', 'Other monthly costs'],
          ['payoutDays', 'Days between payouts'], ['reservePct', 'Payout held in reserve %'], ['supplierTermsDays', 'Supplier payment terms (days)'], ['daysInventory', 'Days of inventory held']], cfg, draw));
        poEditor(cfg); return;
      }
      out.innerHTML = html;
      $$('[data-ms]', out).forEach(function (i) { i.onchange = function () { (R.measured[i.dataset.ms] = R.measured[i.dataset.ms] || {})[i.dataset.mk] = i.value; app.save(); draw(); }; });
      $$('[data-au]', out).forEach(function (i) { i.onchange = function () { R.annual[i.dataset.au] = i.value; app.save(); draw(); }; });
      $$('[data-cogs]', out).forEach(function (i) { i.onchange = function () { R.cogs[i.dataset.cogs] = i.value; app.save(); draw(); }; });
    }
    function termTable(rows, promote) {
      if (!rows.length) return '<p class="note">Nothing here yet.</p>';
      return table([['Search term', function (r) { return esc(r.term); }], ['Campaign / ad group', function (r) { return esc(r.campaign) + '<br><span class="note">' + esc(r.adGroup) + '</span>'; }], ['Clicks', function (r) { return r.clicks; }, 1],
        ['Spend', function (r) { return money(r.spend); }, 1], ['Sales', function (r) { return money(r.sales); }, 1], ['Orders', function (r) { return r.orders; }, 1], ['ACoS', function (r) { return r.acos == null ? '—' : pctf(r.acos); }, 1]]
        .concat(promote ? [['Start bid', function (r) { return money(r.bid); }, 1]] : []), rows.slice(0, 200));
    }
    function cashChart(cf) {
      var W = 560, H = 180, P = 30, vals = cf.weeks.map(function (w) { return w.cash; }), max = Math.max.apply(null, vals.concat([0])), min = Math.min.apply(null, vals.concat([0])), span = (max - min) || 1;
      function x(i) { return P + i / (vals.length - 1) * (W - P * 2); } function y(v) { return H - P - (v - min) / span * (H - P * 2); }
      return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Projected cash balance by week"><line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#e06a5f" stroke-dasharray="4 4"/>' +
        '<path d="' + vals.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join('') + '" fill="none" stroke="#c9a84c" stroke-width="2.5"/>' +
        [1, 7, 13, 19, 26].map(function (wk) { return '<text x="' + x(wk - 1) + '" y="' + (H - 8) + '" fill="#9a958b" font-size="11" text-anchor="middle">wk ' + wk + '</text>'; }).join('') + '</svg>';
    }
    function cashAdvice(cf) {
      var a = [];
      if (cf.negativeWeeks.length) a.push(['bad', 'Cash goes negative in week ' + cf.negativeWeeks[0] + '. Options: smaller first PO, longer supplier terms, a lower deposit, or financing before then.']);
      else a.push(['good', 'Cash stays positive for 26 weeks; the low point is ' + money(cf.lowest.cash) + ' in week ' + cf.lowest.week + '.']);
      if (cf.ccc > 90) a.push(['warn', 'Each dollar is tied up for about ' + cf.ccc + ' days before it comes back. Negotiating 30-day supplier terms shortens this directly.']);
      return a;
    }
    function poEditor(cfg) {
      var box = $('#poList'), cols = [['name', 'PO'], ['orderDay', 'Order in (days)'], ['units', 'Units'], ['unitCost', 'Unit cost'], ['depositPct', 'Deposit %'], ['productionDays', 'Production days'], ['transitDays', 'Transit days'], ['freight', 'Freight'], ['dutyAndFees', 'Duty and fees']];
      box.innerHTML = cfg.pos.length ? '<div class="tbl-wrap"><table><tr>' + cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '<th></th></tr>' + cfg.pos.map(function (p, i) {
        return '<tr>' + cols.map(function (c) { return '<td><input data-po="' + i + '" data-pk="' + c[0] + '" value="' + esc(p[c[0]]) + '" aria-label="' + c[1] + '" style="width:' + (c[0] === 'name' ? 110 : 70) + 'px;padding:5px"></td>'; }).join('') + '<td><button class="btn sm danger" data-podel="' + i + '" aria-label="Remove PO">✕</button></td></tr>'; }).join('') + '</table></div>'
        : '<p class="note">Add the purchase orders you plan to place. "From reorder planner" adds one per SKU that needs reordering.</p>';
      $$('[data-po]', box).forEach(function (i) { i.onchange = function () { cfg.pos[+i.dataset.po][i.dataset.pk] = i.value; app.save(); draw(); }; });
      $$('[data-podel]', box).forEach(function (b) { b.onclick = function () { cfg.pos.splice(+b.dataset.podel, 1); app.save(); draw(); }; });
      $('#poAdd').onclick = function () { cfg.pos.push({ name: 'PO ' + (cfg.pos.length + 1), orderDay: '7', units: '500', unitCost: app.pIn().landedCost || '5', depositPct: '30', productionDays: '30', transitDays: '35', freight: '400', dutyAndFees: '200' }); app.save(); draw(); };
      $('#poFromInv').onclick = function () {
        S.inventory.skus.forEach(function (s) { var r = C.inventory(s, F.FEES[S.mkt]); if (r.suggestedOrder > 0) cfg.pos.push({ name: s.name, orderDay: String(Math.max(1, Math.round((new Date(r.reorderBy || Date.now()) - Date.now()) / 864e5))), units: String(r.suggestedOrder),
          unitCost: s.unitCost, depositPct: '30', productionDays: s.supplierLeadDays, transitDays: s.transitDays, freight: String(Math.round(r.suggestedOrder * 0.5)), dutyAndFees: String(Math.round(r.suggestedOrder * (+s.unitCost || 0) * 0.05)) }); });
        app.save(); draw(); };
    }
  };
})();
