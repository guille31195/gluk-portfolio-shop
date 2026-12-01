// Dev-only fixtures for visual checks; only imported behind import.meta.env.DEV.
import type { LedgerView } from '../../netlify/functions/ledger';

export const DEMO_LEDGER = {
  "sales": [
    {
      "id": "s0",
      "source": "online",
      "date": "2026-11-26",
      "artworkSlug": "motopirueta-4",
      "artworkTitle": "Motopirueta 4",
      "format": "large",
      "edition": "3/25",
      "buyer": "Ana M.",
      "note": null,
      "priceCents": 45000,
      "shippingChargedCents": 11500,
      "revenueCents": 56500,
      "feeCents": 1800,
      "productionCents": 2500,
      "realShippingCents": 11500,
      "costCents": 15800,
      "profitCents": 40700,
      "missing": [],
      "kind": "print",
      "dimensions": null
    },
    {
      "id": "s1",
      "source": "in-person",
      "date": "2026-11-21",
      "artworkSlug": "la-espera",
      "artworkTitle": "La Espera",
      "format": "small",
      "edition": "4/25",
      "buyer": null,
      "note": null,
      "priceCents": 22000,
      "shippingChargedCents": 0,
      "revenueCents": 22000,
      "feeCents": 0,
      "productionCents": 1800,
      "realShippingCents": 0,
      "costCents": 1800,
      "profitCents": 20200,
      "missing": [],
      "kind": "print",
      "dimensions": null
    },
    {
      "id": "s2",
      "source": "online",
      "date": "2026-11-14",
      "artworkSlug": "motopirueta-4",
      "artworkTitle": "Motopirueta 4",
      "format": "small",
      "edition": "5/25",
      "buyer": "Luca R.",
      "note": null,
      "priceCents": 22000,
      "shippingChargedCents": 11500,
      "revenueCents": 33500,
      "feeCents": 1000,
      "productionCents": 1800,
      "realShippingCents": 11500,
      "costCents": 14300,
      "profitCents": 19200,
      "missing": [],
      "kind": "print",
      "dimensions": null
    },
    {
      "id": "o1",
      "kind": "original",
      "source": "in-person",
      "date": "2026-11-12",
      "artworkSlug": "anestesia-para-invierno",
      "artworkTitle": "Anestesia para invierno",
      "format": null,
      "edition": "",
      "buyer": "Private collector",
      "note": null,
      "priceCents": 540000,
      "shippingChargedCents": 0,
      "revenueCents": 540000,
      "feeCents": 0,
      "productionCents": 108000,
      "realShippingCents": 0,
      "costCents": 108000,
      "profitCents": 432000,
      "missing": [],
      "dimensions": "120 × 150 cm"
    },
    {
      "id": "s3",
      "source": "online",
      "date": "2026-10-30",
      "artworkSlug": "calle-ciega",
      "artworkTitle": "Calle Ciega",
      "format": "large",
      "edition": "6/25",
      "buyer": "Mei T.",
      "note": null,
      "priceCents": 60000,
      "shippingChargedCents": 15500,
      "revenueCents": 75500,
      "feeCents": 2300,
      "productionCents": null,
      "realShippingCents": 15500,
      "costCents": 17800,
      "profitCents": 57700,
      "missing": [
        "production"
      ],
      "kind": "print",
      "dimensions": null
    },
    {
      "id": "o2",
      "kind": "original",
      "source": "in-person",
      "date": "2026-10-20",
      "artworkSlug": "valet-parking-en-las-mercedes",
      "artworkTitle": "Valet parking en Las Mercedes",
      "format": null,
      "edition": "",
      "buyer": null,
      "note": null,
      "priceCents": 180000,
      "shippingChargedCents": 0,
      "revenueCents": 180000,
      "feeCents": 0,
      "productionCents": 0,
      "realShippingCents": 0,
      "costCents": 0,
      "profitCents": 180000,
      "missing": [],
      "dimensions": "70 × 70 cm"
    },
    {
      "id": "s4",
      "source": "in-person",
      "date": "2026-10-12",
      "artworkSlug": "la-espera",
      "artworkTitle": "La Espera",
      "format": "large",
      "edition": "7/25",
      "buyer": "Studio visit",
      "note": null,
      "priceCents": 45000,
      "shippingChargedCents": 0,
      "revenueCents": 45000,
      "feeCents": 0,
      "productionCents": 2500,
      "realShippingCents": 0,
      "costCents": 2500,
      "profitCents": 42500,
      "missing": [],
      "kind": "print",
      "dimensions": null
    },
    {
      "id": "s5",
      "source": "online",
      "date": "2026-10-03",
      "artworkSlug": "motopirueta-4",
      "artworkTitle": "Motopirueta 4",
      "format": "large",
      "edition": "8/25",
      "buyer": "Sam K.",
      "note": null,
      "priceCents": 45000,
      "shippingChargedCents": 6000,
      "revenueCents": 51000,
      "feeCents": 1700,
      "productionCents": 2500,
      "realShippingCents": 6000,
      "costCents": 10200,
      "profitCents": 40800,
      "missing": [],
      "kind": "print",
      "dimensions": null
    }
  ],
  "costs": [
    {
      "slug": "motopirueta-4",
      "title": "Motopirueta 4",
      "format": "large",
      "sizeLabel": "80 × 100 cm",
      "printingCents": 2000,
      "packagingCents": 500
    },
    {
      "slug": "motopirueta-4",
      "title": "Motopirueta 4",
      "format": "small",
      "sizeLabel": "40 × 50 cm",
      "printingCents": 2000,
      "packagingCents": 500
    },
    {
      "slug": "la-espera",
      "title": "La Espera",
      "format": "large",
      "sizeLabel": "80 × 100 cm",
      "printingCents": 2000,
      "packagingCents": 500
    },
    {
      "slug": "la-espera",
      "title": "La Espera",
      "format": "small",
      "sizeLabel": "40 × 50 cm",
      "printingCents": 2000,
      "packagingCents": 500
    },
    {
      "slug": "calle-ciega",
      "title": "Calle Ciega",
      "format": "large",
      "sizeLabel": "80 × 100 cm",
      "printingCents": null,
      "packagingCents": null
    },
    {
      "slug": "calle-ciega",
      "title": "Calle Ciega",
      "format": "small",
      "sizeLabel": "40 × 50 cm",
      "printingCents": null,
      "packagingCents": null
    }
  ],
  "pieces": [
    {
      "slug": "motopirueta-4",
      "title": "Motopirueta 4",
      "formats": [
        {
          "format": "large",
          "sizeLabel": "80 × 100 cm",
          "priceCents": 45000
        },
        {
          "format": "small",
          "sizeLabel": "40 × 50 cm",
          "priceCents": 22000
        }
      ]
    },
    {
      "slug": "la-espera",
      "title": "La Espera",
      "formats": [
        {
          "format": "large",
          "sizeLabel": "80 × 100 cm",
          "priceCents": 45000
        },
        {
          "format": "small",
          "sizeLabel": "40 × 50 cm",
          "priceCents": 22000
        }
      ]
    },
    {
      "slug": "calle-ciega",
      "title": "Calle Ciega",
      "formats": [
        {
          "format": "large",
          "sizeLabel": "80 × 100 cm",
          "priceCents": 45000
        },
        {
          "format": "small",
          "sizeLabel": "40 × 50 cm",
          "priceCents": 22000
        }
      ]
    }
  ],
  "titles": [
    {
      "slug": "motopirueta-4",
      "title": "Motopirueta 4",
      "dimensions": "80 × 100 cm"
    },
    {
      "slug": "la-espera",
      "title": "La Espera",
      "dimensions": "80 × 100 cm"
    },
    {
      "slug": "calle-ciega",
      "title": "Calle Ciega",
      "dimensions": "80 × 100 cm"
    },
    {
      "slug": "anestesia-para-invierno",
      "title": "Anestesia para invierno",
      "dimensions": "120 × 150 cm"
    },
    {
      "slug": "valet-parking-en-las-mercedes",
      "title": "Valet parking en Las Mercedes",
      "dimensions": "70 × 70 cm"
    }
  ]
} as LedgerView;
