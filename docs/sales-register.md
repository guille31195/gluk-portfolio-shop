# Sales register (Google Sheet)

Every paid online print sale is appended to a Google Sheet, next to what it cost to make
and ship, so the Sheet shows profit per sale. Sanity stays the source of truth for orders
and edition numbers; the Sheet is a reporting copy. If Google is unreachable the sale, the
certificate and the emails still go through, and a redelivered Stripe event fills the row.

## Sheet layout

Create a spreadsheet with two tabs, named exactly `Costs` and `Sales`.

**Costs** (you fill this once per piece and format; row 1 is headers)

| A | B | C | D | E |
|---|---|---|---|---|
| Artwork slug | Format | Printing + paper (USD) | Packaging + tube (USD) | Default shipping cost (USD) |
| la-espera | large | 20 | 5 | 30 |

The slug is the one in the artwork's URL. Format is `large` or `small`. A missing row
leaves the cost cells blank in Sales, so you can see what to fill in.

**Sales** (the site fills A to L; row 1 is headers)

| Col | Header | Filled by |
|---|---|---|
| A | Order ID | site |
| B | Date | site |
| C | Source | site (`Online`) |
| D | Artwork | site |
| E | Format | site |
| F | Edition | site (e.g. 12/25) |
| G | Country | site |
| H | Price (USD) | site |
| I | Shipping charged (USD) | site |
| J | Stripe fee (USD) | site, from Stripe |
| K | Production cost (USD) | site, from Costs (printing + packaging) |
| L | Real shipping paid (USD) | site, the default from Costs; **correct it after you ship** |
| M | Net profit | formula |
| N | Margin | formula |

Put these in row 1 of M and N so they fill down by themselves:

```
M1: ={"Net profit"; ARRAYFORMULA(IF(A2:A="","",N(H2:H)+N(I2:I)-N(J2:J)-N(K2:K)-N(L2:L)))}
N1: ={"Margin"; ARRAYFORMULA(IF(A2:A="","",IFERROR(M2:M/(N(H2:H)+N(I2:I)),"")))}
```

If your Sheet uses a locale that wants semicolons, swap the commas for semicolons.
The collector's name and address are deliberately not copied to the Sheet.

## One-time setup

1. Google Cloud console: create a project, enable the **Google Sheets API**.
2. IAM & Admin, Service accounts: create one, then Keys, Add key, JSON. Download the file.
3. Open your Sheet, Share, add the service account's `client_email` as **Editor**.
4. Netlify, Site configuration, Environment variables:
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: the whole contents of the JSON file.
   - `SALES_SHEET_ID`: the long id in the Sheet's URL between `/d/` and `/edit`.
5. Redeploy. The next paid order adds a row.

Never commit the key file.

## Not built yet

In-person sales entered by hand in the Sheet that also claim an edition number on the site.
