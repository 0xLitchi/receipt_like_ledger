import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface WidgetSummary {
  month: string;
  prevMonth: string;
  prevMonthLabel: string;
  displayCategory: string;
  currentTotal: number;
  prevTotal: number;
  diff: number;
  currentCount: number;
  prevCount: number;
  kind: 'expense' | 'income' | 'neutral';
}

interface WidgetExports {
  WIDGET_VERSION: string;
  WIDGET_RENDERERS: Record<string, unknown>;
  run: (loaderConfig?: Record<string, unknown>) => Promise<unknown>;
  resolveWidgetFamily: (cfg?: Record<string, unknown>, runtimeFamily?: string) => string;
  parseWidgetParameter: (rawParam: string, baseConfig?: Record<string, unknown>) => Record<string, unknown>;
  prevYearMonth: (ym: string) => string;
  buildCategoryMonthlySummary: (
    rawTransactions: Record<string, unknown>[],
    cfg: Record<string, unknown>,
    now?: Date
  ) => WidgetSummary;
  formatYen: (amount: number) => string;
  formatDiffYen: (diff: number) => string;
}

function loadWidgetModule(): WidgetExports {
  const widgetPath = resolve(process.cwd(), 'scriptable-widget/ledger_widget.js');
  const source = readFileSync(widgetPath, 'utf-8');
  expect(source).toContain('LEDGER_WIDGET_MODULE');

  const mod: { exports: Partial<WidgetExports> } = { exports: {} };
  const runner = new Function('module', 'exports', 'LOADER_CONFIG', source);
  runner(mod, mod.exports, {});
  return mod.exports as WidgetExports;
}

