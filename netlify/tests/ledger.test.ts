import { describe, expect, it } from 'vitest';
import { authorized, handleRequest, type LedgerDeps } from '../functions/ledger';
import type { PrintableArtwork } from '../lib/artworks';
import type { LedgerRows } from '../lib/ledger-data';
import { counterId, EDITION_SIZE, type EditionCounter } from '../../src/lib/prints/edition';
import { createFakeStore } from '../../src/lib/prints/edition.fake';

const PASSWORD = 'correct horse battery';
const AUTH = `Bearer ${PASSWORD}`;
const NOW = new Date('2026-11-29T12:00:00.000Z');
const ART: PrintableArtwork = { slug: 'la-espera', title: 'La Espera', year: 2024, medium: '', dimensions: '80 x 100 cm', printPriceLarge: 450, printPriceSmall: null };
const LARGE = counterId('la-espera', 'large');
const counter = (sold: number): EditionCounter => ({ id: LARGE, rev: 'r0', sold, reservations: [] });

function setup(initial: EditionCounter[] = [counter(0)]) {
  const store = createFakeStore(initial);
  const rows: LedgerRows = { orders: [], inPerson: [], originals: [], printCosts: [], saleCosts: [] };
  const deps: LedgerDeps = {
    password: PASSWORD,
    store,
    now: () => NOW,
    sleep: async () => {},
    catalog: async () => [ART],
    titles: async () => [{ slug: 'la-espera', title: 'La Espera', dimensions: '80 × 100 cm' }, { slug: 'violenta-i', title: 'Violenta I', dimensions: '105 × 60 cm' }],
    data: {
      async load() {
        // The fake store holds hand sales; show them the way Sanity would.
        const inPerson = [...store.created.values()].filter((d) => d._type === 'inPersonSale') as unknown as LedgerRows['inPerson'];
        return { ...rows, inPerson };
      },
      async saveCost(doc) {
        rows.printCosts = [...rows.printCosts.filter((c) => !(c.artworkSlug === doc.artworkSlug && c.format === doc.format)), doc];
      },
      async saveOriginal(doc) {
        if (!rows.originals.some((o) => o._id === doc._id)) rows.originals = [...rows.originals, doc];
      },
      async saveSaleCosts(doc) {
        rows.saleCosts = [...rows.saleCosts.filter((c) => c.saleId !== doc.saleId), doc];
      },
    },
  };
  return { store, rows, deps };
}
const sale = (over: Record<string, unknown> = {}) => ({ action: 'addSale', saleId: 'sale-0001-aaaa', slug: 'la-espera', format: 'large', price: '400', date: '2026-11-28', ...over });

describe('authorized', () => {
  it('accepts only the exact password', () => {
    expect(authorized(AUTH, PASSWORD)).toBe(true);
    expect(authorized('Bearer nope', PASSWORD)).toBe(false);
    expect(authorized(null, PASSWORD)).toBe(false);
    expect(authorized('Bearer ', '')).toBe(false);
  });
});

