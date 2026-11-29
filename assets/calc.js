/* FBA Toolkit - calculation engine. Pure functions, no DOM, so every number the AI
 * explains is computed here first (small local models never do arithmetic). */
(function (root) {
  'use strict';
  var F = root.FBAFees, r2 = F.round2;
  function n(x) { var v = parseFloat(x); return isFinite(v) ? v : 0; }

  /* ---- z-scores for service levels ---- */
  var Z = { 85: 1.04, 90: 1.28, 92: 1.41, 95: 1.65, 97: 1.88, 98: 2.05, 99: 2.33 };
  function zFor(pct) {
    var k = Object.keys(Z).map(Number).sort(function (a, b) { return a - b; });
    var best = k.reduce(function (p, c) { return Math.abs(c - pct) < Math.abs(p - pct) ? c : p; });
    return Z[best];
  }

  /* ================= 1. PROFIT ================= */
  function profit(mkt, i) {
    var price = n(i.price), dims = [n(i.l), n(i.w), n(i.h)];
    var ff = F.fulfilmentFee(mkt, { dims: dims, weight: n(i.weight), price: price, apparel: !!i.apparel,
      peak: i.peakMode === 'auto' ? undefined : i.peakMode === 'on', surcharge: i.surcharge !== false });
    var fulfil = i.feeOverride !== '' && i.feeOverride != null && isFinite(parseFloat(i.feeOverride)) ? n(i.feeOverride) : ff.total;
    var ref = F.referralFee(mkt, i.category, price);
    var st = F.storagePerUnitMonth(mkt, dims, ff.tier.tier, F.isPeak(mkt));
    var storage = st.perUnit * Math.max(0, n(i.monthsInStock) || 1);
    var landed = n(i.landedCost), inbound = n(i.inboundPerUnit), prep = n(i.prepPerUnit);
    var returns = price * n(i.returnRate) / 100 * (n(i.returnLossPct) / 100);
    var ads = price * n(i.tacos) / 100;
    var other = n(i.otherPerUnit);
    var costs = { referral: ref.fee, fulfilment: r2(fulfil), storage: r2(storage), landed: landed, inbound: inbound,
                  prep: prep, returns: r2(returns), ads: r2(ads), other: other };
    var total = Object.keys(costs).reduce(function (s, k) { return s + costs[k]; }, 0);
    var net = price - total, beforeAds = net + ads;
    var cash = landed + inbound + prep;
    var monthlyUnits = n(i.monthlyUnits);
    return {
      fee: ff, referral: ref, storageInfo: st, usedOverride: fulfil !== ff.total,
      costs: costs, totalCost: r2(total), net: r2(net), margin: price ? r2(net / price * 100) : 0,
      roi: cash ? r2(net / cash * 100) : 0,
      breakEvenAcos: price ? r2(beforeAds / price * 100) : 0,     // ad spend share of price that zeroes profit
      amazonTakePct: price ? r2((ref.fee + fulfil + storage) / price * 100) : 0,
      monthlyProfit: r2(net * monthlyUnits), monthlyRevenue: r2(price * monthlyUnits),
      breakEvenPrice: r2(breakEvenPrice(mkt, i))
    };
  }
  function breakEvenPrice(mkt, i) { // smallest price where net >= 0 (bisection; fees step with price bands)
    var lo = 0.5, hi = Math.max(10, n(i.price) * 4 + n(i.landedCost) * 4 + 50);
    function netAt(p) { var c = Object.assign({}, i, { price: p }); return profitNoBE(mkt, c); }
    if (netAt(hi) < 0) return NaN;
    for (var k = 0; k < 50; k++) { var m = (lo + hi) / 2; if (netAt(m) >= 0) hi = m; else lo = m; }
    return hi;
  }
  function profitNoBE(mkt, i) {
    var price = n(i.price), dims = [n(i.l), n(i.w), n(i.h)];
    var ff = F.fulfilmentFee(mkt, { dims: dims, weight: n(i.weight), price: price, apparel: !!i.apparel,
      peak: i.peakMode === 'auto' ? undefined : i.peakMode === 'on', surcharge: i.surcharge !== false });
    var fulfil = i.feeOverride !== '' && i.feeOverride != null && isFinite(parseFloat(i.feeOverride)) ? n(i.feeOverride) : ff.total;
    var st = F.storagePerUnitMonth(mkt, dims, ff.tier.tier, F.isPeak(mkt)).perUnit * Math.max(0, n(i.monthsInStock) || 1);
    return price - F.referralFee(mkt, i.category, price).fee - fulfil - st - n(i.landedCost) - n(i.inboundPerUnit) - n(i.prepPerUnit)
      - price * n(i.returnRate) / 100 * (n(i.returnLossPct) / 100) - price * n(i.tacos) / 100 - n(i.otherPerUnit);
  }

  /* ================= 2. PRODUCT RESEARCH SCORE ================= */
  // Each criterion scores 0-10; weights are user-adjustable. Inputs are what a seller reads off
  // the first search page (or a tool like Helium 10 / Jungle Scout) for the target keyword.
  var RESEARCH_CRITERIA = [
    { key: 'demand', label: 'Demand', weight: 20, hint: 'Avg monthly units of top 10 sellers' },
    { key: 'competition', label: 'Review barrier', weight: 20, hint: 'Avg review count of top 10 (lower is easier)' },
    { key: 'margin', label: 'Margin', weight: 25, hint: 'Net margin after all fees and ads' },
    { key: 'price', label: 'Price point', weight: 10, hint: 'Sweet spot roughly $20-$60' },
    { key: 'size', label: 'Size and weight', weight: 10, hint: 'Small standard is cheapest to ship and store' },
    { key: 'seasonality', label: 'Seasonality', weight: 5, hint: '1 = flat all year, 5 = one season only' },
    { key: 'risk', label: 'Risk', weight: 10, hint: 'Compliance, fragility, brand dominance, patents' }
  ];
  function researchScore(p, weights) {
    var s = {};
    var d = n(p.monthlyUnits);
    s.demand = d >= 600 ? 10 : d >= 300 ? 8 : d >= 150 ? 6 : d >= 60 ? 4 : d > 0 ? 2 : 0;
    var rv = n(p.avgReviews);
    s.competition = rv <= 100 ? 10 : rv <= 300 ? 8 : rv <= 700 ? 6 : rv <= 1500 ? 4 : rv <= 4000 ? 2 : 1;
    var m = n(p.margin);
    s.margin = m >= 35 ? 10 : m >= 28 ? 8 : m >= 22 ? 6 : m >= 15 ? 4 : m >= 8 ? 2 : 0;
    var pr = n(p.price);
    s.price = pr >= 20 && pr <= 60 ? 10 : pr >= 15 && pr <= 80 ? 7 : pr >= 10 && pr <= 120 ? 4 : 2;
    s.size = { small: 10, large: 7, bulky: 3, xl: 1 }[p.sizeClass] || 5;
    var se = n(p.seasonality) || 1;
    s.seasonality = Math.max(0, 10 - (se - 1) * 2.5);
    var rk = n(p.risk) || 1;                       // 1 low .. 5 high
    s.risk = Math.max(0, 10 - (rk - 1) * 2.5);
    var tw = 0, tot = 0;
    RESEARCH_CRITERIA.forEach(function (c) { var w = weights && weights[c.key] != null ? n(weights[c.key]) : c.weight; tw += w; tot += w * s[c.key]; });
    var score = tw ? Math.round(tot / tw * 10) : 0;
    var verdict = score >= 75 ? 'Strong candidate' : score >= 60 ? 'Worth validating' : score >= 45 ? 'Marginal' : 'Pass';
    var monthlyRevenue = n(p.monthlyUnits) * pr;
    return { parts: s, score: score, verdict: verdict, estMonthlyRevenue: r2(monthlyRevenue) };
  }

  /* ================= 3. INVENTORY + REORDER ================= */
  function inventory(sku, mktDefaults) {
    var daily = n(sku.dailySales), cv = n(sku.variabilityPct) / 100;
    var lead = n(sku.supplierLeadDays) + n(sku.transitDays) + n(sku.checkInDays);
    var review = n(sku.reviewDays) || 0;
    var z = zFor(n(sku.serviceLevel) || 95);
    var sigmaDaily = daily * cv;
    var safety = Math.ceil(z * sigmaDaily * Math.sqrt(lead + review));
    var rop = Math.ceil(daily * (lead + review) + safety);
    var position = n(sku.onHand) + n(sku.inbound) + n(sku.onOrder);
    var coverDays = daily ? (n(sku.onHand) + n(sku.inbound)) / daily : Infinity;
    // EOQ if order + holding costs given, else target cover
    var annual = daily * 365, S = n(sku.orderCost), H = n(sku.unitCost) * n(sku.holdingPct) / 100;
    var eoq = S > 0 && H > 0 ? Math.ceil(Math.sqrt(2 * annual * S / H)) : 0;
    var targetCover = n(sku.targetCoverDays) || 60;
    var orderUpTo = Math.ceil(daily * (lead + targetCover) + safety);
    var suggested = Math.max(0, Math.max(orderUpTo - position, position <= rop ? eoq : 0));
    if (n(sku.moq) && suggested > 0) suggested = Math.max(suggested, n(sku.moq));
    var daysToReorder = daily ? Math.floor((position - rop) / daily) : Infinity;
    var stockoutDays = daily ? Math.floor((n(sku.onHand) + n(sku.inbound)) / daily) : Infinity;
    var today = new Date();
    function plus(d) { if (!isFinite(d)) return null; var t = new Date(today); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10); }
    var lowInv = mktDefaults.lowInventoryDays;
    var status = position <= rop ? 'Reorder now' : daysToReorder <= 14 ? 'Reorder soon' : coverDays > 180 ? 'Overstock risk' : 'Healthy';
    // projection for the chart: on-hand+inbound by day for 120 days, receiving the suggested order after lead time
    var proj = [], level = n(sku.onHand) + n(sku.inbound), arrive = suggested > 0 ? lead : -1;
    for (var d = 0; d <= 120; d += 5) {
      proj.push({ day: d, units: Math.max(0, Math.round(level)) });
      level -= daily * 5;
      if (arrive >= 0 && d < arrive && d + 5 >= arrive) level += suggested;
    }
    return {
      leadTime: lead, safetyStock: safety, reorderPoint: rop, position: position,
      coverDays: isFinite(coverDays) ? Math.round(coverDays) : null, eoq: eoq, suggestedOrder: suggested,
      reorderBy: plus(Math.max(0, daysToReorder)), stockoutDate: plus(stockoutDays),
      lowInventoryRisk: isFinite(coverDays) && coverDays < lowInv, status: status, z: z, projection: proj
    };
  }

  /* ================= 4. LANDED COST + SHIPMENT ================= */
  var CONTAINERS = { '20ft': 33, '40ft': 67, '40ft HC': 76 }; // usable CBM (nominal)
  function landed(i) {
    var qty = Math.max(1, n(i.qty)), fx = n(i.fxRate) || 1;
    var goods = n(i.unitCost) * qty * fx;
    var upc = n(i.unitsPerCarton) || 1, cartons = Math.ceil(qty / upc);
    var cbmPerCarton = n(i.cartonL) * n(i.cartonW) * n(i.cartonH) / (i.cartonUnits === 'in' ? 61023.7 : 1e6);
    var kgPerCarton = n(i.cartonWeight) / (i.cartonUnits === 'in' ? 2.20462 : 1);
    var cbm = cbmPerCarton * cartons, kg = kgPerCarton * cartons;
    var chargeableAir = Math.max(kg, cbm * 167);
    var freight;
    if (i.freightMode === 'sea') freight = n(i.seaRatePerCbm) * Math.max(1, cbm) + n(i.freightFixed);
    else if (i.freightMode === 'air' || i.freightMode === 'express') freight = n(i.airRatePerKg) * chargeableAir + n(i.freightFixed);
    else freight = n(i.freightTotal);
    var customsValue = goods;                                   // FOB value (simplified)
    var duty = customsValue * n(i.dutyPct) / 100;
    var extraTariff = customsValue * n(i.extraTariffPct) / 100;  // e.g. Section 301 / reciprocal tariffs (user input)
    var brokerage = n(i.brokerage), insurance = goods * n(i.insurancePct) / 100;
    var prep = n(i.prepPerUnit) * qty, inspection = n(i.inspection), toAmazon = n(i.inboundToAmazon);
    var parts = { goods: goods, freight: freight, duty: duty, extraTariff: extraTariff, brokerage: brokerage,
                  insurance: insurance, prep: prep, inspection: inspection, toAmazon: toAmazon };
    var total = Object.keys(parts).reduce(function (s, k) { return s + parts[k]; }, 0);
    var perUnit = total / qty;
    // container + pallet planning
    var fits = {};
    Object.keys(CONTAINERS).forEach(function (k) { fits[k] = r2(cbm / CONTAINERS[k] * 100); });
    var palletCbm = (i.cartonUnits === 'in') ? (48 * 40 * 72 / 61023.7) : (1.2 * 1.0 * 1.8); // footprint x max height
    var pallets = cbmPerCarton ? Math.ceil(cartons / Math.max(1, Math.floor(palletCbm * 0.85 / cbmPerCarton))) : 0;
    var cartonFlags = [];
    var maxSide = Math.max(n(i.cartonL), n(i.cartonW), n(i.cartonH));
    if (i.cartonUnits === 'in') { if (maxSide > 25) cartonFlags.push('A carton side is over 25 in (Amazon standard carton limit).'); if (n(i.cartonWeight) > 50) cartonFlags.push('Carton is over 50 lb: needs a "Team Lift" label, and over 100 lb is not accepted.'); }
    else { if (maxSide > 63.5) cartonFlags.push('A carton side is over 63.5 cm (Amazon carton limit).'); if (n(i.cartonWeight) > 23) cartonFlags.push('Carton is over 23 kg: needs a heavy-carton label.'); }
    return { parts: mapR2(parts), total: r2(total), perUnit: r2(perUnit), cartons: cartons, cbm: r2(cbm), kg: r2(kg),
             chargeableAirKg: r2(chargeableAir), containerFill: fits, pallets: pallets, cartonFlags: cartonFlags,
             freightPerUnit: r2(freight / qty), dutyPerUnit: r2((duty + extraTariff) / qty) };
  }
  function mapR2(o) { var x = {}; Object.keys(o).forEach(function (k) { x[k] = r2(o[k]); }); return x; }

  /* ================= 5. PPC ================= */
  function ppc(i) {
    var price = n(i.price), beforeAds = n(i.profitBeforeAds), cvr = n(i.cvr) / 100;
    var beAcos = price ? beforeAds / price * 100 : 0;
    var target = n(i.targetAcos) || Math.max(0, beAcos * 0.7);
    var maxCpcBE = price * cvr * beAcos / 100;
    var maxCpcTarget = price * cvr * target / 100;
    var stopLossClicks = cvr ? Math.ceil(1 / cvr * 1.5) : 0;   // clicks with no sale before cutting a keyword
    var tacos = n(i.totalSales) ? n(i.adSpend) / n(i.totalSales) * 100 : 0;
    var rows = (i.keywords || []).map(function (k) {
      var spend = n(k.spend), sales = n(k.sales), clicks = n(k.clicks), orders = n(k.orders);
      var acos = sales ? spend / sales * 100 : null, kcvr = clicks ? orders / clicks : 0, cpc = clicks ? spend / clicks : 0;
      var action, newBid = n(k.bid) || cpc;
      if (orders === 0 && clicks >= stopLossClicks && stopLossClicks) { action = 'Pause or negate'; newBid = 0; }
      else if (acos === null) action = clicks < stopLossClicks ? 'Keep collecting data' : 'Pause or negate';
      else if (acos > beAcos) { action = 'Lower bid'; newBid = price * kcvr * target / 100; }
      else if (acos < target * 0.7) { action = 'Raise bid'; newBid = Math.min(cpc * 1.2, price * kcvr * target / 100); }
      else action = 'Hold';
      return { term: k.term, acos: acos === null ? null : r2(acos), cvr: r2(kcvr * 100), cpc: r2(cpc), action: action, newBid: r2(newBid) };
    });
    return { breakEvenAcos: r2(beAcos), targetAcos: r2(target), maxCpcBreakEven: r2(maxCpcBE), maxCpcTarget: r2(maxCpcTarget),
             stopLossClicks: stopLossClicks, tacos: r2(tacos), rows: rows };
  }

  root.FBACalc = { profit: profit, researchScore: researchScore, RESEARCH_CRITERIA: RESEARCH_CRITERIA,
                   inventory: inventory, landed: landed, ppc: ppc, CONTAINERS: CONTAINERS, zFor: zFor, n: n };
})(typeof window !== 'undefined' ? window : globalThis);
