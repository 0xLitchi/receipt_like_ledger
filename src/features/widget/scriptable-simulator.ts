import ledgerWidgetSource from '../../../scriptable-widget/ledger_widget.js?raw';
import type { TagConfig, Transaction, WidgetTheme } from '../../types';

export type SimWidgetFamily = 'small' | 'medium';

export interface ScriptableDevicePreset {
  id: 'iphone-pro-max' | 'iphone-large-icons' | 'iphone-standard';
  label: string;
  screenWidth: number;
  screenHeight: number;
  iosVersion: string;
  small: { width: number; height: number };
  medium: { width: number; height: number };
}

export const SCRIPTABLE_DEVICE_PRESETS: ScriptableDevicePreset[] = [
  {
    id: 'iphone-pro-max',
    label: 'iPhone Pro / Max (364×170)',
    screenWidth: 402,
    screenHeight: 874,
    iosVersion: '26.0',
    small: { width: 170, height: 170 },
    medium: { width: 364, height: 170 },
  },
  {
    id: 'iphone-large-icons',
    label: 'iPhone 大图标模式 (376×178)',
    screenWidth: 420,
    screenHeight: 912,
    iosVersion: '26.0',
    small: { width: 178, height: 178 },
    medium: { width: 376, height: 178 },
  },
  {
    id: 'iphone-standard',
    label: 'iPhone 标准屏 (338×158)',
    screenWidth: 390,
    screenHeight: 844,
    iosVersion: '26.0',
    small: { width: 158, height: 158 },
    medium: { width: 338, height: 158 },
  },
];

export interface SimColor {
  hex: string;
  alpha: number;
}

export interface SimFont {
  name: string;
  size: number;
  weight: number;
  monospaced: boolean;
}

export interface SimSize {
  width: number;
  height: number;
}

export interface SimImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface SimSpacerNode {
  kind: 'spacer';
  length: number | null;
}

export interface SimTextNode {
  kind: 'text';
  text: string;
  font: SimFont | null;
  textColor: SimColor | null;
  lineLimit: number | null;
  minimumScaleFactor: number | null;
  align: 'left' | 'center' | 'right';
}

export interface SimImageNode {
  kind: 'image';
  image: SimImage | null;
  imageSize: SimSize | null;
  cornerRadius: number | null;
}

export interface SimStackNode {
  kind: 'stack';
  layout: 'horizontal' | 'vertical';
  alignContent: 'top' | 'center' | 'bottom';
  spacing: number;
  padding: [number, number, number, number];
  size: SimSize | null;
  backgroundColor: SimColor | null;
  borderColor: SimColor | null;
  borderWidth: number;
  cornerRadius: number;
  children: SimWidgetNode[];
}

export type SimWidgetNode = SimStackNode | SimTextNode | SimImageNode | SimSpacerNode;

export interface SimListWidget {
  kind: 'widget';
  backgroundColor: SimColor | null;
  backgroundImage: SimImage | null;
  padding: [number, number, number, number];
  url: string | null;
  refreshAfterDate: Date | null;
  children: SimWidgetNode[];
}

interface PathOp {
  type: 'roundedRect';
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
  ry: number;
}

class SandboxColor implements SimColor {
  hex: string;
  alpha: number;
  constructor(hex: string, alpha = 1) {
    this.hex = String(hex || '#000000');
    this.alpha = typeof alpha === 'number' ? alpha : 1;
  }
}

class SandboxFont implements SimFont {
  name: string;
  size: number;
  weight: number;
  monospaced: boolean;

  constructor(name: string, size: number, weight?: number, monospaced = false) {
    this.name = String(name || '');
    this.size = Number(size) || 14;
    if (typeof weight === 'number') {
      this.weight = weight;
    } else if (/bold/i.test(this.name)) {
      this.weight = 700;
    } else if (/semibold/i.test(this.name)) {
      this.weight = 600;
    } else if (/medium/i.test(this.name)) {
      this.weight = 500;
    } else {
      this.weight = 400;
    }
    this.monospaced = monospaced;
  }