describe('scriptable-widget/ledger_widget.js', () => {
  const widget = loadWidgetModule();

  it('exports run() and matches loader signature', () => {
    const loaderSource = readFileSync(
      resolve(process.cwd(), 'scriptable-widget/ledger_widget_loader.js'),
      'utf-8'
    );
    expect(typeof widget.run).toBe('function');
    expect(loaderSource).toContain("const MODULE_SIGNATURE = 'LEDGER_WIDGET_MODULE'");
    expect(loaderSource).toContain("widgetPath: '/scriptable-widget/ledger_widget.js'");
  });

  it('computes current month category summary and negative diff vs last month', () => {
    const txs = [
      { id: '1', date: '2026-11-02', amount: -400.5, category: '餐饮', subcategory: '午饭', ledger: 'Default', member: 'A' },
      { id: '2', date: '2026-11-12', amount: -886.0, category: '餐饮', subcategory: '聚餐', ledger: 'Default', member: 'B' },
      { id: '3', date: '2026-11-15', amount: -200.0, category: '交通', subcategory: '打车', ledger: 'Default', member: 'A' },
      { id: '4', date: '2026-10-08', amount: -1442.5, category: '餐饮', subcategory: '日常', ledger: 'Default', member: 'A' },
      { id: '5', date: '2026-11-20', amount: 500, category: '转账', subcategory: '内部转账', ledger: 'Default', to_ledger: '储蓄', tx_type: 'transfer' },
    ];

    const summary = widget.buildCategoryMonthlySummary(
      txs,
      { category: '餐饮', month: 'CURRENT', ledger: 'ALL', type: 'ALL' },
      new Date('2026-11-29T12:00:00Z')
    );

    expect(summary.month).toBe('2026-11');
    expect(summary.prevMonth).toBe('2026-10');
    expect(summary.prevMonthLabel).toBe('10月');
    expect(summary.displayCategory).toBe('餐饮');
    expect(summary.currentTotal).toBe(1286.5);
    expect(summary.prevTotal).toBe(1442.5);
    expect(summary.diff).toBe(-156);
    expect(summary.currentCount).toBe(2);
    expect(summary.prevCount).toBe(1);
    expect(summary.kind).toBe('expense');
    expect(widget.formatYen(summary.currentTotal)).toBe('¥1,286.50');
    expect(widget.formatDiffYen(summary.diff)).toBe('-¥156.00');
  });

  it('handles cross-year previous month and positive diff', () => {
    const txs = [
      { id: '1', date: '2026-01-10', amount: -520.25, category: '餐饮', subcategory: '', ledger: 'Default' },
      { id: '2', date: '2025-12-20', amount: -300.0, category: '餐饮', subcategory: '', ledger: 'Default' },
    ];

    const summary = widget.buildCategoryMonthlySummary(
      txs,
      { category: '餐饮', month: 'CURRENT' },
      new Date('2026-01-15T12:00:00Z')
    );

    expect(summary.month).toBe('2026-01');
    expect(summary.prevMonth).toBe('2025-12');
    expect(summary.prevMonthLabel).toBe('12月');
    expect(summary.diff).toBe(220.25);
    expect(widget.formatDiffYen(summary.diff)).toBe('+¥220.25');
  });

  it('supports subcategory matching, multi-category aggregation, and income categories', () => {
    const txs = [
      { id: '1', date: '2026-11-01', amount: -120, category: '杂项', subcategory: '麻将', ledger: 'Default' },
      { id: '2', date: '2026-11-02', amount: -80, category: '杂项', subcategory: '日用', ledger: 'Default' },
      { id: '3', date: '2026-11-05', amount: -50, category: '咖啡', subcategory: '', ledger: 'Default' },
      { id: '4', date: '2026-10-05', amount: -100, category: '杂项', subcategory: '麻将', ledger: 'Default' },
      { id: '5', date: '2026-11-10', amount: 15000, category: '工资', subcategory: '', ledger: 'Default' },
      { id: '6', date: '2026-10-10', amount: 14000, category: '工资', subcategory: '', ledger: 'Default' },
    ];

    const sub = widget.buildCategoryMonthlySummary(
      txs,
      { category: '杂项/麻将', month: '2026-11' }
    );
    expect(sub.currentTotal).toBe(120);
    expect(sub.diff).toBe(20);

    const multi = widget.buildCategoryMonthlySummary(
      txs,
      { category: '杂项/麻将,咖啡', label: '娱乐饮品', month: '2026-11' }
    );
    expect(multi.displayCategory).toBe('娱乐饮品');
    expect(multi.currentTotal).toBe(170);
    expect(multi.diff).toBe(70);

    const income = widget.buildCategoryMonthlySummary(
      txs,
      { category: '工资', month: '2026-11' }
    );
    expect(income.kind).toBe('income');
    expect(income.currentTotal).toBe(15000);
    expect(income.diff).toBe(1000);
  });

  it('parses direct category parameter and URL token extraction', () => {
    const direct = widget.parseWidgetParameter('餐饮,咖啡', {
      baseUrl: 'https://demo.pages.dev/?token=secret123',
    });
    expect(direct.category).toBe('餐饮,咖啡');
    expect(direct.baseUrl).toBe('https://demo.pages.dev');
    expect(direct.accessToken).toBe('secret123');

    const kv = widget.parseWidgetParameter('category=杂项/麻将;ledger=储蓄;month=2026-10;label=牌局;size=medium');
    expect(kv.category).toBe('杂项/麻将');
    expect(kv.ledger).toBe('储蓄');
    expect(kv.month).toBe('2026-10');
    expect(kv.label).toBe('牌局');
    expect(kv.family).toBe('medium');
  });

  it('resolves widget family across small/medium/large/extraLarge/accessory sizes', () => {
    expect(widget.resolveWidgetFamily({ family: 'AUTO' }, 'medium')).toBe('medium');
    expect(widget.resolveWidgetFamily({ family: 'AUTO' }, 'large')).toBe('large');
    expect(widget.resolveWidgetFamily({ family: 'AUTO' }, '')).toBe('small');
    expect(widget.resolveWidgetFamily({ family: 'xl' }, 'small')).toBe('extraLarge');

    for (const key of ['small', 'medium', 'large', 'extraLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline']) {
      expect(typeof widget.WIDGET_RENDERERS[key]).toBe('function');
    }
  });
});
