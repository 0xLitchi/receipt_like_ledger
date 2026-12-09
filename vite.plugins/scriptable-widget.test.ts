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

interface PlatinumShellMetrics {
  w: number;
  h: number;
  widgetRadius: number;
  outerMargin: number;
  shadowOffset: number;
  frameInset: number;
  outerRadius: number;
  bodyRadius: number;
  padTop: number;
  padLeft: number;
  padBottom: number;
  padRight: number;
  titlebarHeight: number;
  titleCenterY: number;
  titleInsetX: number;
}

interface LcdShellMetrics {
  w: number;
  h: number;
  widgetRadius: number;
  casingPad: number;
  bezelWidth: number;
  lcdRadius: number;
  screenRadius: number;
  innerPadY: number;
  innerPadX: number;
  padTop: number;
  padLeft: number;
  padBottom: number;
  padRight: number;
  contentWidth: number;
}

interface MediumBreakdownItem {
  label: string;
  net: number;
  absAmount: number;
  count: number;
  kind: 'expense' | 'income' | 'neutral';
}

interface MediumBreakdownResult {
  month: string;
  items: MediumBreakdownItem[];
  visibleItems: MediumBreakdownItem[];
  totalCount: number;
  grid: {
    rows: number;
    cols: number;
    capacity: number;
    labelFont: number;
    amountFont: number;
    cellPadX: number;
  };
  rows: (MediumBreakdownItem | null)[][];
}

interface WidgetExports {
  WIDGET_VERSION: string;
  DEFAULT_CONFIG: Record<string, unknown>;
  WIDGET_RENDERERS: Record<string, unknown>;
  run: (loaderConfig?: Record<string, unknown>) => Promise<unknown>;
  normalizeWidgetTheme: (raw?: string) => string;
  normalizeThemePref: (raw?: string) => string;
  resolveWidgetTheme: (cfg?: Record<string, unknown>, serverWidgetConfig?: Record<string, unknown>) => string;
  normalizeTagConfig: (raw?: unknown) => {
    aliases: Record<string, string>;
    summaryLevels: Record<string, 1 | 2>;
  };
  resolveWidgetFamily: (cfg?: Record<string, unknown>, runtimeFamily?: string) => string;
  promptPreviewFamilyIfNeeded: (cfg?: Record<string, unknown>, runtimeFamily?: string) => Promise<string | null>;
  parseWidgetParameter: (rawParam: string, baseConfig?: Record<string, unknown>) => Record<string, unknown>;
  prevYearMonth: (ym: string) => string;
  buildCategoryMonthlySummary: (
    rawTransactions: Record<string, unknown>[],
    cfg: Record<string, unknown>,
    now?: Date,
    tagConfig?: unknown
  ) => WidgetSummary;
  resolveMediumGridSpec: (itemCount: number) => MediumBreakdownResult['grid'];
  buildMonthlyCategoryBreakdown: (
    rawTransactions: Record<string, unknown>[],
    cfg?: Record<string, unknown>,
    now?: Date,
    tagConfig?: unknown
  ) => MediumBreakdownResult;
  renderWidgetByFamily: (family: string, ctx: Record<string, unknown>) => unknown;
  getPlatinumShellMetrics: (family?: string) => PlatinumShellMetrics;
  getLcdShellMetrics: (family?: string) => LcdShellMetrics;
  pickHeroFontSize: (amountText: string) => number;
  formatYen: (amount: number) => string;
  formatSignedYen: (amount: number, kind?: 'expense' | 'income' | 'neutral') => string;
  formatDiffYen: (diff: number) => string;
  splitLeadingEmoji: (rawLabel: string) => { emoji: string; text: string; hasCjk: boolean } | null;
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
    expect(loaderSource).toContain("const WIDGET_PATH = '/scriptable-widget/ledger_widget.js'");
    expect(loaderSource).toContain("const THEME = 'AUTO'");
    expect(loaderSource).not.toContain('const LOADER_CONFIG');
    expect(widget.DEFAULT_CONFIG.fontMono).toBe('DINAlternate-Bold');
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

