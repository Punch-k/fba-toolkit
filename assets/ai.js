/* FBA Toolkit - AI layer.
 *
 * Design for small models (e.g. a 3B model on Ollama): the model never does arithmetic.
 * Every figure is computed in calc.js, condensed into a short FACTS block (well under 1k tokens),
 * and the model is only asked to explain and recommend in a few bullets at low temperature.
 * With no model connected, the rule-based advisor below still produces the recommendations.
 */
(function (root) {
  'use strict';
  var F = root.FBAFees;

  function money(mkt, v) { var s = F.FEES[mkt].symbol; return (v < 0 ? '-' : '') + s + Math.abs(v).toFixed(2); }
  function pct(v) { return (Math.round(v * 10) / 10) + '%'; }

  /* ================= RULE-BASED ADVISOR ================= */
  var advise = {
    profit: function (r, i, mkt) {
      var out = [], M = F.FEES[mkt];
      if (r.net < 0) out.push(['bad', 'You lose ' + money(mkt, -r.net) + ' per unit. Raise the price above the break-even of ' + money(mkt, r.breakEvenPrice) + ' or cut landed cost.']);
      else if (r.margin < 15) out.push(['bad', 'Net margin is ' + pct(r.margin) + ', too thin to absorb a price war or a bad ad month. Aim for 25% or more.']);
      else if (r.margin < 25) out.push(['warn', 'Net margin is ' + pct(r.margin) + '. Workable, but most healthy private-label FBA products clear 25-30%.']);
      else out.push(['good', 'Net margin is ' + pct(r.margin) + ' (' + money(mkt, r.net) + ' per unit). That leaves room for ads and promotions.']);
      if (r.roi && r.roi < 50 && r.net > 0) out.push(['warn', 'ROI on cash tied up is only ' + pct(r.roi) + '. Each dollar of inventory returns less than 50 cents of profit.']);
      if (r.amazonTakePct > 45) out.push(['warn', 'Amazon fees take ' + pct(r.amazonTakePct) + ' of the price. Products this light on price struggle on FBA; consider a higher-priced bundle.']);
      if (r.breakEvenAcos < 15) out.push(['bad', 'Break-even ACoS is ' + pct(r.breakEvenAcos) + ': almost no room to pay for ads. Launching with PPC will lose money.']);
      else out.push(['info', 'Ads can take up to ' + pct(r.breakEvenAcos) + ' of sales (break-even ACoS) before this product stops making money.']);
      // price-band nudge (US) and low-price discount (CA)
      var p = parseFloat(i.price) || 0;
      if (mkt === 'US' && ((p >= 10 && p < 11) || (p > 50 && p < 52))) {
        var target = p < 11 ? 9.99 : 49.99;
        var alt = F.fulfilmentFee(mkt, { dims: [i.l, i.w, i.h].map(Number), weight: +i.weight, price: target, apparel: !!i.apparel, surcharge: i.surcharge !== false });
        if (alt.total < r.fee.total) out.push(['info', 'Pricing at ' + money(mkt, target) + ' moves you into a cheaper fee band: fulfilment drops to ' + money(mkt, alt.total) + ' (from ' + money(mkt, r.fee.total) + ').']);
      }
      if (mkt === 'CA' && p >= 14 && p < 15) out.push(['info', 'Under C$14 the fulfilment fee is C$0.80 lower. Check whether C$13.99 nets more.']);
      // dimensional weight driving the fee
      var t = r.fee.tier;
      if (t.dimWeight > t.unitWeight * 1.25 && t.tier !== 'smallStandard' && t.tier !== 'envelope') out.push(['warn', 'Box size, not weight, sets your fee: dimensional weight is ' + t.dimWeight + ' ' + t.weightUnit + ' vs actual ' + t.unitWeight + ' ' + t.weightUnit + '. Tighter packaging could drop a fee band.']);
      if (r.fee.confidence === 'estimate' && !r.usedOverride) out.push(['info', 'The ' + t.label.toLowerCase() + ' fee is an estimate. Paste the exact figure from Amazon\'s Revenue Calculator into "Fee override" before you commit to an order.']);
      if (F.isPeak(mkt)) out.push(['info', 'Peak season (Oct 15 - Jan 14): storage is charged at the higher Q4 rate and fulfilment carries a peak adder.']);
      return out;
    },
    research: function (r, p) {
      var out = [], names = {}, worst = [];
      root.FBACalc.RESEARCH_CRITERIA.forEach(function (c) { names[c.key] = c.label; });
      Object.keys(r.parts).forEach(function (k) { worst.push([k, r.parts[k]]); });
      worst.sort(function (a, b) { return a[1] - b[1]; });
      var lvl = r.score >= 75 ? 'good' : r.score >= 60 ? 'info' : r.score >= 45 ? 'warn' : 'bad';
      out.push([lvl, r.verdict + ' (' + r.score + '/100). Estimated market for the top sellers: about ' + Math.round(r.estMonthlyRevenue).toLocaleString() + ' in monthly revenue.']);
      worst.slice(0, 2).forEach(function (w) { if (w[1] < 6) out.push(['warn', 'Weakest area: ' + names[w[0]] + ' (' + w[1] + '/10). ' + researchTip(w[0])]); });
      if ((parseFloat(p.avgReviews) || 0) > 1500) out.push(['bad', 'Top sellers average over 1,500 reviews. Expect a long, expensive climb to page one.']);
      return out;
    },
    inventory: function (r, s, mkt) {
      var out = [], M = F.FEES[mkt];
      var lvl = { 'Reorder now': 'bad', 'Reorder soon': 'warn', 'Overstock risk': 'warn', 'Healthy': 'good' }[r.status];
      out.push([lvl, (s.name || 'This SKU') + ': ' + r.status + '. Reorder point is ' + r.reorderPoint + ' units; you have ' + r.position + ' on hand, inbound and on order.']);
      if (r.suggestedOrder > 0) out.push(['info', 'Order ' + r.suggestedOrder + ' units by ' + (r.reorderBy || 'today') + '. Lead time from order to sellable is ' + r.leadTime + ' days.']);
      if (r.stockoutDate && r.status === 'Reorder now') out.push(['bad', 'At current sales you run out around ' + r.stockoutDate + ', which may be before a new order arrives. Consider air freight for a bridge quantity.']);
      if (r.lowInventoryRisk) out.push(['warn', 'Under ' + M.lowInventoryDays + ' days of supply at FBA: Amazon may charge a low-inventory-level fee on each unit shipped.']);
      if (r.coverDays && r.coverDays > 180) out.push(['warn', r.coverDays + ' days of cover. Stock past 181 days attracts aged-inventory surcharges; slow inbound or run a promotion.']);
      return out;
    },
    landed: function (r, i, mkt) {
      var out = [], tot = r.total || 1;
      out.push(['info', 'Landed cost is ' + money(mkt, r.perUnit) + ' per unit across ' + r.cartons + ' cartons (' + r.cbm + ' CBM, ' + r.kg + ' kg).']);
      if (r.parts.freight / tot > 0.2) out.push(['warn', 'Freight is ' + pct(r.parts.freight / tot * 100) + ' of landed cost. Sea freight or larger orders usually bring this under 15%.']);
      if ((r.parts.duty + r.parts.extraTariff) / tot > 0.15) out.push(['warn', 'Duties and tariffs are ' + pct((r.parts.duty + r.parts.extraTariff) / tot * 100) + ' of landed cost. Confirm the HTS code and whether any extra tariffs apply to your origin country.']);
      if (i.freightMode === 'sea' && r.cbm < 15) out.push(['info', 'At ' + r.cbm + ' CBM this is a shared-container (LCL) shipment; a full 20 ft container holds about 33 CBM.']);
      r.cartonFlags.forEach(function (f) { out.push(['bad', f]); });
      return out;
    },
    ppc: function (r, i, mkt) {
      var out = [];
      if (r.breakEvenAcos <= 15) out.push(['bad', 'Break-even ACoS is ' + pct(r.breakEvenAcos) + '. Ads will struggle to profit; fix margin first.']);
      else out.push(['info', 'Break-even ACoS ' + pct(r.breakEvenAcos) + ', target ' + pct(r.targetAcos) + '. Max bid at target: ' + money(mkt, r.maxCpcTarget) + ' per click.']);
      if (r.tacos && r.tacos > r.breakEvenAcos * 0.6) out.push(['warn', 'TACoS is ' + pct(r.tacos) + ': ads are eating most of the margin across all sales.']);
      var pause = r.rows.filter(function (x) { return x.action === 'Pause or negate'; }).length;
      if (pause) out.push(['warn', pause + ' keyword(s) spent past ' + r.stopLossClicks + ' clicks without a sale. Pause or add them as negatives.']);
      var raise = r.rows.filter(function (x) { return x.action === 'Raise bid'; }).length;
      if (raise) out.push(['good', raise + ' keyword(s) are well under target ACoS. Raise bids there to win more volume.']);
      return out;
    },
    launch: function (done, total, nextItems) {
      var out = [['info', done + ' of ' + total + ' launch steps done (' + Math.round(done / Math.max(1, total) * 100) + '%).']];
      nextItems.slice(0, 3).forEach(function (t) { out.push(['warn', 'Next: ' + t]); });
      return out;
    }
  };
  function researchTip(k) {
    return {
      demand: 'Look for a keyword where the top 10 average at least 300 units a month.',
      competition: 'Find a niche where several page-one listings have under 300 reviews.',
      margin: 'Rework sourcing, packaging or price; run the numbers in the profit calculator.',
      price: 'Products around $20-$60 leave room for fees and ads.',
      size: 'Smaller, lighter products cut fulfilment and storage fees sharply.',
      seasonality: 'Plan inventory around the season, or pick a year-round product.',
      risk: 'Check compliance (CPC, FDA, Health Canada), patents and brand dominance before ordering.'
    }[k] || '';
  }

  /* ================= FACT SHEET (compact, for any model) ================= */
  function facts(ctx) {
    var lines = ['Marketplace: ' + (ctx.mkt === 'CA' ? 'Amazon.ca (CAD)' : 'Amazon.com (USD)')];
    if (ctx.profit) {
      var p = ctx.profit, m = ctx.mkt, c = p.r.costs;
      lines.push('PROFIT for "' + (p.i.name || 'product') + '": price ' + money(m, +p.i.price) + ', category ' + p.i.category + ', size tier ' + p.r.fee.tier.label +
        ', net ' + money(m, p.r.net) + '/unit, margin ' + pct(p.r.margin) + ', ROI ' + pct(p.r.roi) + ', break-even ACoS ' + pct(p.r.breakEvenAcos) +
        ', break-even price ' + money(m, p.r.breakEvenPrice) + '. Costs/unit: referral ' + money(m, c.referral) + ', FBA fee ' + money(m, c.fulfilment) +
        ', storage ' + money(m, c.storage) + ', landed ' + money(m, c.landed) + ', inbound ' + money(m, c.inbound) + ', ads ' + money(m, c.ads) + ', returns ' + money(m, c.returns) + '.');
    }
    if (ctx.research) lines.push('RESEARCH: score ' + ctx.research.r.score + '/100 (' + ctx.research.r.verdict + '); sub-scores ' + JSON.stringify(ctx.research.r.parts) + '.');
    if (ctx.inventory && ctx.inventory.length) lines.push('INVENTORY: ' + ctx.inventory.map(function (x) {
      return x.s.name + ' ' + x.r.status + ', ' + x.r.position + ' units in pipeline, reorder point ' + x.r.reorderPoint + ', suggest ' + x.r.suggestedOrder + ', cover ' + x.r.coverDays + ' days';
    }).join('; ') + '.');
    if (ctx.landed) lines.push('LANDED COST: ' + money(ctx.mkt, ctx.landed.r.perUnit) + '/unit, freight ' + money(ctx.mkt, ctx.landed.r.freightPerUnit) + '/unit, duty ' + money(ctx.mkt, ctx.landed.r.dutyPerUnit) + '/unit, ' + ctx.landed.r.cbm + ' CBM.');
    if (ctx.ppc) lines.push('PPC: break-even ACoS ' + pct(ctx.ppc.r.breakEvenAcos) + ', target ' + pct(ctx.ppc.r.targetAcos) + ', TACoS ' + pct(ctx.ppc.r.tacos) + ', max CPC at target ' + money(ctx.mkt, ctx.ppc.r.maxCpcTarget) + '.');
    var rc = ctx.recovery || {};
    if (rc.fees) lines.push('FEE AUDIT: ' + rc.fees.flagged + ' of ' + rc.fees.checked + ' SKUs charged above the expected FBA fee; possible overcharge ' + money(ctx.mkt, rc.fees.yearly) + '/year.');
    if (rc.claims) lines.push('LOST/DAMAGED: ' + rc.claims.units + ' units worth about ' + money(ctx.mkt, rc.claims.value) + ' look claimable now.');
    if (rc.refunds) lines.push('REFUNDS WITHOUT RETURN: ' + rc.refunds.count + ' orders, ' + money(ctx.mkt, rc.refunds.value) + ' refunded, worth a claim.');
    if (rc.pnl) lines.push('SETTLEMENT P&L: sales ' + money(ctx.mkt, rc.pnl.sales) + ', true profit ' + money(ctx.mkt, rc.pnl.net) + (rc.pnl.losers.length ? ', losing SKUs: ' + rc.pnl.losers.slice(0, 5).join(', ') : '') + '.');
    if (rc.terms) lines.push('SEARCH TERMS: promote ' + rc.terms.promote + ', negate ' + rc.terms.negate + ', wasted spend ' + money(ctx.mkt, rc.terms.wasted) + '.');
    if (rc.parity) lines.push('US vs CANADA: US margin ' + pct(rc.parity.us) + ', Canada margin ' + pct(rc.parity.ca) + ', Canada price for equal margin C$' + rc.parity.parityPrice.toFixed(2) + '.');
    if (rc.cash) lines.push('CASH FLOW: lowest balance ' + money(ctx.mkt, rc.cash.lowest.cash) + ' in week ' + rc.cash.lowest.week + ', ' + rc.cash.negativeWeeks + ' weeks below zero, cash cycle ' + rc.cash.ccc + ' days.');
    if (ctx.launch) lines.push('LAUNCH: ' + ctx.launch.done + '/' + ctx.launch.total + ' steps done; next: ' + ctx.launch.next.slice(0, 3).join('; ') + '.');
    return lines.join('\n');
  }

  var SYSTEM = 'You are an Amazon FBA advisor for sellers in the US and Canada. Use ONLY the numbers in FACTS; never invent figures ' +
    'and do not do new calculations beyond simple comparisons. Reply in at most 6 short bullet points of plain English. ' +
    'If FACTS lack what the question needs, name the missing input. Do not give legal or tax advice; suggest checking official sources instead.';

  /* ================= PROVIDERS ================= */
  function post(url, headers, body) {
    return fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}), body: JSON.stringify(body) })
      .then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error('HTTP ' + r.status + ': ' + t.slice(0, 200)); return JSON.parse(t); }); });
  }
  var providers = {
    ollama: function (cfg, msgs) {
      var base = (cfg.ollamaUrl || 'http://localhost:11434').replace(/\/$/, '');
      return post(base + '/api/chat', null, { model: cfg.ollamaModel || 'llama3.2:3b', messages: msgs, stream: false,
        options: { temperature: 0.2, num_ctx: 4096, num_predict: 400 } }).then(function (j) { return j.message && j.message.content; });
    },
    openai: function (cfg, msgs) {
      var base = (cfg.openaiUrl || 'https://api.openai.com').replace(/\/$/, '');
      return post(base + '/v1/chat/completions', cfg.openaiKey ? { Authorization: 'Bearer ' + cfg.openaiKey } : null,
        { model: cfg.openaiModel || 'gpt-4o-mini', messages: msgs, temperature: 0.2, max_tokens: 500 })
        .then(function (j) { return j.choices[0].message.content; });
    },
    anthropic: function (cfg, msgs) {
      return post('https://api.anthropic.com/v1/messages', { 'x-api-key': cfg.anthropicKey, 'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true' },
        { model: cfg.anthropicModel || 'claude-haiku-5-5', max_tokens: 600, temperature: 0.2, system: msgs[0].content,
          messages: msgs.slice(1) }).then(function (j) { return j.content.map(function (b) { return b.text || ''; }).join(''); });
    },
    gemini: function (cfg, msgs) {
      var model = cfg.geminiModel || 'gemini-flash-latest';
      return post('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
        { 'x-goog-api-key': cfg.geminiKey },
        { systemInstruction: { parts: [{ text: msgs[0].content }] },
          contents: msgs.slice(1).map(function (m) { return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }; }),
          generationConfig: { temperature: 0.2, maxOutputTokens: 600 } })
        .then(function (j) { return j.candidates[0].content.parts.map(function (p) { return p.text; }).join(''); });
    }
  };
  function listOllamaModels(url) {
    return fetch((url || 'http://localhost:11434').replace(/\/$/, '') + '/api/tags').then(function (r) { return r.json(); })
      .then(function (j) { return (j.models || []).map(function (m) { return m.name; }); });
  }

  /* built-in answers when no model is connected: route by keywords to the advisor output */
  function builtin(question, ctx) {
    var q = question.toLowerCase(), pick = [];
    function add(arr) { (arr || []).forEach(function (a) { pick.push(a); }); }
    // whole-word matching ("recover" must not trigger the inventory rule via "cover"); recovery answers go first
    var rc = ctx.recovery || {}, isRecovery = /\b(recover\w*|claims?|reimburs\w*|overcharg\w*|lost|damaged?|refunds?|money back|owed)\b/.test(q);
    if (isRecovery) {
      if (rc.fees) add([[rc.fees.flagged ? 'warn' : 'good', rc.fees.flagged + ' SKU(s) look overcharged on FBA fees' + (rc.fees.yearly ? ', about ' + money(ctx.mkt, rc.fees.yearly) + ' a year. Ask Seller Support to remeasure first: it fixes every future unit.' : '.')]]);
      if (rc.claims) add([[rc.claims.value ? 'bad' : 'good', rc.claims.units + ' lost or damaged units (about ' + money(ctx.mkt, rc.claims.value) + ') look claimable now. Use "Draft case" in Money recovery.']]);
      if (rc.refunds) add([[rc.refunds.count ? 'bad' : 'good', rc.refunds.count + ' refunds with no return (' + money(ctx.mkt, rc.refunds.value) + ') are worth a claim.']]);
      if (!rc.fees && !rc.claims && !rc.refunds) add([['info', 'Open Money recovery and drop your fee preview, inventory ledger, reimbursements, settlement and returns reports. I will total what is worth claiming.']]);
    }
    if (/\b(margins?|profits?|prices?|pricing|fees?|costs?|roi|break-even)\b/.test(q) && ctx.profit && !isRecovery) add(ctx.profit.adv);
    if (/\b(reorder\w*|stock\w*|inventory|run out|days of cover)\b/.test(q) && ctx.inventory) ctx.inventory.forEach(function (x) { add(x.adv); });
    if (/\b(ppc|ads?|acos|tacos|bids?|keywords?|cpc)\b/.test(q) && ctx.ppc) add(ctx.ppc.adv);
    if (/\b(freight|shipping|shipment|landed|duty|duties|tariffs?|containers?|cartons?)\b/.test(q) && ctx.landed) add(ctx.landed.adv);
    if (/\b(products?|research|niche|idea|worth it|sell)\b/.test(q) && ctx.research) add(ctx.research.adv);
    if (/\b(launch\w*|start|checklist|next step)\b/.test(q) && ctx.launch) add(ctx.launch.adv);
    if (/settlement|true profit|losing|cash|parity|canada/.test(q)) {
      if (rc.pnl) add([['info', 'True profit from your settlement: ' + money(ctx.mkt, rc.pnl.net) + (rc.pnl.losers.length ? '. Losing SKUs: ' + rc.pnl.losers.slice(0, 3).join(', ') + '.' : '.')]]);
      if (rc.cash) add([[rc.cash.negativeWeeks ? 'bad' : 'good', 'Lowest cash ' + money(ctx.mkt, rc.cash.lowest.cash) + ' in week ' + rc.cash.lowest.week + '.']]);
      if (rc.parity) add([['info', 'Canada price for the same margin as the US: C$' + rc.parity.parityPrice.toFixed(2) + '.']]);
    }
    if (!pick.length) { add(ctx.profit && ctx.profit.adv); if (ctx.inventory) ctx.inventory.forEach(function (x) { add(x.adv); }); }
    if (!pick.length) return 'Fill in a module (start with the profit calculator) and I can give specific recommendations. To chat freely, connect a model in Settings: Ollama runs free on your own computer.';
    return pick.slice(0, 6).map(function (a) { return '• ' + a[1]; }).join('\n');
  }

  function ask(question, ctx, cfg, history) {
    var provider = cfg.provider || 'builtin';
    if (provider === 'builtin' || !providers[provider]) return Promise.resolve({ text: builtin(question, ctx), source: 'Built-in advisor (no AI model connected)' });
    var msgs = [{ role: 'system', content: SYSTEM }];
    (history || []).slice(-4).forEach(function (h) { msgs.push(h); });
    msgs.push({ role: 'user', content: 'FACTS:\n' + facts(ctx) + '\n\nQUESTION: ' + question });
    return providers[provider](cfg, msgs).then(function (text) {
      return { text: (text || '').trim() || 'The model returned an empty answer.', source: providerLabel(cfg) };
    });
  }
  function providerLabel(cfg) {
    return { ollama: 'Ollama · ' + (cfg.ollamaModel || 'llama3.2:3b'), openai: 'OpenAI-compatible · ' + (cfg.openaiModel || 'gpt-4o-mini'),
             anthropic: 'Claude · ' + (cfg.anthropicModel || 'claude-haiku-5-5'), gemini: 'Gemini · ' + (cfg.geminiModel || 'gemini-flash-latest') }[cfg.provider] || 'Built-in advisor';
  }

  root.FBAAI = { advise: advise, facts: facts, ask: ask, listOllamaModels: listOllamaModels, providerLabel: providerLabel, SYSTEM: SYSTEM };
})(typeof window !== 'undefined' ? window : globalThis);
