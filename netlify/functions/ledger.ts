import { timingSafeEqual } from 'node:crypto';
import { ordersClient, readClient } from '../lib/clients';
import { sanityArtworkTitles, sanityPrintCatalog, SLUG_PATTERN, type ArtworkTitle, type PrintableArtwork } from '../lib/artworks';
import { json, serverError, type Reply } from '../lib/http';
import { createLedgerData, type LedgerData } from '../lib/ledger-data';
import { createSanityEditionStore } from '../lib/sanity-store';
import { claimEdition, counterId, EDITION_SIZE, type EditionStore } from '../../src/lib/prints/edition';
import { printOffers } from '../../src/lib/prints/offer';
import type { Format } from '../../src/lib/prints/print-sizes';
import {
  buildSales,
  parseUsd,
  type PrintCostDoc,
  type Sale,
  type SaleCostsDoc,
} from '../../src/lib/ledger/ledger';

// Guillermo's private ledger: every sale, what it cost him, and the profit.
// One password (LEDGER_PASSWORD) guards both reading and writing.

export type CostRow = {
  slug: string;
  title: string;
  format: Format;
  sizeLabel: string;
  printingCents: number | null;
  packagingCents: number | null;
};
export type PieceOption = { slug: string; title: string; formats: { format: Format; sizeLabel: string; priceCents: number }[] };
// `titles` are every artwork, to suggest when recording the sale of an original.
export type LedgerView = { sales: Sale[]; costs: CostRow[]; pieces: PieceOption[]; titles: ArtworkTitle[] };

export type LedgerError = 'unauthorized' | 'invalid' | 'unknown-print' | 'sold-out' | 'method';
export type LedgerReply = Reply<LedgerView | { ok: true } | { error: LedgerError }>;

export type LedgerDeps = {
  password: string;
  data: LedgerData;
  catalog: () => Promise<PrintableArtwork[]>;
  titles: () => Promise<ArtworkTitle[]>;
  store: EditionStore;
  now: () => Date;
  sleep?: (ms: number) => Promise<void>;
};

const FORMATS: readonly Format[] = ['large', 'small'];
const isFormat = (v: unknown): v is Format => FORMATS.includes(v as Format);
const ID = /^[A-Za-z0-9-]{8,64}$/;
const fail = (status: number, error: LedgerError): LedgerReply => ({ status, body: { error } });
const OK: LedgerReply = { status: 200, body: { ok: true } };

export function authorized(header: string | null, password: string): boolean {
  if (!password || !header?.startsWith('Bearer ')) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(password);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// A wrong password costs the guesser half a second.
async function denied(deps: LedgerDeps): Promise<LedgerReply> {
  await (deps.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))))(500);
  return fail(401, 'unauthorized');
}

async function view(deps: LedgerDeps): Promise<LedgerView> {
  const [data, artworks, titles] = await Promise.all([deps.data.load(), deps.catalog(), deps.titles()]);
  const sales = buildSales(data);
  const pieces: PieceOption[] = artworks
    .map((a) => ({ slug: a.slug, title: a.title, formats: printOffers(a).map((o) => ({ format: o.format, sizeLabel: o.sizeLabel, priceCents: o.priceCents })) }))
    .filter((p) => p.formats.length > 0);
  const saved = new Map(data.printCosts.map((c) => [`${c.artworkSlug}|${c.format}`, c]));
  const costs = pieces.flatMap((p) =>
    p.formats.map((f): CostRow => {
      const c = saved.get(`${p.slug}|${f.format}`);
      return {
        slug: p.slug,
        title: p.title,
        format: f.format,
        sizeLabel: f.sizeLabel,
        printingCents: c?.printingCents ?? null,
        packagingCents: c?.packagingCents ?? null,
      };
    }),
  );
  return { sales, costs, pieces, titles };
}

export async function handleGet(auth: string | null, deps: LedgerDeps): Promise<LedgerReply> {
  if (!authorized(auth, deps.password)) return denied(deps);
  return { status: 200, body: await view(deps) };
}

type Body = Record<string, unknown>;

const text = (v: unknown, max: number): string | null | undefined => {
  if (v === undefined || v === null || v === '') return null;
  return typeof v === 'string' && v.length <= max ? v.trim() || null : undefined;
};

export async function handlePost(auth: string | null, body: Body, deps: LedgerDeps): Promise<LedgerReply> {
  if (!authorized(auth, deps.password)) return denied(deps);
  const { action } = body;

  if (action === 'setCosts') {
    const rows = body.rows;
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 100) return fail(400, 'invalid');
    // Every row is checked before anything is saved, so one typo never saves half the table.
    const docs: PrintCostDoc[] = [];
    for (const row of rows as Body[]) {
      const { slug, format } = row ?? {};
      const printing = parseUsd(row?.printing);
      const packaging = parseUsd(row?.packaging);
      if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug) || !isFormat(format)) return fail(400, 'invalid');
      if (printing === undefined || packaging === undefined) return fail(400, 'invalid');
      docs.push({ artworkSlug: slug, format, printingCents: printing, packagingCents: packaging });
    }
    await Promise.all(docs.map((doc) => deps.data.saveCost(doc)));
    return OK;
  }

  if (action === 'setSaleCosts') {
    const { saleId } = body;
    const production = parseUsd(body.production);
    const realShipping = parseUsd(body.realShipping);
    const fee = parseUsd(body.fee);
    if (typeof saleId !== 'string' || saleId.length > 120 || [production, realShipping, fee].includes(undefined)) return fail(400, 'invalid');
    const doc: SaleCostsDoc = { saleId, productionCents: production!, realShippingCents: realShipping!, feeCents: fee! };
    await deps.data.saveSaleCosts(doc);
    return OK;
  }

  if (action === 'addSale') return addSale(body, deps);
  if (action === 'addOriginal') return addOriginal(body, deps);
  return fail(400, 'invalid');
}

