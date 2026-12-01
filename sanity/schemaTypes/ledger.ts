import { defineType, defineField } from 'sanity';

// Written by /api/ledger (the private ledger page). Read-only in Studio.
const base = { type: 'document', liveEdit: true, readOnly: true } as const;
const money = (name: string, title: string) => defineField({ name, title: `${title} (US cents)`, type: 'number' });

export const inPersonSale = defineType({
  ...base,
  name: 'inPersonSale',
  title: 'In-person sale',
  fields: [
    defineField({ name: 'artworkSlug', title: 'Artwork slug', type: 'string' }),
    defineField({ name: 'artworkTitle', title: 'Artwork', type: 'string' }),
    defineField({ name: 'format', title: 'Format', type: 'string' }),
    defineField({ name: 'editionNumber', title: 'Edition number', type: 'number' }),
    defineField({ name: 'editionSize', title: 'Edition size', type: 'number' }),
    money('priceCents', 'Price'),
    money('shippingChargedCents', 'Shipping charged'),
    money('realShippingCents', 'Real shipping paid'),
    money('feeCents', 'Fees'),
    defineField({ name: 'soldAt', title: 'Sold on', type: 'string' }),
    defineField({ name: 'buyer', title: 'Buyer', type: 'string' }),
    defineField({ name: 'note', title: 'Note', type: 'text' }),
    defineField({ name: 'createdAt', title: 'Created at', type: 'datetime' }),
  ],
  preview: {
    select: { title: 'artworkTitle', n: 'editionNumber', size: 'editionSize', format: 'format' },
    prepare: ({ title, n, size, format }) => ({ title: `In person: ${title}`, subtitle: `${format} ${n}/${size}` }),
  },
});

export const originalSale = defineType({
  ...base,
  name: 'originalSale',
  title: 'Original sale',
  fields: [
    defineField({ name: 'artworkSlug', title: 'Artwork slug', type: 'string' }),
    defineField({ name: 'artworkTitle', title: 'Artwork', type: 'string' }),
    money('priceCents', 'Price'),
    money('costCents', 'Costs'),
    defineField({ name: 'dimensions', title: 'Size', type: 'string' }),
    defineField({ name: 'soldAt', title: 'Sold on', type: 'string' }),
    defineField({ name: 'buyer', title: 'Buyer', type: 'string' }),
    defineField({ name: 'note', title: 'Note', type: 'text' }),
    defineField({ name: 'createdAt', title: 'Created at', type: 'datetime' }),
  ],
  preview: {
    select: { title: 'artworkTitle', price: 'priceCents' },
    prepare: ({ title, price }) => ({ title: `Original: ${title}`, subtitle: `$${((price ?? 0) / 100).toFixed(2)}` }),
  },
});

export const printCost = defineType({
  ...base,
  name: 'printCost',
  title: 'Print cost',
  fields: [
    defineField({ name: 'artworkSlug', title: 'Artwork slug', type: 'string' }),
    defineField({ name: 'format', title: 'Format', type: 'string' }),
    money('printingCents', 'Printing and paper'),
    money('packagingCents', 'Packaging and tube'),
  ],
  preview: { select: { slug: 'artworkSlug', format: 'format' }, prepare: ({ slug, format }) => ({ title: `${slug} ${format}` }) },
});

export const saleCosts = defineType({
  ...base,
  name: 'saleCosts',
  title: 'Sale cost correction',
  fields: [
    defineField({ name: 'saleId', title: 'Sale', type: 'string' }),
    money('productionCents', 'Production'),
    money('realShippingCents', 'Real shipping paid'),
    money('feeCents', 'Fees'),
  ],
  preview: { select: { id: 'saleId' }, prepare: ({ id }) => ({ title: String(id) }) },
});