  static systemFont(size: number) {
    return new SandboxFont('system', size, 400, false);
  }
  static mediumSystemFont(size: number) {
    return new SandboxFont('system', size, 500, false);
  }
  static semiboldSystemFont(size: number) {
    return new SandboxFont('system', size, 600, false);
  }
  static boldSystemFont(size: number) {
    return new SandboxFont('system', size, 700, false);
  }
  static heavySystemFont(size: number) {
    return new SandboxFont('system', size, 800, false);
  }
  static lightSystemFont(size: number) {
    return new SandboxFont('system', size, 300, false);
  }
  static regularMonospacedSystemFont(size: number) {
    return new SandboxFont('mono', size, 400, true);
  }
  static mediumMonospacedSystemFont(size: number) {
    return new SandboxFont('mono', size, 500, true);
  }
  static semiboldMonospacedSystemFont(size: number) {
    return new SandboxFont('mono', size, 600, true);
  }
  static boldMonospacedSystemFont(size: number) {
    return new SandboxFont('mono', size, 700, true);
  }
}

class SandboxSize implements SimSize {
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = Number(width) || 0;
    this.height = Number(height) || 0;
  }
}

class SandboxRect {
  x: number;
  y: number;
  width: number;
  height: number;
  constructor(x: number, y: number, width: number, height: number) {
    this.x = Number(x) || 0;
    this.y = Number(y) || 0;
    this.width = Number(width) || 0;
    this.height = Number(height) || 0;
  }
}

class SandboxPath {
  ops: PathOp[] = [];
  addRoundedRect(rect: SandboxRect, cornerWidth: number, cornerHeight: number) {
    this.ops.push({
      type: 'roundedRect',
      x: rect.x,
      y: rect.y,
      w: rect.width,
      h: rect.height,
      rx: Math.max(0, Number(cornerWidth) || 0),
      ry: Math.max(0, Number(cornerHeight) || 0),
    });
  }
}

