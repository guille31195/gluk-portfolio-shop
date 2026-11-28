import { createClient, type SanityClient } from '@sanity/client';
import { Resend } from 'resend';
import Stripe from 'stripe';
import { createSalesLog, googleSheets, parseServiceAccount, type SalesLog } from './sales-sheet';

const API_VERSION = '2026-09-16';

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const projectId = () => process.env.PUBLIC_SANITY_PROJECT_ID || '48jkcmcb';

export function readClient(): SanityClient {
  return createClient({
    projectId: projectId(),
    dataset: process.env.PUBLIC_SANITY_DATASET || 'production',
    apiVersion: API_VERSION,
    useCdn: false,
  });
}

export function ordersClient(): SanityClient {
  return createClient({
    projectId: projectId(),
    dataset: 'orders',
    apiVersion: API_VERSION,
    useCdn: false,
    token: env('SANITY_ORDERS_TOKEN'),
  });
}

export function stripe(): Stripe {
  return new Stripe(env('STRIPE_SECRET_KEY'));
}

export function resend(): Resend {
  return new Resend(env('RESEND_API_KEY'));
}

// The Google Sheet register is optional: without both variables, sales are simply not logged.
export function salesLog(): SalesLog | undefined {
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const sheetId = process.env.SALES_SHEET_ID;
  if (!key || !sheetId) return undefined;
  const client = stripe();
  return createSalesLog({
    sheets: googleSheets(parseServiceAccount(key), sheetId),
    async stripeFee(paymentIntentId) {
      const pi = await client.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge.balance_transaction'] });
      const charge = typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
      const bt = charge && typeof charge.balance_transaction === 'object' ? charge.balance_transaction : null;
      return bt ? { cents: bt.fee, currency: bt.currency } : null;
    },
  });
}
