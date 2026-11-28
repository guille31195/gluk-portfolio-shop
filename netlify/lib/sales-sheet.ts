import { createSign } from 'node:crypto';
import type { Order } from '../../src/lib/prints/order';

// Appends each online print sale to Guillermo's Google Sheet register.
// The Sheet is a reporting copy: Sanity stays the source of truth for orders and
// editions, so every failure here is logged and never blocks a sale.
//
// Sheet layout (see docs/sales-register.md):
//   Costs tab  A slug · B format · C printing + paper (USD) · D packaging + tube (USD) · E default shipping cost (USD)
//   Sales tab  A order id · B date · C source · D artwork · E format · F edition · G country
//              H price · I shipping charged · J Stripe fee · K production cost · L real shipping paid
//              (M and N, net profit and margin, are formulas that live in the Sheet)

export const SALES_TAB = 'Sales';
export const COSTS_TAB = 'Costs';

export type SheetValue = string | number;

// The only Sheets operations this module needs; the real one talks to Google, tests use a fake.
export type SheetsApi = {
  read(range: string): Promise<SheetValue[][]>;
  append(range: string, row: SheetValue[]): Promise<void>;
};

export type StripeFee = { cents: number; currency: string };

export type SalesLog = {
  record(order: Order, paymentIntentId: string | undefined): Promise<void>;
};

const usd = (cents: number) => Math.round(cents) / 100;
const num = (v: SheetValue | undefined): number | null => {
  if (v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : null;
};

type CostRow = { production: number | null; shipping: number | null };

// Costs are keyed by artwork slug and format. A missing row or blank cell stays blank in
// the register so Guillermo sees it needs filling, rather than a misleading 0.
export function findCosts(rows: SheetValue[][], slug: string, format: string): CostRow {
  const row = rows.find((r) => String(r[0] ?? '').trim() === slug && String(r[1] ?? '').trim().toLowerCase() === format);
  if (!row) return { production: null, shipping: null };
  const printing = num(row[2]);
  const packaging = num(row[3]);
  const production = printing === null && packaging === null ? null : (printing ?? 0) + (packaging ?? 0);
  return { production, shipping: num(row[4]) };
}

export function saleRow(order: Order, fee: StripeFee | null, costs: CostRow): SheetValue[] {
  const date = order.createdAt.slice(0, 10);
  const feeUsd = fee && fee.currency.toLowerCase() === 'usd' ? usd(fee.cents) : '';
  return [
    order._id,
    date,
    'Online',
    order.artworkTitle,
    order.format === 'large' ? 'Large' : 'Small',
    `${order.editionNumber}/${order.editionSize}`,
    order.customer.address.country,
    usd(order.priceCents),
    usd(order.shippingCents),
    feeUsd,
    costs.production ?? '',
    costs.shipping ?? '',
  ];
}

export type SalesLogDeps = {
  sheets: SheetsApi;
  stripeFee: (paymentIntentId: string) => Promise<StripeFee | null>;
};

export function createSalesLog(deps: SalesLogDeps): SalesLog {
  return {
    async record(order, paymentIntentId) {
      // Idempotent: a redelivered Stripe event finds its order id already in the Sheet.
      const ids = await deps.sheets.read(`${SALES_TAB}!A:A`);
      if (ids.some((r) => r[0] === order._id)) return;

      let costRows: SheetValue[][] = [];
      try {
        costRows = await deps.sheets.read(`${COSTS_TAB}!A2:E`);
      } catch (err) {
        console.error(`sales-sheet: costs unreadable: ${err instanceof Error ? err.message : String(err)}`);
      }
      let fee: StripeFee | null = null;
      if (paymentIntentId) {
        try {
          fee = await deps.stripeFee(paymentIntentId);
        } catch (err) {
          console.error(`sales-sheet: Stripe fee unavailable: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      await deps.sheets.append(`${SALES_TAB}!A:L`, saleRow(order, fee, findCosts(costRows, order.artworkSlug, order.format)));
    },
  };
}

// --- Google Sheets over REST, signed with a service-account key (no extra dependency) ---

const b64url = (input: string | Buffer) => Buffer.from(input).toString('base64url');
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

export type ServiceAccount = { client_email: string; private_key: string };

export function parseServiceAccount(raw: string): ServiceAccount {
  const key = JSON.parse(raw) as Partial<ServiceAccount>;
  if (!key.client_email || !key.private_key) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON lacks client_email or private_key');
  return { client_email: key.client_email, private_key: key.private_key };
}

export function signJwt(account: ServiceAccount, nowSeconds: number): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + 3600 }),
  );
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(account.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

export function googleSheets(account: ServiceAccount, spreadsheetId: string, fetchFn: typeof fetch = fetch): SheetsApi {
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
  let cached: { token: string; expiresAt: number } | null = null;

  async function token(): Promise<string> {
    const now = Date.now();
    if (cached && cached.expiresAt > now + 60_000) return cached.token;
    const res = await fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: signJwt(account, Math.floor(now / 1000)),
      }),
    });
    if (!res.ok) throw new Error(`Google token request failed (${res.status})`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: body.access_token, expiresAt: now + body.expires_in * 1000 };
    return cached.token;
  }

  async function call(url: string, init: RequestInit = {}) {
    const res = await fetchFn(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Sheets request failed (${res.status})`);
    return res;
  }

  return {
    async read(range) {
      const res = await call(`${base}/values/${encodeURIComponent(range)}`);
      return ((await res.json()) as { values?: SheetValue[][] }).values ?? [];
    },
    async append(range, row) {
      await call(`${base}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
        method: 'POST',
        body: JSON.stringify({ values: [row] }),
      });
    },
  };
}
