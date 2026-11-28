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

## In-person sales

Sales you make yourself go in the same Sales tab and take an edition number from the same
counter as the website, so the site's "remaining" count drops and a print is never sold twice.

**Adding one.** On a new row of Sales fill, in this order:
C = `In person`, then H = price, then the artwork **slug** (from its URL) in D, then the
format in E (`Large` or `Small`). Fill I, J and L if they apply (shipping charged, fee,
real shipping). When E is filled the script takes the next edition number, then replaces D
with the artwork's title, and fills F (e.g. `13/25`), the date, and the costs from Costs.
If something is wrong (sold out, wrong slug), the reason appears in column O. Fix the cell
and edit E again to retry; a retry never takes a second number.

A sale entered by hand with a number already in F is not touched.

**One-time setup**
1. Pick a long random string and set it in Netlify as `IN_PERSON_SALE_SECRET`. Redeploy.
2. In the Sheet: Extensions > Apps Script. Paste the contents of `scripts/sales-register.gs`.
3. Project Settings > Script properties > add `IN_PERSON_SALE_SECRET` with the same value.
4. Run `install` once from the editor and accept Google's permission prompt.

**Limits:** returns, cancellations and deleting a row do not give an edition number back.
If you delete an in-person row by mistake, tell me and I'll release the number.
