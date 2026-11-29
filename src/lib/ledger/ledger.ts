import type { Format } from '../prints/print-sizes';

// All money is whole US cents. A cost that is not known yet is null, never 0, so the
// ledger can say "this sale is missing a cost" instead of showing a flattering profit.

export type SaleSource = 'online' | 'in-person';

// What the orders dataset stores, reduced to what the ledger reads.
export type OrderDoc = {
  _id: string;
  status: 'paid' | 'shipped' | 'void';
  artworkSlug: string;
  artworkTitle: string;
  format: Format;
  editionNumber: number;
  editionSize: number;
  priceCents: number;
  shippingCents: number;
  createdAt: string;
  stripeFee?: { cents: number; currency: string } | null;
  customer?: { name?: string; address?: { country?: string } } | null;
};

export type InPersonDoc = {
  _id: string;
  artworkSlug: string;
  artworkTitle: string;
  format: Format;
  editionNumber: number;
  editionSize: number;
  priceCents: number;
  shippingChargedCents: number;
  realShippingCents: number;
  feeCents: number;
  soldAt: string; // ISO date (YYYY-MM-DD) chosen by Guillermo
  buyer?: string | null;
  note?: string | null;
};

// Cost of making and sending one print of a piece and format.
export type PrintCostDoc = {
  artworkSlug: string;
  format: Format;
  printingCents: number | null;
  packagingCents: number | null;
  shippingCents: number | null; // what DHL usually costs him; the default real shipping
};

// Per-sale corrections. A null field means "use the default".
export type SaleCostsDoc = {
  saleId: string;
  productionCents?: number | null;
  realShippingCents?: number | null;
  feeCents?: number | null;
};

export type Sale = {
  id: string;
  source: SaleSource;
  date: string; // YYYY-MM-DD
  artworkSlug: string;
  artworkTitle: string;
  format: Format;
  edition: string; // "12/25"
  buyer: string | null;
  note: string | null;
  priceCents: number;
  shippingChargedCents: number;
  revenueCents: number;
  feeCents: number | null;
  productionCents: number | null;
  realShippingCents: number | null;
  costCents: number; // the known costs added up
  profitCents: number; // revenue minus the known costs
  missing: ('production' | 'shipping' | 'fee')[];
};

export const costKey = (slug: string, format: Format) => `${slug}|${format}`;
export const saleCostsId = (saleId: string) => `costs-${saleId}`;
export const printCostId = (slug: string, format: Format) => `cost-${slug}-${format}`;

const sum = (a: number | null, b: number | null): number | null => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
const pick = (override: number | null | undefined, fallback: number | null) => (override == null ? fallback : override);

type Inputs = {
  orders: OrderDoc[];
  inPerson: InPersonDoc[];
  printCosts: PrintCostDoc[];
  saleCosts: SaleCostsDoc[];
};

