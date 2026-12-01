import type { SanityClient } from '@sanity/client';
import { stripe } from './clients';
import {
  printCostId,
  saleCostsId,
  type InPersonDoc,
  type OriginalDoc,
  type OrderDoc,
  type PrintCostDoc,
  type SaleCostsDoc,
} from '../../src/lib/ledger/ledger';

export type LedgerRows = { orders: OrderDoc[]; inPerson: InPersonDoc[]; originals: OriginalDoc[]; printCosts: PrintCostDoc[]; saleCosts: SaleCostsDoc[] };

export type LedgerData = {
  load(): Promise<LedgerRows>;
  saveCost(doc: PrintCostDoc): Promise<void>;
  saveSaleCosts(doc: SaleCostsDoc): Promise<void>;
  // Idempotent: a repeated submit of the same sale id changes nothing.
  saveOriginal(doc: OriginalDoc): Promise<void>;
};

// Only what the ledger shows: never the street address, email or phone.
const ORDERS = `*[_type == "order" && status != "void"]{
  _id, status, artworkSlug, artworkTitle, format, editionNumber, editionSize,
  priceCents, shippingCents, createdAt, stripeFee, stripeSessionId,
  "customer": { "name": customer.name }
}`;
const IN_PERSON = `*[_type == "inPersonSale"]{
  _id, artworkSlug, artworkTitle, format, editionNumber, editionSize,
  priceCents, shippingChargedCents, realShippingCents, feeCents, soldAt, buyer, note
}`;
const ORIGINALS = `*[_type == "originalSale"]{ _id, artworkSlug, artworkTitle, priceCents, costCents, dimensions, soldAt, buyer, note }`;
const PRINT_COSTS = `*[_type == "printCost"]{ artworkSlug, format, printingCents, packagingCents }`;
const SALE_COSTS = `*[_type == "saleCosts"]{ saleId, productionCents, realShippingCents, feeCents }`;

type OrderRow = OrderDoc & { stripeSessionId?: string };

const MAX_FEE_LOOKUPS = 25;
const FEE_CONCURRENCY = 5;

// Stripe's fee for an order, read once from the payment and saved on the order, so past
// orders fill themselves in and the Stripe API is not asked again.
async function fetchFee(sessionId: string): Promise<{ cents: number; currency: string } | null> {
  const client = stripe();
  const session = await client.checkout.sessions.retrieve(sessionId);
  const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  if (!pi) return null;
  const intent = await client.paymentIntents.retrieve(pi, { expand: ['latest_charge.balance_transaction'] });
  const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null;
  const bt = charge && typeof charge.balance_transaction === 'object' ? charge.balance_transaction : null;
  return bt ? { cents: bt.fee, currency: bt.currency } : null;
}

async function fillFees(client: SanityClient, orders: OrderRow[]): Promise<void> {
  const todo = orders.filter((o) => !o.stripeFee && o.stripeSessionId).slice(0, MAX_FEE_LOOKUPS);
  for (let i = 0; i < todo.length; i += FEE_CONCURRENCY) {
    await Promise.all(
      todo.slice(i, i + FEE_CONCURRENCY).map(async (order) => {
        try {
          const fee = await fetchFee(order.stripeSessionId!);
          if (!fee) return;
          await client.patch(order._id).set({ stripeFee: fee }).commit();
          order.stripeFee = fee;
        } catch (err) {
          console.error(`ledger: Stripe fee for ${order._id} unavailable: ${err instanceof Error ? err.message : String(err)}`);
        }
      }),
    );
  }
}

export function createLedgerData(client: SanityClient): LedgerData {
  return {
    async load() {
      const [orders, inPerson, originals, printCosts, saleCosts] = await Promise.all([
        client.fetch<OrderRow[]>(ORDERS),
        client.fetch<InPersonDoc[]>(IN_PERSON),
        client.fetch<OriginalDoc[]>(ORIGINALS),
        client.fetch<PrintCostDoc[]>(PRINT_COSTS),
        client.fetch<SaleCostsDoc[]>(SALE_COSTS),
      ]);
      await fillFees(client, orders);
      return { orders, inPerson, originals, printCosts, saleCosts };
    },
    async saveCost(doc) {
      await client.createOrReplace({ _id: printCostId(doc.artworkSlug, doc.format), _type: 'printCost', ...doc });
    },
    async saveOriginal(doc) {
      const { _id, ...rest } = doc;
      await client.createIfNotExists({ _id, _type: 'originalSale', ...rest, createdAt: new Date().toISOString() });
    },
    async saveSaleCosts(doc) {
      await client.createOrReplace({ _id: saleCostsId(doc.saleId), _type: 'saleCosts', ...doc });
    },
  };
}
