/* FBA Toolkit - money recovery and automations (pure logic, no DOM).
 *
 * Built around gaps found in a Nov 2026 survey of 48 open-source Amazon seller projects:
 * no open-source tool checks charged FBA fees against the size tier your dimensions imply,
 * none plans US<->Canada price parity, none plans cash flow, and the claim finders that exist are untested.
 *
 * Everything here reads Seller Central report exports. Report schemas follow Amazon's SP-API
 * report-type documentation; console downloads sometimes use Title Case headers, so headers
 * are normalised ("Event Type" -> "event-type", "7 Day Total Orders (#)" -> "7-day-total-orders").
 * Findings are "worth checking", never "owed": Amazon decides every claim.
 */
(function (root) {
  'use strict';
  var F = root.FBAFees, C = root.FBACalc, r2 = F.round2;

  /* ---------- parsing ---------- */
  function normHeader(h) { return String(h || '').replace(/^﻿/, '').toLowerCase().replace(/[()#]/g, '').trim().replace(/[\s_]+/g, '-'); }
  function parse(text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '', delim = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"' && cell === '') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
    var hdr = (rows.shift() || []).map(normHeader);
    return { headers: hdr, rows: rows.map(function (r) { var o = {}; hdr.forEach(function (h, k) { o[h] = String(r[k] == null ? '' : r[k]).trim(); }); return o; }) };
  }
  function num(v) { var s = String(v == null ? '' : v).replace(/[^0-9.,\-]/g, ''); if (/,\d{2}$/.test(s) && s.indexOf('.') < 0) s = s.replace(',', '.'); return parseFloat(s.replace(/,/g, '')) || 0; }
  function get(o, keys) { for (var i = 0; i < keys.length; i++) { var v = o[keys[i]]; if (v != null && v !== '') return v; } return ''; }
  function has(h, keys) { return keys.every(function (k) { return h.indexOf(k) >= 0; }); }
  function day(s) { var d = new Date(String(s).replace(/ UTC$/, 'Z').replace(/(\d{2})\.(\d{2})\.(\d{4})/, '$3-$2-$1')); return isNaN(d) ? null : d; }
  function daysSince(d, now) { return d ? Math.floor(((now || new Date()) - d) / 864e5) : null; }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  /* report detection */
  var DETECT = {
    ledger: function (h) { return has(h, ['event-type', 'fnsku', 'quantity']) && (h.indexOf('reason') >= 0 || h.indexOf('disposition') >= 0); },
    reimbursements: function (h) { return has(h, ['reimbursement-id', 'reason']) && (h.indexOf('amount-total') >= 0 || h.indexOf('amount-per-unit') >= 0); },
    returns: function (h) { return has(h, ['return-date', 'order-id']) && (h.indexOf('detailed-disposition') >= 0 || h.indexOf('reason') >= 0); },
    settlement: function (h) { return has(h, ['settlement-id', 'amount']) && (h.indexOf('amount-description') >= 0 || h.indexOf('amount-type') >= 0); },
    feePreview: function (h) { return h.indexOf('expected-fulfillment-fee-per-unit') >= 0 || h.indexOf('estimated-fee-total') >= 0; },
    searchTerms: function (h) { return h.indexOf('customer-search-term') >= 0 && h.indexOf('clicks') >= 0; }
  };
  function detect(parsed) { var t = Object.keys(DETECT).filter(function (k) { return DETECT[k](parsed.headers); }); return t[0] || null; }

  /* ================= 1. FEE OVERCHARGE DETECTOR ================= */
  // Recompute the FBA fee from (a) the dimensions Amazon has on file and (b) your own measurements,
  // and compare with what Amazon expects to charge (fee preview) and, if a settlement is loaded,
  // what it actually charged per unit.
  function toMarketUnits(mkt, o) {
    var dims = [num(o['longest-side']), num(o['median-side']), num(o['shortest-side'])], w = num(o['item-package-weight']);
    var ud = String(o['unit-of-dimension'] || '').toLowerCase(), uw = String(o['unit-of-weight'] || '').toLowerCase();
    var cm = /cent|cm/.test(ud), kg = /kilo|kg/.test(uw), g = /gram|^g$/.test(uw) && !kg, lb = /pound|lb/.test(uw), oz = /ounce|oz/.test(uw);
    if (mkt === 'US') { if (cm) dims = dims.map(function (x) { return x / 2.54; }); if (kg) w *= 2.20462; if (g) w /= 453.592; if (oz) w /= 16; }
    else { if (!cm && ud) dims = dims.map(function (x) { return x * 2.54; }); if (lb) w *= 453.592; if (kg) w *= 1000; if (oz) w *= 28.3495; }
    return { dims: dims, weight: w };
  }
  function chargedFbaPerUnit(settlementRows) { // per SKU: total FBA per-unit fee / units sold, from Settlement V2, plus the latest posted date
    var fee = {}, qty = {}, when = {};
    (settlementRows || []).forEach(function (o) {
      var sku = o.sku, desc = String(get(o, ['amount-description'])).toLowerCase(), type = String(get(o, ['transaction-type'])).toLowerCase();
      if (!sku || type !== 'order') return;
      if (desc.indexOf('fbaperunitfulfillmentfee') >= 0) {
        fee[sku] = (fee[sku] || 0) - num(o.amount);
        var d = day(get(o, ['posted-date', 'posted-date-time'])); if (d && (!when[sku] || d > when[sku])) when[sku] = d;
      }
      if (desc === 'principal') qty[sku] = (qty[sku] || 0) + num(o['quantity-purchased']);
    });
    var out = {}; Object.keys(fee).forEach(function (s) { if (qty[s]) out[s] = { perUnit: fee[s] / qty[s], date: when[s] }; }); return out;
  }
  function feeOvercharge(mkt, previewRows, opts) {
    opts = opts || {};
    var tol = opts.tolerance == null ? 0.10 : opts.tolerance, measured = opts.measured || {}, annual = opts.annualUnits || {};
    var charged = chargedFbaPerUnit(opts.settlementRows);
    return previewRows.filter(function (o) { return o.sku; }).map(function (o) {
      var price = num(get(o, ['your-price', 'sales-price'])), amazonFee = num(get(o, ['expected-fulfillment-fee-per-unit', 'estimated-pick-pack-fee-per-unit']));
      var u = toMarketUnits(mkt, o), ch = charged[o.sku];
      // compare like with like: a settlement fee is checked against the rate for the season it was charged in
      var peak = ch && ch.date ? F.isPeak(mkt, ch.date) : opts.peak;
      var fromAmazonDims = F.fulfilmentFee(mkt, { dims: u.dims, weight: u.weight, price: price, surcharge: opts.surcharge !== false, peak: peak, date: ch && ch.date });
      var m = measured[o.sku], fromMeasured = null;
      if (m && num(m.l) && num(m.weight)) fromMeasured = F.fulfilmentFee(mkt, { dims: [num(m.l), num(m.w), num(m.h)], weight: num(m.weight), price: price, surcharge: opts.surcharge !== false, peak: peak, date: ch && ch.date });
      var expected = fromMeasured ? fromMeasured.total : fromAmazonDims.total;
      var actual = ch ? ch.perUnit : amazonFee;
      var gap = actual - expected, flags = [];
      if (fromMeasured && fromMeasured.tier.tier !== fromAmazonDims.tier.tier) flags.push('Amazon has this in ' + fromAmazonDims.tier.label + '; your measurements say ' + fromMeasured.tier.label + '. Request a remeasure.');
      if (fromMeasured && fromMeasured.total + tol < fromAmazonDims.total) flags.push('Amazon\'s stored dimensions cost ' + r2(fromAmazonDims.total - fromMeasured.total) + ' more per unit than your measurements.');
      // the preview shows today's season, the settlement the season it was charged in: only flag a charge above both
      if (ch && ch.perUnit > Math.max(amazonFee, expected) + tol) flags.push('Charged ' + r2(ch.perUnit - Math.max(amazonFee, expected)) + ' more per unit in the settlement than both the fee preview and the rate card.');
      var amazonTier = String(o['product-size-tier'] || '');
      var status = gap > tol ? 'Check' : gap < -tol ? 'Below estimate' : 'OK';
      var units = num(annual[o.sku]);
      return { sku: o.sku, name: o['product-name'] || '', price: price, amazonTier: amazonTier, computedTier: (fromMeasured || fromAmazonDims).tier.label,
        amazonFee: r2(amazonFee), charged: ch ? r2(ch.perUnit) : null, peakApplied: !!(peak === undefined ? F.isPeak(mkt) : peak), expected: r2(expected), gap: r2(gap), status: flags.length ? 'Check' : status,
        flags: flags, annualImpact: units && gap > tol ? r2(gap * units) : null, confidence: (fromMeasured || fromAmazonDims).confidence };
    });
  }

  /* ================= 2. LOST + DAMAGED CLAIMS FINDER ================= */
  var CODES = { lost: ['M', '5'], found: ['F', 'N'], damaged: ['E', 'H', 'K', 'Q', '6', '7', 'U'] };
  function claims(ledgerRows, reimbRows, opts) {
    opts = opts || {};
    var windowDays = opts.windowDays || 60, now = opts.now || new Date(), codes = opts.codes || CODES, unitCost = opts.unitCost || {};
    var by = {};
    function k(fnsku) { return by[fnsku] || (by[fnsku] = { fnsku: fnsku, msku: '', lost: 0, found: 0, damaged: 0, unreconciled: 0, events: [], lastEvent: null, reimbUnits: 0, perUnit: [], reimbs: [] }); }
    (ledgerRows || []).forEach(function (o) {
      var et = String(get(o, ['event-type'])).toLowerCase(); if (et.indexOf('adjust') < 0) return;
      var fn = get(o, ['fnsku']); if (!fn) return;
      var reason = String(get(o, ['reason'])).toUpperCase(), q = num(get(o, ['quantity'])), d = day(get(o, ['date', 'date-and-time']));
      var e = k(fn); e.msku = e.msku || get(o, ['msku', 'sku']);
      var kind = codes.lost.indexOf(reason) >= 0 ? 'lost' : codes.found.indexOf(reason) >= 0 ? 'found' : codes.damaged.indexOf(reason) >= 0 ? 'damaged' : null;
      if (!kind) return;
      if (kind === 'lost' && q < 0) e.lost += -q;
      if (kind === 'found' && q > 0) e.found += q;
      if (kind === 'damaged' && q < 0) e.damaged += -q;
      if (o['unreconciled-quantity'] != null && o['unreconciled-quantity'] !== '') e.unreconciled += Math.abs(num(o['unreconciled-quantity']));
      e.events.push({ date: d ? d.toISOString().slice(0, 10) : get(o, ['date']), kind: kind, reason: reason, qty: q, fc: get(o, ['fulfillment-center']), ref: get(o, ['reference-id']) });
      if (d && (!e.lastEvent || d > e.lastEvent)) e.lastEvent = d;
    });
    (reimbRows || []).forEach(function (o) {
      var fn = get(o, ['fnsku']); if (!fn) return;
      var reason = String(get(o, ['reason'])).toLowerCase();
      var e = k(fn), q = num(o['quantity-reimbursed-cash']) + num(o['quantity-reimbursed-inventory']), apu = num(o['amount-per-unit']);
      if (/warehouse|lost|damag/.test(reason)) e.reimbUnits += q;
      if (apu > 0) e.perUnit.push(apu);
      e.reimbs.push({ id: o['reimbursement-id'], reason: reason, apu: apu, qty: q, date: get(o, ['approval-date']) });
    });
    var allPU = []; Object.keys(by).forEach(function (f) { allPU = allPU.concat(by[f].perUnit); });
    var medAll = median(allPU);
    return Object.keys(by).map(function (f) {
      var e = by[f], net = Math.max(0, e.lost - e.found) + e.damaged, claimable = Math.max(0, net - e.reimbUnits);
      var age = daysSince(e.lastEvent, now), value = num(unitCost[e.msku]) || median(e.perUnit) || medAll;
      var status = !claimable ? 'Settled' : age == null ? 'Check dates' : age < 30 ? 'Wait: Amazon may still find or reimburse' : age <= windowDays ? 'Worth a claim now' : 'Past the ' + windowDays + '-day window';
      var low = e.reimbs.filter(function (r) { return r.apu > 0 && (num(unitCost[e.msku]) ? r.apu < num(unitCost[e.msku]) * 0.9 : medAll && r.apu < medAll * 0.6); });
      return { fnsku: f, msku: e.msku, lost: e.lost, found: e.found, damaged: e.damaged, reimbursedUnits: e.reimbUnits, claimable: claimable,
        estValue: r2(claimable * value), lastEvent: e.lastEvent ? e.lastEvent.toISOString().slice(0, 10) : null, ageDays: age, status: status,
        lowReimbursements: low, events: e.events.slice(-12) };
    }).filter(function (x) { return x.lost || x.damaged || x.lowReimbursements.length; })
      .sort(function (a, b) { return b.estValue - a.estValue; });
  }
  function claimText(row, mkt) {
    var ev = row.events.filter(function (e) { return e.kind !== 'found'; });
    return 'Hello Seller Support,\n\nI am requesting a review of inventory that appears lost or damaged in your fulfilment network and has not been fully reimbursed.\n\n' +
      'FNSKU: ' + row.fnsku + (row.msku ? '\nMerchant SKU: ' + row.msku : '') +
      '\nUnits lost: ' + row.lost + ', units found since: ' + row.found + ', units damaged: ' + row.damaged + ', units already reimbursed: ' + row.reimbursedUnits +
      '\nUnits still unaccounted for: ' + row.claimable + '\n\nInventory ledger events:\n' +
      ev.map(function (e) { return '- ' + e.date + ': reason ' + e.reason + ', quantity ' + e.qty + (e.fc ? ', FC ' + e.fc : '') + (e.ref ? ', reference ' + e.ref : ''); }).join('\n') +
      '\n\nPlease investigate and reimburse any units that cannot be located, per the FBA inventory reimbursement policy. I can provide invoices for the unit cost on request.\n\nThank you.';
  }

  /* ================= 3. REFUNDS WITHOUT A RETURN ================= */
  function refundsWithoutReturn(settlementRows, returnRows, reimbRows, opts) {
    opts = opts || {};
    var now = opts.now || new Date(), wait = opts.waitDays || 45, deadline = opts.deadlineDays || 105;
    var returned = {}, reimbursed = {};
    (returnRows || []).forEach(function (o) { var id = get(o, ['order-id', 'amazon-order-id']); if (id) returned[id + '|' + get(o, ['sku'])] = (returned[id + '|' + get(o, ['sku'])] || 0) + (num(o.quantity) || 1); returned[id] = true; });
    (reimbRows || []).forEach(function (o) { var id = get(o, ['amazon-order-id', 'order-id']); if (id) reimbursed[id] = true; });
    var refunds = {};
    (settlementRows || []).forEach(function (o) {
      if (String(get(o, ['transaction-type'])).toLowerCase() !== 'refund') return;
      var desc = String(get(o, ['amount-description'])).toLowerCase(); if (desc !== 'principal') return;
      var id = get(o, ['order-id']), sku = o.sku, key = id + '|' + sku;
      var r = refunds[key] || (refunds[key] = { orderId: id, sku: sku, amount: 0, date: null });
      r.amount += -num(o.amount);
      var d = day(get(o, ['posted-date', 'posted-date-time'])); if (d && (!r.date || d < r.date)) r.date = d;
    });
    return Object.keys(refunds).map(function (k) { return refunds[k]; }).filter(function (r) { return !returned[r.orderId + '|' + r.sku] && !returned[r.orderId] && !reimbursed[r.orderId]; })
      .map(function (r) { var age = daysSince(r.date, now);
        return { orderId: r.orderId, sku: r.sku, refunded: r2(r.amount), refundDate: r.date ? r.date.toISOString().slice(0, 10) : null, ageDays: age,
          status: age == null ? 'Check dates' : age < wait ? 'Too early: return may still arrive' : age <= deadline ? 'Worth a claim now' : 'Past the window' }; })
      .sort(function (a, b) { return (b.status === 'Worth a claim now') - (a.status === 'Worth a claim now') || b.refunded - a.refunded; });
  }

  /* ================= 4. SETTLEMENT PROFIT BY SKU ================= */
  function settlementPnl(settlementRows, cogs, opts) {
    opts = opts || {};
    var skus = {}, unalloc = 0, summary = null, other = {}, sumAll = 0, taxIgnored = 0;
    function s(sku) { return skus[sku] || (skus[sku] = { sku: sku, units: 0, sales: 0, fees: 0, refunds: 0, promos: 0, other: 0 }); }
    (settlementRows || []).forEach(function (o) {
      var hasTotal = o['total-amount'] !== '' && o['total-amount'] != null && !o['transaction-type'] && !o.sku;
      if (hasTotal) { summary = { total: num(o['total-amount']), start: o['settlement-start-date'], end: o['settlement-end-date'], deposit: o['deposit-date'], currency: o.currency }; return; }
      var amt = num(o.amount); sumAll += amt;
      var type = String(get(o, ['transaction-type'])).toLowerCase(), at = String(get(o, ['amount-type'])).toLowerCase(), desc = String(get(o, ['amount-description'])).toLowerCase();
      var isTax = /tax/.test(desc) || /tax/.test(at);                      // marketplace-facilitator tax nets to ~0; excluded from margin
      if (isTax) { taxIgnored += amt; return; }
      if (!o.sku) { unalloc += amt; other[desc || at || type || 'other'] = (other[desc || at || type || 'other'] || 0) + amt; return; }
      var e = s(o.sku);
      if (type === 'order' && desc === 'principal') { e.sales += amt; e.units += num(o['quantity-purchased']); }
      else if (type === 'order' && desc === 'shipping') e.sales += amt;
      else if (type === 'refund') e.refunds += amt;
      else if (/promotion|promo|coupon|lightning/.test(at + ' ' + desc)) e.promos += amt;
      else if (/fee|commission|fba/.test(at + ' ' + desc)) e.fees += amt;
      else e.other += amt;
    });
    var list = Object.keys(skus).map(function (k) { return skus[k]; }), totalUnits = list.reduce(function (t, x) { return t + x.units; }, 0) || 1;
    list.forEach(function (x) {
      x.allocated = unalloc * (x.units / totalUnits);                     // storage, subscription and other SKU-less lines, by units
      x.amazonNet = x.sales + x.fees + x.refunds + x.promos + x.other + x.allocated;
      x.cogs = num((cogs || {})[x.sku]) * x.units;
      x.ads = num((opts.adSpend || {})[x.sku]);
      x.net = x.amazonNet - x.cogs - x.ads;
      x.margin = x.sales ? x.net / x.sales * 100 : 0;
      Object.keys(x).forEach(function (kk) { if (typeof x[kk] === 'number') x[kk] = r2(x[kk]); });
    });
    list.sort(function (a, b) { return a.net - b.net; });
    var recon = summary ? r2(summary.total - (sumAll)) : null;
    return { rows: list, unallocated: r2(unalloc), otherLines: Object.keys(other).map(function (d) { return { desc: d, amount: r2(other[d]) }; }),
      summary: summary, reconDiff: recon, taxExcluded: r2(taxIgnored),
      totals: list.reduce(function (t, x) { t.sales += x.sales; t.amazonNet += x.amazonNet; t.net += x.net; t.units += x.units; return t; }, { sales: 0, amazonNet: 0, net: 0, units: 0 }) };
  }

  /* ================= 5. SEARCH-TERM HARVESTER ================= */
  function harvest(rows, opts) {
    opts = opts || {};
    var target = opts.targetAcos || 30, minOrders = opts.minOrders || 2, stopClicks = opts.stopClicks || 15, beCpa = opts.breakEvenCpa || 0;
    var exact = {}, promote = [], negate = [], asins = [];
    rows.forEach(function (o) { if (String(get(o, ['match-type'])).toLowerCase() === 'exact') exact[String(get(o, ['targeting', 'keyword'])).toLowerCase()] = true; });
    var agg = {};
    rows.forEach(function (o) {
      var term = String(get(o, ['customer-search-term'])).toLowerCase(); if (!term) return;
      var key = get(o, ['campaign-name']) + '||' + get(o, ['ad-group-name']) + '||' + term;
      var a = agg[key] || (agg[key] = { campaign: get(o, ['campaign-name']), adGroup: get(o, ['ad-group-name']), term: term, match: String(get(o, ['match-type'])).toLowerCase(), clicks: 0, spend: 0, sales: 0, orders: 0 });
      a.clicks += num(o.clicks); a.spend += num(o.spend);
      a.sales += num(get(o, ['7-day-total-sales', '14-day-total-sales', 'sales', '7-day-total-sales-']));
      a.orders += num(get(o, ['7-day-total-orders', '14-day-total-orders', 'orders']));
    });
    Object.keys(agg).forEach(function (k) {
      var a = agg[k], acos = a.sales ? a.spend / a.sales * 100 : null, isAsin = /^b0[a-z0-9]{8}$/i.test(a.term);
      var row = { campaign: a.campaign, adGroup: a.adGroup, term: a.term, clicks: a.clicks, spend: r2(a.spend), sales: r2(a.sales), orders: a.orders, acos: acos == null ? null : r2(acos) };
      if (a.orders >= minOrders && acos != null && acos <= target && a.match !== 'exact' && !exact[a.term]) {
        row.bid = r2(a.clicks ? (a.sales / a.clicks) * target / 100 : 0);
        (isAsin ? asins : promote).push(row);
      } else if ((a.orders === 0 && a.clicks >= stopClicks) || (beCpa && a.orders > 0 && a.spend / a.orders > beCpa * 1.5)) negate.push(row);
    });
    promote.sort(function (a, b) { return b.sales - a.sales; }); negate.sort(function (a, b) { return b.spend - a.spend; });
    return { promote: promote, negate: negate, asins: asins, wasted: r2(negate.reduce(function (t, x) { return t + x.spend; }, 0)) };
  }
  function harvestCsv(h) {
    var lines = [['Action', 'Campaign', 'Ad group', 'Keyword or ASIN', 'Match type', 'Suggested bid', 'Clicks', 'Spend', 'Sales', 'Orders']];
    h.promote.forEach(function (x) { lines.push(['Add keyword', x.campaign, x.adGroup, x.term, 'exact', x.bid, x.clicks, x.spend, x.sales, x.orders]); });
    h.asins.forEach(function (x) { lines.push(['Add product target', x.campaign, x.adGroup, x.term.toUpperCase(), 'asin', x.bid, x.clicks, x.spend, x.sales, x.orders]); });
    h.negate.forEach(function (x) { lines.push(['Add negative', x.campaign, x.adGroup, x.term, 'negative exact', '', x.clicks, x.spend, x.sales, x.orders]); });
    return lines.map(function (r) { return r.map(function (c) { var s = String(c == null ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\n');
  }

  /* ================= 6. US <-> CANADA PRICE PARITY ================= */
  function parity(i) {
    // i: product in US units (in, lb) + prices + FX (CAD per 1 USD) + costs
    var dimsIn = [i.l, i.w, i.h].map(num), lb = num(i.weight), fx = num(i.fx) || 1.38;
    var dimsCm = dimsIn.map(function (x) { return x * 2.54; }), g = lb * 453.592;
    function marginAt(mkt, price, landed) {
      var p = C.profit(mkt, { price: price, category: i.category, l: mkt === 'US' ? dimsIn[0] : dimsCm[0], w: mkt === 'US' ? dimsIn[1] : dimsCm[1], h: mkt === 'US' ? dimsIn[2] : dimsCm[2],
        weight: mkt === 'US' ? lb : g, landedCost: landed, inboundPerUnit: mkt === 'US' ? i.inboundUs : i.inboundCa, prepPerUnit: 0, returnRate: i.returnRate, returnLossPct: 50,
        tacos: i.tacos, monthsInStock: 1, monthlyUnits: 0, otherPerUnit: 0, feeOverride: '', peakMode: 'off', surcharge: true });
      return p;
    }
    var landedCa = num(i.landedUs) * fx * (1 + num(i.extraDutyCaPct) / 100) + num(i.brokerageCa);
    var us = marginAt('US', num(i.priceUs), num(i.landedUs)), ca = marginAt('CA', num(i.priceCa), landedCa);
    var lo = 1, hi = num(i.priceUs) * fx * 3 + 50;                           // CA price giving the same margin % as US
    for (var k = 0; k < 50; k++) { var m = (lo + hi) / 2; if (marginAt('CA', m, landedCa).margin >= us.margin) hi = m; else lo = m; }
    var parityPrice = Math.ceil(hi) - 0.01;
    var caInUsd = num(i.priceCa) / fx;
    var flags = [];
    if (ca.margin < us.margin - 5) flags.push('Canada earns ' + r2(us.margin - ca.margin) + ' points less margin than the US. Pricing at C$' + parityPrice.toFixed(2) + ' matches the US margin.');
    if (caInUsd < num(i.priceUs) * 0.92) flags.push('The Canadian price is ' + r2((1 - caInUsd / num(i.priceUs)) * 100) + '% below the US price after FX; check for arbitrage or a pricing error.');
    if (ca.net < 0) flags.push('Canada loses money per unit at this price.');
    return { us: { price: num(i.priceUs), net: us.net, margin: us.margin, fee: us.costs.fulfilment, referral: us.costs.referral, tier: us.fee.tier.label },
             ca: { price: num(i.priceCa), net: ca.net, margin: ca.margin, fee: ca.costs.fulfilment, referral: ca.costs.referral, tier: ca.fee.tier.label, landed: r2(landedCa) },
             caInUsd: r2(caInUsd), parityPrice: parityPrice, flags: flags };
  }

  /* ================= 7. CASH-FLOW PLANNER ================= */
  function cashflow(i) {
    var weeks = num(i.weeks) || 26, cash = num(i.startCash), weeklyRev = num(i.monthlyRevenue) * 12 / 52;
    var feePct = num(i.amazonFeePct) / 100, adsW = num(i.monthlyAds) * 12 / 52, opexW = num(i.monthlyOpex) * 12 / 52;
    var payoutDays = num(i.payoutDays) || 14, reservePct = num(i.reservePct) / 100;
    var out = [], low = { week: 0, cash: cash }, accrued = 0, pos = i.pos || [];
    for (var w = 1; w <= weeks; w++) {
      var inflow = 0, outflow = adsW + opexW, notes = [];
      accrued += weeklyRev * (1 - feePct);
      if ((w * 7) % payoutDays < 7) { inflow = accrued * (1 - reservePct); accrued = accrued * reservePct; notes.push('Amazon payout'); }
      pos.forEach(function (p) {
        var orderW = Math.max(1, Math.ceil(num(p.orderDay) / 7) || 1), total = num(p.units) * num(p.unitCost);
        if (w === orderW) { outflow += total * num(p.depositPct) / 100; notes.push('Deposit ' + (p.name || 'PO')); }
        if (w === orderW + Math.ceil(num(p.productionDays) / 7)) { outflow += total * (1 - num(p.depositPct) / 100) + num(p.freight); notes.push('Balance + freight ' + (p.name || 'PO')); }
        if (w === orderW + Math.ceil((num(p.productionDays) + num(p.transitDays)) / 7)) { outflow += num(p.dutyAndFees); if (num(p.dutyAndFees)) notes.push('Duty ' + (p.name || 'PO')); }
      });
      cash += inflow - outflow;
      out.push({ week: w, inflow: r2(inflow), outflow: r2(outflow), cash: r2(cash), notes: notes });
      if (cash < low.cash) low = { week: w, cash: r2(cash) };
    }
    var dio = num(i.daysInventory) || 90, ccc = dio + payoutDays / 2 + 7 - num(i.supplierTermsDays);
    return { weeks: out, lowest: low, negativeWeeks: out.filter(function (x) { return x.cash < 0; }).map(function (x) { return x.week; }), ccc: Math.round(ccc) };
  }

  root.FBAAudits = { parse: parse, detect: detect, normHeader: normHeader, feeOvercharge: feeOvercharge, claims: claims, claimText: claimText, CODES: CODES,
    refundsWithoutReturn: refundsWithoutReturn, settlementPnl: settlementPnl, harvest: harvest, harvestCsv: harvestCsv, parity: parity, cashflow: cashflow, num: num };
})(typeof window !== 'undefined' ? window : globalThis);