export function buildSales({ orders, inPerson, printCosts, saleCosts }: Inputs): Sale[] {
  const defaults = new Map(printCosts.map((c) => [costKey(c.artworkSlug, c.format), c]));
  const overrides = new Map(saleCosts.map((c) => [c.saleId, c]));

  function finish(
    base: Pick<Sale, 'id' | 'source' | 'date' | 'artworkSlug' | 'artworkTitle' | 'format' | 'edition' | 'buyer' | 'note' | 'priceCents' | 'shippingChargedCents'>,
    fee: number | null,
    shipping: number | null,
  ): Sale {
    const cost = defaults.get(costKey(base.artworkSlug, base.format));
    const over = overrides.get(base.id);
    const productionCents = pick(over?.productionCents, sum(cost?.printingCents ?? null, cost?.packagingCents ?? null));
    const feeCents = pick(over?.feeCents, fee);
    const realShippingCents = pick(over?.realShippingCents, shipping);
    const revenueCents = base.priceCents + base.shippingChargedCents;
    const costCents = (productionCents ?? 0) + (feeCents ?? 0) + (realShippingCents ?? 0);
    const missing: Sale['missing'] = [];
    if (productionCents === null) missing.push('production');
    if (realShippingCents === null) missing.push('shipping');
    if (feeCents === null) missing.push('fee');
    return { ...base, revenueCents, feeCents, productionCents, realShippingCents, costCents, profitCents: revenueCents - costCents, missing };
  }

  const online = orders
    .filter((o) => o.status !== 'void')
    .map((o) => {
      const cost = defaults.get(costKey(o.artworkSlug, o.format));
      const fee = o.stripeFee && o.stripeFee.currency.toLowerCase() === 'usd' ? o.stripeFee.cents : null;
      return finish(
        {
          id: o._id,
          source: 'online',
          date: o.createdAt.slice(0, 10),
          artworkSlug: o.artworkSlug,
          artworkTitle: o.artworkTitle,
          format: o.format,
          edition: `${o.editionNumber}/${o.editionSize}`,
          buyer: o.customer?.name?.trim() || null,
          note: null,
          priceCents: o.priceCents,
          shippingChargedCents: o.shippingCents,
        },
        fee,
        cost?.shippingCents ?? null,
      );
    });

  const hand = inPerson.map((s) =>
    finish(
      {
        id: s._id,
        source: 'in-person',
        date: s.soldAt.slice(0, 10),
        artworkSlug: s.artworkSlug,
        artworkTitle: s.artworkTitle,
        format: s.format,
        edition: `${s.editionNumber}/${s.editionSize}`,
        buyer: s.buyer?.trim() || null,
        note: s.note?.trim() || null,
        priceCents: s.priceCents,
        shippingChargedCents: s.shippingChargedCents,
      },
      s.feeCents,
      s.realShippingCents,
    ),
  );

  return [...online, ...hand].sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));
}

export type Totals = { count: number; revenueCents: number; costCents: number; profitCents: number; marginPct: number | null };
export type Overview = {
  totals: Totals;
  incompleteCount: number;
  byMonth: (Totals & { month: string })[];
  byPiece: (Totals & { slug: string; title: string })[];
};

function totalsOf(sales: Sale[]): Totals {
  const revenueCents = sales.reduce((n, s) => n + s.revenueCents, 0);
  const costCents = sales.reduce((n, s) => n + s.costCents, 0);
  const profitCents = revenueCents - costCents;
  return { count: sales.length, revenueCents, costCents, profitCents, marginPct: revenueCents > 0 ? (profitCents / revenueCents) * 100 : null };
}

function group<T extends string>(sales: Sale[], key: (s: Sale) => T): Map<T, Sale[]> {
  const map = new Map<T, Sale[]>();
  for (const s of sales) map.set(key(s), [...(map.get(key(s)) ?? []), s]);
  return map;
}

export function buildOverview(sales: Sale[]): Overview {
  const byMonth = [...group(sales, (s) => s.date.slice(0, 7)).entries()]
    .map(([month, rows]) => ({ month, ...totalsOf(rows) }))
    .sort((a, b) => b.month.localeCompare(a.month));
  const byPiece = [...group(sales, (s) => s.artworkSlug).entries()]
    .map(([slug, rows]) => ({ slug, title: rows[0].artworkTitle, ...totalsOf(rows) }))
    .sort((a, b) => b.profitCents - a.profitCents);
  return { totals: totalsOf(sales), incompleteCount: sales.filter((s) => s.missing.length > 0).length, byMonth, byPiece };
}

// "$1,234.56", or "−$12.00" for a loss.
export function usd(cents: number): string {
  const abs = Math.abs(cents) / 100;
  const text = `$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return cents < 0 ? `−${text}` : text;
}

// Whole dollars typed by Guillermo ("12.5") to cents; null for blank, undefined when invalid.
export function parseUsd(input: unknown): number | null | undefined {
  if (input === null || input === undefined) return null;
  if (typeof input === 'string' && input.trim() === '') return null;
  const n = typeof input === 'number' ? input : Number(String(input).replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return undefined;
  return Math.round(n * 100);
}

// Whole dollars for the big overview figure.
export function usdWhole(cents: number): string {
  const text = `$${Math.round(Math.abs(cents) / 100).toLocaleString('en-US')}`;
  return cents < 0 ? `−${text}` : text;
}

export const monthLabel = (month: string): string =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
