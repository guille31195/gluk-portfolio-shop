// Private ledger page: asks for the password, then reads and writes /api/ledger.
import { buildOverview, monthLabel, usd, usdWhole, type Overview } from '../lib/ledger/ledger';
import type { LedgerView } from '../../netlify/functions/ledger';

const KEY = 'gluk-ledger-key';
type Sale = LedgerView['sales'][number];
type Totals = { count: number; revenueCents: number; costCents: number; profitCents: number; marginPct: number | null };

type H = Record<string, string | number | boolean | undefined>;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: H = {}, ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) if (kid !== null) node.append(kid);
  return node;
}

const dollars = (cents: number | null) => (cents === null ? '' : (cents / 100).toString());
const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(0)}%`);
const prettyDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const MISSING_LABEL = { production: 'production', fee: 'fee' } as const;

type Scope = 'all' | 'print' | 'original';
const SCOPE_WORD: Record<Scope, string> = { all: 'sales', print: 'print sales', original: 'original sales' };

class Ledger {
  private view: LedgerView | null = null;
  private scope: Scope = 'all';
  private addKind: 'print' | 'original' = 'print';
  private tab = 'overview';
  private editing: string | null = null;
  private costsSaved = false;
  private key = '';

  constructor(private root: HTMLElement) {}

  private q<T extends HTMLElement>(sel: string): T {
    return this.root.querySelector<T>(sel)!;
  }

  async call(method: 'GET' | 'POST', body?: object): Promise<{ status: number; data: any }> {
    const res = await fetch('/api/ledger', {
      method,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${this.key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }

  async open(key: string): Promise<boolean> {
    this.key = key;
    const { status, data } = await this.call('GET');
    if (status !== 200) return false;
    sessionStorage.setItem(KEY, key);
    this.show(data);
    return true;
  }

  private show(view: LedgerView) {
    this.view = view;
    this.q('[data-panel="locked"]').hidden = true;
    this.q('[data-panel="open"]').hidden = false;
    this.render();
  }

  // Saves a change; the API answers with the fresh ledger.
  async save(body: object): Promise<string | null> {
    const { status, data } = await this.call('POST', body);
    if (status === 200) {
      this.q('[data-f="error"]').hidden = true;
      this.editing = null;
      this.show(data);
      return null;
    }
    if (status === 401) {
      sessionStorage.removeItem(KEY);
      location.reload();
    }
    const reasons: Record<string, string> = {
      'sold-out': 'That edition is sold out.',
      'unknown-print': 'The site does not offer that print.',
      invalid: 'Check the amounts. Numbers only, no negatives.',
    };
    return reasons[data?.error] ?? 'Could not save. Try again.';
  }

  private fail(message: string | null) {
    const p = this.q('[data-f="error"]');
    p.hidden = message === null;
    p.textContent = message ?? '';
  }

  private render() {
    const o = buildOverview(this.scoped());
    const t = o.totals;
    const profit = this.q('[data-f="profit"]');
    profit.textContent = usdWhole(t.profitCents);
    profit.classList.toggle('loss', t.profitCents < 0);
    this.q('[data-f="revenue"]').textContent = usdWhole(t.revenueCents);
    this.q('[data-f="costs"]').textContent = usdWhole(t.costCents);
    this.q('[data-f="margin"]').textContent = pct(t.marginPct);
    this.q('[data-f="count"]').textContent = String(t.count);
    const missing = this.q('[data-f="missing"]');
    const n = o.incompleteCount;
    missing.hidden = n === 0;
    missing.textContent = n === 0 ? '' : `${n} ${n === 1 ? 'sale is' : 'sales are'} missing costs. Profit is overstated until they are filled in (Costs tab).`;

    for (const b of this.root.querySelectorAll<HTMLElement>('[data-scope]')) b.setAttribute('aria-pressed', String(b.dataset.scope === this.scope));
    this.panel('overview').replaceChildren(this.overview(o));
    this.panel('sales').replaceChildren(this.sales());
    this.panel('costs').replaceChildren(this.costs());
    this.panel('add').replaceChildren(this.addForm());
    this.setTab(this.tab);
  }

  private scoped() {
    const sales = this.view!.sales;
    return this.scope === 'all' ? sales : sales.filter((s) => s.kind === this.scope);
  }

  setScope(scope: Scope) {
    this.scope = scope;
    // Looking at originals (or prints)? Add a sale opens on the same kind.
    if (scope !== 'all') this.addKind = scope;
    if (this.view) this.render();
  }

  private panel(name: string) {
    return this.q<HTMLElement>(`[data-tabpanel="${name}"]`);
  }

  setTab(name: string) {
    this.tab = name;
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === name));
    for (const p of this.root.querySelectorAll<HTMLElement>('[data-tabpanel]')) p.hidden = p.dataset.tabpanel !== name;
  }

  private totalsTable(first: string, rows: (Totals & { name: string })[]) {
    if (rows.length === 0) return el('p', { class: 'empty', text: 'No sales yet.' });
    return el(
      'table',
      {},
      el('thead', {}, el('tr', {}, ...[first, 'Sold', 'Revenue', 'Profit'].map((h, i) => el('th', { class: `label${i ? ' num' : ''}`, text: h })))),
      el(
        'tbody',
        {},
        ...rows.map((r) =>
          el('tr', {}, el('td', { text: r.name }), el('td', { class: 'num', text: String(r.count) }), el('td', { class: 'num', text: usd(r.revenueCents) }), el('td', { class: 'num', text: usd(r.profitCents) })),
        ),
      ),
    );
  }

  private overview(o: Overview) {
    return el(
      'div',
      {},
      el('p', { class: 'label dim section-label', text: 'By month' }),
      this.totalsTable('Month', o.byMonth.map((m) => ({ ...m, name: monthLabel(m.month) }))),
      el('p', { class: 'label dim section-label', text: 'By piece' }),
      this.totalsTable('Piece', o.byPiece.map((p) => ({ ...p, name: p.title }))),
    );
  }

  private sales() {
    const sales = this.scoped();
    if (sales.length === 0) return el('p', { class: 'empty', text: this.view!.sales.length === 0 ? 'No sales yet. Online sales appear here by themselves. Add one you made yourself under "Add a sale".' : `No ${SCOPE_WORD[this.scope]} yet.` });
    const rows: HTMLElement[] = [];
    for (const s of sales) {
      const flag = s.missing.length ? el('span', { class: 'warn hide-small', text: ` missing ${s.missing.map((m) => MISSING_LABEL[m]).join(', ')}` }) : null;
      rows.push(
        el(
          'tr',
          {},
          el('td', { class: 'mono', text: prettyDate(s.date) }),
          el('td', {}, s.artworkTitle, el('span', { class: 'sub mono', text: `${s.kind === 'original' ? `Original${s.dimensions ? ` · ${s.dimensions}` : ''}` : `${s.format} ${s.edition} · ${s.source === 'online' ? 'Online' : 'In person'}`}${s.buyer ? ` · ${s.buyer}` : ''}` }), flag ? el('span', { class: 'warn show-small mono', text: `missing ${s.missing.map((m) => MISSING_LABEL[m]).join(', ')}` }) : null),
          el('td', { class: 'num hide-small', text: usd(s.revenueCents) }),
          el('td', { class: 'num hide-small' }, usd(s.costCents), flag),
          el('td', { class: 'num', text: usd(s.profitCents) }),
          el('td', { class: 'num' }, el('button', { class: 'linklike label', type: 'button', 'data-edit': s.id, text: this.editing === s.id ? 'Close' : 'Costs' })),
        ),
      );
      if (this.editing === s.id) rows.push(this.saleEditRow(s));
    }
    const table = el(
      'table',
      {},
      el('thead', {}, el('tr', {}, el('th', { class: 'label', text: 'Date' }), el('th', { class: 'label', text: 'Piece' }), el('th', { class: 'label num hide-small', text: 'Revenue' }), el('th', { class: 'label num hide-small', text: 'Costs' }), el('th', { class: 'label num', text: 'Profit' }), el('th', {}))),
      el('tbody', {}, ...rows),
    );
    table.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-edit]')?.dataset.edit;
      if (!id) return;
      this.editing = this.editing === id ? null : id;
      this.panel('sales').replaceChildren(this.sales());
    });
    return table;
  }

  private saleEditRow(s: Sale) {
    const field = (name: string, label: string, value: number | null) =>
      el('label', {}, el('span', { class: 'label dim', text: label }), el('input', { name, inputmode: 'decimal', value: dollars(value), placeholder: 'default' }));
    const original = s.kind === 'original';
    const form = el(
      'form',
      { class: 'editform' },
      ...(original
        ? [field('production', 'Costs (USD)', s.costCents)]
        : [field('production', 'Production (USD)', s.productionCents), field('realShipping', 'Shipping paid (USD)', s.realShippingCents), field('fee', 'Fees (USD)', s.feeCents)]),
      el('button', { class: 'button', type: 'submit', text: 'Save' }),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      this.fail(await this.save({ action: 'setSaleCosts', saleId: s.id, production: f.get('production'), realShipping: original ? '' : f.get('realShipping'), fee: original ? '' : f.get('fee') }));
    });
    return el('tr', { class: 'editrow' }, el('td', { colspan: 6 }, form));
  }

  private costs() {
    const rows = this.view!.costs;
    if (rows.length === 0) return el('p', { class: 'empty', text: 'No piece has a print price yet.' });
    const input = (name: string, v: number | null) => el('input', { name, inputmode: 'decimal', value: dollars(v), placeholder: '0.00', 'aria-label': name });
    const body = rows.map((r) =>
      el(
        'tr',
        { 'data-cost': `${r.slug}|${r.format}` },
        el('td', {}, r.title, el('span', { class: 'sub mono', text: `${r.format} · ${r.sizeLabel}` })),
        el('td', { class: 'num' }, input('printing', r.printingCents)),
        el('td', { class: 'num' }, input('packaging', r.packagingCents)),
      ),
    );
    const note = el('span', { class: 'mono dim', text: this.costsSaved ? 'Saved.' : '' });
    this.costsSaved = false;
    const form = el(
      'form',
      {},
      el('p', { class: 'mono dim', text: 'What one print costs you, in USD. Type as many rows as you like, then press Save costs once. Online sales use these automatically. Fees come from Stripe by themselves, and shipping counts as covered by the client unless you correct a sale.' }),
      el(
        'table',
        {},
        el('thead', {}, el('tr', {}, el('th', { class: 'label', text: 'Piece' }), ...['Printing + paper', 'Packaging + tube'].map((h) => el('th', { class: 'label num', text: h })))),
        el('tbody', {}, ...body),
      ),
      el('div', { class: 'savebar' }, el('button', { class: 'button', type: 'submit', text: 'Save costs' }), note),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      // Only rows that differ from what is saved, read straight from the screen.
      const changed = rows.flatMap((r) => {
        const tr = form.querySelector<HTMLElement>(`[data-cost="${r.slug}|${r.format}"]`)!;
        const printing = tr.querySelector<HTMLInputElement>('[name="printing"]')!.value.trim();
        const packaging = tr.querySelector<HTMLInputElement>('[name="packaging"]')!.value.trim();
        const same = printing === dollars(r.printingCents) && packaging === dollars(r.packagingCents);
        return same ? [] : [{ slug: r.slug, format: r.format, printing, packaging }];
      });
      if (changed.length === 0) {
        note.textContent = 'Nothing changed.';
        return;
      }
      const message = await this.save({ action: 'setCosts', rows: changed });
      this.fail(message);
      if (message === null) {
        this.costsSaved = true;
        this.panel('costs').replaceChildren(this.costs());
        this.setTab('costs');
      }
    });
    return form;
  }

  // Print or original: a toggle on top, then the matching form.
  private addForm() {
    const wrap = el('div', {});
    const draw = () => {
      const toggle = el(
        'nav',
        { class: 'kind', 'aria-label': 'Kind of sale' },
        ...(['print', 'original'] as const).map((k) =>
          el('button', { class: 'label', type: 'button', 'aria-pressed': String(this.addKind === k), text: k === 'print' ? 'A print' : 'An original' }),
        ),
      );
      toggle.querySelectorAll('button').forEach((btn, i) =>
        btn.addEventListener('click', () => {
          this.addKind = i === 0 ? 'print' : 'original';
          draw();
        }),
      );
      wrap.replaceChildren(toggle, this.addKind === 'print' ? this.printForm() : this.originalForm());
    };
    draw();
    return wrap;
  }

  // After recording a sale, show it: leave a scope that would hide it.
  private afterAdd(kind: 'print' | 'original') {
    if (this.scope !== 'all' && this.scope !== kind) this.setScope('all');
    this.setTab('sales');
  }

  private originalForm() {
    const v = this.view!;
    const field = (label: string, control: HTMLElement, wide = false) => el('label', { class: wide ? 'wide' : '' }, el('span', { class: 'label dim', text: label }), control);
    const saleId = crypto.randomUUID(); // one per form, so a double tap cannot record the sale twice
    const title = el('input', { name: 'title', required: true, maxlength: 160, list: 'ledger-titles', autocomplete: 'off' });
    // The painting's own size, filled from the artwork when the title matches; editable.
    const size = el('input', { name: 'dimensions', maxlength: 60, placeholder: 'e.g. 120 × 150 cm' });
    title.addEventListener('input', () => {
      const known = v.titles.find((t) => t.title.toLowerCase() === title.value.trim().toLowerCase());
      if (known?.dimensions) size.value = known.dimensions;
    });
    const form = el(
      'form',
      { class: 'addform' },
      el('datalist', { id: 'ledger-titles' }, ...v.titles.map((t) => el('option', { value: t.title }))),
      field('Painting', title, true),
      field('Size', size),
      field('Price paid (USD)', el('input', { name: 'price', inputmode: 'decimal', required: true, placeholder: '0.00' })),
      field('Your costs (USD, optional)', el('input', { name: 'cost', inputmode: 'decimal', placeholder: '0' })),
      field('Date', el('input', { name: 'date', type: 'date', value: new Date().toISOString().slice(0, 10) })),
      field('Collector (optional)', el('input', { name: 'buyer', maxlength: 120 })),
      field('Note (optional)', el('input', { name: 'note', maxlength: 500 }), true),
      el('button', { class: 'button', type: 'submit', text: 'Record sale' }),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form).entries());
      const message = await this.save({ action: 'addOriginal', saleId, ...f });
      this.fail(message);
      if (message === null) this.afterAdd('original');
    });
    return form;
  }

  private printForm() {
    const v = this.view!;
    if (v.pieces.length === 0) return el('p', { class: 'empty', text: 'No piece has a print price yet.' });
    const piece = el('select', { name: 'slug', required: true }, ...v.pieces.map((p) => el('option', { value: p.slug, text: p.title })));
    const format = el('select', { name: 'format', required: true });
    const price = el('input', { name: 'price', inputmode: 'decimal', required: true, placeholder: '0.00' });
    const syncFormats = () => {
      const p = v.pieces.find((x) => x.slug === piece.value);
      format.replaceChildren(...(p?.formats ?? []).map((f) => el('option', { value: f.format, text: `${f.format} · ${f.sizeLabel}` })));
      syncPrice();
    };
    const syncPrice = () => {
      const f = v.pieces.find((x) => x.slug === piece.value)?.formats.find((x) => x.format === format.value);
      price.value = f ? dollars(f.priceCents) : '';
    };
    piece.addEventListener('change', syncFormats);
    format.addEventListener('change', syncPrice);
    syncFormats();

    const field = (label: string, control: HTMLElement, wide = false) => el('label', { class: wide ? 'wide' : '' }, el('span', { class: 'label dim', text: label }), control);
    const num = (name: string, ph = '0') => el('input', { name, inputmode: 'decimal', placeholder: ph });
    const saleId = crypto.randomUUID(); // one per form, so a double tap cannot record the sale twice
    const form = el(
      'form',
      { class: 'addform' },
      field('Piece', piece),
      field('Format', format),
      field('Price paid (USD)', price),
      field('Shipping charged (USD)', num('shippingCharged')),
      field('Shipping you paid (USD)', num('realShipping')),
      field('Fees (USD)', num('fee')),
      field('Date', el('input', { name: 'date', type: 'date', value: new Date().toISOString().slice(0, 10) })),
      field('Collector (optional)', el('input', { name: 'buyer', maxlength: 120 })),
      field('Note (optional)', el('input', { name: 'note', maxlength: 500 }), true),
      el('button', { class: 'button', type: 'submit', text: 'Record sale' }),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form).entries());
      const message = await this.save({ action: 'addSale', saleId, ...f });
      this.fail(message);
      if (message === null) this.afterAdd('print');
    });
    return form;
  }
}

async function start() {
  const root = document.querySelector<HTMLElement>('[data-ledger]');
  if (!root) return;
  const ledger = new Ledger(root);
  root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => ledger.setTab(b.dataset.tab!)));
  root.querySelectorAll<HTMLElement>('[data-scope]').forEach((b) => b.addEventListener('click', () => ledger.setScope(b.dataset.scope as Scope)));

  if (import.meta.env.DEV && location.hash === '#demo') {
    const { DEMO_LEDGER } = await import('./ledger-demo');
    (ledger as any).show(DEMO_LEDGER);
    return;
  }

  const form = root.querySelector<HTMLFormElement>('[data-login]')!;
  const error = root.querySelector<HTMLElement>('[data-login-error]')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.hidden = await ledger.open(form.querySelector('input')!.value);
  });
  const saved = sessionStorage.getItem(KEY);
  if (saved && !(await ledger.open(saved))) sessionStorage.removeItem(KEY);
}

start();