function colorToCss(color: SimColor | null | undefined): string {
  if (!color) return 'transparent';
  const hex = color.hex.startsWith('#') ? color.hex : `#${color.hex}`;
  if (color.alpha >= 1) return hex;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${color.alpha})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rx: number,
  ry: number
) {
  const r = Math.max(0, Math.min(rx, ry, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

class SandboxDrawContext {
  size = new SandboxSize(100, 100);
  opaque = false;
  respectScreenScale = true;
  private fillColor: SimColor = new SandboxColor('#000000');
  private pendingPaths: PathOp[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private initialized = false;

  private ensureCanvas() {
    if (this.initialized) return;
    this.initialized = true;
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    const scale = this.respectScreenScale ? 3 : 1;
    canvas.width = Math.max(1, Math.round(this.size.width * scale));
    canvas.height = Math.max(1, Math.round(this.size.height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
    }
    this.canvas = canvas;
    this.ctx = ctx;
  }

  setFillColor(color: SimColor) {
    this.fillColor = color;
  }

  fillRect(rect: SandboxRect) {
    this.ensureCanvas();
    if (!this.ctx) return;
    this.ctx.fillStyle = colorToCss(this.fillColor);
    this.ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  }

  addPath(path: SandboxPath) {
    if (path && Array.isArray(path.ops)) {
      this.pendingPaths.push(...path.ops);
    }
  }

  fillPath() {
    this.ensureCanvas();
    if (this.ctx) {
      this.ctx.fillStyle = colorToCss(this.fillColor);
      for (const op of this.pendingPaths) {
        if (op.type === 'roundedRect') {
          drawRoundedRectPath(this.ctx, op.x, op.y, op.w, op.h, op.rx, op.ry);
          this.ctx.fill();
        }
      }
    }
    this.pendingPaths = [];
  }

  getImage(): SimImage {
    this.ensureCanvas();
    let dataUrl = '';
    if (this.canvas) {
      try {
        dataUrl = this.canvas.toDataURL('image/png');
      } catch {
        dataUrl = '';
      }
    }
    return {
      dataUrl,
      width: this.size.width,
      height: this.size.height,
    };
  }
}

class SandboxText implements SimTextNode {
  readonly kind = 'text' as const;
  text: string;
  font: SimFont | null = null;
  textColor: SimColor | null = null;
  lineLimit: number | null = null;
  minimumScaleFactor: number | null = null;
  align: 'left' | 'center' | 'right' = 'left';

  constructor(text: string) {
    this.text = String(text ?? '');
  }
  leftAlignText() {
    this.align = 'left';
  }
  centerAlignText() {
    this.align = 'center';
  }
  rightAlignText() {
    this.align = 'right';
  }
}

class SandboxImage implements SimImageNode {
  readonly kind = 'image' as const;
  image: SimImage | null;
  imageSize: SimSize | null = null;
  cornerRadius: number | null = null;

  constructor(image: SimImage | null) {
    this.image = image;
  }
}

class SandboxStack implements SimStackNode {
  readonly kind = 'stack' as const;
  // Scriptable WidgetStack 默认横向排列（ListWidget 默认纵向排列）
  layout: 'horizontal' | 'vertical' = 'horizontal';
  alignContent: 'top' | 'center' | 'bottom' = 'top';
  spacing = 0;
  padding: [number, number, number, number] = [0, 0, 0, 0];
  size: SimSize | null = null;
  backgroundColor: SimColor | null = null;
  borderColor: SimColor | null = null;
  borderWidth = 0;
  cornerRadius = 0;
  children: SimWidgetNode[] = [];

  layoutHorizontally() {
    this.layout = 'horizontal';
  }
  layoutVertically() {
    this.layout = 'vertical';
  }
  topAlignContent() {
    this.alignContent = 'top';
  }
  centerAlignContent() {
    this.alignContent = 'center';
  }
  bottomAlignContent() {
    this.alignContent = 'bottom';
  }
  setPadding(top: number, left: number, bottom: number, right: number) {
    this.padding = [top, left, bottom, right];
  }
  addStack() {
    const child = new SandboxStack();
    this.children.push(child);
    return child;
  }
  addText(text: string) {
    const child = new SandboxText(text);
    this.children.push(child);
    return child;
  }
  addImage(image: SimImage | null) {
    const child = new SandboxImage(image);
    this.children.push(child);
    return child;
  }
  addSpacer(length?: number | null) {
    const spacer: SimSpacerNode = {
      kind: 'spacer',
      length: typeof length === 'number' ? length : null,
    };
    this.children.push(spacer);
    return spacer;
  }
}

class SandboxListWidget implements SimListWidget {
  readonly kind = 'widget' as const;
  backgroundColor: SimColor | null = null;
  backgroundImage: SimImage | null = null;
  padding: [number, number, number, number] = [12, 12, 12, 12];
  url: string | null = null;
  refreshAfterDate: Date | null = null;
  children: SimWidgetNode[] = [];

  setPadding(top: number, left: number, bottom: number, right: number) {
    this.padding = [top, left, bottom, right];
  }
  addStack() {
    const child = new SandboxStack();
    this.children.push(child);
    return child;
  }
  addText(text: string) {
    const child = new SandboxText(text);
    this.children.push(child);
    return child;
  }
  addImage(image: SimImage | null) {
    const child = new SandboxImage(image);
    this.children.push(child);
    return child;
  }
  addSpacer(length?: number | null) {
    const spacer: SimSpacerNode = {
      kind: 'spacer',
      length: typeof length === 'number' ? length : null,
    };
    this.children.push(spacer);
    return spacer;
  }
}

interface LoadedLedgerWidgetModule {
  WIDGET_VERSION: string;
  DEFAULT_CONFIG: Record<string, unknown>;
  getWidgetCanvasMetrics: (family: SimWidgetFamily) => { w: number; h: number; smallSide: number };
  getWidgetOuterRadius: (smallSidePt: number) => number;
  buildCategoryMonthlySummary: (
    transactions: unknown[],
    cfg: Record<string, unknown>,
    now?: Date,
    tagConfig?: TagConfig
  ) => {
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
  };
  buildMonthlyCategoryBreakdown: (
    transactions: unknown[],
    cfg: Record<string, unknown>,
    now?: Date,
    tagConfig?: TagConfig
  ) => {
    month: string;
    items: Array<{
      rawKey: string;
      label: string;
      net: number;
      absAmount: number;
      count: number;
      kind: 'expense' | 'income' | 'neutral';
    }>;
    visibleItems: Array<{
      rawKey: string;
      label: string;
      net: number;
      absAmount: number;
      count: number;
      kind: 'expense' | 'income' | 'neutral';
    }>;
    totalCount: number;
    grid: { rows: number; cols: number; capacity: number; labelFont: number; amountFont: number; cellPadX: number };
  };
  renderWidgetByFamily: (family: SimWidgetFamily, ctx: Record<string, unknown>) => SimListWidget;
}

const moduleCache = new Map<string, LoadedLedgerWidgetModule>();

function loadWidgetModuleForPreset(preset: ScriptableDevicePreset): LoadedLedgerWidgetModule {
  const cached = moduleCache.get(preset.id);
  if (cached) return cached;

  const moduleObj: { exports: unknown } = { exports: {} };
  const deviceStub = {
    screenSize: () => new SandboxSize(preset.screenWidth, preset.screenHeight),
    systemVersion: () => preset.iosVersion,
    screenScale: () => 3,
  };

  // eslint-disable-next-line no-new-func
  const factory = new Function(
    'module',
    'exports',
    'ListWidget',
    'Color',
    'Font',
    'Size',
    'Rect',
    'Path',
    'DrawContext',
    'Device',
    ledgerWidgetSource
  );

  factory(
    moduleObj,
    moduleObj.exports,
    SandboxListWidget,
    SandboxColor,
    SandboxFont,
    SandboxSize,
    SandboxRect,
    SandboxPath,
    SandboxDrawContext,
    deviceStub
  );

  const loaded = moduleObj.exports as LoadedLedgerWidgetModule;
  moduleCache.set(preset.id, loaded);
  return loaded;
}

function buildFallbackDemoTransactions(now = new Date()): Transaction[] {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const curYm = `${y}-${String(m).padStart(2, '0')}`;
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const prevYm = `${prevY}-${String(prevM).padStart(2, '0')}`;

  return [
    { id: 'd1', title: '工资', date: `${curYm}-10`, amount: 15800, member: 'A', category: '工资', subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'd2', title: '房租', date: `${curYm}-01`, amount: -3200, member: 'A', category: '住房', subcategory: '房租', ledger: 'Default', tx_type: 'normal' },
    { id: 'd3', title: '聚餐', date: `${curYm}-09`, amount: -1286.5, member: 'A', category: '餐饮', subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'd4', title: '超市', date: `${curYm}-15`, amount: -520, member: 'A', category: '购物', subcategory: '日用', ledger: 'Default', tx_type: 'normal' },
    { id: 'd5', title: '麻将', date: `${curYm}-12`, amount: -287.95, member: 'A', category: '杂项', subcategory: '麻将', ledger: 'Default', tx_type: 'normal' },
    { id: 'd6', title: '打车', date: `${curYm}-14`, amount: -195, member: 'B', category: '交通', subcategory: '打车', ledger: 'Default', tx_type: 'normal' },
    { id: 'dp1', title: '上月工资', date: `${prevYm}-10`, amount: 15000, member: 'A', category: '工资', subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'dp2', title: '上月餐饮', date: `${prevYm}-08`, amount: -1442.5, member: 'A', category: '餐饮', subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'dp3', title: '上月麻将', date: `${prevYm}-16`, amount: -258, member: 'A', category: '杂项', subcategory: '麻将', ledger: 'Default', tx_type: 'normal' },
  ];
}

export interface SimulateLedgerWidgetInput {
  transactions: Transaction[];
  tagConfig: TagConfig;
  theme: WidgetTheme;
  smallCategory?: string;
  devicePresetId?: ScriptableDevicePreset['id'];
  now?: Date;
}

export interface SimulateLedgerWidgetResult {
  version: string;
  preset: ScriptableDevicePreset;
  month: string;
  isFallbackDemo: boolean;
  outerRadius: number;
  small: {
    widget: SimListWidget;
    width: number;
    height: number;
  };
  medium: {
    widget: SimListWidget;
    width: number;
    height: number;
    rows: number;
    items: Array<{ rawKey: string; label: string }>;
  };
}

export function simulateLedgerWidgets({
  transactions,
  tagConfig,
  theme,
  smallCategory = '',
  devicePresetId = 'iphone-pro-max',
  now = new Date(),
}: SimulateLedgerWidgetInput): SimulateLedgerWidgetResult {
  const preset =
    SCRIPTABLE_DEVICE_PRESETS.find((p) => p.id === devicePresetId) ||
    SCRIPTABLE_DEVICE_PRESETS[0];

  const mod = loadWidgetModuleForPreset(preset);
  const nonEmpty = Array.isArray(transactions) && transactions.length > 0;
  const sourceTx = nonEmpty ? transactions : buildFallbackDemoTransactions(now);

  const baseCfg = {
    ...mod.DEFAULT_CONFIG,
    month: 'CURRENT',
    theme,
    tagConfig,
  };

  const breakdown = mod.buildMonthlyCategoryBreakdown(sourceTx, baseCfg, now, tagConfig);
  const isFallbackDemo = !nonEmpty || breakdown.items.length === 0;
  const effectiveTx = isFallbackDemo ? buildFallbackDemoTransactions(now) : sourceTx;
  const effectiveBreakdown = isFallbackDemo
    ? mod.buildMonthlyCategoryBreakdown(effectiveTx, baseCfg, now, tagConfig)
    : breakdown;

  const pickedCategory =
    smallCategory && effectiveBreakdown.items.some((it) => it.rawKey === smallCategory)
      ? smallCategory
      : effectiveBreakdown.items[0]?.rawKey || '餐饮';

  const smallCfg = {
    ...baseCfg,
    category: pickedCategory,
  };
  const summary = mod.buildCategoryMonthlySummary(effectiveTx, smallCfg, now, tagConfig);

  const smallWidget = mod.renderWidgetByFamily('small', {
    transactions: effectiveTx,
    summary,
    breakdown: effectiveBreakdown,
    tagConfig,
    widgetConfig: { theme },
    cfg: smallCfg,
    meta: { isMock: false, fromCache: false },
  });

  const mediumWidget = mod.renderWidgetByFamily('medium', {
    transactions: effectiveTx,
    summary,
    breakdown: effectiveBreakdown,
    tagConfig,
    widgetConfig: { theme },
    cfg: baseCfg,
    meta: { isMock: false, fromCache: false },
  });

  const outerRadius = mod.getWidgetOuterRadius(preset.small.width);

  return {
    version: mod.WIDGET_VERSION,
    preset,
    month: effectiveBreakdown.month,
    isFallbackDemo,
    outerRadius,
    small: {
      widget: smallWidget,
      width: preset.small.width,
      height: preset.small.height,
    },
    medium: {
      widget: mediumWidget,
      width: preset.medium.width,
      height: preset.medium.height,
      rows: effectiveBreakdown.grid.rows,
      items: effectiveBreakdown.items.map((it) => ({ rawKey: it.rawKey, label: it.label })),
    },
  };
}

export { colorToCss };
