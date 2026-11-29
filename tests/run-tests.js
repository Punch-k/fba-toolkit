/* FBA Toolkit tests: node tests/run-tests.js
 * Synthetic reports with hand-checked answers. No network, no dependencies. */
require('../assets/fees.js'); require('../assets/calc.js'); require('../assets/audits.js');
var F = globalThis.FBAFees, C = globalThis.FBACalc, A = globalThis.FBAAudits;
var pass = 0, tot = 0;
function ok(name, cond, info) { tot++; if (cond) pass++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (info === undefined || cond ? '' : '  ' + JSON.stringify(info))); }
function r2(x) { return Math.round(x * 100) / 100; }
var now = new Date('2026-11-29');

/* ---- fee engine: published 2026 US rate card, incl. exact band edges ---- */
function base(m, o) { return F.fulfilmentFee(m, Object.assign({ peak: false, surcharge: false }, o)).base; }
[['US $8, 2 oz -> under-$10 band', base('US', { dims: [5, 3, 0.5], weight: 0.125, price: 8 }), 2.43],
 ['US $20, 5 oz -> 4-6 oz band', base('US', { dims: [8, 4, 0.5], weight: 5 / 16, price: 20 }), 3.45],
 ['US $60, exactly 16 oz', base('US', { dims: [10, 8, 0.5], weight: 1, price: 60 }), 4.22],
 ['US $25, dim weight 2.3 lb', base('US', { dims: [10, 8, 4], weight: 1.1, price: 25 }), 6.10],
 ['US $55, exactly 3 lb', base('US', { dims: [12, 10, 2], weight: 3, price: 55 }), 6.93],
 ['US $30, 8.29 lb dim weight', base('US', { dims: [16, 12, 6], weight: 5, price: 30 }), 8.73],
 ['CA C$12 envelope 100 g (low-price discount)', base('CA', { dims: [20, 15, 1], weight: 100, price: 12 }), 3.66],
 ['CA C$30 standard 1000 g', base('CA', { dims: [20, 15, 5], weight: 1000, price: 30 }), 8.49]
].forEach(function (c) { ok('fee: ' + c[0], Math.abs(c[1] - c[2]) < 0.005, { got: c[1], expected: c[2] }); });
ok('fee: 3.5% surcharge', F.fulfilmentFee('US', { dims: [8, 4, 0.5], weight: 5 / 16, price: 20, peak: false }).total === 3.57);
ok('referral: marginal jewelry 300', F.referralFee('US', 'Jewelry', 300).fee === 52.5);

/* ---- calc engine ---- */
var p = C.profit('US', { price: 29.99, category: 'Home and kitchen', l: 10, w: 8, h: 4, weight: 1.1, landedCost: 6, inboundPerUnit: 0.6, prepPerUnit: 0.2,
  returnRate: 5, returnLossPct: 50, tacos: 10, monthsInStock: 2, otherPerUnit: 0, feeOverride: '', peakMode: 'off', surcharge: true, monthlyUnits: 300 });
var stor = F.storagePerUnitMonth('US', [10, 8, 4], 'largeStandard', F.isPeak('US')).perUnit * 2;
ok('profit: net matches hand calc', Math.abs(p.net - r2(29.99 - 4.50 - 6.31 - stor - 6 - 0.6 - 0.2 - 0.75 - 3.00)) < 0.02, { net: p.net });
var inv = C.inventory({ dailySales: 10, variabilityPct: 30, supplierLeadDays: 25, transitDays: 30, checkInDays: 10, reviewDays: 7, serviceLevel: 95, onHand: 500, inbound: 0, onOrder: 0,
  targetCoverDays: 60, moq: 300, unitCost: 6, holdingPct: 25, orderCost: 150 }, { lowInventoryDays: 28 });
ok('inventory: safety stock 43, reorder point 763', inv.safetyStock === 43 && inv.reorderPoint === 763, inv);

