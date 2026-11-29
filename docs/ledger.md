# Private ledger

`glukart.com/ledger` is Guillermo's private page for every print sale, what it cost him, and
the profit. It is not linked from the site and is kept out of search engines.

## One-time setup

1. Pick a long password (a few random words is fine).
2. Netlify, Site configuration, Environment variables: add `LEDGER_PASSWORD` with it. Redeploy.
3. Open `glukart.com/ledger` and enter the password. The browser remembers it until the tab is closed.

(`STRIPE_SECRET_KEY` and `SANITY_ORDERS_TOKEN` are already set for checkout; the ledger uses them too.)

## What it shows

- **Overview**: profit, revenue, costs, margin and prints sold, then totals by month and by piece.
- **Sales**: every sale, newest first. "Costs" on a row lets you correct production, the shipping
  you really paid, or fees for that one sale (blank means use the default).
- **Costs**: what one print of each piece and format costs you (printing + paper, packaging +
  tube, usual shipping). Online sales use these automatically.
- **Add a sale**: a sale you made in person. It takes the next edition number from the same
  counter the website uses, so the site's remaining count drops and a print is never sold twice.

Online sales appear by themselves. Stripe's fee is read from Stripe the first time the ledger loads
and saved, so past orders fill in too. A fee Stripe charged in another currency is left blank
(shown as "missing fee") so you can enter it.

## Profit

`price + shipping charged - Stripe fee - printing/packaging - shipping you paid`.
A cost that is not filled in is counted as zero and the sale is flagged "missing", with a
warning under the profit figure, so the number is never quietly too high.

## Limits

- Deleting or returning a sale is not built: an in-person sale keeps its edition number.
- One password, no accounts. Wrong guesses are slowed down. Use a long one.
