# Private ledger

`glukart.com/ledger` is Guillermo's private page for every print sale, what it cost him, and
the profit. It is not linked from the site and is kept out of search engines.

## One-time setup

1. Pick a long password (a few random words is fine).
2. Netlify, Site configuration, Environment variables: add `LEDGER_PASSWORD` with it. Redeploy.
3. Open `glukart.com/ledger` and enter the password. The browser remembers it until the tab is closed.

(`STRIPE_SECRET_KEY` and `SANITY_ORDERS_TOKEN` are already set for checkout; the ledger uses them too.)

## What it shows

- **Overview**: profit, revenue, costs, margin and number sold, then totals by month and by piece.
  The switch at the top right shows **All sales**, **Prints** only, or **Originals** only; the big
  figure, the stats and both tables follow it.
- **Sales**: every sale, newest first. "Costs" on a row lets you correct production, the shipping
  you really paid, or fees for that one sale (blank means use the default).
- **Costs**: what one print of each piece and format costs you (printing + paper, packaging +
  tube, usual shipping). Online sales use these automatically.
- **Add a sale**: choose **A print** or **An original**.
  - A print sold in person takes the next edition number from the same counter the website
    uses, so the site's remaining count drops and a print is never sold twice.
  - An original has a painting title (pick from the list or type any title), the painting's own
    size (filled in from the artwork when you pick it, and editable), the price paid, an
    optional amount for your costs (gallery commission, framing, shipping), a date, and an
    optional collector and note. It has no Large/Small format and takes no edition number.
  - With **Originals** or **Prints** selected at the top, Add a sale opens on that kind.

Online sales appear by themselves. Stripe's fee is read from Stripe the first time the ledger loads
and saved, so past orders fill in too. A fee Stripe charged in another currency is left blank
(shown as "missing fee") so you can enter it.

## Profit

`price + shipping charged - Stripe fee - printing/packaging - shipping you paid`.
A cost that is not filled in is counted as zero and the sale is flagged "missing", with a
warning under the profit figure, so the number is never quietly too high.

## Limits

- Deleting or returning a sale is not built: an in-person print keeps its edition number.
- Recording an original here does not mark it as sold on the artwork's page on the site.
- One password, no accounts. Wrong guesses are slowed down. Use a long one.
