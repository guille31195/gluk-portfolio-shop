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
      "realShippingCents": 9000,
      "costCents": 13300,
      "profitCents": 43200,
      "missing": []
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
      "missing": []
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
      "realShippingCents": 9000,
      "costCents": 11800,
      "profitCents": 21700,
      "missing": []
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
      "realShippingCents": 9500,
      "costCents": 11800,
      "profitCents": 63700,
      "missing": [
        "production"
      ]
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
      "missing": []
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
      "realShippingCents": 4000,
      "costCents": 8200,
      "profitCents": 42800,
      "missing": []
    }
  ],
  "overview": {
    "totals": {
      "count": 6,
      "revenueCents": 283500,
      "costCents": 49400,
      "profitCents": 234100,
      "marginPct": 82.57495590828924
    },
    "incompleteCount": 1,
    "byMonth": [
      {
        "month": "2026-11",
        "count": 3,
        "revenueCents": 112000,
        "costCents": 26900,
        "profitCents": 85100,
        "marginPct": 75.98214285714285
      },
      {
        "month": "2026-10",
        "count": 3,
        "revenueCents": 171500,
        "costCents": 22500,
        "profitCents": 149000,
        "marginPct": 86.88046647230321
      }
    ],
    "byPiece": [
      {
        "slug": "motopirueta-4",
        "title": "Motopirueta 4",
        "count": 3,
        "revenueCents": 141000,
        "costCents": 33300,
        "profitCents": 107700,
        "marginPct": 76.38297872340426
      },
      {
        "slug": "la-espera",
        "title": "La Espera",
        "count": 2,
        "revenueCents": 67000,
        "costCents": 4300,
        "profitCents": 62700,
        "marginPct": 93.5820895522388
      },
      {
        "slug": "calle-ciega",
        "title": "Calle Ciega",
        "count": 1,
        "revenueCents": 75500,
        "costCents": 11800,
        "profitCents": 63700,
        "marginPct": 84.37086092715231
      }
    ]
  },
  "costs": [
    {
      "slug": "motopirueta-4",
      "title": "Motopirueta 4",
      "format": "large",
      "sizeLabel": "80 × 100 cm",
      "printingCents": 2000,
      "packagingCents": 500,
      "shippingCents": 9000
    },
    {
      "slug": "motopirueta-4",
      "title": "Motopirueta 4",
      "format": "small",
      "sizeLabel": "40 × 50 cm",
      "printingCents": 2000,
      "packagingCents": 500,
      "shippingCents": 9000
    },
    {
      "slug": "la-espera",
      "title": "La Espera",
      "format": "large",
      "sizeLabel": "80 × 100 cm",
      "printingCents": 2000,
      "packagingCents": 500,
      "shippingCents": 9000
    },
    {
      "slug": "la-espera",
      "title": "La Espera",
      "format": "small",
      "sizeLabel": "40 × 50 cm",
      "printingCents": 2000,
      "packagingCents": 500,
      "shippingCents": 9000
    },
    {
      "slug": "calle-ciega",
      "title": "Calle Ciega",
      "format": "large",
      "sizeLabel": "80 × 100 cm",
      "printingCents": null,
      "packagingCents": null,
      "shippingCents": null
    },
    {
      "slug": "calle-ciega",
      "title": "Calle Ciega",
      "format": "small",
      "sizeLabel": "40 × 50 cm",
      "printingCents": null,
      "packagingCents": null,
      "shippingCents": null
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
  ]
} as LedgerView;
