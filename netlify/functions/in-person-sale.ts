import { timingSafeEqual } from 'node:crypto';
import type { SanityClient } from '@sanity/client';
import { ordersClient, readClient } from '../lib/clients';
import { sanityArtworkReader, SLUG_PATTERN, type ArtworkReader } from '../lib/artworks';
import { json, serverError, type Reply } from '../lib/http';
import { createSanityEditionStore } from '../lib/sanity-store';
import { claimEdition, counterId, EDITION_SIZE, type EditionStore } from '../../src/lib/prints/edition';
import { printOffers } from '../../src/lib/prints/offer';
import type { Format } from '../../src/lib/prints/print-sizes';

// Called by the script inside Guillermo's Google Sheet when he adds a sale made in person.
// It takes the next edition number from the same counter the website uses, so the
// "remaining" count on the site drops and a print can never be sold twice.

export type ClaimBody = { saleId?: unknown; slug?: unknown; format?: unknown };
export type ClaimOk = { artworkTitle: string; format: Format; editionNumber: number; editionSize: number };
export type ClaimError = 'unauthorized' | 'invalid' | 'unknown-print' | 'sold-out' | 'server';
export type ClaimReply = Reply<ClaimOk | { error: ClaimError }>;

export type InPersonDeps = {
  secret: string;
  readArtwork: ArtworkReader;
  store: EditionStore;
  // The sale document a first claim wrote, so a repeated claim answers with the same number.
  readSale: (id: string) => Promise<{ editionNumber: number } | null>;
  now: () => Date;
};

const SALE_ID = /^[A-Za-z0-9-]{8,64}$/;
const saleDocId = (saleId: string) => `inperson-${saleId}`;
const fail = (status: number, error: ClaimError): ClaimReply => ({ status, body: { error } });

export function authorized(header: string | null, secret: string): boolean {
  if (!secret || !header?.startsWith('Bearer ')) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function handleInPersonSale(auth: string | null, body: ClaimBody, deps: InPersonDeps): Promise<ClaimReply> {
  if (!authorized(auth, deps.secret)) return fail(401, 'unauthorized');
  const { saleId, slug, format } = body;
  if (typeof saleId !== 'string' || !SALE_ID.test(saleId)) return fail(400, 'invalid');
  if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug)) return fail(400, 'invalid');
  if (format !== 'large' && format !== 'small') return fail(400, 'invalid');

  const artwork = await deps.readArtwork(slug);
  // Only a print the site actually offers has a counter; a typo must not create one.
  if (!artwork || !printOffers(artwork).some((o) => o.format === format)) return fail(404, 'unknown-print');

  const id = saleDocId(saleId);
  const result = await claimEdition(deps.store, counterId(slug, format), deps.now(), (editionNumber) => ({
    _id: id,
    _type: 'inPersonSale',
    artworkSlug: slug,
    artworkTitle: artwork.title,
    format,
    editionNumber,
    editionSize: EDITION_SIZE,
    createdAt: deps.now().toISOString(),
  }));
  if (result.status === 'sold-out') return fail(409, 'sold-out');

  let editionNumber: number;
  if (result.status === 'claimed') {
    editionNumber = result.editionNumber;
    console.log(`in-person-sale: claimed edition ${editionNumber} for ${id}`);
  } else {
    const existing = await deps.readSale(id);
    if (!existing) throw new Error(`in-person sale ${id} exists but cannot be read`);
    editionNumber = existing.editionNumber;
  }
  return { status: 200, body: { artworkTitle: artwork.title, format, editionNumber, editionSize: EDITION_SIZE } };
}

const sanityReadSale = (client: SanityClient) => async (id: string) =>
  client.getDocument<{ editionNumber: number }>(id).then((d) => d ?? null);

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ status: 405, body: { error: 'method' } });
  try {
    const secret = process.env.IN_PERSON_SALE_SECRET;
    if (!secret) throw new Error('in-person sales are not configured');
    const body = (await req.json().catch(() => ({}))) as ClaimBody;
    const orders = ordersClient();
    return json(
      await handleInPersonSale(req.headers.get('authorization'), body, {
        secret,
        readArtwork: sanityArtworkReader(readClient()),
        store: createSanityEditionStore(orders),
        readSale: sanityReadSale(orders),
        now: () => new Date(),
      }),
    );
  } catch (err) {
    return serverError('in-person-sale', err);
  }
};

export const config = { path: '/api/in-person-sale' };