  it('prompts for Small/Medium preview size when running in Scriptable app with AUTO family', async () => {
    const globals = globalThis as Record<string, unknown>;
    const prevAlert = globals.Alert;
    const prevConfig = globals.config;

    let alertCalls = 0;
    let nextPick = 1;
    class MockAlert {
      title = '';
      message = '';
      actions: string[] = [];
      cancel = '';
      addAction(label: string) {
        this.actions.push(label);
      }
      addCancelAction(label: string) {
        this.cancel = label;
      }
      async presentSheet() {
        alertCalls += 1;
        return nextPick;
      }
    }

    try {
      globals.Alert = MockAlert;
      globals.config = { runsInWidget: false, widgetFamily: '' };

      nextPick = 1;
      expect(await widget.promptPreviewFamilyIfNeeded({ family: 'AUTO' }, '')).toBe('medium');
      nextPick = 0;
      expect(await widget.promptPreviewFamilyIfNeeded({ family: 'AUTO' }, '')).toBe('small');
      nextPick = -1;
      expect(await widget.promptPreviewFamilyIfNeeded({ family: 'AUTO' }, '')).toBeNull();
      expect(alertCalls).toBe(3);

      // Home screen widget skips Alert and uses runtime widgetFamily directly
      globals.config = { runsInWidget: true, widgetFamily: 'medium' };
      expect(await widget.promptPreviewFamilyIfNeeded({ family: 'AUTO' }, 'medium')).toBe('medium');
      expect(alertCalls).toBe(3);
    } finally {
      globals.Alert = prevAlert;
      globals.config = prevConfig;
    }
  });

  it('formats signed amounts with +/- signs and uses 30pt hero font size', () => {
    expect(widget.formatSignedYen(287.95, 'expense')).toBe('-¥287.95');
    expect(widget.formatSignedYen(15000, 'income')).toBe('+¥15,000.00');
    expect(widget.formatSignedYen(0, 'expense')).toBe('¥0.00');
    expect(widget.formatSignedYen(0, 'neutral')).toBe('¥0.00');

    expect(widget.pickHeroFontSize('-¥287.95')).toBe(30);
    expect(widget.pickHeroFontSize('-¥1,286.50')).toBe(30);
    expect(widget.pickHeroFontSize('+¥15,000.00')).toBe(30);
  });