/* ---- audits ---- */
ok('headers normalise', A.normHeader('7 Day Total Orders (#)') === '7-day-total-orders' && A.normHeader('Event Type') === 'event-type');
var T = '\t';
var ledger = A.parse(['Date\tFNSKU\tMSKU\tEvent Type\tReference ID\tQuantity\tFulfillment Center\tDisposition\tReason',
  '2026-10-20\tX1\tSKU1\tAdjustments\tR1\t-5\tPHX7\tSELLABLE\tM', '2026-10-25\tX1\tSKU1\tAdjustments\tR2\t1\tPHX7\tSELLABLE\tF',
  '2026-10-28\tX1\tSKU1\tAdjustments\tR3\t-2\tPHX7\tDEFECTIVE\tE', '2026-11-01\tX2\tSKU2\tAdjustments\tR4\t-2\tONT8\tSELLABLE\tM',
  '2026-11-05\tX2\tSKU2\tAdjustments\tR5\t2\tONT8\tSELLABLE\tF', '2026-11-02\tX1\tSKU1\tShipments\tO1\t-10\tPHX7\tSELLABLE\t'].join('\n'));
var reimb = A.parse(['approval-date\treimbursement-id\tcase-id\tamazon-order-id\treason\tsku\tfnsku\tasin\tcondition\tcurrency-unit\tamount-per-unit\tamount-total\tquantity-reimbursed-cash\tquantity-reimbursed-inventory\tquantity-reimbursed-total\toriginal-reimbursement-id',
  '2026-11-10\tRB1\t\t\tLost_Warehouse\tSKU1\tX1\tB0X\tNew\tUSD\t8.50\t25.50\t3\t0\t3\t', '2026-11-11\tRB2\t\t123-1\tCustomerReturn\tSKU3\tX3\tB0Y\tNew\tUSD\t9.00\t9.00\t1\t0\t1\t'].join('\n'));
ok('detect: ledger', A.detect(ledger) === 'ledger'); ok('detect: reimbursements', A.detect(reimb) === 'reimbursements');
var c = A.claims(ledger.rows, reimb.rows, { now: now }), c1 = c.filter(function (x) { return x.fnsku === 'X1'; })[0];
ok('claims: X1 lost 5 - found 1 + damaged 2 - reimbursed 3 = 3 units, ~$25.50', c1 && c1.claimable === 3 && c1.estValue === 25.5, c1);
ok('claims: X1 within 60-day window', c1 && c1.status === 'Worth a claim now', c1 && c1.status);
ok('claims: X2 found again = settled', c.filter(function (x) { return x.fnsku === 'X2'; })[0].status === 'Settled');
ok('claims: case text states the gap and invents no IDs', A.claimText(c1).indexOf('Units still unaccounted for: 3') > 0 && !/case[- ]id/i.test(A.claimText(c1)));

