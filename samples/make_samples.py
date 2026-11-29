"""Regenerates the demo Seller Central reports in this folder (fictional SKUs, DEMO-*).
Run: python samples/make_samples.py   (from the fba-toolkit folder or this folder)"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
T = '\t'


def write(name, rows, sep=T):
    with open(os.path.join(HERE, name), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(sep.join(str(c) for c in r) for r in rows) + '\n')


write('sample-inventory-ledger-detailed.txt', [
    ['Date', 'FNSKU', 'ASIN', 'MSKU', 'Title', 'Event Type', 'Reference ID', 'Quantity', 'Fulfillment Center', 'Disposition', 'Reason', 'Country', 'Reconciled Quantity', 'Unreconciled Quantity', 'Date and Time'],
    ['09/30/2026', 'X00DEMO001', 'B0DEMO0001', 'DEMO-BOARD-01', 'Demo bamboo cutting board set', 'Adjustments', 'ADJ-1001', '-6', 'PHX7', 'SELLABLE', 'M', 'US', '0', '-6', '2026-09-30T09:12:00-07:00'],
    ['10/06/2026', 'X00DEMO001', 'B0DEMO0001', 'DEMO-BOARD-01', 'Demo bamboo cutting board set', 'Adjustments', 'ADJ-1002', '1', 'PHX7', 'SELLABLE', 'F', 'US', '1', '0', '2026-10-06T11:40:00-07:00'],
    ['10/14/2026', 'X00DEMO001', 'B0DEMO0001', 'DEMO-BOARD-01', 'Demo bamboo cutting board set', 'Adjustments', 'ADJ-1003', '-2', 'PHX7', 'DEFECTIVE', 'E', 'US', '0', '-2', '2026-10-14T08:05:00-07:00'],
    ['11/04/2026', 'X00DEMO003', 'B0DEMO0003', 'DEMO-TOWEL-03', 'Demo linen tea towels', 'Adjustments', 'ADJ-1004', '-3', 'ONT8', 'SELLABLE', 'M', 'US', '0', '-3', '2026-11-04T10:00:00-07:00'],
    ['11/09/2026', 'X00DEMO003', 'B0DEMO0003', 'DEMO-TOWEL-03', 'Demo linen tea towels', 'Adjustments', 'ADJ-1005', '3', 'ONT8', 'SELLABLE', 'F', 'US', '3', '0', '2026-11-09T14:22:00-07:00'],
    ['11/12/2026', 'X00DEMO001', 'B0DEMO0001', 'DEMO-BOARD-01', 'Demo bamboo cutting board set', 'Customer Shipments', '111-0000001-0000001', '-10', 'PHX7', 'SELLABLE', '', 'US', '', '', '2026-11-12T16:00:00-07:00']])

write('sample-reimbursements.txt', [
    ['approval-date', 'reimbursement-id', 'case-id', 'amazon-order-id', 'reason', 'sku', 'fnsku', 'asin', 'product-name', 'condition', 'currency-unit', 'amount-per-unit', 'amount-total',
     'quantity-reimbursed-cash', 'quantity-reimbursed-inventory', 'quantity-reimbursed-total', 'original-reimbursement-id', 'original-reimbursement-type'],
    ['2026-11-15T10:00:00+00:00', '9000000001', '', '', 'Lost_Warehouse', 'DEMO-BOARD-01', 'X00DEMO001', 'B0DEMO0001', 'Demo bamboo cutting board set', 'New', 'USD', '8.50', '25.50', '3', '0', '3', '', '']])

write('sample-customer-returns.txt', [
    ['return-date', 'order-id', 'sku', 'asin', 'fnsku', 'product-name', 'quantity', 'fulfillment-center-id', 'detailed-disposition', 'reason', 'status', 'license-plate-number', 'customer-comments'],
    ['2026-09-02T12:00:00+00:00', '112-0000002-0000002', 'DEMO-BOARD-01', 'B0DEMO0001', 'X00DEMO001', 'Demo bamboo cutting board set', '1', 'PHX7', 'SELLABLE', 'UNWANTED_ITEM', 'Unit returned to inventory', 'LPNDEMO001', '']])

H = ['settlement-id', 'settlement-start-date', 'settlement-end-date', 'deposit-date', 'total-amount', 'currency', 'transaction-type', 'order-id', 'merchant-order-id', 'adjustment-id',
     'shipment-id', 'marketplace-name', 'amount-type', 'amount-description', 'amount', 'fulfillment-id', 'posted-date', 'posted-date-time', 'order-item-code', 'merchant-order-item-id',
     'merchant-adjustment-item-id', 'sku', 'quantity-purchased', 'promotion-id']
lines = []


def add(t, oid, at, desc, amt, date, sku='', q=''):
    r = dict.fromkeys(H, '')
    r.update({'settlement-id': 'DEMO1', 'transaction-type': t, 'order-id': oid, 'marketplace-name': 'Amazon.com', 'amount-type': at, 'amount-description': desc,
              'amount': '%.2f' % amt, 'fulfillment-id': 'AFN' if sku else '', 'posted-date': date, 'sku': sku, 'quantity-purchased': q})
    lines.append([r[h] for h in H])


# FBA fees per unit = 2026 US peak-season rate x 1.035 surcharge, except DEMO-BOARD-01, which is deliberately
# charged 7.15 instead of 6.64 so the fee-overcharge demo has something to find.
for i, (sku, price, qty, comm, fba) in enumerate([('DEMO-BOARD-01', 29.99, 3, 4.50, 7.15), ('DEMO-SPOON-02', 12.99, 4, 1.95, 4.42), ('DEMO-TOWEL-03', 24.99, 2, 3.75, 5.55)]):
    oid = '111-000000%d-000000%d' % (i + 3, i + 3)
    tax = round(price * qty * 0.08, 2)
    add('Order', oid, 'ItemPrice', 'Principal', price * qty, '2026-11-10', sku, qty)
    add('Order', oid, 'ItemPrice', 'Tax', tax, '2026-11-10', sku, qty)
    add('Order', oid, 'ItemWithheldTax', 'MarketplaceFacilitatorTax-Principal', -tax, '2026-11-10', sku, qty)
    add('Order', oid, 'ItemFees', 'Commission', -comm * qty, '2026-11-10', sku)
    add('Order', oid, 'ItemFees', 'FBAPerUnitFulfillmentFee', -fba * qty, '2026-11-10', sku)
add('Refund', '112-0000002-0000002', 'ItemPrice', 'Principal', -29.99, '2026-08-25', 'DEMO-BOARD-01')
add('Refund', '112-0000002-0000002', 'ItemFees', 'Commission', 4.50, '2026-08-25', 'DEMO-BOARD-01')
add('Refund', '113-0000009-0000009', 'ItemPrice', 'Principal', -12.99, '2026-08-18', 'DEMO-SPOON-02')
add('Refund', '113-0000009-0000009', 'ItemFees', 'Commission', 1.95, '2026-08-18', 'DEMO-SPOON-02')
add('other-transaction', '', 'other-transaction', 'Storage Fee', -14.20, '2026-11-08')
add('other-transaction', '', 'other-transaction', 'Subscription Fee', -39.99, '2026-11-01')
total = round(sum(float(l[H.index('amount')]) for l in lines), 2)
summary = dict.fromkeys(H, '')
summary.update({'settlement-id': 'DEMO1', 'settlement-start-date': '2026-11-01T00:00:00+00:00', 'settlement-end-date': '2026-11-15T00:00:00+00:00',
                'deposit-date': '2026-11-17T00:00:00+00:00', 'total-amount': '%.2f' % total, 'currency': 'USD'})
write('sample-settlement-v2.txt', [H, [summary[h] for h in H]] + lines)

write('sample-search-term-report.csv', [
    ['Campaign Name', 'Ad Group Name', 'Targeting', 'Match Type', 'Customer Search Term', 'Impressions', 'Clicks', 'Spend', '7 Day Total Sales', '7 Day Total Orders (#)'],
    ['DEMO Auto', 'Boards', '*', '-', 'bamboo cutting board', '4200', '85', '61.20', '479.84', '16'],
    ['DEMO Auto', 'Boards', '*', '-', 'end grain cutting board', '1900', '38', '27.40', '179.94', '6'],
    ['DEMO Auto', 'Boards', '*', '-', 'wooden serving tray', '2600', '31', '24.80', '0', '0'],
    ['DEMO Auto', 'Boards', '*', '-', 'b0demo9999', '700', '14', '9.10', '59.98', '2'],
    ['DEMO Auto', 'Boards', '*', '-', 'plastic cutting mat', '1500', '22', '17.60', '0', '0'],
    ['DEMO Exact', 'Boards', 'bamboo cutting board', 'Exact', 'bamboo cutting board', '3000', '60', '48.00', '419.86', '14']], ',')
print('samples written; settlement total', total)
