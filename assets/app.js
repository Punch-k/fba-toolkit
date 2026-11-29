/* FBA Toolkit - app shell, the 7 modules, settings and the AI panel. No dependencies. */
(function () {
  'use strict';
  var F = window.FBAFees, C = window.FBACalc, AI = window.FBAAI, n = C.n;
  var KEY = 'fba-toolkit-v1';

  /* ================= STATE ================= */
  var DEFAULTS = {
    mkt: 'US',
    profit: { US: { name: 'Bamboo cutting board set', price: '29.99', category: 'Home and kitchen', l: '10', w: '8', h: '4', weight: '1.1', apparel: false,
                    landedCost: '6.00', inboundPerUnit: '0.60', prepPerUnit: '0.20', returnRate: '5', returnLossPct: '50', tacos: '10',
                    monthsInStock: '2', monthlyUnits: '300', otherPerUnit: '0', feeOverride: '', peakMode: 'auto', surcharge: true },
              CA: { name: 'Bamboo cutting board set', price: '39.99', category: 'Home and kitchen', l: '25', w: '20', h: '10', weight: '500', apparel: false,
                    landedCost: '8.20', inboundPerUnit: '0.80', prepPerUnit: '0.25', returnRate: '5', returnLossPct: '50', tacos: '10',
                    monthsInStock: '2', monthlyUnits: '150', otherPerUnit: '0', feeOverride: '', peakMode: 'auto', surcharge: true },
              saved: [] },
    research: { form: { name: 'Bamboo cutting board set', monthlyUnits: '400', avgReviews: '250', price: '29.99', margin: '', sizeClass: 'large', seasonality: '1', risk: '2' },
                weights: {}, ideas: [] },
    inventory: { sel: 0, skus: [{ name: 'BOARD-SET-01', dailySales: '10', variabilityPct: '30', supplierLeadDays: '25', transitDays: '30', checkInDays: '10',
                 reviewDays: '7', serviceLevel: '95', onHand: '500', inbound: '0', onOrder: '0', targetCoverDays: '60', moq: '300',
                 unitCost: '6', holdingPct: '25', orderCost: '150' }] },
    landed: { qty: '1000', unitCost: '5.00', fxRate: '1', unitsPerCarton: '40', cartonUnits: 'cm', cartonL: '50', cartonW: '40', cartonH: '35', cartonWeight: '18',
              freightMode: 'sea', seaRatePerCbm: '120', airRatePerKg: '6', freightTotal: '', freightFixed: '250', dutyPct: '4', extraTariffPct: '0',
              brokerage: '150', insurancePct: '0.5', prepPerUnit: '0.15', inspection: '300', inboundToAmazon: '400' },
    ppc: { price: '', profitBeforeAds: '', cvr: '10', targetAcos: '', adSpend: '900', totalSales: '9000',
           keywords: [{ term: 'bamboo cutting board', spend: '60', sales: '0', clicks: '20', orders: '0', bid: '1.00' },
                      { term: 'cutting board set', spend: '50', sales: '300', clicks: '40', orders: '10', bid: '1.20' },
                      { term: 'wood chopping board', spend: '40', sales: '90', clicks: '30', orders: '3', bid: '1.30' }] },
    launch: { done: {} },
    ai: { provider: 'builtin', ollamaUrl: 'http://localhost:11434', ollamaModel: 'llama3.2:3b', openaiUrl: 'https://api.openai.com', openaiModel: 'gpt-4o-mini',
          openaiKey: '', anthropicKey: '', anthropicModel: 'claude-haiku-5-5', geminiKey: '', geminiModel: 'gemini-flash-latest', remember: false },
    imported: null
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(a, b) { Object.keys(b || {}).forEach(function (k) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], b[k]); else a[k] = b[k]; }); return a; }
  var S = clone(DEFAULTS);
  try { merge(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* fresh start */ }
  var saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      var copy = clone(S);
      if (!S.ai.remember) { copy.ai.openaiKey = ''; copy.ai.anthropicKey = ''; copy.ai.geminiKey = ''; }
      try { localStorage.setItem(KEY, JSON.stringify(copy)); } catch (e) { /* storage full or blocked */ }
    }, 250);
  }

  /* ================= HELPERS ================= */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function M() { return F.FEES[S.mkt]; }
  function money(v) { if (!isFinite(v)) return '—'; var s = M().symbol; return (v < 0 ? '-' : '') + s + Math.abs(v).toFixed(2); }
  function pctf(v) { return isFinite(v) ? (Math.round(v * 10) / 10) + '%' : '—'; }
  function units() { return S.mkt === 'US' ? { len: 'in', wt: 'lb' } : { len: 'cm', wt: 'g' }; }

  // field definition: [key, label, type, opts]
  function field(def, val) {
    var k = def[0], label = def[1], type = def[2] || 'number', o = def[3] || {}, id = 'f-' + (o.scope || '') + k, wide = o.wide ? ' wide' : '';
    var hint = o.hint ? '<small>' + esc(o.hint) + '</small>' : '';
    if (type === 'check') return '<label class="f chk' + wide + '"><input type="checkbox" data-k="' + k + '"' + (val ? ' checked' : '') + '> ' + esc(label) + '</label>';
    if (type === 'select') return '<div class="f' + wide + '"><label for="' + id + '">' + esc(label) + '</label><select id="' + id + '" data-k="' + k + '">' +
      o.options.map(function (op) { var v = Array.isArray(op) ? op[0] : op, t = Array.isArray(op) ? op[1] : op; return '<option value="' + esc(v) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' + hint + '</div>';
    var inputType = type === 'text' ? 'text' : 'number';
    return '<div class="f' + wide + '"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="' + inputType + '" data-k="' + k + '" value="' + esc(val) + '"' +
      (inputType === 'number' ? ' step="any" inputmode="decimal"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '>' + hint + '</div>';
  }
  function bindFields(root, obj, onChange) {
    $$('[data-k]', root).forEach(function (inp) {
      var ev = inp.tagName === 'SELECT' || inp.type === 'checkbox' ? 'change' : 'input';
      inp.addEventListener(ev, function () { obj[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : inp.value; save(); onChange(inp.dataset.k); });
    });
  }
  function kpi(label, value, cls, sub) { return '<div class="kpi"><span>' + esc(label) + '</span><b class="' + (cls || '') + '">' + value + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>'; }
  function adviceList(items) { return '<ul class="advice">' + items.map(function (a) { return '<li class="' + a[0] + '">' + esc(a[1]) + '</li>'; }).join('') + '</ul>'; }
  function aiCard(items, topic) {
    return '<div class="card ai-card"><h2>✦ AI advisor</h2>' + adviceList(items) +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn sm ghost" data-ask="' + esc(topic) + '">Ask AI to explain this</button></div></div>';
  }
  function tag(conf) { return '<span class="tag ' + conf + '">' + (conf === 'published' ? '2026 rate card' : 'estimate: verify') + '</span>'; }
  function bars(rows, max) {
    return rows.map(function (r) { var w = max ? Math.max(0, Math.min(100, Math.abs(r[1]) / max * 100)) : 0;
      return '<div class="bar"><span>' + esc(r[0]) + '</span><div class="track"><div class="fill ' + (r[2] || '') + '" style="width:' + w + '%"></div></div><span>' + r[3] + '</span></div>'; }).join('');
  }
  function head(num, title, sub) { return '<div class="vh"><div><span class="eyebrow">Module ' + num + '</span><h1 id="h-' + title[0] + '">' + esc(title[1]) + '</h1></div><p>' + esc(sub) + '</p></div>'; }

  /* ================= 1. PROFIT ================= */
  function pIn() { return S.profit[S.mkt]; }
  function renderProfit() {
    var v = $('#view-profit'), i = pIn(), u = units(), cats = Object.keys(M().referral.categories);
    var F1 = [['name', 'Product name', 'text', { wide: true }], ['price', 'Selling price (' + M().currency + ')'], ['category', 'Category', 'select', { options: cats }],
      ['l', 'Length (' + u.len + ')'], ['w', 'Width (' + u.len + ')'], ['h', 'Height (' + u.len + ')'], ['weight', 'Unit weight (' + u.wt + ')'], ['apparel', 'Apparel item', 'check'],
      ['monthlyUnits', 'Expected units / month']];
    var F2 = [['landedCost', 'Landed cost / unit', 'number', { hint: 'Product + freight + duty (module 04)' }], ['inboundPerUnit', 'Inbound to Amazon / unit'],
      ['prepPerUnit', 'Prep and labels / unit'], ['otherPerUnit', 'Other / unit'], ['tacos', 'Ad spend (% of sales)', 'number', { hint: 'TACoS' }],
      ['returnRate', 'Return rate %'], ['returnLossPct', 'Loss per return (% of price)'], ['monthsInStock', 'Months in FBA storage']];
    var F3 = [['feeOverride', 'Fee override (' + M().symbol + ')', 'number', { ph: 'from Revenue Calculator', hint: 'Exact FBA fee wins over the estimate' }],
      ['peakMode', 'Holiday peak', 'select', { options: [['auto', 'Auto by date'], ['on', 'Always on'], ['off', 'Off']] }], ['surcharge', '3.5% fuel and logistics surcharge', 'check']];
    v.innerHTML = head('01', ['profit', 'Profit and fee calculator'], 'Every Amazon fee for ' + (S.mkt === 'US' ? 'Amazon.com' : 'Amazon.ca') + ', with the size tier worked out from your dimensions. Paste Amazon\'s exact fee to override any estimate.') +
      '<div class="grid"><div><form class="card" id="profitForm" onsubmit="return false"><h2>Product</h2><div class="fields">' + F1.map(function (d) { return field(d, i[d[0]]); }).join('') + '</div>' +
      '<h3>Your costs</h3><div class="fields">' + F2.map(function (d) { return field(d, i[d[0]]); }).join('') + '</div>' +
      '<h3>Amazon fee settings</h3><div class="fields">' + F3.map(function (d) { return field(d, i[d[0]]); }).join('') + '</div>' +
      '<div class="row" style="margin-top:14px"><button type="button" class="btn sm" id="saveProduct">Save product</button><button type="button" class="btn sm ghost" id="toResearch">Score in research</button>' +
      '<a class="btn sm ghost" target="_blank" rel="noopener" href="' + M().officialCalculator + '">Amazon Revenue Calculator ↗</a></div></form>' +
      '<div class="card" id="savedProducts"></div></div><div id="profitOut"></div></div>';
    bindFields($('#profitForm'), i, updateProfit);
    $('#saveProduct').onclick = function () { var r = C.profit(S.mkt, i); S.profit.saved.unshift({ mkt: S.mkt, i: clone(i), net: r.net, margin: r.margin, roi: r.roi, at: new Date().toISOString().slice(0, 10) }); S.profit.saved = S.profit.saved.slice(0, 30); save(); renderSaved(); };
    $('#toResearch').onclick = function () { var r = C.profit(S.mkt, i); merge(S.research.form, { name: i.name, price: i.price, margin: String(r.margin), sizeClass: sizeClassOf(r.fee.tier.tier) }); save(); go('research'); };
    renderSaved(); updateProfit();
  }
  function sizeClassOf(t) { return { smallStandard: 'small', envelope: 'small', largeStandard: 'large', standard: 'large', largeBulky: 'bulky', smallOversize: 'bulky' }[t] || 'xl'; }
  function updateProfit() {
    var i = pIn(), r = C.profit(S.mkt, i), c = r.costs, out = $('#profitOut');
    if (!out) return;
    var cls = r.net < 0 ? 'bad' : r.margin < 15 ? 'bad' : r.margin < 25 ? 'warn' : 'good';
    var max = n(i.price) || 1;
    var rows = [['Referral', c.referral], ['FBA fulfilment', c.fulfilment], ['Storage', c.storage], ['Landed cost', c.landed], ['Inbound', c.inbound],
      ['Prep', c.prep], ['Returns', c.returns], ['Ads', c.ads], ['Other', c.other]].filter(function (x) { return x[1] > 0; })
      .map(function (x) { return [x[0], x[1], '', money(x[1])]; });
    rows.push(['Net profit', r.net, r.net >= 0 ? 'net' : 'neg', money(r.net)]);
    var t = r.fee.tier;
    out.innerHTML = '<div class="card"><div class="kpis">' + kpi('Net profit / unit', money(r.net), cls) + kpi('Net margin', pctf(r.margin), cls) + kpi('ROI on cash', pctf(r.roi)) +
      kpi('Break-even ACoS', pctf(r.breakEvenAcos)) + kpi('Monthly profit', money(r.monthlyProfit), r.monthlyProfit < 0 ? 'bad' : '', n(i.monthlyUnits) + ' units') + kpi('Break-even price', money(r.breakEvenPrice)) + '</div></div>' +
      '<div class="card"><h2>Where the money goes (per unit, price ' + money(n(i.price)) + ')</h2>' + bars(rows, max) + '<p class="note">Amazon takes ' + pctf(r.amazonTakePct) + ' of the price in referral, fulfilment and storage fees.</p></div>' +
      '<div class="card"><h2>Amazon fees</h2><div class="tbl-wrap"><table>' +
      '<tr><th>Size tier</th><td>' + esc(t.label) + ' ' + tag(r.fee.confidence) + '</td></tr>' +
      '<tr><th>Shipping weight</th><td>' + t.shippingWeight + ' ' + t.weightUnit + ' <span class="note">(unit ' + t.unitWeight + ', dimensional ' + t.dimWeight + ')</span></td></tr>' +
      '<tr><th>FBA fulfilment fee</th><td>' + money(c.fulfilment) + (r.usedOverride ? ' <span class="tag good">your override</span>' : ' <span class="note">base ' + money(r.fee.base) + (r.fee.peak ? ' + peak ' + money(r.fee.peak) : '') + (r.fee.surcharge ? ' + surcharge ' + money(r.fee.surcharge) : '') + '</span>') + '</td></tr>' +
      '<tr><th>Referral fee</th><td>' + money(c.referral) + ' <span class="note">(' + pctf(r.referral.pct) + ' of price)</span> ' + tag(r.referral.confidence) + '</td></tr>' +
      '<tr><th>Storage</th><td>' + money(r.storageInfo.perUnit) + ' / month <span class="note">(' + r.storageInfo.volume.toFixed(3) + ' ' + r.storageInfo.unit + ' × ' + money(r.storageInfo.rate) + ', ' + (F.isPeak(S.mkt) ? 'Q4 peak rate' : 'off-peak rate') + ')</span></td></tr>' +
      '</table></div>' + (r.fee.notes.length ? '<p class="note">' + r.fee.notes.map(esc).join(' ') + '</p>' : '') + '</div>' +
      aiCard(AI.advise.profit(r, i, S.mkt), 'Explain my profit and how to improve it');
    bindAsk(out);
  }
  function renderSaved() {
    var box = $('#savedProducts'), list = S.profit.saved.filter(function (s) { return s.mkt === S.mkt; });
    if (!list.length) { box.innerHTML = '<h2>Saved products</h2><p class="note">Save products to compare them side by side.</p>'; return; }
    box.innerHTML = '<h2>Saved products</h2><div class="tbl-wrap"><table><tr><th>Product</th><th class="num">Net</th><th class="num">Margin</th><th></th></tr>' +
      list.map(function (s, k) { return '<tr><td>' + esc(s.i.name) + '<br><span class="note">' + esc(s.at) + '</span></td><td class="num">' + money(s.net) + '</td><td class="num">' + pctf(s.margin) +
        '</td><td class="num"><button class="btn sm ghost" data-load="' + k + '">Load</button> <button class="btn sm danger" data-del="' + k + '" aria-label="Delete">✕</button></td></tr>'; }).join('') + '</table></div>';
    $$('[data-load]', box).forEach(function (b) { b.onclick = function () { S.profit[S.mkt] = clone(list[+b.dataset.load].i); save(); renderProfit(); }; });
    $$('[data-del]', box).forEach(function (b) { b.onclick = function () { S.profit.saved.splice(S.profit.saved.indexOf(list[+b.dataset.del]), 1); save(); renderSaved(); }; });
  }

  /* ================= 2. RESEARCH ================= */
  function renderResearch() {
    var v = $('#view-research'), p = S.research.form;
    if (!p.margin) p.margin = String(C.profit(S.mkt, pIn()).margin);
    var defs = [['name', 'Product idea', 'text', { wide: true }], ['monthlyUnits', 'Avg monthly units (top 10)'], ['avgReviews', 'Avg reviews (top 10)'],
      ['price', 'Typical price'], ['margin', 'Your net margin %', 'number', { hint: 'From the profit calculator' }],
      ['sizeClass', 'Size class', 'select', { options: [['small', 'Small standard'], ['large', 'Large standard'], ['bulky', 'Bulky'], ['xl', 'Extra-large']] }],
      ['seasonality', 'Seasonality', 'select', { options: [['1', '1: sells all year'], ['2', '2'], ['3', '3: clear peaks'], ['4', '4'], ['5', '5: one season only']] }],
      ['risk', 'Risk', 'select', { options: [['1', '1: simple, no compliance'], ['2', '2'], ['3', '3: some compliance or fragility'], ['4', '4'], ['5', '5: regulated, patented or brand-dominated']] }]];
    v.innerHTML = head('02', ['research', 'Product research scorecard'], 'Score an idea from what you see on page one for the main keyword. Adjust the weights to match your strategy.') +
      '<div class="grid"><div><form class="card" id="resForm" onsubmit="return false"><h2>Idea</h2><div class="fields">' + defs.map(function (d) { return field(d, p[d[0]]); }).join('') + '</div>' +
      '<details style="margin-top:12px"><summary class="note" style="cursor:pointer">Adjust weights</summary><div class="fields" id="wts" style="margin-top:10px">' +
      C.RESEARCH_CRITERIA.map(function (c) { return field([c.key, c.label + ' weight', 'number', { scope: 'w', hint: c.hint }], S.research.weights[c.key] != null ? S.research.weights[c.key] : c.weight); }).join('') + '</div></details>' +
      '<div class="row" style="margin-top:14px"><button type="button" class="btn sm" id="saveIdea">Save idea</button></div></form><div class="card" id="ideas"></div></div><div id="resOut"></div></div>';
    bindFields($('#resForm .fields'), p, updateResearch);
    bindFields($('#wts'), S.research.weights, updateResearch);
    $('#saveIdea').onclick = function () { var r = C.researchScore(p, S.research.weights); S.research.ideas.unshift({ p: clone(p), score: r.score, verdict: r.verdict }); save(); renderIdeas(); };
    renderIdeas(); updateResearch();
  }
  function updateResearch() {
    var p = S.research.form, r = C.researchScore(p, S.research.weights), out = $('#resOut'); if (!out) return;
    var cls = r.score >= 75 ? 'good' : r.score >= 60 ? '' : r.score >= 45 ? 'warn' : 'bad';
    var dial = '<svg class="chart" viewBox="0 0 200 120" role="img" aria-label="Score ' + r.score + ' of 100"><path d="M20 110 A80 80 0 0 1 180 110" fill="none" stroke="#191b20" stroke-width="16" stroke-linecap="round"/>' +
      '<path d="M20 110 A80 80 0 0 1 180 110" fill="none" stroke="#c9a84c" stroke-width="16" stroke-linecap="round" stroke-dasharray="' + (251.3 * r.score / 100) + ' 400"/>' +
      '<text x="100" y="100" text-anchor="middle" fill="#ede9e0" font-size="34" font-weight="600">' + r.score + '</text></svg>';
    out.innerHTML = '<div class="card"><div class="kpis"><div class="kpi" style="grid-column:span 1">' + dial + '</div>' + kpi('Verdict', esc(r.verdict), cls) + kpi('Top-10 market / month', money(r.estMonthlyRevenue)) + '</div></div>' +
      '<div class="card"><h2>Score breakdown</h2>' + bars(C.RESEARCH_CRITERIA.map(function (c) { return [c.label, r.parts[c.key], r.parts[c.key] < 5 ? 'neg' : r.parts[c.key] >= 8 ? 'net' : '', r.parts[c.key] + '/10']; }), 10) + '</div>' +
      aiCard(AI.advise.research(r, p), 'Is this product worth launching? What would make it stronger?');
    bindAsk(out);
  }
  function renderIdeas() {
    var box = $('#ideas'), list = S.research.ideas;
    if (!list.length) { box.innerHTML = '<h2>Saved ideas</h2><p class="note">Save ideas to rank them.</p>'; return; }
    var sorted = list.map(function (x, k) { return [x, k]; }).sort(function (a, b) { return b[0].score - a[0].score; });
    box.innerHTML = '<h2>Saved ideas (ranked)</h2><div class="tbl-wrap"><table><tr><th>Idea</th><th class="num">Score</th><th></th></tr>' + sorted.map(function (s) {
      return '<tr><td>' + esc(s[0].p.name) + '<br><span class="note">' + esc(s[0].verdict) + '</span></td><td class="num">' + s[0].score + '</td><td class="num"><button class="btn sm ghost" data-load="' + s[1] + '">Load</button> <button class="btn sm danger" data-del="' + s[1] + '" aria-label="Delete">✕</button></td></tr>'; }).join('') + '</table></div>';
    $$('[data-load]', box).forEach(function (b) { b.onclick = function () { S.research.form = clone(list[+b.dataset.load].p); save(); renderResearch(); }; });
    $$('[data-del]', box).forEach(function (b) { b.onclick = function () { list.splice(+b.dataset.del, 1); save(); renderIdeas(); }; });
  }

  /* ================= 3. INVENTORY ================= */
  var SKU_BLANK = { name: 'NEW-SKU', dailySales: '5', variabilityPct: '30', supplierLeadDays: '25', transitDays: '30', checkInDays: '10', reviewDays: '7', serviceLevel: '95',
    onHand: '0', inbound: '0', onOrder: '0', targetCoverDays: '60', moq: '0', unitCost: '5', holdingPct: '25', orderCost: '100' };
  function renderInventory() {
    var v = $('#view-inventory'), I = S.inventory;
    if (!I.skus.length) I.skus.push(clone(SKU_BLANK));
    if (I.sel >= I.skus.length) I.sel = 0;
    var s = I.skus[I.sel];
    var defs = [['name', 'SKU', 'text', { wide: true }], ['dailySales', 'Units sold / day'], ['variabilityPct', 'Sales variability %', 'number', { hint: 'Day-to-day swing; 30% is typical' }],
      ['supplierLeadDays', 'Supplier production days'], ['transitDays', 'Transit days'], ['checkInDays', 'FBA check-in days'], ['reviewDays', 'Days between reviews'],
      ['serviceLevel', 'In-stock target', 'select', { options: [['90', '90%'], ['95', '95%'], ['97', '97%'], ['98', '98%'], ['99', '99%']] }],
      ['onHand', 'Units at FBA'], ['inbound', 'Units inbound to FBA'], ['onOrder', 'Units on order'], ['targetCoverDays', 'Target cover after arrival (days)'], ['moq', 'Supplier MOQ'],
      ['unitCost', 'Unit cost'], ['holdingPct', 'Holding cost % / year'], ['orderCost', 'Cost per purchase order']];
    v.innerHTML = head('03', ['inventory', 'Inventory and reorder planner'], 'Safety stock, reorder point and order quantity per SKU, with Amazon\'s low-inventory and aged-inventory thresholds flagged.') +
      '<div class="grid"><div><form class="card" id="invForm" onsubmit="return false"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">SKU details</h2>' +
      '<div class="row"><button type="button" class="btn sm ghost" id="addSku">+ SKU</button><button type="button" class="btn sm danger" id="delSku">Delete</button></div></div><div class="fields">' +
      defs.map(function (d) { return field(d, s[d[0]]); }).join('') + '</div></form></div><div id="invOut"></div></div><div class="card" id="skuTable"></div>';
    bindFields($('#invForm'), s, function (k) { updateInventory(); if (k === 'name') renderSkuTable(); });
    $('#addSku').onclick = function () { I.skus.push(clone(SKU_BLANK)); I.sel = I.skus.length - 1; save(); renderInventory(); };
    $('#delSku').onclick = function () { if (I.skus.length > 1) { I.skus.splice(I.sel, 1); I.sel = 0; save(); renderInventory(); } };
    updateInventory();
  }
  function updateInventory() {
    var s = S.inventory.skus[S.inventory.sel], r = C.inventory(s, M()), out = $('#invOut'); if (!out) return;
    var cls = { 'Reorder now': 'bad', 'Reorder soon': 'warn', 'Overstock risk': 'warn', 'Healthy': 'good' }[r.status];
    out.innerHTML = '<div class="card"><div class="kpis">' + kpi('Status', r.status, cls) + kpi('Suggested order', r.suggestedOrder + ' units', '', r.reorderBy ? 'by ' + r.reorderBy : '') +
      kpi('Reorder point', r.reorderPoint + ' units') + kpi('Safety stock', r.safetyStock + ' units', '', 'z = ' + r.z) + kpi('Days of cover', r.coverDays == null ? '—' : r.coverDays, r.lowInventoryRisk ? 'warn' : '') +
      kpi('Total lead time', r.leadTime + ' days') + '</div></div>' + '<div class="card"><h2>Projected stock (next 120 days)</h2>' + chart(r) + '</div>' +
      aiCard(AI.advise.inventory(r, s, S.mkt), 'What should I reorder, how much and when?');
    bindAsk(out); renderSkuTable();
  }
  function chart(r) {
    var pts = r.projection, W = 560, H = 180, P = 28, max = Math.max(r.reorderPoint * 1.2, Math.max.apply(null, pts.map(function (p) { return p.units; })), 10);
    function x(d) { return P + d / 120 * (W - P * 2); } function y(u) { return H - P - u / max * (H - P * 2); }
    var line = pts.map(function (p, k) { return (k ? 'L' : 'M') + x(p.day).toFixed(1) + ' ' + y(p.units).toFixed(1); }).join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Projected inventory over 120 days">' +
      '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(r.reorderPoint) + '" y2="' + y(r.reorderPoint) + '" stroke="#e0a84a" stroke-dasharray="5 5"/>' +
      '<text x="' + (W - P) + '" y="' + (y(r.reorderPoint) - 6) + '" fill="#e0a84a" font-size="11" text-anchor="end">reorder point ' + r.reorderPoint + '</text>' +
      '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(r.safetyStock) + '" y2="' + y(r.safetyStock) + '" stroke="#e06a5f" stroke-dasharray="2 5"/>' +
      '<path d="' + line + '" fill="none" stroke="#c9a84c" stroke-width="2.5"/>' +
      '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + (H - P) + '" y2="' + (H - P) + '" stroke="rgba(237,233,224,.18)"/>' +
      [0, 30, 60, 90, 120].map(function (d) { return '<text x="' + x(d) + '" y="' + (H - 8) + '" fill="#9a958b" font-size="11" text-anchor="middle">day ' + d + '</text>'; }).join('') + '</svg>';
  }
  function renderSkuTable() {
    var box = $('#skuTable'); if (!box) return;
    box.innerHTML = '<h2>All SKUs</h2><div class="tbl-wrap"><table><tr><th>SKU</th><th>Status</th><th class="num">Pipeline</th><th class="num">Reorder pt</th><th class="num">Order</th><th>Reorder by</th><th class="num">Cover</th></tr>' +
      S.inventory.skus.map(function (s, k) { var r = C.inventory(s, M()), c = { 'Reorder now': 'bad', 'Reorder soon': 'warn', 'Overstock risk': 'warn', 'Healthy': 'good' }[r.status];
        return '<tr' + (k === S.inventory.sel ? ' style="background:rgba(201,168,76,.07)"' : '') + '><td><a href="#inventory" data-sel="' + k + '">' + esc(s.name) + '</a></td><td><span class="tag ' + c + '">' + r.status + '</span></td><td class="num">' + r.position +
          '</td><td class="num">' + r.reorderPoint + '</td><td class="num">' + r.suggestedOrder + '</td><td>' + (r.suggestedOrder ? (r.reorderBy || '') : '—') + '</td><td class="num">' + (r.coverDays == null ? '—' : r.coverDays + 'd') + '</td></tr>'; }).join('') + '</table></div>';
    $$('[data-sel]', box).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); S.inventory.sel = +a.dataset.sel; save(); renderInventory(); }; });
  }

  /* ================= 4. LANDED COST ================= */
  function renderLanded() {
    var v = $('#view-landed'), L = S.landed;
    var defs = [['qty', 'Order quantity'], ['unitCost', 'Unit cost (supplier)'], ['fxRate', 'FX rate to ' + M().currency, 'number', { hint: '1 if priced in ' + M().currency }],
      ['unitsPerCarton', 'Units per carton'], ['cartonUnits', 'Carton units', 'select', { options: [['cm', 'cm / kg'], ['in', 'in / lb']] }],
      ['cartonL', 'Carton length'], ['cartonW', 'Carton width'], ['cartonH', 'Carton height'], ['cartonWeight', 'Carton weight'],
      ['freightMode', 'Freight mode', 'select', { options: [['sea', 'Sea (per CBM)'], ['air', 'Air (per kg)'], ['express', 'Express (per kg)'], ['total', 'Total quote']] }],
      ['seaRatePerCbm', 'Sea rate per CBM'], ['airRatePerKg', 'Air or express rate per kg'], ['freightTotal', 'Total freight quote'], ['freightFixed', 'Fixed freight charges'],
      ['dutyPct', 'Duty rate %', 'number', { hint: S.mkt === 'US' ? 'From the HTS code' : 'From the Canadian customs tariff' }], ['extraTariffPct', 'Extra tariffs %', 'number', { hint: 'Any added tariffs on your origin country' }],
      ['brokerage', 'Customs brokerage'], ['insurancePct', 'Insurance % of goods'], ['prepPerUnit', 'Prep and labels / unit'], ['inspection', 'Inspection (total)'], ['inboundToAmazon', 'Warehouse to Amazon (total)']];
    v.innerHTML = head('04', ['landed', 'Landed cost and shipment planner'], 'True cost per unit delivered to Amazon, plus cartons, CBM, pallets and container fill, with Amazon carton limits checked.') +
      '<div class="grid"><form class="card" id="landForm" onsubmit="return false"><h2>Order and shipment</h2><div class="fields">' + defs.map(function (d) { return field(d, L[d[0]]); }).join('') + '</div>' +
      '<div class="row" style="margin-top:14px"><button type="button" class="btn sm" id="sendLanded">Use in profit calculator</button></div></form><div id="landOut"></div></div>';
    bindFields($('#landForm'), L, updateLanded);
    $('#sendLanded').onclick = function () { var r = C.landed(L); pIn().landedCost = r.perUnit.toFixed(2); save(); go('profit'); };
    updateLanded();
  }
  function updateLanded() {
    var L = S.landed, r = C.landed(L), out = $('#landOut'); if (!out) return;
    var p = r.parts;
    var rows = [['Goods', p.goods], ['Freight', p.freight], ['Duty', p.duty], ['Extra tariffs', p.extraTariff], ['Brokerage', p.brokerage], ['Insurance', p.insurance], ['Prep', p.prep], ['Inspection', p.inspection], ['To Amazon', p.toAmazon]]
      .filter(function (x) { return x[1] > 0; }).map(function (x) { return [x[0], x[1], '', money(x[1])]; });
    out.innerHTML = '<div class="card"><div class="kpis">' + kpi('Landed cost / unit', money(r.perUnit), '', 'total ' + money(r.total)) + kpi('Cartons', r.cartons, '', r.cbm + ' CBM · ' + r.kg + ' kg') +
      kpi('Freight / unit', money(r.freightPerUnit)) + kpi('Duty + tariffs / unit', money(r.dutyPerUnit)) + kpi('Pallets', r.pallets, '', 'standard pallet, 1.8 m / 72 in high') +
      kpi('Air chargeable weight', r.chargeableAirKg + ' kg') + '</div></div>' +
      '<div class="card"><h2>Cost build-up</h2>' + bars(rows, r.total) + '</div>' +
      '<div class="card"><h2>Container fill</h2>' + bars(Object.keys(r.containerFill).map(function (k) { return [k, r.containerFill[k], r.containerFill[k] > 100 ? 'neg' : '', r.containerFill[k] + '%']; }), 100) +
      '<p class="note">Usable volume: 20 ft about 33 CBM, 40 ft about 67, 40 ft high cube about 76.</p></div>' +
      aiCard(AI.advise.landed(r, L, S.mkt), 'How can I lower my landed cost per unit?');
    bindAsk(out);
  }

  /* ================= 5. PPC ================= */
  function renderPpc() {
    var v = $('#view-ppc'), P = S.ppc, pr = C.profit(S.mkt, pIn());
    if (!P.price) P.price = pIn().price;
    if (!P.profitBeforeAds) P.profitBeforeAds = (pr.net + pr.costs.ads).toFixed(2);
    var defs = [['price', 'Selling price'], ['profitBeforeAds', 'Profit / unit before ads', 'number', { hint: 'From the profit calculator' }], ['cvr', 'Conversion rate %', 'number', { hint: 'Orders ÷ clicks' }],
      ['targetAcos', 'Target ACoS %', 'number', { ph: 'auto: 70% of break-even' }], ['adSpend', 'Ad spend (period)'], ['totalSales', 'Total sales, ads + organic (period)']];
    v.innerHTML = head('05', ['ppc', 'PPC calculator'], 'Break-even and target ACoS, the highest bid you can afford, and a verdict for each keyword from your search term report.') +
      '<div class="grid"><form class="card" id="ppcForm" onsubmit="return false"><h2>Economics</h2><div class="fields">' + defs.map(function (d) { return field(d, P[d[0]]); }).join('') + '</div>' +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn sm ghost" id="ppcSync">Pull from profit calculator</button></div></form><div id="ppcOut"></div></div>' +
      '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Keywords</h2><div class="row"><button type="button" class="btn sm ghost" id="kwAdd">+ Keyword</button></div></div><div class="tbl-wrap" id="kwTable" style="margin-top:10px"></div>' +
      '<p class="note">Enter numbers from your Sponsored Products search term report for the same period.</p></div>';
    bindFields($('#ppcForm'), P, updatePpc);
    $('#ppcSync').onclick = function () { var r = C.profit(S.mkt, pIn()); P.price = pIn().price; P.profitBeforeAds = (r.net + r.costs.ads).toFixed(2); save(); renderPpc(); };
    $('#kwAdd').onclick = function () { P.keywords.push({ term: '', spend: '', sales: '', clicks: '', orders: '', bid: '' }); save(); updatePpc(); };
    updatePpc();
  }
  function updatePpc() {
    var P = S.ppc, r = C.ppc(P), out = $('#ppcOut'); if (!out) return;
    out.innerHTML = '<div class="card"><div class="kpis">' + kpi('Break-even ACoS', pctf(r.breakEvenAcos), r.breakEvenAcos <= 15 ? 'bad' : '') + kpi('Target ACoS', pctf(r.targetAcos)) +
      kpi('Max bid at target', money(r.maxCpcTarget)) + kpi('Max bid at break-even', money(r.maxCpcBreakEven)) + kpi('TACoS', pctf(r.tacos), r.tacos > r.breakEvenAcos * 0.6 ? 'warn' : '') + kpi('Stop-loss', r.stopLossClicks + ' clicks', '', 'without a sale') + '</div></div>' +
      aiCard(AI.advise.ppc(r, P, S.mkt), 'Which keywords should I change and what bids should I set?');
    bindAsk(out);
    var cols = [['term', 'Search term', 'text'], ['spend', 'Spend'], ['sales', 'Sales'], ['clicks', 'Clicks'], ['orders', 'Orders'], ['bid', 'Bid']];
    $('#kwTable').innerHTML = '<table><tr>' + cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '<th class="num">ACoS</th><th>Action</th><th class="num">New bid</th><th></th></tr>' +
      P.keywords.map(function (k, idx) { var row = r.rows[idx];
        return '<tr>' + cols.map(function (c) { return '<td><input aria-label="' + c[1] + '" data-kw="' + idx + '" data-col="' + c[0] + '" type="' + (c[2] || 'number') + '" step="any" value="' + esc(k[c[0]]) + '" style="min-width:' + (c[0] === 'term' ? 160 : 64) + 'px"></td>'; }).join('') +
          '<td class="num">' + (row.acos == null ? '—' : pctf(row.acos)) + '</td><td><span class="tag ' + ({ 'Pause or negate': 'bad', 'Lower bid': 'warn', 'Raise bid': 'good' }[row.action] || '') + '">' + row.action + '</span></td><td class="num">' + money(row.newBid) +
          '</td><td><button class="btn sm danger" data-kwdel="' + idx + '" aria-label="Remove keyword">✕</button></td></tr>'; }).join('') + '</table>';
    $$('[data-kw]').forEach(function (inp) { inp.addEventListener('change', function () { P.keywords[+inp.dataset.kw][inp.dataset.col] = inp.value; save(); updatePpc(); }); });
    $$('[data-kwdel]').forEach(function (b) { b.onclick = function () { P.keywords.splice(+b.dataset.kwdel, 1); save(); updatePpc(); }; });
  }

  /* ================= 6. LAUNCH CHECKLIST ================= */
  var CHECK = {
    common: [
      ['Business and account', [
        ['acct', 'Open a Professional seller account', 'US$39.99/month (Amazon.com) or C$29.99/month (Amazon.ca); unified North America accounts sell in both.'],
        ['tax', 'Set up tax collection and records', 'Sales tax nexus (US) or GST/HST and provincial registration (Canada). Speak to an accountant.'],
        ['bank', 'Connect deposit method and set aside cash for 2 inventory cycles', 'Amazon pays out roughly every 14 days; a reorder is usually due before the first stock sells through.']]],
      ['Brand and IP', [
        ['tm', 'File a trademark for your brand name', 'USPTO (US) or CIPO (Canada). A pending application number unlocks Brand Registry through IP Accelerator or directly.'],
        ['brand', 'Enrol in Amazon Brand Registry', 'Unlocks A+ Content, Sponsored Brands, Vine and brand protection.'],
        ['gtin', 'Buy GS1 barcodes (UPC/EAN)', 'Amazon checks barcodes against the GS1 database; resold barcodes are often rejected.']]],
      ['Product and supplier', [
        ['samples', 'Order samples from 2-3 suppliers', 'Compare quality, packaging and communication before choosing.'],
        ['spec', 'Write a product spec and quality checklist', 'Dimensions, materials, packaging, labelling, acceptable defect rate.'],
        ['inspect', 'Book a pre-shipment inspection', 'Catches defects before they reach Amazon and turn into returns and bad reviews.'],
        ['moq', 'Negotiate MOQ, price breaks and payment terms', 'A common term is 30% deposit and 70% before shipment.']]],
      ['Listing', [
        ['kw', 'Research keywords for title, bullets and backend terms', 'Put the main keyword early in the title.'],
        ['photos', 'Professional photos: white background main image plus lifestyle and infographic images', 'Main image must be on pure white, with the product filling about 85% of the frame.'],
        ['copy', 'Write title, 5 bullets and description', 'Benefits first, specific numbers, no unsupported claims.'],
        ['aplus', 'Create A+ Content', 'Needs Brand Registry.']]],
      ['Inventory and shipment', [
        ['plan', 'Create the shipment in Send to Amazon', 'Choose placement option; minimal-split placement adds an inbound placement fee.'],
        ['labels', 'Label units (FNSKU) and cartons; check carton limits', 'Use the landed cost module to check carton size and weight.'],
        ['freight', 'Book freight and customs broker', 'Confirm the importer of record, HTS / tariff code and duty rate.']]],
      ['Launch and growth', [
        ['vine', 'Enrol the first units in Amazon Vine', 'Early reviews from trusted reviewers, for brand-registered products.'],
        ['ppc', 'Launch Sponsored Products: auto plus exact-match campaigns', 'Use the PPC module to set bids under your break-even ACoS.'],
        ['coupon', 'Run a launch coupon or promotion', 'Watch the coupon fees in your margin.'],
        ['reorder', 'Set the reorder alert from the inventory planner', 'The first reorder is often due within weeks of launch.']]]
    ],
    US: [['Compliance (US)', [
      ['cpsc', 'Check CPSC requirements; children\'s products need a Children\'s Product Certificate (CPC)', 'Testing by a CPSC-accepted lab.'],
      ['fda', 'FDA rules for food-contact, cosmetics, supplements or devices', 'Food-contact items such as cutting boards need FDA-compliant materials.'],
      ['prop65', 'California Prop 65 warning if your product contains listed chemicals', 'Amazon may request it for listings shipped to California.'],
      ['origin', 'Country-of-origin marking on product and packaging', 'Required by US Customs.']]]],
    CA: [['Compliance (Canada)', [
      ['ccpsa', 'Check Canada Consumer Product Safety Act requirements', 'Health Canada rules, including stricter rules for children\'s products.'],
      ['bilingual', 'Bilingual English and French labelling', 'Required under the Consumer Packaging and Labelling Act (and Quebec\'s Charter of the French Language).'],
      ['hc', 'Health Canada licences for cosmetics, natural health products or devices', 'Cosmetic notification, NPN or device licence as applicable.'],
      ['cusma', 'Check CUSMA origin rules and duties for your goods', 'Rates depend on the tariff classification and country of origin.']]]]
  };
  function checklist() { return CHECK.common.slice(0, 4).concat(CHECK[S.mkt]).concat(CHECK.common.slice(4)); }
  function launchStats() {
    var done = 0, total = 0, next = [];
    checklist().forEach(function (g) { g[1].forEach(function (t) { total++; if (S.launch.done[S.mkt + ':' + t[0]]) done++; else next.push(t[1]); }); });
    return { done: done, total: total, next: next };
  }
  function renderLaunch() {
    var v = $('#view-launch'), st = launchStats();
    v.innerHTML = head('06', ['launch', 'Launch checklist'], 'Everything between "I have a product" and "it is selling", with the compliance steps for ' + (S.mkt === 'US' ? 'the US' : 'Canada') + '.') +
      '<div class="grid"><div class="card" id="ckList"></div><div id="ckSide"></div></div>';
    var box = $('#ckList');
    box.innerHTML = '<div class="progress" aria-label="Progress"><div style="width:' + Math.round(st.done / st.total * 100) + '%"></div></div>' +
      checklist().map(function (g) { var d = g[1].filter(function (t) { return S.launch.done[S.mkt + ':' + t[0]]; }).length;
        return '<div class="ck-group"><h3><span>' + esc(g[0]) + '</span><span>' + d + '/' + g[1].length + '</span></h3>' + g[1].map(function (t) {
          var on = !!S.launch.done[S.mkt + ':' + t[0]];
          return '<label class="ck' + (on ? ' done' : '') + '"><input type="checkbox" data-ck="' + t[0] + '"' + (on ? ' checked' : '') + '><span><span class="t">' + esc(t[1]) + '</span><br><span class="d">' + esc(t[2]) + '</span></span></label>'; }).join('') + '</div>'; }).join('');
    $$('[data-ck]', box).forEach(function (c) { c.onchange = function () { S.launch.done[S.mkt + ':' + c.dataset.ck] = c.checked; save(); renderLaunch(); }; });
    $('#ckSide').innerHTML = '<div class="card"><div class="kpis">' + kpi('Progress', Math.round(st.done / st.total * 100) + '%', '', st.done + ' of ' + st.total + ' steps') + '</div></div>' +
      aiCard(AI.advise.launch(st.done, st.total, st.next), 'What should I do next to launch, in order?') +
      '<div class="card"><p class="note">Compliance notes are a starting point, not legal advice. Confirm requirements with the regulator or a customs broker for your exact product.</p></div>';
    bindAsk($('#ckSide'));
  }

  /* ================= 7. REPORT IMPORT ================= */
  function parseDelimited(text) {
    var first = text.split(/\r?\n/)[0] || '', delim = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
    var hdr = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
    return { headers: hdr, rows: rows.map(function (r) { var o = {}; hdr.forEach(function (h, k) { o[h] = (r[k] || '').trim(); }); return o; }) };
  }
  function num(v) { return parseFloat(String(v || '').replace(/[^0-9.\-]/g, '')) || 0; }
  function pick(o, keys) { for (var i = 0; i < keys.length; i++) if (o[keys[i]] != null && o[keys[i]] !== '') return o[keys[i]]; return ''; }
  var REPORTS = [
    { id: 'feePreview', label: 'FBA fee preview', test: function (h) { return h.indexOf('estimated-fee-total') >= 0 || h.indexOf('expected-fulfillment-fee-per-unit') >= 0; },
      apply: function (d) {
        return d.rows.map(function (o) { return { sku: o.sku || o['seller-sku'], name: o['product-name'] || o.sku, price: num(pick(o, ['your-price', 'sales-price'])),
          fee: num(pick(o, ['expected-fulfillment-fee-per-unit', 'estimated-pick-pack-fee-per-unit'])), referral: num(o['estimated-referral-fee-per-unit']),
          l: num(o['longest-side']), w: num(o['median-side']), h: num(o['shortest-side']), weight: num(o['item-package-weight']), unitDim: o['unit-of-dimension'], unitWt: o['unit-of-weight'] }; }); } },
    { id: 'inventory', label: 'FBA inventory', test: function (h) { return h.indexOf('afn-fulfillable-quantity') >= 0; },
      apply: function (d) { return d.rows.map(function (o) { return { sku: o.sku, name: o['product-name'] || o.sku, onHand: num(o['afn-fulfillable-quantity']),
        inbound: num(o['afn-inbound-working-quantity']) + num(o['afn-inbound-shipped-quantity']) + num(o['afn-inbound-receiving-quantity']) }; }); } },
    { id: 'restock', label: 'Restock inventory', test: function (h) { return h.indexOf('units sold last 30 days') >= 0 || h.indexOf('recommended replenishment qty') >= 0; },
      apply: function (d) { return d.rows.map(function (o) { return { sku: pick(o, ['merchant sku', 'sku']), name: pick(o, ['product name', 'merchant sku']),
        dailySales: num(o['units sold last 30 days']) / 30, onHand: num(pick(o, ['available', 'total units'])), inbound: num(o['inbound']),
        amazonRec: num(o['recommended replenishment qty']) }; }); } },
    { id: 'business', label: 'Business report (sales and traffic)', test: function (h) { return h.some(function (x) { return x.indexOf('units ordered') >= 0; }) && h.some(function (x) { return x.indexOf('sessions') >= 0; }); },
      apply: function (d) { var uk = d.headers.filter(function (x) { return x.indexOf('units ordered') === 0; })[0], sk = d.headers.filter(function (x) { return x.indexOf('sessions') === 0; })[0],
        rk = d.headers.filter(function (x) { return x.indexOf('ordered product sales') === 0; })[0];
        return d.rows.map(function (o) { return { sku: pick(o, ['sku', '(child) asin', 'asin']), name: pick(o, ['title', 'sku', '(child) asin']), units: num(o[uk]), sessions: num(o[sk]), sales: num(o[rk]),
          cvr: num(o[sk]) ? num(o[uk]) / num(o[sk]) * 100 : 0 }; }); } }
  ];
  function renderImport() {
    var v = $('#view-import');
    v.innerHTML = head('07', ['import', 'Seller Central report import'], 'Drop a report downloaded from Seller Central. It is read in this browser only and fills the other modules with your real numbers.') +
      '<div class="card"><label class="drop" id="drop" tabindex="0">Drop a .txt, .tsv or .csv report here, or click to choose<input type="file" id="file" accept=".txt,.tsv,.csv" hidden></label>' +
      '<p class="note">Supported: FBA fee preview (Reports → Fulfillment → Fee Preview), Manage FBA inventory, Restock inventory, and Business Reports → Detail Page Sales and Traffic by Child Item.</p></div><div id="impOut"></div>';
    var drop = $('#drop'), file = $('#file');
    drop.onclick = function () { file.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = function () { drop.classList.remove('over'); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); };
    file.onchange = function () { if (file.files[0]) readFile(file.files[0]); };
    if (S.imported) showImported(S.imported);
  }
  function readFile(f) {
    var rd = new FileReader();
    rd.onload = function () {
      var d = parseDelimited(String(rd.result)), rep = REPORTS.filter(function (r) { return r.test(d.headers); })[0];
      if (!rep) { $('#impOut').innerHTML = '<div class="card"><h2>Report not recognised</h2><p class="note">Columns found: ' + esc(d.headers.slice(0, 20).join(', ')) + '</p></div>'; return; }
      S.imported = { type: rep.id, label: rep.label, file: f.name, at: new Date().toISOString().slice(0, 16).replace('T', ' '), rows: rep.apply(d).filter(function (x) { return x.sku; }).slice(0, 500) };
      save(); showImported(S.imported);
    };
    rd.readAsText(f);
  }
  function showImported(im) {
    var out = $('#impOut'), rows = im.rows, html = '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">' + esc(im.label) + ': ' + rows.length + ' SKUs</h2><span class="note">' + esc(im.file) + ' · ' + esc(im.at) + '</span></div>';
    if (im.type === 'feePreview') {
      html += '<div class="tbl-wrap" style="margin-top:10px"><table><tr><th>SKU</th><th class="num">Price</th><th class="num">Amazon FBA fee</th><th class="num">Referral</th><th></th></tr>' +
        rows.map(function (r, k) { return '<tr><td>' + esc(r.sku) + '<br><span class="note">' + esc(String(r.name).slice(0, 60)) + '</span></td><td class="num">' + money(r.price) + '</td><td class="num">' + money(r.fee) + '</td><td class="num">' + money(r.referral) +
          '</td><td class="num"><button class="btn sm" data-toprofit="' + k + '">Open in profit</button></td></tr>'; }).join('') + '</table></div><p class="note">"Open in profit" uses Amazon\'s own fee for that SKU as the fee override, so the calculation is exact.</p>';
    } else if (im.type === 'inventory' || im.type === 'restock') {
      html += '<div class="tbl-wrap" style="margin-top:10px"><table><tr><th>SKU</th><th class="num">At FBA</th><th class="num">Inbound</th>' + (im.type === 'restock' ? '<th class="num">Sales/day</th><th class="num">Amazon suggests</th>' : '') + '</tr>' +
        rows.map(function (r) { return '<tr><td>' + esc(r.sku) + '</td><td class="num">' + r.onHand + '</td><td class="num">' + r.inbound + '</td>' + (im.type === 'restock' ? '<td class="num">' + r.dailySales.toFixed(1) + '</td><td class="num">' + r.amazonRec + '</td>' : '') + '</tr>'; }).join('') +
        '</table></div><div class="row" style="margin-top:12px"><button class="btn sm" id="toInv">Load into inventory planner</button></div>';
    } else {
      html += '<div class="tbl-wrap" style="margin-top:10px"><table><tr><th>SKU / ASIN</th><th class="num">Units</th><th class="num">Sessions</th><th class="num">Conversion</th><th class="num">Sales</th></tr>' +
        rows.map(function (r) { return '<tr><td>' + esc(r.sku) + '</td><td class="num">' + r.units + '</td><td class="num">' + r.sessions + '</td><td class="num">' + pctf(r.cvr) + '</td><td class="num">' + money(r.sales) + '</td></tr>'; }).join('') +
        '</table></div><p class="note">Use the conversion rate here in the PPC calculator for realistic bid ceilings.</p>';
    }
    out.innerHTML = html + '</div>';
    $$('[data-toprofit]', out).forEach(function (b) { b.onclick = function () {
      var r = rows[+b.dataset.toprofit], i = pIn(), cm = /cent/i.test(r.unitDim || ''), kg = /kilo/i.test(r.unitWt || ''), g = /gram/i.test(r.unitWt || '') && !kg, lbs = /pound/i.test(r.unitWt || '');
      var dims = [r.l, r.w, r.h], wt = r.weight;
      if (S.mkt === 'US') { if (cm) dims = dims.map(function (x) { return +(x / 2.54).toFixed(2); }); if (kg) wt = +(wt * 2.20462).toFixed(3); if (g) wt = +(wt / 453.592).toFixed(3); }
      else { if (!cm && r.unitDim) dims = dims.map(function (x) { return +(x * 2.54).toFixed(1); }); if (lbs) wt = Math.round(wt * 453.592); if (kg) wt = Math.round(wt * 1000); }
      merge(i, { name: String(r.name).slice(0, 80), price: String(r.price), l: String(dims[0]), w: String(dims[1]), h: String(dims[2]), weight: String(wt), feeOverride: r.fee ? String(r.fee) : '' });
      save(); go('profit'); }; });
    var ti = $('#toInv'); if (ti) ti.onclick = function () {
      rows.forEach(function (r) { var ex = S.inventory.skus.filter(function (s) { return s.name === r.sku; })[0] || (function () { var s = clone(SKU_BLANK); s.name = r.sku; S.inventory.skus.push(s); return s; })();
        ex.onHand = String(r.onHand); ex.inbound = String(r.inbound); if (r.dailySales) ex.dailySales = r.dailySales.toFixed(2); });
      S.inventory.skus = S.inventory.skus.filter(function (s) { return s.name !== 'BOARD-SET-01' || rows.some(function (r) { return r.sku === 'BOARD-SET-01'; }); });
      S.inventory.sel = 0; save(); go('inventory'); };
  }

  /* ================= SETTINGS ================= */
  function renderSettings() {
    var v = $('#view-settings'), A = S.ai, FE = F.FEES;
    var prov = [['builtin', 'Built-in advisor (no AI model)'], ['ollama', 'Ollama on this computer (free, private)'], ['openai', 'OpenAI or compatible server (LM Studio, etc.)'], ['anthropic', 'Claude (Anthropic API key)'], ['gemini', 'Gemini (Google AI API key)']];
    v.innerHTML = '<div class="vh"><div><span class="eyebrow">Settings</span><h1 id="h-settings">AI, data and fee sources</h1></div></div>' +
      '<div class="grid"><form class="card" id="aiForm2" onsubmit="return false"><h2>AI model</h2><div class="fields">' + field(['provider', 'Provider', 'select', { options: prov, wide: true }], A.provider) + '</div><div id="provFields" class="fields" style="margin-top:10px"></div>' +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn sm" id="aiTest">Test connection</button><span class="note" id="aiTestOut"></span></div>' +
      '<label class="chk" style="margin-top:12px"><input type="checkbox" id="remember"' + (A.remember ? ' checked' : '') + '> Remember API keys in this browser</label>' +
      '<p class="note">Keys stay in this browser and go only to the provider you choose. The AI only sees a short summary of your numbers, never your files.</p></form>' +
      '<div><div class="card"><h2>Running a small local model</h2><p class="note">1. Install Ollama from ollama.com, then run <code>ollama pull llama3.2:3b</code> (about 2 GB; any small model works).<br>2. Allow this site to talk to it: set the environment variable <code>OLLAMA_ORIGINS=' + esc(location.origin === 'null' ? '*' : location.origin) + '</code>, then restart Ollama.<br>3. Choose Ollama above and press Test. All calculations are done by the toolkit, so even a 3B model gives sound advice.</p></div>' +
      '<div class="card"><h2>Your data</h2><div class="row"><button type="button" class="btn sm ghost" id="exp">Export backup</button><label class="btn sm ghost" style="cursor:pointer">Import backup<input type="file" id="impJson" accept=".json" hidden></label><button type="button" class="btn sm danger" id="reset">Reset everything</button></div>' +
      '<p class="note">Everything is saved in this browser only (localStorage). Export a backup before clearing your browser.</p></div></div></div>' +
      '<div class="card"><h2>Fee data and sources (as of ' + FE.asOf + ')</h2><div class="tbl-wrap"><table><tr><th>Table</th><th>US</th><th>Canada</th></tr>' +
      '<tr><td>Fulfilment, standard sizes</td><td>' + tag(FE.US.tiers.smallStandard.confidence) + '</td><td>' + tag(FE.CA.tiers.standard.confidence) + '</td></tr>' +
      '<tr><td>Fulfilment, bulky and oversize</td><td>' + tag(FE.US.tiers.largeBulky.confidence) + '</td><td>' + tag(FE.CA.tiers.smallOversize.confidence) + '</td></tr>' +
      '<tr><td>Referral fees</td><td>' + tag(FE.US.referral.confidence) + '</td><td>' + tag(FE.CA.referral.confidence) + '</td></tr>' +
      '<tr><td>Storage</td><td>' + tag(FE.US.storage.confidence) + '</td><td>' + tag(FE.CA.storage.confidence) + '</td></tr>' +
      '<tr><td>Fuel and logistics surcharge</td><td colspan="2">' + FE.US.surchargePct + '% of FBA fulfilment fees from ' + FE.US.surchargeFrom + ' (reported by several sources)</td></tr></table></div>' +
      '<p class="note">Sources: Amazon\'s 2026 US fee announcement (fees effective 15 Jan 2026), Amazon.ca\'s 2026 fee update (no 2026 increase), and independent 2026 rate tables. For any order decision, paste the exact fee from Amazon\'s Revenue Calculator into the fee override. Rates live in <code>assets/fees.js</code>.</p></div>';
    function provFields() {
      var p = A.provider, defs = { ollama: [['ollamaUrl', 'Ollama URL', 'text'], ['ollamaModel', 'Model', 'text', { hint: 'e.g. llama3.2:3b, qwen2.5:3b, phi3.5' }]],
        openai: [['openaiUrl', 'Base URL', 'text', { hint: 'LM Studio: http://localhost:1234' }], ['openaiModel', 'Model', 'text'], ['openaiKey', 'API key (if needed)', 'text']],
        anthropic: [['anthropicKey', 'API key', 'text'], ['anthropicModel', 'Model', 'text']], gemini: [['geminiKey', 'API key', 'text'], ['geminiModel', 'Model', 'text']] }[p] || [];
      $('#provFields').innerHTML = defs.map(function (d) { return field(d, A[d[0]]); }).join('') + (p === 'ollama' ? '<div class="f wide"><button type="button" class="btn sm ghost" id="detect">Detect installed models</button></div>' : '');
      $$('#provFields input[data-k$="Key"]').forEach(function (k) { k.type = 'password'; k.autocomplete = 'off'; });
      bindFields($('#provFields'), A, setAiStatus);
      var dt = $('#detect'); if (dt) dt.onclick = function () { $('#aiTestOut').textContent = 'Looking for Ollama…';
        AI.listOllamaModels(A.ollamaUrl).then(function (list) { $('#aiTestOut').textContent = list.length ? 'Found: ' + list.join(', ') : 'Ollama is running but has no models. Run: ollama pull llama3.2:3b'; if (list.length && list.indexOf(A.ollamaModel) < 0) { A.ollamaModel = list[0]; save(); provFields(); } })
          .catch(function () { $('#aiTestOut').textContent = 'Could not reach Ollama. Is it running, and is OLLAMA_ORIGINS set (see right)?'; }); };
    }
    bindFields($('#aiForm2 .fields'), A, function () { provFields(); setAiStatus(); });
    provFields();
    $('#remember').onchange = function (e) { A.remember = e.target.checked; save(); };
    $('#aiTest').onclick = function () { var o = $('#aiTestOut'); o.textContent = 'Testing…';
      AI.ask('In one sentence: what is my net margin?', context(), A, []).then(function (r) { o.textContent = '✓ ' + r.source + ': ' + r.text.slice(0, 160); }).catch(function (e) { o.textContent = '✗ ' + e.message; }); };
    $('#exp').onclick = function () { var copy = clone(S); copy.ai.openaiKey = copy.ai.anthropicKey = copy.ai.geminiKey = '';
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 1)], { type: 'application/json' })); a.download = 'fba-toolkit-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); };
    $('#impJson').onchange = function (e) { var f = e.target.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { try { S = merge(clone(DEFAULTS), JSON.parse(rd.result)); save(); go(currentView()); } catch (x) { alert('That file is not a valid backup.'); } }; rd.readAsText(f); };
    $('#reset').onclick = function () { if (confirm('Erase all saved products, SKUs, checklist progress and settings in this browser?')) { localStorage.removeItem(KEY); S = clone(DEFAULTS); go('profit'); } };
  }

  /* ================= AI PANEL ================= */
  function context() {
    var ctx = { mkt: S.mkt }, i = pIn(), pr = C.profit(S.mkt, i);
    ctx.profit = { i: i, r: pr, adv: AI.advise.profit(pr, i, S.mkt) };
    var rr = C.researchScore(S.research.form, S.research.weights); ctx.research = { r: rr, adv: AI.advise.research(rr, S.research.form) };
    ctx.inventory = S.inventory.skus.map(function (s) { var r = C.inventory(s, M()); return { s: s, r: r, adv: AI.advise.inventory(r, s, S.mkt) }; });
    var lr = C.landed(S.landed); ctx.landed = { r: lr, adv: AI.advise.landed(lr, S.landed, S.mkt) };
    var pp = C.ppc(S.ppc); ctx.ppc = { r: pp, adv: AI.advise.ppc(pp, S.ppc, S.mkt) };
    var st = launchStats(); ctx.launch = { done: st.done, total: st.total, next: st.next, adv: AI.advise.launch(st.done, st.total, st.next) };
    ctx.recovery = window.FBARecoverySummary ? window.FBARecoverySummary() : {};
    return ctx;
  }
  var history = [];
  var QUICK = [['Explain my profit', 'Explain my profit per unit and the two biggest levers to improve it.'], ['What should I reorder?', 'Which SKUs should I reorder, how many units and by when?'],
    ['Cut my fees', 'How can I lower my Amazon fees for this product?'], ['Is this product worth it?', 'Based on my research score and margin, should I launch this product?'],
    ['Fix my ads', 'Which keywords should I pause or change bids on?'], ['Money to recover', 'How much money can I recover from Amazon, and what should I claim first?'], ['Draft my listing', 'Draft an Amazon title (under 200 characters) and 5 bullet points for my product. Use only facts given; mark anything I must fill in with [brackets].']];
  function setAiStatus() { var s = $('#aiStatus'); if (s) s.textContent = S.ai.provider === 'builtin' ? 'Built-in advisor' : AI.providerLabel(S.ai); }
  function addMsg(text, who, src) { var d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text; if (src) { var s = document.createElement('span'); s.className = 'src'; s.textContent = src; d.appendChild(s); } $('#aiLog').appendChild(d); $('#aiLog').scrollTop = 1e9; return d; }
  function askAI(q) {
    openAI(true); addMsg(q, 'me'); var wait = addMsg('Thinking…', 'bot');
    AI.ask(q, context(), S.ai, history).then(function (r) {
      wait.remove(); addMsg(r.text, 'bot', r.source); history.push({ role: 'user', content: q }, { role: 'assistant', content: r.text }); history = history.slice(-6);
    }).catch(function (e) {
      wait.remove(); addMsg('Could not reach the AI model (' + e.message + '). Here is the built-in advisor instead:', 'bot');
      AI.ask(q, context(), { provider: 'builtin' }).then(function (r) { addMsg(r.text, 'bot', r.source); });
    });
  }
  function openAI(on) { var p = $('#aiPanel'); p.hidden = !on; $('#aiOpen').setAttribute('aria-expanded', String(on)); if (on) $('#aiInput').focus(); }
  function bindAsk(root) { $$('[data-ask]', root).forEach(function (b) { b.onclick = function () { askAI(b.dataset.ask); }; }); }

  /* ================= ROUTER + SHELL ================= */
  function api() { return { S: S, $: $, $$: $$, esc: esc, money: money, pctf: pctf, kpi: kpi, field: field, bindFields: bindFields, save: save, pIn: pIn, go: go }; }
  function renderRecovery() { window.FBARecoveryView(api()); }
  var VIEWS = { profit: renderProfit, research: renderResearch, inventory: renderInventory, landed: renderLanded, ppc: renderPpc, launch: renderLaunch, import: renderImport, recovery: renderRecovery, settings: renderSettings };
  function currentView() { var h = location.hash.slice(1); return VIEWS[h] ? h : 'profit'; }
  function go(view) { if (location.hash.slice(1) !== view) location.hash = view; else show(view); }
  function show(view) {
    $$('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'view-' + view); });
    $$('.sidebar a').forEach(function (a) { a.classList.toggle('act', a.dataset.view === view); if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    VIEWS[view](); $('#sidebar').classList.remove('open'); $('#navToggle').setAttribute('aria-expanded', 'false'); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { show(currentView()); });
  $$('.mkt button').forEach(function (b) {
    b.setAttribute('aria-checked', String(b.dataset.mkt === S.mkt));
    b.onclick = function () { S.mkt = b.dataset.mkt; $$('.mkt button').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); save(); show(currentView()); };
  });
  $('#navToggle').onclick = function () { var o = !$('#sidebar').classList.contains('open'); $('#sidebar').classList.toggle('open', o); this.setAttribute('aria-expanded', String(o)); };
  $('#aiOpen').onclick = function () { openAI($('#aiPanel').hidden); };
  $('#aiClose').onclick = function () { openAI(false); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#aiPanel').hidden) openAI(false); });
  $('#aiQuick').innerHTML = QUICK.map(function (q, k) { return '<button type="button" data-q="' + k + '">' + esc(q[0]) + '</button>'; }).join('');
  $$('#aiQuick button').forEach(function (b) { b.onclick = function () { askAI(QUICK[+b.dataset.q][1]); }; });
  $('#aiForm').onsubmit = function (e) { e.preventDefault(); var q = $('#aiInput').value.trim(); if (q) { $('#aiInput').value = ''; askAI(q); } };
  $('#aiInput').onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#aiForm').requestSubmit(); } };
  $('#feesAsOf').textContent = F.FEES.asOf;
  setAiStatus();
  addMsg('Hi! I read the numbers from every module and suggest what to do next. Pick a question above or type your own.\n\nRight now I use the built-in advisor. Connect a model in Settings (Ollama runs free on your computer) to chat freely.', 'bot');
  show(currentView());
})();
