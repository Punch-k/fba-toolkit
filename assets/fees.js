/* FBA Toolkit - fee data and fee engine (US + Canada).
 *
 * Every number lives in FEES below so a yearly rate change is a one-file edit.
 * Each table carries a `confidence` label shown in the UI:
 *   "published"  - matches the 2026 rate card as reported by several independent sources
 *   "estimate"   - partial or older data (interpolated, or 2025 figures not yet restated)
 * The UI always lets the user override the fulfilment fee with the exact figure from
 * Amazon's Revenue Calculator, which wins over anything computed here.
 *
 * Sources (checked 2026-11-29): Amazon "Update to U.S. referral and FBA fees for 2026"
 * (sellingpartners.aboutamazon.com, effective 15 Jan 2026, avg +$0.08/unit);
 * Amazon.ca seller forum "2026 updates to Canada referral and FBA fees" (no 2026 increase);
 * sellerguards.com 2026 US rate tables; forceget.com Amazon Canada fee guide (Nov 2026).
 */
(function (root) {
  'use strict';

  var FEES = {
    asOf: '2026-11-29',
    US: {
      currency: 'USD', symbol: '$', unitSystem: 'imperial',
      officialCalculator: 'https://sellercentral.amazon.com/hz/fba/profitabilitycalculator/index?lang=en_US',
      dimDivisor: 139,                    // cubic inches per lb (large standard and up)
      surchargePct: 3.5,                  // fuel and logistics surcharge on FBA fees, from 17 Apr 2026
      surchargeFrom: '2026-04-17',
      peak: { from: '10-15', to: '01-14', avgPerUnit: 0.32, confidence: 'estimate' },
      apparelAdder: { perUnit: 0.40, confidence: 'estimate' },
      priceBands: [10, 50],               // < $10 | $10-$50 | > $50
      tiers: {
        smallStandard: {
          label: 'Small standard', maxDims: [15, 12, 0.75], maxWeightLb: 1, useDimWeight: false,
          confidence: 'published',
          // [max shipping weight in oz, fee <$10, fee $10-50, fee >$50]
          bands: [[2, 2.43, 3.32, 3.58], [4, 2.49, 3.42, 3.68], [6, 2.56, 3.45, 3.71], [8, 2.66, 3.54, 3.80],
                  [10, 2.77, 3.68, 3.94], [12, 2.82, 3.78, 4.04], [14, 2.92, 3.91, 4.17], [16, 2.95, 3.96, 4.22]]
        },
        largeStandard: {
          label: 'Large standard', maxDims: [18, 14, 8], maxWeightLb: 20, useDimWeight: true,
          confidence: 'published',
          // [max shipping weight in oz, fee <$10, $10-50, >$50]
          bands: [[4, 2.91, 3.73, 3.99], [8, 3.13, 3.95, 4.21], [12, 3.38, 4.20, 4.46], [16, 3.78, 4.60, 4.86],
                  [20, 4.22, 5.04, 5.30], [24, 4.60, 5.42, 5.68], [28, 4.75, 5.57, 5.83], [32, 5.00, 5.82, 6.08],
                  [36, 5.10, 5.92, 6.18], [40, 5.28, 6.10, 6.36], [44, 5.44, 6.26, 6.52], [48, 5.85, 6.67, 6.93]],
          // above 3 lb: base + per 4 oz above 3 lb
          over: { fromOz: 48, base: [6.15, 6.97, 7.23], per4oz: 0.08 }
        },
        largeBulky: {
          label: 'Large bulky', maxDims: [59, 33, 33], maxWeightLb: 50, maxLengthGirth: 130, useDimWeight: true,
          confidence: 'estimate', // 2026 card not restated by public sources; 2025 base shown
          base: 9.73, perLbOver: 0.42, firstLb: 1
        },
        extraLarge: {
          label: 'Extra-large', useDimWeight: true, confidence: 'estimate',
          steps: [ // [max lb, base, per lb over `over` lb, over]
            [50, 26.33, 0.38, 1], [70, 40.12, 0.75, 51], [150, 54.81, 0.75, 71], [Infinity, 194.95, 0.19, 151]]
        }
      },
      storage: { // per cubic foot per month
        confidence: 'estimate',
        standard: { offPeak: 0.78, peak: 2.40 },
        oversize: { offPeak: 0.56, peak: 1.40 }
      },
      referral: {
        confidence: 'estimate', minFee: 0.30,
        // tiers: [[upToPrice, pct], ...] applied to the whole price unless `marginal` is true
        categories: {
          'Everything else': { tiers: [[Infinity, 15]] },
          'Amazon device accessories': { tiers: [[Infinity, 45]] },
          'Automotive and powersports': { tiers: [[Infinity, 12]] },
          'Baby products': { tiers: [[10, 8], [Infinity, 15]] },
          'Backpacks, handbags and luggage': { tiers: [[Infinity, 15]] },
          'Beauty, health and personal care': { tiers: [[10, 8], [Infinity, 15]] },
          'Business, industrial and scientific': { tiers: [[Infinity, 12]] },
          'Clothing and accessories': { tiers: [[15, 5], [20, 10], [Infinity, 17]] },
          'Computers': { tiers: [[Infinity, 8]] },
          'Consumer electronics': { tiers: [[Infinity, 8]] },
          'Electronics accessories': { tiers: [[100, 15], [Infinity, 8]], marginal: true },
          'Furniture': { tiers: [[200, 15], [Infinity, 10]], marginal: true },
          'Grocery and gourmet': { tiers: [[15, 8], [Infinity, 15]] },
          'Home and kitchen': { tiers: [[Infinity, 15]] },
          'Jewelry': { tiers: [[250, 20], [Infinity, 5]], marginal: true },
          'Lawn and garden': { tiers: [[Infinity, 15]] },
          'Office products': { tiers: [[Infinity, 15]] },
          'Pet products': { tiers: [[Infinity, 15]] },
          'Shoes and sunglasses': { tiers: [[Infinity, 15]] },
          'Sports and outdoors': { tiers: [[Infinity, 15]] },
          'Tools and home improvement': { tiers: [[Infinity, 15]] },
          'Toys and games': { tiers: [[Infinity, 15]] },
          'Watches': { tiers: [[1500, 16], [Infinity, 3]], marginal: true }
        }
      },
      lowInventoryDays: 28,  // low-inventory-level fee applies below ~28 days of supply (standard-size)
      cartonLimits: { maxSideIn: 25, maxWeightLb: 50 },
      planFee: { professionalMonthly: 39.99, individualPerItem: 0.99 }
    },

    CA: {
      currency: 'CAD', symbol: 'C$', unitSystem: 'metric',
      officialCalculator: 'https://sellercentral.amazon.ca/hz/fba/profitabilitycalculator/index?lang=en_CA',
      dimDivisor: 5000,                   // cm3 per kg (equivalent of 139 in3/lb)
      surchargePct: 3.5,
      surchargeFrom: '2026-04-17',
      peak: { from: '10-15', to: '01-14', avgPerUnit: 0.39, confidence: 'estimate' },
      apparelAdder: { perUnit: 0, confidence: 'estimate' },
      lowPrice: { under: 14, discount: 0.80 },
      tiers: {
        envelope: {
          label: 'Envelope', maxDims: [38, 27, 2], maxWeightG: 500, useDimWeight: false, confidence: 'estimate',
          // published points [grams, fee]; fees between points are interpolated by 100 g step
          points: [[100, 4.46], [500, 5.62]]
        },
        standard: {
          label: 'Standard', maxDims: [45, 35, 20], maxWeightG: 9000, useDimWeight: true, confidence: 'estimate',
          points: [[100, 5.92], [500, 7.23], [1000, 8.49], [1500, 9.60]],
          over: { fromG: 1500, base: 10.32, per100g: 0.09 }
        },
        smallOversize: { label: 'Small oversize', maxDims: [152, 76, 76], maxWeightG: 32000, useDimWeight: true,
          confidence: 'estimate', base: 15.43, per500g: 0.46 },
        mediumOversize: { label: 'Medium oversize', maxDims: [270, 270, 270], maxWeightG: 68000, useDimWeight: true,
          confidence: 'estimate', base: 37.78, per500g: 0.52 },
        largeOversize: { label: 'Large oversize', maxDims: [270, 270, 270], maxWeightG: 68000, useDimWeight: true,
          confidence: 'estimate', base: 82.20, per500g: 0.58 },
        specialOversize: { label: 'Special oversize', useDimWeight: true, confidence: 'estimate',
          base: 150.78, per500g: 0.58 }
      },
      storage: { // per cubic metre per month
        confidence: 'estimate',
        standard: { offPeak: 40, peak: 77 },
        oversize: { offPeak: 28, peak: 49 }
      },
      referral: {
        confidence: 'estimate', minFee: 0.40,
        categories: {
          'Everything else': { tiers: [[Infinity, 15]] },
          'Amazon device accessories': { tiers: [[Infinity, 45]] },
          'Automotive and powersports': { tiers: [[Infinity, 12]] },
          'Baby products': { tiers: [[15, 8], [Infinity, 15]] },
          'Backpacks, handbags and luggage': { tiers: [[Infinity, 15]] },
          'Beauty, health and personal care': { tiers: [[15, 8], [Infinity, 15]] },
          'Business, industrial and scientific': { tiers: [[Infinity, 12]] },
          'Clothing and accessories': { tiers: [[20, 10], [Infinity, 17]] },
          'Computers': { tiers: [[Infinity, 8]] },
          'Consumer electronics': { tiers: [[Infinity, 8]] },
          'Electronics accessories': { tiers: [[100, 15], [Infinity, 8]], marginal: true },
          'Eyewear': { tiers: [[Infinity, 17]] },
          'Footwear': { tiers: [[Infinity, 15]] },
          'Furniture': { tiers: [[250, 15], [Infinity, 10]], marginal: true },
          'Grocery and gourmet': { tiers: [[20, 8], [Infinity, 15]], noMin: true },
          'Home and kitchen': { tiers: [[Infinity, 15]] },
          'Jewelry': { tiers: [[325, 20], [Infinity, 5]], marginal: true },
          'Pet products': { tiers: [[Infinity, 15]] },
          'Sports and outdoors': { tiers: [[Infinity, 15]] },
          'Tools and home improvement': { tiers: [[Infinity, 15]] },
          'Toys and games': { tiers: [[Infinity, 15]] },
          'Watches': { tiers: [[1500, 16], [Infinity, 3]], marginal: true }
        }
      },
      lowInventoryDays: 28,
      cartonLimits: { maxSideCm: 63.5, maxWeightKg: 23 },
      planFee: { professionalMonthly: 29.99, individualPerItem: 1.49 }
    }
  };

  /* ---------- helpers ---------- */
  var IN_PER_CM = 1 / 2.54, LB_PER_KG = 2.20462;
  function sortDesc(d) { return d.slice().map(Number).sort(function (a, b) { return b - a; }); }
  function fitsWithin(dims, max) { var d = sortDesc(dims), m = sortDesc(max); return d[0] <= m[0] && d[1] <= m[1] && d[2] <= m[2]; }
  function round2(x) { return Math.round(x * 100) / 100; }
  function bandIndex(price, bands) { return price < bands[0] ? 0 : price <= bands[1] ? 1 : 2; }

  function isPeak(mkt, date) {
    var p = FEES[mkt].peak, md = (date || new Date()).toISOString().slice(5, 10);
    return md >= p.from || md <= p.to; // window wraps the new year
  }

  /* ---------- size tier + shipping weight ---------- */
  // dims: [l, w, h] and weight in the marketplace's own units (US: in + lb, CA: cm + g)
  function classify(mkt, dims, weight) {
    var M = FEES[mkt], T = M.tiers, d = sortDesc(dims);
    if (mkt === 'US') {
      var lb = Number(weight) || 0, dimLb = (d[0] * d[1] * d[2]) / M.dimDivisor;
      var lengthGirth = d[0] + 2 * (d[1] + d[2]);
      var tier;
      if (fitsWithin(d, T.smallStandard.maxDims) && lb <= T.smallStandard.maxWeightLb) tier = 'smallStandard';
      else if (fitsWithin(d, T.largeStandard.maxDims) && Math.max(lb, dimLb) <= T.largeStandard.maxWeightLb) tier = 'largeStandard';
      else if (fitsWithin(d, T.largeBulky.maxDims) && lengthGirth <= T.largeBulky.maxLengthGirth && Math.max(lb, dimLb) <= T.largeBulky.maxWeightLb) tier = 'largeBulky';
      else tier = 'extraLarge';
      var ship = T[tier].useDimWeight ? Math.max(lb, dimLb) : lb;
      // shippingWeightExact drives the fee lookup; shippingWeight is rounded for display only
      return { tier: tier, label: T[tier].label, unitWeight: lb, dimWeight: round2(dimLb), shippingWeight: round2(ship), shippingWeightExact: ship, weightUnit: 'lb', confidence: T[tier].confidence };
    }
    var g = Number(weight) || 0, dimG = (d[0] * d[1] * d[2]) / M.dimDivisor * 1000;
    var order = ['envelope', 'standard', 'smallOversize', 'mediumOversize', 'largeOversize'];
    var t = 'specialOversize';
    for (var i = 0; i < order.length; i++) {
      var c = T[order[i]], w = c.useDimWeight ? Math.max(g, dimG) : g;
      if (fitsWithin(d, c.maxDims) && w <= c.maxWeightG) { t = order[i]; break; }
    }
    var shipG = T[t].useDimWeight ? Math.max(g, dimG) : g;
    return { tier: t, label: T[t].label, unitWeight: g, dimWeight: Math.round(dimG), shippingWeight: Math.round(shipG), shippingWeightExact: shipG, weightUnit: 'g', confidence: T[t].confidence };
  }

  /* ---------- fulfilment fee ---------- */
  function interpolate(points, g) { // published fee points; 100 g steps between them
    var step = Math.ceil(g / 100) * 100;
    if (step <= points[0][0]) return points[0][1];
    for (var i = 1; i < points.length; i++) {
      if (step <= points[i][0]) {
        var a = points[i - 1], b = points[i];
        return a[1] + (b[1] - a[1]) * (step - a[0]) / (b[0] - a[0]);
      }
    }
    return points[points.length - 1][1];
  }

  function fulfilmentFee(mkt, opts) {
    // opts: { dims, weight, price, apparel, peak (bool|undefined=auto), surcharge (bool), date }
    var M = FEES[mkt], cls = classify(mkt, opts.dims, opts.weight), T = M.tiers[cls.tier], base, note = [];
    if (mkt === 'US') {
      var bi = bandIndex(Number(opts.price) || 0, M.priceBands), oz = cls.shippingWeightExact * 16;
      if (cls.tier === 'smallStandard' || cls.tier === 'largeStandard') {
        var row = null;
        for (var i = 0; i < T.bands.length; i++) if (oz <= T.bands[i][0] + 1e-9) { row = T.bands[i]; break; }
        if (row) base = row[1 + bi];
        else { var ex = Math.ceil((oz - T.over.fromOz) / 4); base = T.over.base[bi] + ex * T.over.per4oz; }
      } else if (cls.tier === 'largeBulky') {
        base = T.base + Math.max(0, Math.ceil(cls.shippingWeightExact - T.firstLb)) * T.perLbOver;
        note.push('Bulky rates are 2025 figures until Amazon\'s 2026 bulky card is confirmed.');
      } else {
        var lb = cls.shippingWeightExact, s = T.steps.find(function (x) { return lb <= x[0]; });
        base = s[1] + Math.max(0, Math.ceil(lb - s[3])) * s[2];
        note.push('Extra-large rates are 2025 figures until Amazon\'s 2026 card is confirmed.');
      }
      if (opts.apparel) { base += M.apparelAdder.perUnit; note.push('Apparel adds about $' + M.apparelAdder.perUnit.toFixed(2) + ' (estimate).'); }
    } else {
      var g = cls.shippingWeightExact;
      if (cls.tier === 'envelope') base = interpolate(T.points, g);
      else if (cls.tier === 'standard') base = g > T.over.fromG ? T.over.base + Math.ceil((g - T.over.fromG) / 100) * T.over.per100g : interpolate(T.points, g);
      else base = T.base + Math.max(0, Math.ceil((g - 500) / 500)) * T.per500g;
      if (cls.tier === 'envelope' || cls.tier === 'standard') note.push('Canada fees between published weight steps are interpolated.');
      if (M.lowPrice && (Number(opts.price) || 0) < M.lowPrice.under) { base -= M.lowPrice.discount; note.push('Low-price discount applied (under C$' + M.lowPrice.under + ').'); }
    }
    var peakOn = opts.peak === undefined ? isPeak(mkt, opts.date) : !!opts.peak;
    var peakAdd = peakOn ? M.peak.avgPerUnit : 0;
    if (peakOn) note.push('Holiday peak adds about ' + M.symbol + M.peak.avgPerUnit.toFixed(2) + ' (average).');
    var sub = base + peakAdd;
    var surcharge = opts.surcharge === false ? 0 : sub * M.surchargePct / 100;
    return {
      tier: cls, base: round2(base), peak: round2(peakAdd), surcharge: round2(surcharge),
      total: round2(sub + surcharge), confidence: T.confidence, notes: note
    };
  }

  /* ---------- referral fee ---------- */
  function referralFee(mkt, category, price) {
    var R = FEES[mkt].referral, c = R.categories[category] || R.categories['Everything else'];
    var p = Number(price) || 0, fee = 0;
    if (c.marginal) {
      var prev = 0;
      c.tiers.forEach(function (t) { if (p > prev) { fee += (Math.min(p, t[0]) - prev) * t[1] / 100; } prev = t[0]; });
    } else {
      var tier = c.tiers.find(function (t) { return p <= t[0]; }) || c.tiers[c.tiers.length - 1];
      fee = p * tier[1] / 100;
    }
    if (!c.noMin) fee = Math.max(fee, R.minFee);
    return { fee: round2(fee), pct: p ? round2(fee / p * 100) : 0, confidence: R.confidence };
  }

  /* ---------- monthly storage per unit ---------- */
  function storagePerUnitMonth(mkt, dims, tierKey, peak) {
    var M = FEES[mkt], d = dims.map(Number), vol;
    var oversize = !(tierKey === 'smallStandard' || tierKey === 'largeStandard' || tierKey === 'envelope' || tierKey === 'standard');
    var rate = M.storage[oversize ? 'oversize' : 'standard'][peak ? 'peak' : 'offPeak'];
    if (mkt === 'US') vol = d[0] * d[1] * d[2] / 1728;           // cubic feet
    else vol = d[0] * d[1] * d[2] / 1e6;                          // cubic metres
    return { perUnit: round2(vol * rate), volume: vol, rate: rate, unit: mkt === 'US' ? 'ft³' : 'm³', confidence: M.storage.confidence };
  }

  root.FBAFees = {
    FEES: FEES, classify: classify, fulfilmentFee: fulfilmentFee, referralFee: referralFee,
    storagePerUnitMonth: storagePerUnitMonth, isPeak: isPeak, round2: round2,
    IN_PER_CM: IN_PER_CM, LB_PER_KG: LB_PER_KG
  };
})(typeof window !== 'undefined' ? window : globalThis);