  it('renders small widget with concentric rounded corners, centered title, signed amount, and +2pt label/amount fonts', () => {
    class MockColor {
      hex: string;
      constructor(hex: string) {
        this.hex = hex;
      }
    }
    class MockFont {
      name: string;
      size: number;
      constructor(name: string, size: number) {
        this.name = name;
        this.size = size;
      }
      static systemFont(size: number) {
        return new MockFont('system', size);
      }
      static mediumMonospacedSystemFont(size: number) {
        return new MockFont('mono', size);
      }
    }
    class MockSize {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
    }
    class MockRect {
      x: number;
      y: number;
      width: number;
      height: number;
      constructor(x: number, y: number, width: number, height: number) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
      }
    }
    const roundedPaths: { rect: MockRect; rx: number; ry: number }[] = [];
    class MockPath {
      addRoundedRect(rect: MockRect, rx: number, ry: number) {
        roundedPaths.push({ rect, rx, ry });
      }
    }
    const drawContexts: MockDrawContext[] = [];
    class MockDrawContext {
      size = new MockSize(0, 0);
      opaque = false;
      respectScreenScale = false;
      constructor() {
        drawContexts.push(this);
      }
      setFillColor() {}
      fillRect() {}
      addPath() {}
      fillPath() {}
      getImage() {
        return { size: this.size };
      }
    }
    interface MockNode {
      kind: 'stack' | 'text' | 'spacer' | 'image';
      text?: string;
      font?: MockFont;
      textAlign?: string;
      alignContent?: string;
      backgroundColor?: MockColor;
      backgroundImage?: unknown;
      cornerRadius?: number;
      padding?: number[];
      size?: MockSize;
      imageSize?: MockSize;
      children?: MockNode[];
      addStack?: () => MockNode;
      addText?: (t: string) => MockNode;
      addSpacer?: (len?: number) => MockNode;
      addImage?: (img: unknown) => MockNode;
      layoutHorizontally?: () => void;
      layoutVertically?: () => void;
      topAlignContent?: () => void;
      centerAlignContent?: () => void;
      bottomAlignContent?: () => void;
      centerAlignText?: () => void;
      rightAlignText?: () => void;
      setPadding?: (...p: number[]) => void;
    }
    function createStack(): MockNode {
      const node: MockNode = {
        kind: 'stack',
        children: [],
        addStack() {
          const child = createStack();
          node.children!.push(child);
          return child;
        },
        addText(text: string) {
          const t: MockNode = {
            kind: 'text',
            text,
            centerAlignText() {
              t.textAlign = 'center';
            },
            rightAlignText() {
              t.textAlign = 'right';
            },
          };
          node.children!.push(t);
          return t;
        },
        addSpacer() {
          const sp: MockNode = { kind: 'spacer' };
          node.children!.push(sp);
          return sp;
        },
        addImage() {
          const im: MockNode = { kind: 'image' };
          node.children!.push(im);
          return im;
        },
        layoutHorizontally() {},
        layoutVertically() {},
        topAlignContent() {
          node.alignContent = 'top';
        },
        centerAlignContent() {
          node.alignContent = 'center';
        },
        bottomAlignContent() {
          node.alignContent = 'bottom';
        },
        setPadding(...p: number[]) {
          node.padding = p;
        },
      };
      return node;
    }
    class MockListWidget {
      root = createStack();
      backgroundColor?: MockColor;
      backgroundImage?: unknown;
      url?: string;
      refreshAfterDate?: Date;
      padding?: number[];
      setPadding(...p: number[]) {
        this.padding = p;
      }
      addStack() {
        return this.root.addStack!();
      }
      addSpacer(len?: number) {
        return this.root.addSpacer!(len);
      }
    }

    const globals = globalThis as Record<string, unknown>;
    const prev = {
      Color: globals.Color,
      Font: globals.Font,
      Size: globals.Size,
      Rect: globals.Rect,
      Path: globals.Path,
      DrawContext: globals.DrawContext,
      ListWidget: globals.ListWidget,
      Device: globals.Device,
    };

    try {
      globals.Color = MockColor;
      globals.Font = MockFont;
      globals.Size = MockSize;
      globals.Rect = MockRect;
      globals.Path = MockPath;
      globals.DrawContext = MockDrawContext;
      globals.ListWidget = MockListWidget;
      globals.Device = {
        screenSize: () => ({ width: 440, height: 956 }),
        systemVersion: () => '26.1',
      };

      const freshWidget = loadWidgetModule();
      const metrics = freshWidget.getPlatinumShellMetrics('small');
      expect(metrics.outerRadius).toBe(metrics.widgetRadius - metrics.outerMargin);
      expect(metrics.bodyRadius).toBe(metrics.outerRadius - metrics.frameInset);
      expect(metrics.bodyRadius).toBeGreaterThanOrEqual(15);

      const rendered = freshWidget.renderWidgetByFamily('small', {
        summary: {
          month: '2026-11',
          prevMonth: '2026-10',
          prevMonthLabel: '10月',
          displayCategory: '杂项/麻将',
          currentTotal: 287.95,
          prevTotal: 258.0,
          diff: 29.95,
          currentCount: 24,
          prevCount: 20,
          kind: 'expense',
        },
        cfg: { refreshMinutes: 30, theme: 'platinum' },
        meta: {},
      }) as MockListWidget;

      expect(drawContexts.length).toBe(1);
      expect(drawContexts[0].respectScreenScale).toBe(true);
      expect(roundedPaths.length).toBeGreaterThanOrEqual(5);
      expect(roundedPaths[0].rx).toBe(metrics.outerRadius);

      // Titlebar centered with symmetric padding + leading/trailing spacers
      const titlebar = rendered.root.children![0];
      expect(titlebar.padding?.[1]).toBe(titlebar.padding?.[3]);
      expect(titlebar.children?.[0].kind).toBe('spacer');
      expect(titlebar.children?.[2].kind).toBe('spacer');
      const titleBadge = titlebar.children?.[1];
      const titleTextNode = titleBadge?.children?.[0];
      expect(titleTextNode?.text).toBe('2026-11');
      expect(titleTextNode?.textAlign).toBe('center');

      // Body uses concentric rounded corner radius
      const body = rendered.root.children![2];
      expect(body.cornerRadius).toBe(metrics.bodyRadius);

      // Collect all text nodes inside body
      const texts: MockNode[] = [];
      const walk = (n: MockNode) => {
        if (n.kind === 'text') texts.push(n);
        for (const c of n.children || []) walk(c);
      };
      walk(body);

      const catNode = texts.find((t) => t.text === '杂项/麻将');
      const heroNode = texts.find((t) => t.text === '-¥287.95');
      const diffNode = texts.find((t) => t.text === '+¥29.95');

      expect(catNode?.font?.size).toBe(14.5);
      expect(heroNode?.font?.size).toBe(30);
      expect(diffNode?.font?.size).toBe(12);

      // Theme parsing from loader config and parameter override
      expect(freshWidget.parseWidgetParameter('', { theme: 'lcd' }).theme).toBe('lcd');
      expect(freshWidget.parseWidgetParameter('餐饮', { theme: 'lcd' }).theme).toBe('lcd');
      expect(freshWidget.parseWidgetParameter('theme=platinum', { theme: 'lcd' }).theme).toBe('platinum');
      expect(freshWidget.normalizeWidgetTheme('C')).toBe('lcd');

      // Scheme C (LCD · L1 Soft Sage) rendering: native concentric bezel + screen stacks, centered month, NO LEDGER·LCD text
      const lcdMetrics = freshWidget.getLcdShellMetrics('small');
      expect(lcdMetrics.lcdRadius).toBe(lcdMetrics.widgetRadius - lcdMetrics.casingPad);
      expect(lcdMetrics.screenRadius).toBe(lcdMetrics.lcdRadius - lcdMetrics.bezelWidth);

      const lcdRendered = freshWidget.renderWidgetByFamily('small', {
        summary: {
          month: '2026-11',
          prevMonth: '2026-10',
          prevMonthLabel: '10月',
          displayCategory: '杂项/麻将',
          currentTotal: 287.95,
          prevTotal: 258.0,
          diff: 29.95,
          currentCount: 24,
          prevCount: 20,
          kind: 'expense',
        },
        cfg: { refreshMinutes: 30, theme: 'lcd' },
        meta: {},
      }) as MockListWidget;

      // 外壳四边严格等宽，内框与内屏同心圆角（L1 轻盈豆绿 #dce6cd）
      expect(lcdRendered.padding).toEqual([
        lcdMetrics.casingPad,
        lcdMetrics.casingPad,
        lcdMetrics.casingPad,
        lcdMetrics.casingPad,
      ]);
      const lcdBezel = lcdRendered.root.children![0];
      expect(lcdBezel.cornerRadius).toBe(lcdMetrics.lcdRadius);
      const lcdScreen = lcdBezel.children![0];
      expect(lcdScreen.cornerRadius).toBe(lcdMetrics.screenRadius);
      expect(lcdScreen.backgroundColor?.hex).toBe('#dce6cd');

      const lcdTexts: MockNode[] = [];
      const walkLcd = (n: MockNode) => {
        if (n.kind === 'text') lcdTexts.push(n);
        for (const c of n.children || []) walkLcd(c);
      };
      walkLcd(lcdRendered.root);

      expect(lcdTexts.some((t) => /LEDGER|LCD/i.test(t.text || ''))).toBe(false);
      expect(lcdTexts.find((t) => t.text === '2026-11')?.textAlign).toBe('center');
      expect(lcdTexts.find((t) => t.text === '杂项/麻将')?.font?.size).toBe(14.5);
      expect(lcdTexts.find((t) => t.text === '-¥287.95')?.font?.size).toBe(30);
      expect(lcdTexts.find((t) => t.text === '24笔')).toBeDefined();
      expect(lcdTexts.find((t) => t.text === '较10月')).toBeDefined();
      expect(lcdTexts.find((t) => t.text === '+¥29.95')?.font?.size).toBe(12);

      // Medium widget dynamic grid sizing (2x2 to 2x5) + |amount| desc left-to-right sorting + tag config
      expect(freshWidget.resolveMediumGridSpec(1).rows).toBe(2);
      expect(freshWidget.resolveMediumGridSpec(4).rows).toBe(2);
      expect(freshWidget.resolveMediumGridSpec(5).rows).toBe(3);
      expect(freshWidget.resolveMediumGridSpec(6).rows).toBe(3);
      expect(freshWidget.resolveMediumGridSpec(7).rows).toBe(4);
      expect(freshWidget.resolveMediumGridSpec(8).rows).toBe(4);
      expect(freshWidget.resolveMediumGridSpec(9).rows).toBe(5);
      expect(freshWidget.resolveMediumGridSpec(12).rows).toBe(5);

      const decTxs = [
        { id: '1', date: '2026-12-01', amount: -3200, category: '住房', subcategory: '房租', ledger: 'Default' },
        { id: '2', date: '2026-12-02', amount: 15800, category: '工资', subcategory: '', ledger: 'Default' },
        { id: '3', date: '2026-12-03', amount: -287.95, category: '杂项', subcategory: '麻将', ledger: 'Default' },
        { id: '4', date: '2026-12-04', amount: -420, category: '餐饮', subcategory: '聚餐', ledger: 'Default' },
        { id: '5', date: '2026-12-05', amount: -88, category: '餐饮', subcategory: '咖啡', ledger: 'Default' },
        { id: '6', date: '2026-12-06', amount: -520, category: '交通', subcategory: '高铁', ledger: 'Default' },
        { id: '7', date: '2026-11-28', amount: -9999, category: '上月', subcategory: '', ledger: 'Default' },
        { id: '8', date: '2026-12-07', amount: 5000, category: '转账', subcategory: '内部', ledger: 'Default', to_ledger: '储蓄', tx_type: 'transfer' },
      ];
      const tagCfg = {
        aliases: { '杂项/麻将': '麻将', '餐饮/咖啡': '咖啡' },
        summaryLevels: { 杂项: 2, 餐饮: 2 },
      };
      const breakdown = freshWidget.buildMonthlyCategoryBreakdown(
        decTxs,
        { month: 'CURRENT', ledger: 'ALL', type: 'ALL' },
        new Date('2026-12-07T08:00:00Z'),
        tagCfg
      );
      expect(breakdown.month).toBe('2026-12');
      // 6 non-transfer categories in 2026-12 -> 2x3 grid
      expect(breakdown.grid.rows).toBe(3);
      expect(breakdown.grid.cols).toBe(2);
      // Sorted by |amount| descending, left to right:
      // Row 0: 工资 (+15800), 住房 (-3200)
      // Row 1: 交通 (-520), 餐饮/聚餐 (-420)
      // Row 2: 麻将 (-287.95), 咖啡 (-88)
      expect(breakdown.rows.map((r) => r.map((c) => c?.label))).toEqual([
        ['工资', '住房'],
        ['交通', '餐饮/聚餐'],
        ['麻将', '咖啡'],
      ]);

      // Render medium widget in LCD and Platinum themes
      const medLcd = freshWidget.renderWidgetByFamily('medium', {
        transactions: decTxs,
        breakdown,
        tagConfig: tagCfg,
        cfg: { refreshMinutes: 30, theme: 'lcd' },
        meta: {},
      }) as MockListWidget;
      const medLcdTexts: string[] = [];
      const walkMed = (n: MockNode) => {
        if (n.kind === 'text' && n.text) medLcdTexts.push(n.text);
        for (const c of n.children || []) walkMed(c);
      };
      walkMed(medLcd.root);
      expect(medLcdTexts).toContain('2026-12');
      expect(medLcdTexts).toContain('工资');
      expect(medLcdTexts).toContain('+¥15,800.00');
      expect(medLcdTexts).toContain('麻将');
      expect(medLcdTexts).toContain('-¥287.95');
      expect(medLcdTexts.some((t) => /LEDGER|LCD/i.test(t))).toBe(false);

      const medPlat = freshWidget.renderWidgetByFamily('medium', {
        transactions: decTxs,
        breakdown,
        tagConfig: tagCfg,
        cfg: { refreshMinutes: 30, theme: 'platinum' },
        meta: {},
      }) as MockListWidget;
      const medPlatTexts: string[] = [];
      const walkPlat = (n: MockNode) => {
        if (n.kind === 'text' && n.text) medPlatTexts.push(n.text);
        for (const c of n.children || []) walkPlat(c);
      };
      walkPlat(medPlat.root);
      expect(medPlatTexts).toContain('2026-12');
      expect(medPlatTexts).toContain('住房');
      expect(medPlatTexts).toContain('-¥3,200.00');

      // AUTO theme follows server widgetConfig; explicit theme overrides server
      expect(freshWidget.resolveWidgetTheme({ theme: 'AUTO' }, { theme: 'paper' })).toBe('paper');
      expect(freshWidget.resolveWidgetTheme({ theme: 'AUTO' }, { theme: 'bento' })).toBe('bento');
      expect(freshWidget.resolveWidgetTheme({ theme: 'lcd' }, { theme: 'paper' })).toBe('lcd');
      expect(freshWidget.resolveWidgetTheme({ theme: 'AUTO' }, undefined)).toBe('bento');

      // Render Bento & Paper themes (Small + Medium) with DINAlternate-Bold font
      for (const theme of ['bento', 'paper']) {
        const sm = freshWidget.renderWidgetByFamily('small', {
          summary: {
            month: '2026-12',
            prevMonth: '2026-11',
            prevMonthLabel: '11月',
            displayCategory: '麻将',
            currentTotal: 287.95,
            prevTotal: 258.0,
            diff: 29.95,
            currentCount: 24,
            prevCount: 20,
            kind: 'expense',
          },
          cfg: { baseUrl: 'https://demo.pages.dev', refreshMinutes: 30, theme: 'AUTO' },
          widgetConfig: { theme },
          meta: {},
        }) as MockListWidget;
        expect(sm.url).toBeUndefined();
        const smNodes: MockNode[] = [];
        const walkSm = (n: MockNode) => {
          if (n.kind === 'text') smNodes.push(n);
          for (const c of n.children || []) walkSm(c);
        };
        walkSm(sm.root);
        expect(smNodes.find((t) => t.text === '麻将')).toBeDefined();
        expect(smNodes.find((t) => t.text === '-¥287.95')?.font?.name).toBe('DINAlternate-Bold');

        const md = freshWidget.renderWidgetByFamily('medium', {
          transactions: decTxs,
          breakdown,
          tagConfig: tagCfg,
          cfg: { baseUrl: 'https://demo.pages.dev', refreshMinutes: 30, theme: 'AUTO' },
          widgetConfig: { theme },
          meta: {},
        }) as MockListWidget;
        expect(md.url).toBeUndefined();
        const mdNodes: MockNode[] = [];
        const walkMd = (n: MockNode) => {
          if (n.kind === 'text' && n.text) mdNodes.push(n);
          for (const c of n.children || []) walkMd(c);
        };
        walkMd(md.root);
        const mdTexts = mdNodes.map((n) => n.text!);
        expect(mdTexts).toContain('2026-12');
        expect(mdTexts.some((t) => t.includes('分类汇总'))).toBe(false);
        expect(mdTexts).toContain('工资');
        expect(mdTexts).toContain('+¥15,800.00');
        expect(mdTexts).toContain('麻将');
        // D3 方案：2x3 时金额字号为 10pt
        expect(mdNodes.find((n) => n.text === '+¥15,800.00')?.font?.size).toBe(10);

        // Medium 单元格必须使用弹性宽度 width=0，确保在所有机型和大图标模式下严格 50/50 居中
        const cellStacks: MockNode[] = [];
        const walkCells = (n: MockNode) => {
          if (
            n.kind === 'stack' &&
            n.children?.some((c) => c.kind === 'text' && c.text === '工资')
          ) {
            cellStacks.push(n);
          }
          for (const c of n.children || []) walkCells(c);
        };
        walkCells(md.root);
        expect(cellStacks.length).toBe(1);
        expect(cellStacks[0]?.size?.width).toBe(0);
        expect((cellStacks[0]?.size?.height ?? 0) > 0).toBe(true);
      }

      // 前缀 Emoji 标签拆分与底部齐平补偿：纯英文（Trip Trip）上抬幅度应大于中文（麻将），纯文字不拆分
      expect(freshWidget.splitLeadingEmoji('💳账单')).toEqual({
        emoji: '💳',
        text: '账单',
        hasCjk: true,
      });
      expect(freshWidget.splitLeadingEmoji('🚢Trip Trip')).toEqual({
        emoji: '🚢',
        text: 'Trip Trip',
        hasCjk: false,
      });
      expect(freshWidget.splitLeadingEmoji('🀄 麻将')).toEqual({
        emoji: '🀄',
        text: '麻将',
        hasCjk: true,
      });
      expect(freshWidget.splitLeadingEmoji('杂项/其它')).toBeNull();
      expect(freshWidget.splitLeadingEmoji('🀄')).toBeNull();

      const emojiTxs = [
        { date: '2026-12-01', amount: -3870.72, category: '账单', subcategory: '', ledger: 'Default', tx_type: 'normal' },
        { date: '2026-12-02', amount: 1900.0, category: '杂项', subcategory: '其它', ledger: 'Default', tx_type: 'normal' },
        { date: '2026-12-03', amount: -1785.0, category: '旅游', subcategory: '', ledger: 'Default', tx_type: 'normal' },
        { date: '2026-12-04', amount: -575.0, category: '杂项', subcategory: '麻将', ledger: 'Default', tx_type: 'normal' },
      ];
      const emojiTagCfg = {
        aliases: { 账单: '💳账单', 旅游: '🚢Trip Trip', '杂项/麻将': '🀄 麻将' },
        summaryLevels: { 杂项: 2 },
      };
      const emojiBreakdown = freshWidget.buildMonthlyCategoryBreakdown(
        emojiTxs,
        { ledger: 'ALL', member: 'ALL' },
        new Date(2026, 11, 8),
        emojiTagCfg
      );
      const emojiMd = freshWidget.renderWidgetByFamily('medium', {
        transactions: emojiTxs,
        breakdown: emojiBreakdown,
        tagConfig: emojiTagCfg,
        cfg: { baseUrl: 'https://demo.pages.dev', refreshMinutes: 30, theme: 'AUTO' },
        widgetConfig: { theme: 'lcd', fontSizes: { medium2x2: { labelFont: 16, amountFont: 13 } } },
        meta: {},
      }) as MockListWidget;

      const alignedRows: MockNode[] = [];
      const walkAligned = (n: MockNode) => {
        if (n.kind === 'stack' && n.alignContent === 'bottom') {
          alignedRows.push(n);
        }
        for (const c of n.children || []) walkAligned(c);
      };
      walkAligned(emojiMd.root);
      // 3 个带 Emoji 的标签（💳账单、🚢Trip Trip、🀄 麻将）均拆为底部对齐子栈；杂项/其它保持单文本节点
      expect(alignedRows.length).toBe(3);
      const tripRow = alignedRows.find((r) =>
        r.children?.some((c) => c.kind === 'text' && c.text === 'Trip Trip')
      );
      const mjRow = alignedRows.find((r) =>
        r.children?.some((c) => c.kind === 'text' && c.text === '麻将')
      );
      expect(tripRow).toBeDefined();
      expect(mjRow).toBeDefined();
      const tripEmojiWrap = tripRow!.children![0];
      const mjEmojiWrap = mjRow!.children![0];
      // Emoji 字号按 0.80× 缩小（16 * 0.8 = 13），并施加底部 padding 上抬，拉丁文上抬大于中文
      expect(tripEmojiWrap.children?.[0]?.font?.size).toBe(13);
      expect(mjEmojiWrap.children?.[0]?.font?.size).toBe(13);
      expect((tripEmojiWrap.padding?.[2] ?? 0) > (mjEmojiWrap.padding?.[2] ?? 0)).toBe(true);
      expect((mjEmojiWrap.padding?.[2] ?? 0) > 0).toBe(true);
    } finally {
      Object.assign(globals, prev);
    }
  });
});
