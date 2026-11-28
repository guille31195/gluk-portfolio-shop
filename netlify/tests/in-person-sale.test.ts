import { describe, expect, it, vi } from 'vitest';
import { handleInPersonSale, authorized, type InPersonDeps } from '../functions/in-person-sale';
import type { PrintableArtwork } from '../lib/artworks';
import { counterId, EDITION_SIZE, type EditionCounter } from '../../src/lib/prints/edition';
import { createFakeStore } from '../../src/lib/prints/edition.fake';

const NOW = new Date('2026-11-28T12:00:00.000Z');
const SECRET = 'shh-secret';
const AUTH = `Bearer ${SECRET}`;
const ARTWORK: PrintableArtwork = {
  slug: 'la-espera',
  title: 'La Espera',
  year: 2024,
  medium: 'Oil on canvas',
  dimensions: '80 x 100 cm',
  printPriceLarge: 450,
  printPriceSmall: null,
};
const LARGE = counterId('la-espera', 'large');
const counter = (sold: number, reservations: EditionCounter['reservations'] = []): EditionCounter => ({
  id: LARGE,
  rev: 'r0',
  sold,
  reservations,
});

function setup(initial: EditionCounter[] = [], artwork: PrintableArtwork | null = ARTWORK) {
  const store = createFakeStore(initial);
  const deps: InPersonDeps = {
    secret: SECRET,
    readArtwork: async () => artwork,
    store,
    readSale: async (id) => (store.created.get(id) as { editionNumber: number } | undefined) ?? null,
    now: () => NOW,
  };
  return { store, deps };
}
const body = (over: Record<string, unknown> = {}) => ({ saleId: 'ip-1234-abcd', slug: 'la-espera', format: 'large', ...over });

describe('authorized', () => {
  it('accepts only the exact bearer secret', () => {
    expect(authorized(AUTH, SECRET)).toBe(true);
    expect(authorized('Bearer nope', SECRET)).toBe(false);
    expect(authorized(null, SECRET)).toBe(false);
    expect(authorized('Bearer ', '')).toBe(false);
  });
});

describe('handleInPersonSale', () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});

  it('rejects a wrong secret before touching anything', async () => {
    const { store, deps } = setup([counter(3)]);
    const res = await handleInPersonSale('Bearer wrong', body(), deps);
    expect(res).toEqual({ status: 401, body: { error: 'unauthorized' } });
    expect(store.created.size).toBe(0);
  });

  it.each([
    { saleId: 'x' },
    { saleId: 5 },
    { slug: 'Bad Slug' },
    { format: 'huge' },
  ])('rejects invalid input %j', async (over) => {
    const { deps } = setup();
    expect((await handleInPersonSale(AUTH, body(over), deps)).status).toBe(400);
  });

  it('takes the next edition number and records the sale', async () => {
    const { store, deps } = setup([counter(3)]);
    const res = await handleInPersonSale(AUTH, body(), deps);
    expect(res).toEqual({
      status: 200,
      body: { artworkTitle: 'La Espera', format: 'large', editionNumber: 4, editionSize: EDITION_SIZE },
    });
    expect((await store.load(LARGE)).sold).toBe(4);
    expect(store.created.get('inperson-ip-1234-abcd')).toMatchObject({ _type: 'inPersonSale', editionNumber: 4 });
  });

  it('answers a repeated claim with the same number and takes no second one', async () => {
    const { store, deps } = setup([counter(3)]);
    await handleInPersonSale(AUTH, body(), deps);
    const again = await handleInPersonSale(AUTH, body(), deps);
    expect(again.body).toMatchObject({ editionNumber: 4 });
    expect((await store.load(LARGE)).sold).toBe(4);
  });

  it('gives simultaneous sales different numbers', async () => {
    const { store, deps } = setup([counter(0)]);
    deps.store = store;
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => handleInPersonSale(AUTH, body({ saleId: `ip-race-000${n}` }), deps)),
    );
    const numbers = results.map((r) => (r.body as { editionNumber: number }).editionNumber).sort();
    expect(numbers).toEqual([1, 2, 3, 4, 5]);
  });

  it('refuses when the edition is sold out', async () => {
    const { deps } = setup([counter(EDITION_SIZE)]);
    expect(await handleInPersonSale(AUTH, body(), deps)).toEqual({ status: 409, body: { error: 'sold-out' } });
  });

  it('does not take the number a collector is paying for right now', async () => {
    const held = [{ reservationId: 'res-1', expiresAt: new Date(NOW.getTime() + 600_000).toISOString() }];
    const { deps } = setup([counter(EDITION_SIZE - 1, held)]);
    expect((await handleInPersonSale(AUTH, body(), deps)).status).toBe(409);
  });

  it('ignores an expired reservation', async () => {
    const stale = [{ reservationId: 'res-1', expiresAt: new Date(NOW.getTime() - 1000).toISOString() }];
    const { deps } = setup([counter(EDITION_SIZE - 1, stale)]);
    expect((await handleInPersonSale(AUTH, body(), deps)).status).toBe(200);
  });

  it('refuses an unknown piece, or a format the site does not offer, without creating a counter', async () => {
    const missing = setup([], null);
    expect((await handleInPersonSale(AUTH, body(), missing.deps)).status).toBe(404);
    const noSmall = setup();
    expect((await handleInPersonSale(AUTH, body({ format: 'small' }), noSmall.deps)).status).toBe(404);
    expect(noSmall.store.created.size).toBe(0);
  });
});