var st = A.parse(['settlement-id\tsettlement-start-date\tsettlement-end-date\tdeposit-date\ttotal-amount\tcurrency\ttransaction-type\torder-id\tmerchant-order-id\tadjustment-id\tshipment-id\tmarketplace-name\tamount-type\tamount-description\tamount\tfulfillment-id\tposted-date\tposted-date-time\torder-item-code\tmerchant-order-item-id\tmerchant-adjustment-item-id\tsku\tquantity-purchased\tpromotion-id',
  'S1\t2026-11-01\t2026-11-15\t2026-11-17\t2.65\tUSD' + T.repeat(18),
  'S1\t\t\t\t\t\tOrder\t111-1\t\t\t\tAmazon.com\tItemPrice\tPrincipal\t59.98\tAFN\t2026-11-03\t\t\t\t\tSKU1\t2\t',
  'S1\t\t\t\t\t\tOrder\t111-1\t\t\t\tAmazon.com\tItemPrice\tTax\t4.80\tAFN\t2026-11-03\t\t\t\t\tSKU1\t2\t',
  'S1\t\t\t\t\t\tOrder\t111-1\t\t\t\tAmazon.com\tItemWithheldTax\tMarketplaceFacilitatorTax-Principal\t-4.80\tAFN\t2026-11-03\t\t\t\t\tSKU1\t2\t',
  'S1\t\t\t\t\t\tOrder\t111-1\t\t\t\tAmazon.com\tItemFees\tCommission\t-9.00\tAFN\t2026-11-03\t\t\t\t\tSKU1\t\t',
  'S1\t\t\t\t\t\tOrder\t111-1\t\t\t\tAmazon.com\tItemFees\tFBAPerUnitFulfillmentFee\t-12.84\tAFN\t2026-11-03\t\t\t\t\tSKU1\t\t',
  'S1\t\t\t\t\t\tRefund\t111-2\t\t\t\tAmazon.com\tItemPrice\tPrincipal\t-29.99\tAFN\t2026-08-20\t\t\t\t\tSKU1\t\t',
  'S1\t\t\t\t\t\tRefund\t111-2\t\t\t\tAmazon.com\tItemFees\tCommission\t4.50\tAFN\t2026-08-20\t\t\t\t\tSKU1\t\t',
  'S1\t\t\t\t\t\tother-transaction\t\t\t\t\tAmazon.com\tother-transaction\tStorage Fee\t-10.00\t\t2026-11-10\t\t\t\t\t\t\t'].join('\n'));
ok('detect: settlement', A.detect(st) === 'settlement');
var pnl = A.settlementPnl(st.rows, { SKU1: 6 }), r = pnl.rows[0];
ok('settlement: SKU1 sales 59.98, 2 units, fees -21.84, refunds -25.49, storage -10 allocated', r.sales === 59.98 && r.units === 2 && r.fees === -21.84 && r.refunds === -25.49 && r.allocated === -10, r);
ok('settlement: net = Amazon net - COGS (2 x $6)', r.net === r2(r.amazonNet - 12), r);
ok('settlement: reconciles to deposit total (tax excluded)', pnl.reconDiff === 0, { reconDiff: pnl.reconDiff, taxExcluded: pnl.taxExcluded });

var rw = A.refundsWithoutReturn(st.rows, [], reimb.rows, { now: now });
ok('refund without return: order 111-2, 101 days old, worth a claim', rw.length === 1 && rw[0].orderId === '111-2' && rw[0].status === 'Worth a claim now' && rw[0].refunded === 29.99, rw);
var ret = A.parse('return-date\torder-id\tsku\tasin\tfnsku\tproduct-name\tquantity\tfulfillment-center-id\tdetailed-disposition\treason\tstatus\tlicense-plate-number\tcustomer-comments\n2026-09-01\t111-2\tSKU1\tB0X\tX1\tBoard\t1\tPHX7\tSELLABLE\tUNWANTED_ITEM\tUnit returned to inventory\tLPN1\t');
ok('detect: returns', A.detect(ret) === 'returns');
ok('refund without return: excluded once a return exists', A.refundsWithoutReturn(st.rows, ret.rows, [], { now: now }).length === 0);

var fp = A.parse('sku\tyour-price\tlongest-side\tmedian-side\tshortest-side\tunit-of-dimension\titem-package-weight\tunit-of-weight\tproduct-size-tier\texpected-fulfillment-fee-per-unit\nSKU1\t29.99\t10\t8\t4\tinches\t1.1\tpounds\tLarge Standard\t6.31');
var fo = A.feeOvercharge('US', fp.rows, { settlementRows: st.rows, peak: false, annualUnits: { SKU1: 3600 } });
ok('fee overcharge: a November charge is compared with the peak rate, (6.10 + 0.32) x 1.035 = 6.64, so 6.42 is below it', fo[0].charged === 6.42 && fo[0].expected === 6.64 && fo[0].peakApplied && fo[0].status === 'Below estimate', fo[0]);
var stOff = A.parse(st.headers.join('\t') + '\n' + st.rows.map(function (o) { return st.headers.map(function (h) { return h === 'posted-date' && o[h] ? '2026-06-10' : o[h]; }).join('\t'); }).join('\n'));
var fo2 = A.feeOvercharge('US', fp.rows, { settlementRows: stOff.rows, annualUnits: { SKU1: 3600 } });
ok('fee overcharge: a June charge of 6.42 vs the off-peak 6.31 -> check, about $396 a year', fo2[0].expected === 6.31 && fo2[0].status === 'Check' && fo2[0].annualImpact === 396, fo2[0]);
var fm = A.feeOvercharge('US', fp.rows, { peak: false, measured: { SKU1: { l: 9, w: 7, h: 2.5, weight: 0.9 } } });
ok('fee overcharge: smaller measured box raises a remeasure flag', fm[0].flags.length >= 1, fm[0]);

