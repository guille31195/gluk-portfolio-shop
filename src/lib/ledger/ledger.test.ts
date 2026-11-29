import { describe, expect, it } from 'vitest';
import { buildOverview, buildSales, parseUsd, usd, type InPersonDoc, type OrderDoc, type OriginalDoc } from './ledger';

const order = (over: Partial<OrderDoc> = {}): OrderDoc => ({
  _id: 'order-cs_1',
  status: 'paid',
  artworkSlug: 'la-espera',
  artworkTitle: 'La Espera',
  format: 'large',
  editionNumber: 3,
  editionSize: 25,
  priceCents: 45000,
  shippingCents: 11500,
  createdAt: '2026-11-20T10:00:00.000Z',
  stripeFee: { cents: 1800, currency: 'usd' },
  customer: { name: 'Ana', address: { country: 'ES' } },
  ...over,
});
const hand = (over: Partial<InPersonDoc> = {}): InPersonDoc => ({
  _id: 'inperson-1',
  artworkSlug: 'la-espera',
  artworkTitle: 'La Espera',
  format: 'large',
  editionNumber: 4,
  editionSize: 25,
  priceCents: 40000,
  shippingChargedCents: 0,
  realShippingCents: 0,
  feeCents: 0,
  soldAt: '2026-11-25',
  ...over,
});
const original = (over: Partial<OriginalDoc> = {}): OriginalDoc => ({
  _id: 'original-1',
  artworkSlug: 'la-espera',
  artworkTitle: 'La Espera',
  priceCents: 300000,
  costCents: 90000,
  dimensions: '120 × 150 cm',
  soldAt: '2026-11-27',
  ...over,
});
const printCosts = [{ artworkSlug: 'la-espera', format: 'large' as const, printingCents: 2000, packagingCents: 500 }];

describe('buildSales', () => {
  it('works out profit for an online sale from the default costs', () => {
    const [s] = buildSales({ orders: [order()], inPerson: [], originals: [], printCosts, saleCosts: [] });
    expect(s).toMatchObject({ revenueCents: 56500, productionCents: 2500, realShippingCents: 11500, feeCents: 1800, costCents: 15800, profitCents: 40700, missing: [] });
  });

  it('flags missing costs and does not count them as zero silently', () => {
    const [s] = buildSales({ orders: [order({ stripeFee: null })], inPerson: [], originals: [], printCosts: [], saleCosts: [] });
    expect(s.missing).toEqual(['production', 'fee']);
    // Shipping paid defaults to shipping charged, so only the print price is profit.
    expect(s.profitCents).toBe(45000);
  });

  it('ignores a Stripe fee that is not in USD', () => {
    const [s] = buildSales({ orders: [order({ stripeFee: { cents: 1800, currency: 'mxn' } })], inPerson: [], originals: [], printCosts, saleCosts: [] });
    expect(s.feeCents).toBeNull();
    expect(s.missing).toEqual(['fee']);
  });

  it('lets a per-sale correction override the default', () => {
    const [s] = buildSales({ orders: [order()], inPerson: [], originals: [], printCosts, saleCosts: [{ saleId: 'order-cs_1', realShippingCents: 7000 }] });
    expect(s.realShippingCents).toBe(7000);
    expect(s.profitCents).toBe(56500 - 2500 - 1800 - 7000);
  });

  it('leaves voided orders out and handles in-person sales', () => {
    const sales = buildSales({ orders: [order({ status: 'void' })], inPerson: [hand()], originals: [], printCosts, saleCosts: [] });
    expect(sales).toHaveLength(1);
    expect(sales[0]).toMatchObject({ source: 'in-person', edition: '4/25', profitCents: 37500, missing: [] });
  });

  it('sorts newest first', () => {
    const sales = buildSales({ orders: [order()], inPerson: [hand()], originals: [], printCosts, saleCosts: [] });
    expect(sales.map((s) => s.date)).toEqual(['2026-11-25', '2026-11-20']);
  });
});

describe('buildOverview', () => {
  it('totals, groups by month and piece, and counts incomplete sales', () => {
    const sales = buildSales({
      orders: [order(), order({ _id: 'order-cs_2', artworkSlug: 'otra', artworkTitle: 'Otra', createdAt: '2026-10-02T00:00:00Z' })],
      inPerson: [hand()],
      originals: [],
      printCosts,
      saleCosts: [],
    });
    const o = buildOverview(sales);
    expect(o.totals.count).toBe(3);
    expect(o.totals.revenueCents).toBe(56500 + 56500 + 40000);
    expect(o.incompleteCount).toBe(1);
    expect(o.byMonth.map((m) => m.month)).toEqual(['2026-11', '2026-10']);
    expect(o.byPiece[0].slug).toBe('la-espera');
    expect(o.totals.marginPct).toBeCloseTo((o.totals.profitCents / o.totals.revenueCents) * 100);
  });

  it('has no margin with no sales', () => {
    expect(buildOverview([]).totals).toEqual({ count: 0, revenueCents: 0, costCents: 0, profitCents: 0, marginPct: null });
  });
});

describe('money helpers', () => {
  it('formats dollars and losses', () => {
    expect(usd(123456)).toBe('$1,234.56');
    expect(usd(-1200)).toBe('−$12.00');
  });
  it('parses typed amounts', () => {
    expect(parseUsd('12.5')).toBe(1250);
    expect(parseUsd('$1,000')).toBe(100000);
    expect(parseUsd('')).toBeNull();
    expect(parseUsd('abc')).toBeUndefined();
    expect(parseUsd('-3')).toBeUndefined();
  });
});

describe('originals', () => {
  const inputs = { orders: [order()], inPerson: [], printCosts, saleCosts: [] };

  it('counts an original as revenue with its optional costs, and no edition', () => {
    const sales = buildSales({ ...inputs, originals: [original()] });
    const o = sales.find((x) => x.kind === 'original')!;
    expect(o).toMatchObject({ edition: '', format: null, dimensions: '120 × 150 cm', revenueCents: 300000, costCents: 90000, profitCents: 210000, missing: [] });
  });

  it('treats a blank cost as zero and never flags an original as missing a cost', () => {
    const [o] = buildSales({ orders: [], inPerson: [], printCosts: [], saleCosts: [], originals: [original({ costCents: null })] });
    expect(o).toMatchObject({ costCents: 0, profitCents: 300000, missing: [] });
  });

  it('lets a correction replace the cost of an original', () => {
    const [o] = buildSales({ orders: [], inPerson: [], printCosts: [], originals: [original()], saleCosts: [{ saleId: 'original-1', productionCents: 50000 }] });
    expect(o.costCents).toBe(50000);
  });

  it('keeps prints and originals apart so each can be totalled alone', () => {
    const sales = buildSales({ ...inputs, originals: [original()] });
    const prints = buildOverview(sales.filter((s) => s.kind === 'print')).totals;
    const originals = buildOverview(sales.filter((s) => s.kind === 'original')).totals;
    const all = buildOverview(sales).totals;
    expect(all.revenueCents).toBe(prints.revenueCents + originals.revenueCents);
    expect(all.profitCents).toBe(prints.profitCents + originals.profitCents);
    expect(originals.count).toBe(1);
  });

  it('groups an original with no known artwork by its title', () => {
    const sales = buildSales({ orders: [], inPerson: [], printCosts: [], saleCosts: [], originals: [original({ artworkSlug: null, artworkTitle: 'Untitled 3' })] });
    expect(buildOverview(sales).byPiece[0]).toMatchObject({ slug: 'Untitled 3', title: 'Untitled 3' });
  });
});
