import type { SanityClient } from '@sanity/client';
import { mediumLabel, type Medium } from '../../src/lib/artwork-map';

// What checkout and stock need to know about a piece, read live from Sanity.
// `medium` is the label the wall label shows: materials, else the medium name.
export type PrintableArtwork = {
  slug: string;
  title: string;
  year: number | null;
  medium: string;
  dimensions: string | null;
  printPriceLarge: number | null;
  printPriceSmall: number | null;
};

export type ArtworkReader = (slug: string) => Promise<PrintableArtwork | null>;

export const SLUG_PATTERN = /^[a-z0-9-]+$/;

const FIELDS = `{
  "slug": slug.current,
  title,
  year,
  medium,
  materials,
  dimensions,
  printPriceLarge,
  printPriceSmall
}`;
const QUERY = `*[_type == "artwork" && slug.current == $slug][0]${FIELDS}`;
const CATALOG_QUERY = `*[_type == "artwork" && (defined(printPriceLarge) || defined(printPriceSmall))] | order(title asc)${FIELDS}`;

type Raw = Omit<PrintableArtwork, 'medium'> & { medium: Medium | null; materials: string | null };

function toPrintable(raw: Raw): PrintableArtwork {
  return {
    slug: raw.slug,
    title: raw.title,
    year: raw.year ?? null,
    medium: raw.materials || (raw.medium ? mediumLabel(raw.medium) : ''),
    dimensions: raw.dimensions ?? null,
    printPriceLarge: raw.printPriceLarge ?? null,
    printPriceSmall: raw.printPriceSmall ?? null,
  };
}

export function sanityArtworkReader(client: SanityClient): ArtworkReader {
  return async (slug) => {
    const raw = await client.fetch<Raw | null>(QUERY, { slug });
    return raw ? toPrintable(raw) : null;
  };
}

// Every artwork, to suggest titles when recording the sale of an original.
export type ArtworkTitle = { slug: string; title: string; dimensions: string | null };

export function sanityArtworkTitles(client: SanityClient): () => Promise<ArtworkTitle[]> {
  return () =>
    client.fetch<ArtworkTitle[]>(
      `*[_type == "artwork" && defined(slug.current)] | order(title asc){ "slug": slug.current, title, "dimensions": coalesce(dimensions, null) }`,
    );
}

// Every piece that has at least one print price, for the ledger's cost and sale forms.
export function sanityPrintCatalog(client: SanityClient): () => Promise<PrintableArtwork[]> {
  return async () => (await client.fetch<Raw[]>(CATALOG_QUERY)).map(toPrintable);
}