var stx = A.parse('Campaign Name,Ad Group Name,Targeting,Match Type,Customer Search Term,Impressions,Clicks,Spend,7 Day Total Sales,7 Day Total Orders (#)\nAuto,AG1,*,-,bamboo board,1000,40,30,240,8\nAuto,AG1,*,-,wood plate,800,20,18,0,0\nAuto,AG1,*,-,b0abcdefgh,300,10,6,60,2\nAuto,AG1,*,-,end grain board,600,25,15,150,5\nExact,AG2,bamboo board,EXACT,bamboo board,500,30,20,200,6');
ok('detect: search terms', A.detect(stx) === 'searchTerms');
var h = A.harvest(stx.rows, { targetAcos: 30, stopClicks: 15 });
ok('harvest: promotes "end grain board", skips existing exact, negates "wood plate", finds ASIN', h.promote.length === 1 && h.promote[0].term === 'end grain board' && h.negate.length === 1 && h.negate[0].term === 'wood plate' && h.asins.length === 1,
  { promote: h.promote.map(function (x) { return x.term; }), negate: h.negate.map(function (x) { return x.term; }), asins: h.asins.length });
ok('harvest: bid = sales/click x target ACoS = 6 x 30% = 1.80', h.promote[0] && h.promote[0].bid === 1.8, h.promote[0]);
ok('harvest: CSV has header + 3 actions', A.harvestCsv(h).split('\n').length === 4);

var pa = A.parity({ l: 10, w: 8, h: 4, weight: 1.1, category: 'Home and kitchen', priceUs: 29.99, priceCa: 34.99, fx: 1.38, landedUs: 6, inboundUs: 0.6, inboundCa: 0.8, returnRate: 5, tacos: 10, extraDutyCaPct: 0, brokerageCa: 0.3 });
ok('parity: both margins computed and a parity price found', isFinite(pa.us.margin) && isFinite(pa.ca.margin) && pa.parityPrice > 0, pa);
ok('parity: parity price really matches the US margin', A.parity(Object.assign({}, { l: 10, w: 8, h: 4, weight: 1.1, category: 'Home and kitchen', priceUs: 29.99, fx: 1.38, landedUs: 6, inboundUs: 0.6, inboundCa: 0.8, returnRate: 5, tacos: 10, extraDutyCaPct: 0, brokerageCa: 0.3 }, { priceCa: pa.parityPrice })).ca.margin >= pa.us.margin - 0.2);

var cf = A.cashflow({ startCash: 5000, monthlyRevenue: 9000, amazonFeePct: 39, monthlyAds: 900, monthlyOpex: 300, payoutDays: 14, reservePct: 0, supplierTermsDays: 0, daysInventory: 90,
  pos: [{ name: 'PO1', orderDay: 7, units: 1000, unitCost: 5, depositPct: 30, productionDays: 30, transitDays: 35, freight: 460, dutyAndFees: 350 }] });
ok('cash flow: 26 weeks with deposit in week 1 and balance in week 6', cf.weeks.length === 26 && cf.weeks[0].notes.join().indexOf('Deposit') >= 0 && cf.weeks[5].notes.join().indexOf('Balance') >= 0, cf.weeks.slice(0, 7));

console.log('\n' + pass + '/' + tot + ' passed');
process.exitCode = pass === tot ? 0 : 1;