async function addOriginal(body: Body, deps: LedgerDeps): Promise<LedgerReply> {
  const { saleId } = body;
  const price = parseUsd(body.price);
  const cost = parseUsd(body.cost);
  const buyer = text(body.buyer, 120);
  const note = text(body.note, 500);
  const dimensions = text(body.dimensions, 60);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const date =
    typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : deps.now().toISOString().slice(0, 10);
  if (typeof saleId !== 'string' || !ID.test(saleId)) return fail(400, 'invalid');
  if (title.length === 0 || title.length > 160) return fail(400, 'invalid');
  if (price == null || price <= 0 || cost === undefined || buyer === undefined || note === undefined || dimensions === undefined) return fail(400, 'invalid');
  if (Number.isNaN(Date.parse(date))) return fail(400, 'invalid');

  // A title that matches a known artwork is linked to it, so the piece shows up once in the totals.
  const known = (await deps.titles()).find((t) => t.title.toLowerCase() === title.toLowerCase());
  await deps.data.saveOriginal({
    _id: `original-${saleId}`,
    artworkSlug: known?.slug ?? null,
    artworkTitle: known?.title ?? title,
    priceCents: price,
    costCents: cost,
    dimensions,
    soldAt: date,
    buyer,
    note,
  });
  return OK;
}

async function addSale(body: Body, deps: LedgerDeps): Promise<LedgerReply> {
  const { saleId, slug, format } = body;
  const price = parseUsd(body.price);
  const shippingCharged = parseUsd(body.shippingCharged);
  const realShipping = parseUsd(body.realShipping);
  const fee = parseUsd(body.fee);
  const buyer = text(body.buyer, 120);
  const note = text(body.note, 500);
  const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : deps.now().toISOString().slice(0, 10);

  if (typeof saleId !== 'string' || !ID.test(saleId)) return fail(400, 'invalid');
  if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug) || !isFormat(format)) return fail(400, 'invalid');
  if (price == null || price <= 0 || [shippingCharged, realShipping, fee].includes(undefined)) return fail(400, 'invalid');
  if (buyer === undefined || note === undefined || Number.isNaN(Date.parse(date))) return fail(400, 'invalid');

  // Only a print the site offers has a counter; a wrong choice must not create one.
  const piece = (await deps.catalog()).find((a) => a.slug === slug);
  if (!piece || !printOffers(piece).some((o) => o.format === format)) return fail(404, 'unknown-print');

  const result = await claimEdition(deps.store, counterId(slug, format), deps.now(), (editionNumber) => ({
    _id: `inperson-${saleId}`,
    _type: 'inPersonSale',
    artworkSlug: slug,
    artworkTitle: piece.title,
    format,
    editionNumber,
    editionSize: EDITION_SIZE,
    priceCents: price,
    shippingChargedCents: shippingCharged ?? 0,
    realShippingCents: realShipping ?? 0,
    feeCents: fee ?? 0,
    soldAt: date,
    buyer,
    note,
    createdAt: deps.now().toISOString(),
  }));
  if (result.status === 'sold-out') return fail(409, 'sold-out');
  return OK; // 'already-claimed' is a repeated submit: the sale is already recorded
}

export async function handleRequest(method: string, auth: string | null, body: Body, deps: LedgerDeps): Promise<LedgerReply> {
  if (method === 'GET') return handleGet(auth, deps);
  if (method === 'POST') {
    const reply = await handlePost(auth, body, deps);
    // After a change the page wants the fresh ledger, not just an "ok".
    return reply.status === 200 ? handleGet(auth, deps) : reply;
  }
  return fail(405, 'method');
}

const noindex = (res: Response): Response => {
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
};

export default async (req: Request): Promise<Response> => {
  try {
    const password = process.env.LEDGER_PASSWORD;
    if (!password) throw new Error('the ledger is not configured');
    const body = req.method === 'POST' ? ((await req.json().catch(() => ({}))) as Body) : {};
    const orders = ordersClient();
    return noindex(
      json(
        await handleRequest(req.method, req.headers.get('authorization'), body, {
          password,
          data: createLedgerData(orders),
          catalog: sanityPrintCatalog(readClient()),
          titles: sanityArtworkTitles(readClient()),
          store: createSanityEditionStore(orders),
          now: () => new Date(),
        }),
      ),
    );
  } catch (err) {
    return noindex(serverError('ledger', err));
  }
};

export const config = { path: '/api/ledger' };
