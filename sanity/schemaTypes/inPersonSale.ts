import { defineType, defineField } from 'sanity';

// Written by /api/in-person-sale when a hand sale in the Google Sheet takes an edition number.
export const inPersonSale = defineType({
  name: 'inPersonSale',
  title: 'In-person sale',
  type: 'document',
  liveEdit: true,
  readOnly: true,
  fields: [
    defineField({ name: 'artworkSlug', title: 'Artwork slug', type: 'string' }),
    defineField({ name: 'artworkTitle', title: 'Artwork', type: 'string' }),
    defineField({ name: 'format', title: 'Format', type: 'string' }),
    defineField({ name: 'editionNumber', title: 'Edition number', type: 'number' }),
    defineField({ name: 'editionSize', title: 'Edition size', type: 'number' }),
    defineField({ name: 'createdAt', title: 'Created at', type: 'datetime' }),
  ],
  preview: {
    select: { title: 'artworkTitle', n: 'editionNumber', size: 'editionSize', format: 'format' },
    prepare: ({ title, n, size, format }) => ({ title: `In person — ${title}`, subtitle: `${format} ${n}/${size}` }),
  },
});