describe('ledger API', () => {
  it('answers 401 to a wrong password on read and write, and writes nothing', async () => {
    const { deps, store } = setup();
    expect((await handleRequest('GET', 'Bearer x', {}, deps)).status).toBe(401);
    expect((await handleRequest('POST', null, sale(), deps)).status).toBe(401);
    expect(store.created.size).toBe(0);
  });

  it('lists the pieces that offer prints, with empty costs to fill in', async () => {
    const { deps } = setup();
    const res = await handleRequest('GET', AUTH, {}, deps);
    const body = res.body as { pieces: { slug: string; formats: unknown[] }[]; costs: { slug: string; format: string; printingCents: number | null }[] };
    expect(body.pieces).toMatchObject([{ slug: 'la-espera' }]);
    expect(body.pieces[0].formats).toHaveLength(1);
    expect(body.costs).toMatchObject([{ slug: 'la-espera', format: 'large', printingCents: null }]);
  });

  it('saves several rows of costs in one go and returns the fresh ledger', async () => {
    const { deps, rows } = setup();
    const res = await handleRequest('POST', AUTH, { action: 'setCosts', rows: [{ slug: 'la-espera', format: 'large', printing: '20', packaging: '5' }, { slug: 'otra', format: 'small', printing: '9', packaging: '' }] }, deps);
    expect(rows.printCosts).toHaveLength(2);
    const body = res.body as { costs: { printingCents: number; packagingCents: number }[] };
    expect(res.status).toBe(200);
    expect(body.costs[0]).toMatchObject({ printingCents: 2000, packagingCents: 500 });
  });

  it('adds an in-person sale that takes the next edition number and shows in profit', async () => {
    const { deps, store } = setup([counter(3)]);
    await handleRequest('POST', AUTH, { action: 'setCosts', rows: [{ slug: 'la-espera', format: 'large', printing: '20', packaging: '5' }] }, deps);
    const res = await handleRequest('POST', AUTH, sale(), deps);
    const body = res.body as { sales: { edition: string; source: string; profitCents: number; date: string }[] };
    expect(res.status).toBe(200);
    expect((await store.load(LARGE)).sold).toBe(4);
    expect(body.sales[0]).toMatchObject({ edition: '4/25', source: 'in-person', date: '2026-11-28', profitCents: 40000 - 2500 });
    expect(body.sales).toHaveLength(1);
  });

  it('a repeated submit does not take a second number', async () => {
    const { deps, store } = setup([counter(3)]);
    await handleRequest('POST', AUTH, sale(), deps);
    await handleRequest('POST', AUTH, sale(), deps);
    expect((await store.load(LARGE)).sold).toBe(4);
  });

  it('saves nothing when any row of costs is invalid', async () => {
    const { deps, rows } = setup();
    const res = await handleRequest('POST', AUTH, { action: 'setCosts', rows: [{ slug: 'la-espera', format: 'large', printing: '20', packaging: '5' }, { slug: 'la-espera', format: 'small', printing: 'abc', packaging: '' }] }, deps);
    expect(res.status).toBe(400);
    expect(rows.printCosts).toHaveLength(0);
    expect((await handleRequest('POST', AUTH, { action: 'setCosts', rows: [] }, deps)).status).toBe(400);
  });

  it('corrects the costs of one sale', async () => {
    const { deps } = setup();
    await handleRequest('POST', AUTH, sale(), deps);
    const res = await handleRequest('POST', AUTH, { action: 'setSaleCosts', saleId: 'inperson-sale-0001-aaaa', production: '30', realShipping: '', fee: '' }, deps);
    const body = res.body as { sales: { productionCents: number }[] };
    expect(body.sales[0].productionCents).toBe(3000);
  });

  it('refuses a sold out edition', async () => {
    const { deps } = setup([counter(EDITION_SIZE)]);
    expect(await handleRequest('POST', AUTH, sale(), deps)).toEqual({ status: 409, body: { error: 'sold-out' } });
  });

  it('refuses an unknown piece or a format the site does not offer, creating nothing', async () => {
    const { deps, store } = setup();
    expect((await handleRequest('POST', AUTH, sale({ slug: 'nope' }), deps)).status).toBe(404);
    expect((await handleRequest('POST', AUTH, sale({ format: 'small' }), deps)).status).toBe(404);
    expect(store.created.size).toBe(0);
  });

  it.each([{ price: '' }, { price: '0' }, { price: 'abc' }, { saleId: 'x' }, { shippingCharged: '-5' }, { slug: 'Bad Slug' }, { format: 'huge' }])(
    'rejects invalid sale input %j',
    async (over) => {
      const { deps } = setup();
      expect((await handleRequest('POST', AUTH, sale(over), deps)).status).toBe(400);
    },
  );

  describe('originals', () => {
    const original = (over: Record<string, unknown> = {}) => ({ action: 'addOriginal', saleId: 'orig-0001-aaaa', title: 'violenta i', price: '3000', cost: '900', date: '2026-11-27', ...over });

    it('records an original, links a known title, and shows it in the ledger', async () => {
      const { deps, rows } = setup();
      const res = await handleRequest('POST', AUTH, original({ buyer: 'Ana' }), deps);
      expect(res.status).toBe(200);
      expect(rows.originals).toMatchObject([{ _id: 'original-orig-0001-aaaa', artworkSlug: 'violenta-i', artworkTitle: 'Violenta I', priceCents: 300000, costCents: 90000 }]);
      const body = res.body as { sales: { kind: string; profitCents: number; edition: string }[] };
      expect(body.sales[0]).toMatchObject({ kind: 'original', profitCents: 210000, edition: '' });
    });

    it('keeps the painting size and shows it on the sale, with no print format', async () => {
      const { deps, rows } = setup();
      const res = await handleRequest('POST', AUTH, original({ dimensions: '105 × 60 cm' }), deps);
      expect(rows.originals[0]).toMatchObject({ dimensions: '105 × 60 cm' });
      const body = res.body as { sales: { kind: string; dimensions: string | null; format: string | null }[] };
      expect(body.sales[0]).toMatchObject({ kind: 'original', dimensions: '105 × 60 cm', format: null });
    });

    it('treats a blank size as none and rejects an overlong one', async () => {
      const { deps, rows } = setup();
      await handleRequest('POST', AUTH, original({ dimensions: '' }), deps);
      expect(rows.originals[0].dimensions).toBeNull();
      expect((await handleRequest('POST', AUTH, original({ saleId: 'orig-0002-bbbb', dimensions: 'x'.repeat(61) }), deps)).status).toBe(400);
    });

    it('keeps a title that matches no artwork, and takes no edition number', async () => {
      const { deps, rows, store } = setup();
      await handleRequest('POST', AUTH, original({ title: 'Boceto sin titulo', cost: '' }), deps);
      expect(rows.originals[0]).toMatchObject({ artworkSlug: null, artworkTitle: 'Boceto sin titulo', costCents: null });
      expect(store.created.size).toBe(0);
    });

    it('does not record the same sale twice', async () => {
      const { deps, rows } = setup();
      await handleRequest('POST', AUTH, original(), deps);
      await handleRequest('POST', AUTH, original(), deps);
      expect(rows.originals).toHaveLength(1);
    });

    it.each([{ title: '' }, { price: '' }, { price: '0' }, { cost: '-5' }, { saleId: 'x' }, { date: 'soon' }])('rejects invalid input %j', async (over) => {
      const { deps, rows } = setup();
      const res = await handleRequest('POST', AUTH, original(over), deps);
      // A bad date falls back to today, so it is the only one of these that is accepted.
      expect(res.status).toBe('date' in over ? 200 : 400);
      expect(rows.originals).toHaveLength('date' in over ? 1 : 0);
    });
  });

  it('rejects an unknown action and other methods', async () => {
    const { deps } = setup();
    expect((await handleRequest('POST', AUTH, { action: 'drop' }, deps)).status).toBe(400);
    expect((await handleRequest('DELETE', AUTH, {}, deps)).status).toBe(405);
  });
});
