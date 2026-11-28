import { generateKeyPairSync, createVerify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Order } from '../../src/lib/prints/order';
import {
  createSalesLog,
  findCosts,
  googleSheets,
  parseServiceAccount,
  saleRow,
  signJwt,
  type SheetsApi,
  type SheetValue,
} from '../lib/sales-sheet';

const order = {
  _id: 'order.cs_test_1',
  artworkSlug: 'la-espera',
  artworkTitle: 'La Espera',
  format: 'large',
  editionNumber: 12,
  editionSize: 25,
  priceCents: 45000,
  shippingCents: 11500,
  createdAt: '2026-11-28T10:00:00.000Z',
  customer: { address: { country: 'ES' } },
} as unknown as Order;

function fakeSheets(tabs: Record<string, SheetValue[][]>) {
  const appended: { range: string; row: SheetValue[] }[] = [];
  const api: SheetsApi = {
    async read(range) {
      const tab = range.split('!')[0];
      return tabs[tab] ?? [];
    },
    async append(range, row) {
      appended.push({ range, row });
      (tabs[range.split('!')[0]] ??= []).push(row);
    },
  };
  return { api, appended };
}

describe('findCosts', () => {
  const rows: SheetValue[][] = [['la-espera', 'Large', 20, '5.5', 30], ['la-espera', 'Small', '', '', '']];
  it('sums printing and packaging and reads the default shipping cost', () => {
    expect(findCosts(rows, 'la-espera', 'large')).toEqual({ production: 25.5, shipping: 30 });
  });
  it('leaves blanks as null, not zero', () => {
    expect(findCosts(rows, 'la-espera', 'small')).toEqual({ production: null, shipping: null });
    expect(findCosts(rows, 'unknown', 'large')).toEqual({ production: null, shipping: null });
  });
});

describe('saleRow', () => {
  it('builds the A to L columns in USD', () => {
    expect(saleRow(order, { cents: 1345, currency: 'usd' }, { production: 25.5, shipping: 30 })).toEqual([
      'order.cs_test_1', '2026-11-28', 'Online', 'La Espera', 'Large', '12/25', 'ES', 450, 115, 13.45, 25.5, 30,
    ]);
  });
  it('blanks a fee that is not in USD', () => {
    expect(saleRow(order, { cents: 1345, currency: 'mxn' }, { production: null, shipping: null }).slice(9)).toEqual(['', '', '']);
  });
});

describe('createSalesLog', () => {
  const costs = { Costs: [['la-espera', 'large', 20, 5, 30]] };
  it('appends one row with the looked-up costs and fee', async () => {
    const { api, appended } = fakeSheets({ Sales: [['Order ID']], ...costs });
    await createSalesLog({ sheets: api, stripeFee: async () => ({ cents: 1000, currency: 'usd' }) }).record(order, 'pi_1');
    expect(appended).toHaveLength(1);
    expect(appended[0].range).toBe('Sales!A:L');
    expect(appended[0].row.slice(7)).toEqual([450, 115, 10, 25, 30]);
  });
  it('does not add a second row for the same order', async () => {
    const { api, appended } = fakeSheets({ Sales: [['Order ID'], ['order.cs_test_1']], ...costs });
    await createSalesLog({ sheets: api, stripeFee: async () => null }).record(order, 'pi_1');
    expect(appended).toHaveLength(0);
  });
  it('still records the sale when the Stripe fee cannot be fetched', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { api, appended } = fakeSheets({ Sales: [], ...costs });
    await createSalesLog({
      sheets: api,
      stripeFee: async () => {
        throw new Error('stripe down');
      },
    }).record(order, 'pi_1');
    expect(appended[0].row[9]).toBe('');
  });
});

describe('google auth', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const account = { client_email: 'bot@x.iam.gserviceaccount.com', private_key: privateKey };

  it('signs a verifiable RS256 JWT', () => {
    const [h, c, s] = signJwt(account, 1000).split('.');
    expect(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(s, 'base64url'))).toBe(true);
    expect(JSON.parse(Buffer.from(c, 'base64url').toString())).toMatchObject({ iss: account.client_email, exp: 4600 });
  });
  it('rejects a key file without a private key', () => {
    expect(() => parseServiceAccount('{"client_email":"a"}')).toThrow();
  });
  it('fetches a token once, then appends with it', async () => {
    const calls: { url: string; auth?: string }[] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      calls.push({ url, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
      return new Response(JSON.stringify(url.includes('oauth2') ? { access_token: 'tok', expires_in: 3600 } : {}), { status: 200 });
    }) as unknown as typeof fetch;
    const sheets = googleSheets(account, 'sheet1', fetchFn);
    await sheets.append('Sales!A:L', ['a']);
    await sheets.append('Sales!A:L', ['b']);
    expect(calls.filter((c) => c.url.includes('oauth2'))).toHaveLength(1);
    expect(calls[1].auth).toBe('Bearer tok');
    expect(calls[1].url).toContain('/values/Sales!A%3AL:append');
  });
});
