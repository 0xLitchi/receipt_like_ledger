// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: receipt;

/* LEDGER_WIDGET_MODULE v1.4.8 */
/**
 * 小票记账本 (Receipt Like Ledger) — iOS Scriptable 桌面小组件（Small 2×2 & Medium 4×2）
 *
 * 支持 4 套主题：bento（轻灰便当卡片）/ paper（暖纸极简账本）/ lcd（复古 LCD 掌机）/ platinum（经典 Platinum）
 * 字体方案：DIN Alternate Bold 金融数字 + 系统苹方（iOS 原生内置，无需额外安装字体）
 *
 * 推荐通过 ledger_widget_loader.js 从 Cloudflare Pages 自动拉取最新版本运行，
 * loader 中设置 const THEME = 'AUTO' 时自动跟随后台「iOS Widget」所选主题。
 *
 * Parameter 覆盖语法（多个条件用 ; / & / 换行分隔）：
 *   直接填分类名：
 *     餐饮
 *     餐饮,咖啡
 *     杂项/麻将
 *   或使用键值覆盖：
 *     category=餐饮;ledger=Default
 *     category=餐饮,外卖;label=吃喝;month=2026-11
 *     category=工资;type=INCOME;theme=paper
 */

const WIDGET_VERSION = '1.4.8';

const DEFAULT_CONFIG = {
  // Cloudflare Pages 部署地址（支持直接粘贴带 ?token= 的访问链接）
  baseUrl: '',
  // 可选：Cloudflare 环境变量 ACCESS_TOKEN（GET /api/transactions?token=...）
  accessToken: '',
  // 可选：管理员会话 token（请求头 X-Admin-Token）
  adminToken: '',
  // 可选：管理员密码（请求头 X-Admin-Password）
  adminPassword: '',
  // 统计分类：支持单个分类（如 '餐饮' / '杂项/麻将'）、多分类合并（'餐饮,咖啡'）或 'ALL'
  category: '餐饮',
  // 可选：自定义左上角徽章显示名（留空时自动使用 category）
  label: '',
  // 默认账本：'ALL'（全部账本）| 'Default' | 具体账本名
  ledger: 'ALL',
  // 可选：成员过滤：'ALL' | 具体成员名
  member: 'ALL',
  // 默认月份：'CURRENT'（当前自然月）| 'LATEST'（最新有数据月份）| 'YYYY-MM'
  month: 'CURRENT',
  // 明细类型：'ALL'（按类目净额自动识别收支，与网页端分类汇总一致）| 'EXPENSE' | 'INCOME'
  type: 'ALL',
  // 组件尺寸：'AUTO'（自动跟随桌面组件尺寸 config.widgetFamily）| 'small' | 'medium' | 'large' | 'extraLarge'
  family: 'AUTO',
  // 视觉主题：'AUTO'（跟随后台 iOS Widget 设置）| 'bento' | 'paper' | 'lcd' | 'platinum'
  theme: 'AUTO',
  // 字体方案 2：中文默认走 iOS 系统苹方（留空即可），数字/金额默认使用 iOS 原生 DINAlternate-Bold
  fontUi: '',
  fontMono: 'DINAlternate-Bold',
  // 建议系统刷新间隔（分钟）
  refreshMinutes: 30,
  // 请求超时时间（秒）
  requestTimeoutSeconds: 10,
  // 未配置 baseUrl 时展示演示数据，方便直接预览
  useMockOnUnconfigured: true,
};

// ============================================================================
// 1. 视觉常量（4 套主题调色板）
// ============================================================================

const HEX = {
  black: '#262626',
  white: '#ffffff',
  g100: '#f6f6f6',
  g200: '#eeeeee',
  g300: '#dddddd',
  g400: '#cccccc',
  g600: '#999999',
  g700: '#808080',
  g800: '#666666',
  hl: '#333399',
  lav: '#ccccff',
  income: '#c22525', // 收入红 / 增加
  expense: '#15803d', // 支出绿 / 减少
  // Medium 雾感低饱和柔浅金额色（D3）
  mediumIncome: '#db9b9b',
  mediumExpense: '#85ad96',
  stripeDark: '#777777',
  // 方案 2：轻灰便当卡片（Soft Bento）
  bentoBg: '#eef0f4',
  bentoTile: '#ffffff',
  bentoTileEmpty: '#f5f6f9',
  bentoPillBg: '#f1f5f9',
  bentoInk: '#0f172a',
  bentoInkSub: '#64748b',
  bentoMuted: '#94a3b8',
  // 方案 3：暖纸极简账本（Warm Paper）
  paperBg: '#faf7f0',
  paperRule: '#e7e0d2',
  paperGridRule: '#ece6da',
  paperDash: '#d6cfc0',
  paperInk: '#1c1917',
  paperInkSub: '#78716c',
  paperMuted: '#a8a29e',
  // 方案 C：复古 LCD 掌机（L1 · 轻盈豆绿 Soft Sage LCD）
  lcdCaseTop: '#efede8',
  lcdCaseBottom: '#dfdcd3',
  lcdBevelHi: '#f8f7f3',
  lcdBezel: '#7b876f',
  lcdShadow: '#c5d1b4',
  lcdBg: '#dce6cd',
  lcdDot: '#cedbbf',
  lcdRule: '#aebda0',
  lcdDash: '#8fa080',
  lcdInk: '#1d2b16',
  lcdInkSub: '#435436',
  lcdPillBg: '#2c3d22',
  lcdPillFg: '#e3ecd6',
  lcdDiffUp: '#8f3028',
  lcdDiffDown: '#266134',
};

const VALID_TYPES = new Set(['ALL', 'EXPENSE', 'INCOME']);

const DEFAULT_THEME = 'bento';

const THEME_ALIASES = {
  bento: 'bento',
  '2': 'bento',
  paper: 'paper',
  warm: 'paper',
  '3': 'paper',
  lcd: 'lcd',
  c: 'lcd',
  retro: 'lcd',
  pocket: 'lcd',
  platinum: 'platinum',
  classic: 'platinum',
  mac: 'platinum',
};

function normalizeWidgetTheme(raw, fallback = DEFAULT_THEME) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key || key === 'auto') return fallback;
  return THEME_ALIASES[key] || fallback;
}

function normalizeThemePref(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key || key === 'auto') return 'AUTO';
  return THEME_ALIASES[key] || 'AUTO';
}

const DEFAULT_WIDGET_FONT_SIZES = {
  small: { labelFont: 14.5, amountFont: 30 },
  medium2x2: { labelFont: 13, amountFont: 10.5 },
  medium2x3: { labelFont: 12, amountFont: 10 },
  medium2x4: { labelFont: 11, amountFont: 9.5 },
  medium2x5: { labelFont: 10, amountFont: 9 },
};

const WIDGET_FONT_SIZE_BOUNDS = {
  small: { label: [8, 24], amount: [14, 42] },
  medium2x2: { label: [7, 20], amount: [7, 20] },
  medium2x3: { label: [7, 20], amount: [7, 20] },
  medium2x4: { label: [7, 20], amount: [7, 20] },
  medium2x5: { label: [7, 20], amount: [7, 20] },
};

function cloneDefaultWidgetFontSizes() {
  return {
    small: { ...DEFAULT_WIDGET_FONT_SIZES.small },
    medium2x2: { ...DEFAULT_WIDGET_FONT_SIZES.medium2x2 },
    medium2x3: { ...DEFAULT_WIDGET_FONT_SIZES.medium2x3 },
    medium2x4: { ...DEFAULT_WIDGET_FONT_SIZES.medium2x4 },
    medium2x5: { ...DEFAULT_WIDGET_FONT_SIZES.medium2x5 },
  };
}

function clampFontSize(raw, fallback, bounds) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(bounds[1], Math.max(bounds[0], n));
  return Math.round(clamped * 2) / 2;
}

function normalizeWidgetFontSizes(raw) {
  const out = cloneDefaultWidgetFontSizes();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  for (const key of ['small', 'medium2x2', 'medium2x3', 'medium2x4', 'medium2x5']) {
    const item = raw[key];
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      out[key] = {
        labelFont: clampFontSize(
          item.labelFont,
          DEFAULT_WIDGET_FONT_SIZES[key].labelFont,
          WIDGET_FONT_SIZE_BOUNDS[key].label
        ),
        amountFont: clampFontSize(
          item.amountFont,
          DEFAULT_WIDGET_FONT_SIZES[key].amountFont,
          WIDGET_FONT_SIZE_BOUNDS[key].amount
        ),
      };
    }
  }
  return out;
}

function normalizeWidgetConfig(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) return { theme: DEFAULT_THEME, fontSizes: cloneDefaultWidgetFontSizes() };
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { theme: normalizeWidgetTheme(trimmed), fontSizes: cloneDefaultWidgetFontSizes() };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { theme: DEFAULT_THEME, fontSizes: cloneDefaultWidgetFontSizes() };
  }
  return {
    theme: normalizeWidgetTheme(parsed.theme),
    fontSizes: normalizeWidgetFontSizes(parsed.fontSizes),
  };
}

function resolveSmallFontSpec(widgetConfig) {
  return normalizeWidgetConfig(widgetConfig).fontSizes.small;
}

/**
 * 解析最终生效主题：
 * 桌面 Parameter (cfg.theme 非 AUTO) / Loader 显式配置 > 后台 widget_config.theme > 默认 'bento'
 */
function resolveWidgetTheme(cfg, serverWidgetConfig) {
  const pref = normalizeThemePref(cfg?.theme);
  if (pref !== 'AUTO') return pref;
  if (serverWidgetConfig && serverWidgetConfig.theme) {
    return normalizeWidgetTheme(serverWidgetConfig.theme);
  }
  return DEFAULT_THEME;
}

const FAMILY_ALIASES = {
  s: 'small',
  small: 'small',
  m: 'medium',
  medium: 'medium',
  l: 'large',
  large: 'large',
  xl: 'extraLarge',
  extralarge: 'extraLarge',
  extra_large: 'extraLarge',
  accessorycircular: 'accessoryCircular',
  accessoryrectangular: 'accessoryRectangular',
  accessoryinline: 'accessoryInline',
};

function normalizeWidgetFamily(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key || key === 'auto') return '';
  return FAMILY_ALIASES[key] || '';
}

function resolveWidgetFamily(cfg, runtimeFamily) {
  const explicit = normalizeWidgetFamily(cfg?.family);
  if (explicit) return explicit;
  const detected = normalizeWidgetFamily(runtimeFamily);
  if (detected) return detected;
  return 'small';
}

const colorCache = new Map();
function col(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    c = new Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}

let activeFontUi = DEFAULT_CONFIG.fontUi;
let activeFontMono = DEFAULT_CONFIG.fontMono;

function uiFont(size, weight = 'regular') {
  if (activeFontUi) return new Font(activeFontUi, size);
  if (weight === 'semibold' && typeof Font.semiboldSystemFont === 'function') {
    return Font.semiboldSystemFont(size);
  }
  if (weight === 'medium' && typeof Font.mediumSystemFont === 'function') {
    return Font.mediumSystemFont(size);
  }
  return Font.systemFont(size);
}

function monoFont(size) {
  return activeFontMono ? new Font(activeFontMono, size) : Font.mediumMonospacedSystemFont(size);
}

const LEADING_EMOJI_RE =
  /^((?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*))(\s*)(.+)$/u;
const HAS_CJK_RE = /[\u3000-\u9FFF\uF900-\uFAFF]/;

/**
 * 拆分标签开头的 Emoji 与后续文字（如 "🚢Trip Trip" / "🀄 麻将" / "💳账单"）。
 * 纯文字或纯 Emoji 返回 null。
 */
function splitLeadingEmoji(rawLabel) {
  const str = String(rawLabel || '');
  const match = str.match(LEADING_EMOJI_RE);
  if (!match) return null;
  const emoji = match[1];
  const text = match[3].trim();
  if (!emoji || !text) return null;
  return {
    emoji,
    text,
    hasCjk: HAS_CJK_RE.test(text),
  };
}

/**
 * 渲染分类标签文本：
 * Apple Color Emoji 在 iOS CoreText 中会下沉到基线以下（descender 区）且实际高度明显大于同行文字，
 * 直接放在同一个 WidgetText 内会导致 🚢/🀄 等贴边 Emoji 下缘明显低于旁边文字。
 * 拆分后按 0.80× 字号独立渲染，并在底部对齐行内微幅上抬，使 Emoji 与文字下边保持水平齐平。
 */
function addAlignedLabel(
  parent,
  label,
  { fontSize, weight = 'regular', colorHex, minimumScaleFactor = 0.7 }
) {
  const parts = splitLeadingEmoji(label);
  if (!parts) {
    const t = parent.addText(String(label || ''));
    t.font = uiFont(fontSize, weight);
    t.textColor = col(colorHex);
    t.lineLimit = 1;
    t.minimumScaleFactor = minimumScaleFactor;
    return t;
  }

  const emojiFontSize = Math.max(8, Math.round(fontSize * 0.8 * 2) / 2);
  // CJK 底边高于行框底沿约 0.11×S，纯拉丁基线高于行框底沿约 0.21×S
  const liftPt = Math.round(fontSize * (parts.hasCjk ? 0.13 : 0.21) * 2) / 2;
  const gap = Math.max(2, Math.round(fontSize * 0.16 * 2) / 2);

  const row = parent.addStack();
  row.layoutHorizontally();
  row.bottomAlignContent();
  row.spacing = gap;

  const emojiWrap = row.addStack();
  emojiWrap.setPadding(0, 0, liftPt, 0);
  const emojiNode = emojiWrap.addText(parts.emoji);
  emojiNode.font = uiFont(emojiFontSize, weight);
  emojiNode.lineLimit = 1;

  const textNode = row.addText(parts.text);
  textNode.font = uiFont(fontSize, weight);
  textNode.textColor = col(colorHex);
  textNode.lineLimit = 1;
  textNode.minimumScaleFactor = minimumScaleFactor;

  return row;
}

// ============================================================================
// 2. 配置解析与 URL 规范化
// ============================================================================

function normalizeConfigUrls(cfg) {
  const raw = String(cfg.baseUrl || '').trim();
  if (!raw) return { ...cfg, baseUrl: '' };

  const withoutHash = raw.split('#')[0];
  const qIdx = withoutHash.indexOf('?');
  let cleanBase = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const queryStr = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : '';

  cleanBase = cleanBase
    .replace(/\/api\/transactions\/?$/i, '')
    .replace(/\/scriptable-widget\/ledger_widget\.js\/?$/i, '')
    .replace(/\/+$/, '');

  let accessToken = String(cfg.accessToken || '').trim();
  let adminToken = String(cfg.adminToken || '').trim();

  if (queryStr) {
    for (const part of queryStr.split('&')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const k = decodeURIComponent(part.slice(0, eq)).trim().toLowerCase();
      const v = decodeURIComponent(part.slice(eq + 1)).trim();
      if (!v) continue;
      if (!accessToken && (k === 'token' || k === 'access_token')) {
        accessToken = v;
      } else if (!adminToken && k === 'admin_token') {
        adminToken = v;
      }
    }
  }

  return {
    ...cfg,
    baseUrl: cleanBase,
    accessToken,
    adminToken,
  };
}

function parseWidgetParameter(rawParam, baseConfig) {
  const cfg = { ...DEFAULT_CONFIG, ...(baseConfig || {}) };
  cfg.theme = normalizeThemePref(cfg.theme);
  const raw = String(rawParam || '').trim();
  if (!raw) return normalizeConfigUrls(cfg);

  const tokens = raw
    .split(/[;&\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const eqIdx = token.indexOf('=');
    if (eqIdx > 0) {
      const k = token.slice(0, eqIdx).trim().toLowerCase();
      const v = token.slice(eqIdx + 1).trim();
      if (!v) continue;
      if (k === 'url' || k === 'baseurl' || k === 'base_url') {
        cfg.baseUrl = v;
      } else if (k === 'token' || k === 'accesstoken' || k === 'access_token') {
        cfg.accessToken = v;
      } else if (k === 'admintoken' || k === 'admin_token') {
        cfg.adminToken = v;
      } else if (k === 'adminpassword' || k === 'admin_password') {
        cfg.adminPassword = v;
      } else if (k === 'cat' || k === 'category' || k === 'categories') {
        cfg.category = v;
      } else if (k === 'label' || k === 'title' || k === 'name') {
        cfg.label = v;
      } else if (k === 'ledger' || k === 'book') {
        cfg.ledger = v.toUpperCase() === 'ALL' ? 'ALL' : v;
      } else if (k === 'member' || k === 'tag') {
        cfg.member = v.toUpperCase() === 'ALL' ? 'ALL' : v;
      } else if (k === 'month' || k === 'ym') {
        const up = v.toUpperCase();
        cfg.month = up === 'CURRENT' || up === 'LATEST' ? up : v;
      } else if (k === 'type' || k === 'filter') {
        const up = v.toUpperCase();
        if (VALID_TYPES.has(up)) cfg.type = up;
      } else if (k === 'size' || k === 'family' || k === 'widgetfamily') {
        cfg.family = v.toUpperCase() === 'AUTO' ? 'AUTO' : (normalizeWidgetFamily(v) || cfg.family);
      } else if (k === 'theme' || k === 'style') {
        cfg.theme = normalizeThemePref(v);
      } else if (k === 'fontui' || k === 'font') {
        cfg.fontUi = v;
      } else if (k === 'fontmono') {
        cfg.fontMono = v;
      }
    } else {
      const up = token.toUpperCase();
      if (/^\d{4}-\d{2}$/.test(token) || up === 'CURRENT' || up === 'LATEST') {
        cfg.month = up === 'CURRENT' || up === 'LATEST' ? up : token;
      } else if (VALID_TYPES.has(up) && up !== 'ALL') {
        cfg.type = up;
      } else {
        // 小号组件最常见场景：直接在 Parameter 填分类名（如「餐饮」或「餐饮,咖啡」）
        cfg.category = up === 'ALL' ? 'ALL' : token;
      }
    }
  }

  return normalizeConfigUrls(cfg);
}

// ============================================================================
// 3. 业务计算逻辑（严格对齐 src/features/ledger/use-ledger.ts & LedgerDesk.tsx）
// ============================================================================

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeDateStr(rawDate) {
  const raw = String(rawDate || '').trim();
  if (!raw) return '';
  const m = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (!m) return raw;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function normalizeLedgerName(ledger) {
  const trimmed = String(ledger ?? '').trim();
  return trimmed || 'Default';
}

function isTransferTransaction(t) {
  if (!t) return false;
  if (t.tx_type === 'transfer') return true;
  if (t.to_ledger && String(t.to_ledger).trim().length > 0) return true;
  return false;
}

function matchesLedgerFilter(t, ledgerFilter) {
  if (!ledgerFilter || ledgerFilter === 'ALL') return true;
  if (normalizeLedgerName(t.ledger) === ledgerFilter) return true;
  if (isTransferTransaction(t)) {
    const toLedger = String(t.to_ledger ?? '').trim();
    if (toLedger && toLedger === ledgerFilter) return true;
  }
  return false;
}

const DEFAULT_TAG_CONFIG = {
  aliases: {},
  summaryLevels: { 杂项: 2 },
};

function normalizeTagConfig(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) return { aliases: {}, summaryLevels: { ...DEFAULT_TAG_CONFIG.summaryLevels } };
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { aliases: {}, summaryLevels: { ...DEFAULT_TAG_CONFIG.summaryLevels } };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { aliases: {}, summaryLevels: { ...DEFAULT_TAG_CONFIG.summaryLevels } };
  }
  const aliases = {};
  if (parsed.aliases && typeof parsed.aliases === 'object' && !Array.isArray(parsed.aliases)) {
    for (const [kRaw, vRaw] of Object.entries(parsed.aliases)) {
      const k = String(kRaw ?? '').trim();
      const v = String(vRaw ?? '').trim();
      if (k && v && v !== k) aliases[k] = v;
    }
  }
  let summaryLevels;
  if (
    parsed.summaryLevels &&
    typeof parsed.summaryLevels === 'object' &&
    !Array.isArray(parsed.summaryLevels)
  ) {
    summaryLevels = {};
    for (const [kRaw, lvRaw] of Object.entries(parsed.summaryLevels)) {
      const k = String(kRaw ?? '').trim();
      const lv = Number(lvRaw);
      if (k && (lv === 1 || lv === 2)) summaryLevels[k] = lv;
    }
  } else {
    summaryLevels = { ...DEFAULT_TAG_CONFIG.summaryLevels };
  }
  return { aliases, summaryLevels };
}

function resolveSummaryLevel(mainCategory, tagConfig) {
  const main = String(mainCategory || '').trim() || '其它';
  const levels = tagConfig?.summaryLevels;
  if (levels && Object.prototype.hasOwnProperty.call(levels, main)) {
    return levels[main] === 2 ? 2 : 1;
  }
  return main === '杂项' ? 2 : 1;
}

function categoryLabel(t) {
  const main = String(t?.category || '').trim();
  if (!main) return '';
  const sub = String(t?.subcategory || '').trim();
  return sub ? `${main}/${sub}` : main;
}

function rawSummaryKey(t, tagConfig) {
  if (isTransferTransaction(t)) return String(t.category || '').trim() || '转账';
  const main = String(t.category || '').trim() || '其它';
  const sub = String(t.subcategory || '').trim();
  if (resolveSummaryLevel(main, tagConfig) === 2 && sub) return `${main}/${sub}`;
  return main;
}

/** 汇总键严格基于原始标签 + 汇总层级配置，不受“标签显示转换”影响 */
function summaryKey(t, tagConfig) {
  return rawSummaryKey(t, tagConfig);
}

/** 将原始汇总键映射为前端展示名称（未设置转换规则时保持原标签） */
function formatSummaryDisplayLabel(rawKey, tagConfig) {
  const key = String(rawKey || '').trim();
  if (!key) return '';
  const alias = String(tagConfig?.aliases?.[key] || '').trim();
  return alias || key;
}

function normalizeTransactions(rawList) {
  return (rawList || []).map((t) => ({
    ...t,
    date: normalizeDateStr(t.date),
    amount: Number(t.amount) || 0,
    member: String(t.member || '').trim(),
    category: String(t.category || '').trim(),
    subcategory: String(t.subcategory || '').trim(),
    ledger: normalizeLedgerName(t.ledger),
    tx_type: isTransferTransaction(t) ? 'transfer' : 'normal',
    to_ledger: String(t.to_ledger || '').trim(),
  }));
}

function parseCategoryTargets(rawCategory) {
  const raw = String(rawCategory || '').trim();
  if (!raw || raw.toUpperCase() === 'ALL') return [];
  const seen = new Set();
  const list = [];
  for (const part of raw.split(/[,，+|]+/)) {
    const item = part.trim();
    if (item && !seen.has(item)) {
      seen.add(item);
      list.push(item);
    }
  }
  return list;
}

function matchesCategoryTargets(t, targets, tagConfig) {
  const isTransfer = isTransferTransaction(t);
  if (targets.length === 0) {
    return !isTransfer;
  }

  const rawKey = summaryKey(t, tagConfig);
  const displayKey = formatSummaryDisplayLabel(rawKey, tagConfig);
  const full = categoryLabel(t);
  const main = String(t.category || '').trim() || '其它';

  if (isTransfer) {
    return targets.some((target) => target === '转账' || target === rawKey || target === full);
  }

  return targets.some(
    (target) => target === rawKey || target === displayKey || target === full || target === main
  );
}

function currentYearMonth(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function prevYearMonth(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return currentYearMonth();
  let year = Number(m[1]);
  let month = Number(m[2]) - 1;
  if (month < 1) {
    year -= 1;
    month = 12;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

function monthNumberLabel(ym) {
  const m = String(ym || '').match(/^\d{4}-(\d{2})$/);
  return m ? `${Number(m[1])}月` : '上月';
}

function buildAvailableMonths(transactions) {
  const set = new Set();
  for (const t of transactions) {
    const ym = String(t.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
  }
  return Array.from(set).sort().reverse();
}

function resolveEffectiveMonth(monthPref, availableMonths, now = new Date()) {
  const raw = String(monthPref || 'CURRENT').trim();
  const up = raw.toUpperCase();
  if (up === 'CURRENT') return currentYearMonth(now);
  if (up === 'LATEST') return availableMonths[0] || currentYearMonth(now);
  if (/^\d{4}-\d{2}$/.test(raw)) return raw;
  return currentYearMonth(now);
}

function aggregateMonthCategory(transactions, { ym, targets, ledger, member, type, tagConfig }) {
  let net = 0;
  let expense = 0;
  let income = 0;
  let count = 0;

  for (const t of transactions) {
    if (!matchesLedgerFilter(t, ledger)) continue;
    if (!String(t.date || '').startsWith(ym)) continue;
    if (member && member !== 'ALL' && t.member !== member) continue;
    if (!matchesCategoryTargets(t, targets, tagConfig)) continue;

    if (type === 'EXPENSE' && t.amount >= 0) continue;
    if (type === 'INCOME' && t.amount <= 0) continue;

    net += t.amount;
    if (t.amount < 0) expense += Math.abs(t.amount);
    else if (t.amount > 0) income += t.amount;
    count += 1;
  }

  return {
    net: round2(net),
    expense: round2(expense),
    income: round2(income),
    count,
  };
}

/**
 * 计算当前月份与上个月同类目的汇总金额与差值（本月 - 上月）
 */
function buildCategoryMonthlySummary(rawTransactions, cfg, now = new Date(), rawTagConfig = null) {
  const tagConfig = normalizeTagConfig(rawTagConfig ?? cfg?.tagConfig);
  const transactions = normalizeTransactions(rawTransactions);
  const availableMonths = buildAvailableMonths(transactions);
  const month = resolveEffectiveMonth(cfg.month, availableMonths, now);
  const prevMonth = prevYearMonth(month);
  const targets = parseCategoryTargets(cfg.category);
  const type = VALID_TYPES.has(String(cfg.type || 'ALL').toUpperCase())
    ? String(cfg.type || 'ALL').toUpperCase()
    : 'ALL';
  const ledger = cfg.ledger || 'ALL';
  const member = cfg.member || 'ALL';

  const cur = aggregateMonthCategory(transactions, {
    ym: month,
    targets,
    ledger,
    member,
    type,
    tagConfig,
  });
  const prev = aggregateMonthCategory(transactions, {
    ym: prevMonth,
    targets,
    ledger,
    member,
    type,
    tagConfig,
  });

  let currentTotal = 0;
  let prevTotal = 0;
  let diff = 0;
  let kind = 'neutral'; // 'expense' | 'income' | 'neutral'

  if (type === 'EXPENSE') {
    currentTotal = cur.expense;
    prevTotal = prev.expense;
    diff = round2(currentTotal - prevTotal);
    kind = currentTotal > 0 ? 'expense' : 'neutral';
  } else if (type === 'INCOME') {
    currentTotal = cur.income;
    prevTotal = prev.income;
    diff = round2(currentTotal - prevTotal);
    kind = currentTotal > 0 ? 'income' : 'neutral';
  } else {
    const dominantSign = cur.net !== 0 ? Math.sign(cur.net) : (prev.net !== 0 ? Math.sign(prev.net) : -1);
    const curSigned = dominantSign < 0 ? -cur.net : cur.net;
    const prevSigned = dominantSign < 0 ? -prev.net : prev.net;
    currentTotal = round2(Math.abs(cur.net));
    prevTotal = round2(Math.abs(prev.net));
    diff = round2(curSigned - prevSigned);

    if (cur.net < 0) kind = 'expense';
    else if (cur.net > 0) kind = 'income';
    else kind = 'neutral';
  }

  const displayTargets = targets.map((t) => String(tagConfig.aliases?.[t] || '').trim() || t);
  const displayCategory =
    String(cfg.label || '').trim() ||
    (displayTargets.length === 0 ? '全部分类' : displayTargets.join('+'));

  return {
    month,
    prevMonth,
    prevMonthLabel: monthNumberLabel(prevMonth),
    displayCategory,
    currentTotal,
    prevTotal,
    diff,
    currentCount: cur.count,
    prevCount: prev.count,
    kind,
  };
}

/**
 * Medium 组件网格布局计算：始终 2 列，行数在 2~5 之间随标签数量动态调整（2×2 ~ 2×5），
 * 并支持按不同布局读取后台配置的标签字号与金额字号。
 */
function resolveMediumGridSpec(itemCount, widgetConfig = null) {
  const count = Math.max(0, Number(itemCount) || 0);
  const rows = Math.min(5, Math.max(2, Math.ceil(count / 2)));
  const cols = 2;
  const capacity = rows * cols;
  const fontSizes = normalizeWidgetConfig(widgetConfig).fontSizes;
  const layoutKey = `medium2x${rows}`;
  const spec = fontSizes[layoutKey] || DEFAULT_WIDGET_FONT_SIZES[layoutKey];
  const cellPadX = rows === 2 ? 8 : rows === 3 ? 7 : 6;
  return {
    rows,
    cols,
    capacity,
    labelFont: spec.labelFont,
    amountFont: spec.amountFont,
    cellPadX,
  };
}

/**
 * 计算当前日期月份下的分标签汇总（排除内部转账，遵循标签显示转换与汇总层级配置），
 * 按金额绝对值从大到小排序，用于 Medium 2×2 ~ 2×5 两列表格从左到右展示。
 */
function buildMonthlyCategoryBreakdown(
  rawTransactions,
  cfg,
  now = new Date(),
  rawTagConfig = null,
  rawWidgetConfig = null
) {
  const tagConfig = normalizeTagConfig(rawTagConfig ?? cfg?.tagConfig);
  const transactions = normalizeTransactions(rawTransactions);
  const availableMonths = buildAvailableMonths(transactions);
  const month = resolveEffectiveMonth(cfg?.month || 'CURRENT', availableMonths, now);
  const type = VALID_TYPES.has(String(cfg?.type || 'ALL').toUpperCase())
    ? String(cfg?.type || 'ALL').toUpperCase()
    : 'ALL';
  const ledger = cfg?.ledger || 'ALL';
  const member = cfg?.member || 'ALL';

  const map = new Map();
  for (const t of transactions) {
    if (isTransferTransaction(t)) continue;
    if (!matchesLedgerFilter(t, ledger)) continue;
    if (!String(t.date || '').startsWith(month)) continue;
    if (member && member !== 'ALL' && t.member !== member) continue;
    if (type === 'EXPENSE' && t.amount >= 0) continue;
    if (type === 'INCOME' && t.amount <= 0) continue;

    const key = summaryKey(t, tagConfig);
    const cur = map.get(key) || { net: 0, count: 0 };
    cur.net += t.amount;
    cur.count += 1;
    map.set(key, cur);
  }

  const items = Array.from(map.entries())
    .map(([rawKey, v]) => {
      const net = round2(v.net);
      const absAmount = round2(Math.abs(net));
      const kind = net < 0 ? 'expense' : (net > 0 ? 'income' : 'neutral');
      return {
        rawKey,
        label: formatSummaryDisplayLabel(rawKey, tagConfig),
        net,
        absAmount,
        count: v.count,
        kind,
      };
    })
    .sort((a, b) => {
      if (b.absAmount !== a.absAmount) return b.absAmount - a.absAmount;
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, 'zh-CN');
    });

  const grid = resolveMediumGridSpec(items.length, rawWidgetConfig ?? cfg?.widgetConfig);
  const visibleItems = items.slice(0, grid.capacity);
  const rows = [];
  for (let r = 0; r < grid.rows; r++) {
    rows.push([visibleItems[r * 2] || null, visibleItems[r * 2 + 1] || null]);
  }

  return {
    month,
    items,
    visibleItems,
    totalCount: items.length,
    grid,
    rows,
  };
}

// ============================================================================
// 4. 格式化工具
// ============================================================================

function formatNumber(n, digits = 2) {
  const abs = Math.abs(Number(n) || 0);
  const fixed = abs.toFixed(digits);
  const [intPart, decPart] = fixed.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${withCommas}.${decPart}` : withCommas;
}

function formatYen(amount) {
  return `¥${formatNumber(amount, 2)}`;
}

function formatSignedYen(amount, kind = 'neutral') {
  const val = round2(Math.abs(Number(amount) || 0));
  if (val === 0) return '¥0.00';
  if (kind === 'expense') return `-¥${formatNumber(val, 2)}`;
  if (kind === 'income') return `+¥${formatNumber(val, 2)}`;
  return `¥${formatNumber(val, 2)}`;
}

function formatDiffYen(diff) {
  const val = round2(diff);
  if (val > 0) return `+¥${formatNumber(val, 2)}`;
  if (val < 0) return `-¥${formatNumber(val, 2)}`;
  return '¥0.00';
}

function pickHeroFontSize() {
  return 30;
}

// ============================================================================
// 5. 网络请求与本地数据缓存（断网兜底）
// ============================================================================

function getCacheFilePath(filename) {
  const fm = FileManager.local();
  const root = typeof fm.libraryDirectory === 'function' ? fm.libraryDirectory() : fm.documentsDirectory();
  const dir = fm.joinPath(root, 'ledger_widget_cache');
  if (!fm.fileExists(dir)) {
    fm.createDirectory(dir, true);
  }
  return { fm, filePath: fm.joinPath(dir, filename) };
}

function saveTransactionsCache(payload) {
  try {
    const { fm, filePath } = getCacheFilePath('transactions_cache.json');
    fm.writeString(
      filePath,
      JSON.stringify({
        savedAt: Date.now(),
        data: payload.data || [],
        hasFullAccess: Boolean(payload.hasFullAccess),
        tagConfig: payload.tagConfig ? normalizeTagConfig(payload.tagConfig) : undefined,
        widgetConfig: payload.widgetConfig ? normalizeWidgetConfig(payload.widgetConfig) : undefined,
      })
    );
  } catch {
    // 缓存写入失败不阻断主流程
  }
}

function readTransactionsCache() {
  try {
    const { fm, filePath } = getCacheFilePath('transactions_cache.json');
    if (!fm.fileExists(filePath)) return null;
    const parsed = JSON.parse(fm.readString(filePath));
    if (parsed && Array.isArray(parsed.data)) return parsed;
  } catch {
    // 忽略损坏缓存
  }
  return null;
}

function buildApiUrl(cfg) {
  let endpoint = `${cfg.baseUrl}/api/transactions`;
  if (cfg.accessToken) {
    endpoint += `?token=${encodeURIComponent(cfg.accessToken)}`;
  }
  return endpoint;
}

async function fetchTransactions(cfg) {
  const url = buildApiUrl(cfg);
  const req = new Request(url);
  req.method = 'GET';
  req.timeoutInterval = Number(cfg.requestTimeoutSeconds) || 10;
  req.headers = {
    Accept: 'application/json',
    'Cache-Control': 'no-cache',
  };
  if (cfg.adminToken) {
    req.headers['X-Admin-Token'] = cfg.adminToken;
  }
  if (cfg.adminPassword) {
    req.headers['X-Admin-Password'] = cfg.adminPassword;
  }

  try {
    const json = await req.loadJSON();
    if (!json || json.success === false) {
      throw new Error(json?.message || json?.error || '接口返回异常');
    }
    const result = {
      data: Array.isArray(json.data) ? json.data : [],
      hasFullAccess: json.hasFullAccess !== false,
      tagConfig: normalizeTagConfig(json.tagConfig),
      widgetConfig: normalizeWidgetConfig(json.widgetConfig),
      fromCache: false,
    };
    if (result.hasFullAccess) {
      saveTransactionsCache(result);
    }
    return result;
  } catch (err) {
    const cached = readTransactionsCache();
    if (cached) {
      return {
        data: cached.data,
        hasFullAccess: cached.hasFullAccess,
        tagConfig: normalizeTagConfig(cached.tagConfig),
        widgetConfig: normalizeWidgetConfig(cached.widgetConfig),
        fromCache: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
    throw err;
  }
}

function buildMockTransactions(category, now = new Date()) {
  const curYm = currentYearMonth(now);
  const prevYm = prevYearMonth(curYm);
  const cat = parseCategoryTargets(category)[0] || '餐饮';
  return [
    { id: 'm1', title: '房租', date: `${curYm}-01`, amount: -3200.0, member: 'A', category: '住房', subcategory: '房租', ledger: 'Default', tx_type: 'normal' },
    { id: 'm2', title: '午饭', date: `${curYm}-03`, amount: -38.5, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm3', title: '聚餐', date: `${curYm}-09`, amount: -420.0, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm4', title: '晚饭', date: `${curYm}-15`, amount: -168.0, member: 'B', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm5', title: '采购', date: `${curYm}-21`, amount: -660.0, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm6', title: '工资', date: `${curYm}-10`, amount: 15800.0, member: 'A', category: '工资', subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm7', title: '牌局', date: `${curYm}-12`, amount: -287.95, member: 'A', category: '杂项', subcategory: '麻将', ledger: 'Default', tx_type: 'normal' },
    { id: 'm8', title: '打车', date: `${curYm}-14`, amount: -195.0, member: 'B', category: '交通', subcategory: '打车', ledger: 'Default', tx_type: 'normal' },
    { id: 'm9', title: '超市', date: `${curYm}-18`, amount: -520.0, member: 'A', category: '购物', subcategory: '日用', ledger: 'Default', tx_type: 'normal' },
    { id: 'p1', title: '上月聚餐', date: `${prevYm}-05`, amount: -520.0, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'p2', title: '上月日常', date: `${prevYm}-18`, amount: -922.5, member: 'B', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
  ];
}

// ============================================================================
// 6. Platinum 同心圆角像素窗口绘图（DrawContext）
// ============================================================================

const SHELL_FAMILIES = new Set(['small', 'medium', 'large', 'extraLarge']);

function getWidgetCanvasMetrics(family = 'small') {
  let screenW = 390;
  let screenH = 844;
  try {
    if (typeof Device !== 'undefined' && typeof Device.screenSize === 'function') {
      const s = Device.screenSize();
      if (s && s.width && s.height) {
        screenW = Math.min(s.width, s.height);
        screenH = Math.max(s.width, s.height);
      }
    }
  } catch {
    // 回退标准 iPhone 尺寸
  }

  const isPad = screenW >= 744;
  // iPhone 16 Pro (402pt)、iPhone Air (420pt)、Pro Max (428/430/440pt) 统一采用 170 / 364 / 382 网格
  const isLargePhone = !isPad && screenW >= 400;
  const isCompactPhone = !isPad && screenW <= 375;

  const smallSide = isLargePhone ? 170 : isCompactPhone ? 155 : 158;
  const medW = isLargePhone ? 364 : isCompactPhone ? 329 : isPad ? 330 : 338;
  const largeH = isLargePhone ? 382 : isCompactPhone ? 345 : 354;

  if (family === 'medium') return { w: medW, h: smallSide, smallSide };
  if (family === 'large') return { w: medW, h: largeH, smallSide };
  if (family === 'extraLarge') {
    const xlW = isPad ? (screenH >= 1194 ? 715 : 680) : 680;
    const xlH = isPad ? (screenH >= 1194 ? 360 : 345) : 354;
    return { w: xlW, h: xlH, smallSide };
  }
  return { w: smallSide, h: smallSide, smallSide };
}

function getWidgetOuterRadius(smallSidePt) {
  let major = 26;
  try {
    if (typeof Device !== 'undefined' && typeof Device.systemVersion === 'function') {
      const parsed = parseInt(String(Device.systemVersion() || '').split('.')[0], 10);
      if (Number.isFinite(parsed) && parsed > 0) major = parsed;
    }
  } catch {
    // 忽略
  }
  // iOS 26+ 桌面小组件圆角约为小号边长的 16.8%（~27-30pt）；iOS 18 及以前约为 ~22pt
  if (major >= 26) {
    return Math.round(smallSidePt * 0.168);
  }
  return Math.round(Math.min(23, smallSidePt * 0.14));
}

function getPlatinumShellMetrics(family = 'small') {
  const { w, h, smallSide } = getWidgetCanvasMetrics(family);
  const widgetRadius = getWidgetOuterRadius(smallSide);
  const outerMargin = 7;
  const shadowOffset = 2;
  const frameInset = 5;
  const outerRadius = Math.max(8, widgetRadius - outerMargin);
  const bodyRadius = Math.max(5, outerRadius - frameInset);
  const padLeft = outerMargin + frameInset; // 12
  const padRight = outerMargin + shadowOffset + frameInset; // 14
  const padBottom = outerMargin + shadowOffset + frameInset; // 14
  const padTop = outerMargin + 4; // 11
  const titlebarHeight = 14;
  const titleCenterY = padTop + titlebarHeight / 2; // 18
  const titleInsetX = outerRadius >= 20 ? 10 : 8;

  return {
    w,
    h,
    widgetRadius,
    outerMargin,
    shadowOffset,
    frameInset,
    outerRadius,
    bodyRadius,
    padTop,
    padLeft,
    padBottom,
    padRight,
    titlebarHeight,
    titleCenterY,
    titleInsetX,
  };
}

function fillRoundedRect(dc, x, y, w, h, radius, hexColor) {
  if (w <= 0 || h <= 0) return;
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const path = new Path();
  path.addRoundedRect(new Rect(x, y, w, h), r, r);
  dc.setFillColor(col(hexColor));
  dc.addPath(path);
  dc.fillPath();
}

function drawPlatinumWindowBg(metrics) {
  const {
    w,
    h,
    outerMargin,
    shadowOffset,
    outerRadius,
    padLeft,
    padRight,
    titleCenterY,
    titleInsetX,
  } = metrics;

  const dc = new DrawContext();
  dc.size = new Size(w, h);
  dc.opaque = true;
  dc.respectScreenScale = true;

  // 外围桌面灰（平滑衔接 iOS 小组件圆角）
  dc.setFillColor(col(HEX.g400));
  dc.fillRect(new Rect(0, 0, w, h));

  const winW = w - outerMargin * 2 - shadowOffset;
  const winH = h - outerMargin * 2 - shadowOffset;

  // 经典 2pt 同心圆角硬黑阴影
  fillRoundedRect(
    dc,
    outerMargin + shadowOffset,
    outerMargin + shadowOffset,
    winW,
    winH,
    outerRadius,
    HEX.black
  );

  // 窗口外框（1pt 实线黑框）
  fillRoundedRect(dc, outerMargin, outerMargin, winW, winH, outerRadius, HEX.black);

  // 左/上 1pt 白色高光斜角（Platinum 3D bevel）
  fillRoundedRect(
    dc,
    outerMargin + 1,
    outerMargin + 1,
    winW - 2,
    winH - 2,
    Math.max(0, outerRadius - 1),
    HEX.white
  );

  // 右/下 1pt 暗灰斜角
  fillRoundedRect(
    dc,
    outerMargin + 2,
    outerMargin + 2,
    winW - 3,
    winH - 3,
    Math.max(0, outerRadius - 2),
    HEX.g600
  );

  // 窗口灰底
  fillRoundedRect(
    dc,
    outerMargin + 2,
    outerMargin + 2,
    winW - 4,
    winH - 4,
    Math.max(0, outerRadius - 2),
    HEX.g400
  );

  // 标题栏左侧关闭方块（10×10pt，避让顶部左圆角）
  const cbSize = 10;
  const cbX = padLeft + titleInsetX;
  const cbY = Math.round(titleCenterY - cbSize / 2);
  dc.setFillColor(col(HEX.black));
  dc.fillRect(new Rect(cbX, cbY, cbSize, cbSize));
  dc.setFillColor(col(HEX.g200));
  dc.fillRect(new Rect(cbX + 1, cbY + 1, cbSize - 2, cbSize - 2));
  dc.setFillColor(col(HEX.white));
  dc.fillRect(new Rect(cbX + 1, cbY + 1, cbSize - 2, 1));
  dc.fillRect(new Rect(cbX + 1, cbY + 1, 1, cbSize - 2));
  dc.setFillColor(col(HEX.g600));
  dc.fillRect(new Rect(cbX + 1, cbY + cbSize - 2, cbSize - 2, 1));
  dc.fillRect(new Rect(cbX + cbSize - 2, cbY + 1, 1, cbSize - 2));

  // 经典 Mac OS 8/9 水平双色条纹（整行绘制，标题徽章居中覆盖其上以保证绝对居中）
  const stripeLeft = cbX + cbSize + 4;
  const stripeRight = w - padRight - titleInsetX;
  const stripeW = stripeRight - stripeLeft;
  if (stripeW > 0) {
    const pairs = 4;
    const stripeTop = Math.round(titleCenterY - pairs);
    for (let i = 0; i < pairs; i++) {
      const y = stripeTop + i * 2;
      dc.setFillColor(col(HEX.white));
      dc.fillRect(new Rect(stripeLeft, y, stripeW, 1));
      dc.setFillColor(col(HEX.stripeDark));
      dc.fillRect(new Rect(stripeLeft, y + 1, stripeW, 1));
    }
  }

  return dc.getImage();
}

function getLcdShellMetrics(family = 'small') {
  const { w, h, smallSide } = getWidgetCanvasMetrics(family);
  const widgetRadius = getWidgetOuterRadius(smallSide);
  const casingPad = 10;
  const lcdRadius = Math.max(8, widgetRadius - casingPad);
  const innerPadY = family === 'medium' ? 8 : 10;
  const innerPadX = 12;

  return {
    w,
    h,
    widgetRadius,
    casingPad,
    lcdRadius,
    padTop: casingPad + innerPadY,
    padLeft: casingPad + innerPadX,
    padBottom: casingPad + innerPadY,
    padRight: casingPad + innerPadX,
    contentWidth: Math.max(40, w - (casingPad + innerPadX) * 2),
  };
}

function lerpHexColor(hexA, hexB, t) {
  const clamp = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * clamp);
  const g = Math.round(ag + (bg - ag) * clamp);
  const bl = Math.round(ab + (bb - ab) * clamp);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

function isInsideRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const r = Math.max(0, Math.min(radius, rw / 2, rh / 2));
  const cx = x < rx + r ? rx + r : (x > rx + rw - r ? rx + rw - r : x);
  const cy = y < ry + r ? ry + r : (y > ry + rh - r ? ry + rh - r : y);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function drawLcdWindowBg(metrics) {
  const { w, h, casingPad, lcdRadius } = metrics;

  const dc = new DrawContext();
  dc.size = new Size(w, h);
  dc.opaque = true;
  dc.respectScreenScale = true;

  // 哑光暖灰硬件外壳渐变
  const bands = 16;
  const bandH = Math.ceil(h / bands);
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    dc.setFillColor(col(lerpHexColor(HEX.lcdCaseTop, HEX.lcdCaseBottom, t)));
    dc.fillRect(new Rect(0, i * bandH, w, bandH + 1));
  }

  const innerW = w - casingPad * 2;
  const innerH = h - casingPad * 2;

  // 外壳内凹底部高光
  fillRoundedRect(dc, casingPad, casingPad + 1, innerW, innerH, lcdRadius, HEX.lcdBevelHi);

  // LCD 边框
  fillRoundedRect(dc, casingPad, casingPad, innerW, innerH, lcdRadius, HEX.lcdBezel);

  // 屏幕内凹顶部/左侧阴影
  fillRoundedRect(
    dc,
    casingPad + 1.5,
    casingPad + 1.5,
    innerW - 3,
    innerH - 3,
    Math.max(4, lcdRadius - 1.5),
    HEX.lcdShadow
  );

  // 轻盈豆绿 LCD 屏幕主底色
  const screenX = casingPad + 2.5;
  const screenY = casingPad + 3;
  const screenW = innerW - 4.5;
  const screenH = innerH - 4.5;
  const screenR = Math.max(4, lcdRadius - 2.5);
  fillRoundedRect(dc, screenX, screenY, screenW, screenH, screenR, HEX.lcdBg);

  // LCD 微点阵底纹（严格裁剪在屏幕圆角内）
  dc.setFillColor(col(HEX.lcdDot));
  for (let y = Math.ceil(screenY + 2); y < screenY + screenH - 2; y += 4) {
    for (let x = Math.ceil(screenX + 2); x < screenX + screenW - 2; x += 4) {
      if (isInsideRoundedRect(x, y, screenX + 1, screenY + 1, screenW - 2, screenH - 2, screenR - 1)) {
        dc.fillRect(new Rect(x, y, 1, 1));
      }
    }
  }

  return dc.getImage();
}

function drawDashedRule(widthPt = 120, hexColor = HEX.lcdDash) {
  const w = Math.max(24, Math.round(widthPt));
  const dc = new DrawContext();
  dc.size = new Size(w, 1);
  dc.opaque = false;
  dc.respectScreenScale = true;
  dc.setFillColor(col(hexColor));
  for (let x = 0; x < w; x += 5) {
    dc.fillRect(new Rect(x, 0, Math.min(3, w - x), 1));
  }
  return dc.getImage();
}

function drawLcdDashedRule(widthPt = 120) {
  return drawDashedRule(widthPt, HEX.lcdDash);
}

// ============================================================================
// 7. 多尺寸组件渲染与分发（支持 platinum / lcd 双主题）
// ============================================================================

function createLcdWidgetShell(titleText, family = 'small') {
  const shellFamily = SHELL_FAMILIES.has(family) ? family : 'small';
  const m = getLcdShellMetrics(shellFamily);
  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.lcdCaseTop);
  widget.backgroundImage = drawLcdWindowBg(m);
  widget.setPadding(m.padTop, m.padLeft, m.padBottom, m.padRight);

  // 顶部月份标题行（居中显示，不含多余装饰字样）
  const headerRow = widget.addStack();
  headerRow.layoutHorizontally();
  headerRow.centerAlignContent();
  headerRow.addSpacer();

  const titleLabel = headerRow.addText(titleText);
  titleLabel.font = monoFont(10);
  titleLabel.textColor = col(HEX.lcdInkSub);
  titleLabel.lineLimit = 1;
  titleLabel.minimumScaleFactor = 0.75;
  titleLabel.centerAlignText();

  headerRow.addSpacer();

  widget.addSpacer(shellFamily === 'medium' ? 3 : 4);

  const topRule = widget.addStack();
  topRule.backgroundColor = col(HEX.lcdRule);
  topRule.size = new Size(0, 1);
  topRule.addSpacer();

  widget.addSpacer(shellFamily === 'medium' ? 4 : 6);

  return { widget, body: widget, metrics: m };
}

function createPlatinumWidgetShell(titleText, family = 'small') {
  const shellFamily = SHELL_FAMILIES.has(family) ? family : 'small';
  const m = getPlatinumShellMetrics(shellFamily);
  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.g400);
  widget.backgroundImage = drawPlatinumWindowBg(m);
  widget.setPadding(m.padTop, m.padLeft, m.padBottom, m.padRight);

  // 顶部 Platinum 标题栏：左右等宽安全留白 + 双侧弹性 Spacer，确保标题绝对居中
  const titlebar = widget.addStack();
  titlebar.layoutHorizontally();
  titlebar.centerAlignContent();
  titlebar.size = new Size(0, m.titlebarHeight);
  const titleSafeInset = m.titleInsetX + 12;
  titlebar.setPadding(0, titleSafeInset, 0, titleSafeInset);

  titlebar.addSpacer();

  const titleBadge = titlebar.addStack();
  titleBadge.layoutHorizontally();
  titleBadge.centerAlignContent();
  titleBadge.backgroundColor = col(HEX.g400);
  titleBadge.setPadding(1, 5, 1, 5);

  const titleLabel = titleBadge.addText(titleText);
  titleLabel.font = monoFont(10);
  titleLabel.textColor = col(HEX.black);
  titleLabel.lineLimit = 1;
  titleLabel.minimumScaleFactor = 0.72;
  titleLabel.centerAlignText();

  titlebar.addSpacer();

  widget.addSpacer(3);

  // 内部白底黑框同心圆角面板（弧度与外框及 iOS 桌面小组件严格匹配）
  const body = widget.addStack();
  body.layoutVertically();
  body.backgroundColor = col(HEX.white);
  body.borderColor = col(HEX.black);
  body.borderWidth = 1;
  body.cornerRadius = m.bodyRadius;
  if (shellFamily === 'medium') {
    body.setPadding(6, 8, 6, 8);
  } else {
    body.setPadding(9, 10, 9, 10);
  }

  return { widget, body, metrics: m };
}

/**
 * 小号组件（2×2，方案 C：复古 LCD 掌机风格）
 */
function renderSmallLcdWidget({ summary, cfg, widgetConfig = null, meta = {} }) {
  const smallFonts = resolveSmallFontSpec(widgetConfig);
  const titleSuffix = meta.isMock ? ' DEMO' : (meta.fromCache ? '*' : '');
  const { widget, body, metrics } = createLcdWidgetShell(
    `${summary.month}${titleSuffix}`,
    'small'
  );

  // 分类反白徽章 + 笔数
  const topRow = body.addStack();
  topRow.layoutHorizontally();
  topRow.centerAlignContent();

  const pill = topRow.addStack();
  pill.backgroundColor = col(HEX.lcdPillBg);
  pill.cornerRadius = 4;
  pill.setPadding(2, 7, 2, 7);

  addAlignedLabel(pill, summary.displayCategory, {
    fontSize: smallFonts.labelFont,
    weight: 'regular',
    colorHex: HEX.lcdPillFg,
    minimumScaleFactor: 0.7,
  });

  topRow.addSpacer();

  const countText = topRow.addText(`${summary.currentCount}笔`);
  countText.font = monoFont(10);
  countText.textColor = col(HEX.lcdInkSub);
  countText.lineLimit = 1;
  countText.minimumScaleFactor = 0.8;

  body.addSpacer();

  // 中央主金额（本月汇总，含正负号）
  const amountStr = formatSignedYen(summary.currentTotal, summary.kind);
  const amountRow = body.addStack();
  amountRow.layoutHorizontally();
  amountRow.centerAlignContent();

  const amountText = amountRow.addText(amountStr);
  amountText.font = monoFont(smallFonts.amountFont);
  amountText.textColor = col(HEX.lcdInk);
  amountText.lineLimit = 1;
  amountText.minimumScaleFactor = 0.5;
  amountRow.addSpacer();

  body.addSpacer();

  // LCD 虚线分隔
  const dashRow = body.addStack();
  dashRow.layoutHorizontally();
  dashRow.addSpacer();
  const dashImg = dashRow.addImage(drawLcdDashedRule(metrics.contentWidth));
  dashImg.imageSize = new Size(metrics.contentWidth, 1);
  dashRow.addSpacer();

  body.addSpacer(5);

  // 底部行：较上月同类目差异值
  const diffRow = body.addStack();
  diffRow.layoutHorizontally();
  diffRow.centerAlignContent();

  const diffLabel = diffRow.addText(`较${summary.prevMonthLabel}`);
  diffLabel.font = uiFont(10);
  diffLabel.textColor = col(HEX.lcdInkSub);
  diffLabel.lineLimit = 1;
  diffLabel.minimumScaleFactor = 0.8;

  diffRow.addSpacer();

  const diffStr = formatDiffYen(summary.diff);
  const diffText = diffRow.addText(diffStr);
  diffText.font = monoFont(12);
  diffText.lineLimit = 1;
  diffText.minimumScaleFactor = 0.65;
  diffText.rightAlignText();
  if (summary.diff > 0) {
    diffText.textColor = col(HEX.lcdDiffUp);
  } else if (summary.diff < 0) {
    diffText.textColor = col(HEX.lcdDiffDown);
  } else {
    diffText.textColor = col(HEX.lcdInkSub);
  }

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);

  return widget;
}

/**
 * 小号组件（2×2，方案 2：轻灰便当卡片 Soft Bento）
 */
function renderSmallBentoWidget({ summary, cfg, widgetConfig = null, meta = {} }) {
  const smallFonts = resolveSmallFontSpec(widgetConfig);
  const titleSuffix = meta.isMock ? ' DEMO' : (meta.fromCache ? '*' : '');
  const { smallSide } = getWidgetCanvasMetrics('small');
  const widgetRadius = getWidgetOuterRadius(smallSide);
  const pad = 9;
  const mainRadius = Math.max(12, widgetRadius - pad);
  const footRadius = Math.max(10, Math.round(mainRadius * 0.68));

  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.bentoBg);
  widget.setPadding(pad, pad, pad, pad);

  // 上方主白卡（月份 + 笔数 + 分类 + 大金额）
  const mainCard = widget.addStack();
  mainCard.layoutVertically();
  mainCard.backgroundColor = col(HEX.bentoTile);
  mainCard.cornerRadius = mainRadius;
  mainCard.setPadding(10, 12, 8, 12);

  const topRow = mainCard.addStack();
  topRow.layoutHorizontally();
  topRow.centerAlignContent();

  const monthPill = topRow.addStack();
  monthPill.backgroundColor = col(HEX.bentoPillBg);
  monthPill.cornerRadius = 6;
  monthPill.setPadding(1, 6, 1, 6);

  const monthText = monthPill.addText(`${summary.month}${titleSuffix}`);
  monthText.font = monoFont(10.5);
  monthText.textColor = col(HEX.bentoInkSub);
  monthText.lineLimit = 1;
  monthText.minimumScaleFactor = 0.75;

  topRow.addSpacer();

  const countText = topRow.addText(`${summary.currentCount}笔`);
  countText.font = monoFont(10.5);
  countText.textColor = col(HEX.bentoMuted);
  countText.lineLimit = 1;

  mainCard.addSpacer(6);

  addAlignedLabel(mainCard, summary.displayCategory, {
    fontSize: smallFonts.labelFont,
    weight: 'semibold',
    colorHex: HEX.bentoInk,
    minimumScaleFactor: 0.72,
  });

  mainCard.addSpacer();

  const amountStr = formatSignedYen(summary.currentTotal, summary.kind);
  const amountRow = mainCard.addStack();
  amountRow.layoutHorizontally();
  amountRow.centerAlignContent();

  const amountText = amountRow.addText(amountStr);
  amountText.font = monoFont(smallFonts.amountFont);
  amountText.lineLimit = 1;
  amountText.minimumScaleFactor = 0.5;
  if (summary.kind === 'expense') amountText.textColor = col(HEX.expense);
  else if (summary.kind === 'income') amountText.textColor = col(HEX.income);
  else amountText.textColor = col(HEX.bentoInk);
  amountRow.addSpacer();

  mainCard.addSpacer();

  widget.addSpacer(6);

  // 下方差值独立圆角白卡
  const footCard = widget.addStack();
  footCard.layoutHorizontally();
  footCard.centerAlignContent();
  footCard.backgroundColor = col(HEX.bentoTile);
  footCard.cornerRadius = footRadius;
  footCard.setPadding(6, 11, 6, 11);

  const diffLabel = footCard.addText(`较${summary.prevMonthLabel}`);
  diffLabel.font = uiFont(10.5, 'medium');
  diffLabel.textColor = col(HEX.bentoInkSub);
  diffLabel.lineLimit = 1;

  footCard.addSpacer();

  const diffStr = formatDiffYen(summary.diff);
  const diffText = footCard.addText(diffStr);
  diffText.font = monoFont(13);
  diffText.lineLimit = 1;
  diffText.minimumScaleFactor = 0.65;
  diffText.rightAlignText();
  if (summary.diff > 0) diffText.textColor = col(HEX.income);
  else if (summary.diff < 0) diffText.textColor = col(HEX.expense);
  else diffText.textColor = col(HEX.bentoInkSub);

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/**
 * 小号组件（2×2，方案 3：暖纸极简账本 Warm Paper）
 */
function renderSmallPaperWidget({ summary, cfg, widgetConfig = null, meta = {} }) {
  const smallFonts = resolveSmallFontSpec(widgetConfig);
  const titleSuffix = meta.isMock ? ' DEMO' : (meta.fromCache ? '*' : '');
  const { w } = getWidgetCanvasMetrics('small');
  const padX = 15;
  const padY = 14;
  const contentW = Math.max(60, w - padX * 2);

  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.paperBg);
  widget.setPadding(padY, padX, padY, padX);

  // 顶栏：月份 + 笔数
  const hdrRow = widget.addStack();
  hdrRow.layoutHorizontally();
  hdrRow.centerAlignContent();

  const monthText = hdrRow.addText(`${summary.month}${titleSuffix}`);
  monthText.font = monoFont(11);
  monthText.textColor = col(HEX.paperInkSub);
  monthText.lineLimit = 1;

  hdrRow.addSpacer();

  const countText = hdrRow.addText(`${summary.currentCount}笔`);
  countText.font = monoFont(10.5);
  countText.textColor = col(HEX.paperMuted);
  countText.lineLimit = 1;

  widget.addSpacer(6);

  const topRule = widget.addStack();
  topRule.backgroundColor = col(HEX.paperRule);
  topRule.size = new Size(0, 1);
  topRule.addSpacer();

  widget.addSpacer(8);

  // 分类行：左侧收支竖色标 + 分类名
  const catRow = widget.addStack();
  catRow.layoutHorizontally();
  catRow.centerAlignContent();
  catRow.spacing = 6;

  const accent = catRow.addStack();
  accent.size = new Size(3, Math.max(10, Math.round(smallFonts.labelFont * 0.92)));
  accent.cornerRadius = 1.5;
  if (summary.kind === 'expense') accent.backgroundColor = col(HEX.expense);
  else if (summary.kind === 'income') accent.backgroundColor = col(HEX.income);
  else accent.backgroundColor = col(HEX.paperInkSub);

  addAlignedLabel(catRow, summary.displayCategory, {
    fontSize: smallFonts.labelFont,
    weight: 'semibold',
    colorHex: HEX.paperInk,
    minimumScaleFactor: 0.72,
  });
  catRow.addSpacer();

  widget.addSpacer();

  // 中央主金额
  const amountStr = formatSignedYen(summary.currentTotal, summary.kind);
  const amountRow = widget.addStack();
  amountRow.layoutHorizontally();
  amountRow.centerAlignContent();

  const amountText = amountRow.addText(amountStr);
  amountText.font = monoFont(smallFonts.amountFont);
  amountText.lineLimit = 1;
  amountText.minimumScaleFactor = 0.5;
  if (summary.kind === 'expense') amountText.textColor = col(HEX.expense);
  else if (summary.kind === 'income') amountText.textColor = col(HEX.income);
  else amountText.textColor = col(HEX.paperInk);
  amountRow.addSpacer();

  widget.addSpacer();

  // 虚线分隔
  const dashRow = widget.addStack();
  dashRow.layoutHorizontally();
  dashRow.addSpacer();
  const dashImg = dashRow.addImage(drawDashedRule(contentW, HEX.paperDash));
  dashImg.imageSize = new Size(contentW, 1);
  dashRow.addSpacer();

  widget.addSpacer(6);

  // 底部差值行
  const diffRow = widget.addStack();
  diffRow.layoutHorizontally();
  diffRow.centerAlignContent();

  const diffLabel = diffRow.addText(`较${summary.prevMonthLabel}`);
  diffLabel.font = uiFont(11);
  diffLabel.textColor = col(HEX.paperInkSub);
  diffLabel.lineLimit = 1;

  diffRow.addSpacer();

  const diffStr = formatDiffYen(summary.diff);
  const diffText = diffRow.addText(diffStr);
  diffText.font = monoFont(13);
  diffText.lineLimit = 1;
  diffText.minimumScaleFactor = 0.65;
  diffText.rightAlignText();
  if (summary.diff > 0) diffText.textColor = col(HEX.income);
  else if (summary.diff < 0) diffText.textColor = col(HEX.expense);
  else diffText.textColor = col(HEX.paperInkSub);

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/**
 * 小号组件（2×2）：按配置的分类展示当月汇总金额 + 较上月同类目差异值
 */
function renderSmallWidget({ summary, cfg, widgetConfig = null, meta = {} }) {
  const theme = resolveWidgetTheme(cfg, widgetConfig);
  if (theme === 'bento') {
    return renderSmallBentoWidget({ summary, cfg, widgetConfig, meta });
  }
  if (theme === 'paper') {
    return renderSmallPaperWidget({ summary, cfg, widgetConfig, meta });
  }
  if (theme === 'lcd') {
    return renderSmallLcdWidget({ summary, cfg, widgetConfig, meta });
  }

  const smallFonts = resolveSmallFontSpec(widgetConfig);
  const titleSuffix = meta.isMock ? ' DEMO' : (meta.fromCache ? '*' : '');
  const { widget, body } = createPlatinumWidgetShell(
    `${summary.month}${titleSuffix}`,
    'small'
  );

  // 顶部行：分类徽章（淡紫底+深蓝框）+ 笔数
  const topRow = body.addStack();
  topRow.layoutHorizontally();
  topRow.centerAlignContent();

  const pill = topRow.addStack();
  pill.backgroundColor = col(HEX.lav);
  pill.borderColor = col(HEX.hl);
  pill.borderWidth = 1;
  pill.cornerRadius = 4;
  pill.setPadding(2, 6, 2, 6);

  addAlignedLabel(pill, summary.displayCategory, {
    fontSize: smallFonts.labelFont,
    weight: 'regular',
    colorHex: HEX.black,
    minimumScaleFactor: 0.7,
  });

  topRow.addSpacer();

  const countText = topRow.addText(`${summary.currentCount}笔`);
  countText.font = monoFont(9.5);
  countText.textColor = col(HEX.g800);
  countText.lineLimit = 1;
  countText.minimumScaleFactor = 0.8;

  body.addSpacer();

  // 中央主金额（本月汇总，含正负号）
  const amountStr = formatSignedYen(summary.currentTotal, summary.kind);
  const amountRow = body.addStack();
  amountRow.layoutHorizontally();
  amountRow.centerAlignContent();

  const amountText = amountRow.addText(amountStr);
  amountText.font = monoFont(smallFonts.amountFont);
  amountText.lineLimit = 1;
  amountText.minimumScaleFactor = 0.5;
  if (summary.kind === 'expense') {
    amountText.textColor = col(HEX.expense);
  } else if (summary.kind === 'income') {
    amountText.textColor = col(HEX.income);
  } else {
    amountText.textColor = col(HEX.black);
  }
  amountRow.addSpacer();

  body.addSpacer();

  // 1px 像素分割线
  const divider = body.addStack();
  divider.backgroundColor = col(HEX.g300);
  divider.size = new Size(0, 1);
  divider.addSpacer();

  body.addSpacer(6);

  // 底部行：较上月同类目差异值（本月汇总 - 上月汇总）
  const diffRow = body.addStack();
  diffRow.layoutHorizontally();
  diffRow.centerAlignContent();

  const diffLabel = diffRow.addText(`较${summary.prevMonthLabel}`);
  diffLabel.font = uiFont(9.5);
  diffLabel.textColor = col(HEX.g800);
  diffLabel.lineLimit = 1;
  diffLabel.minimumScaleFactor = 0.8;

  diffRow.addSpacer();

  const diffStr = formatDiffYen(summary.diff);
  const diffText = diffRow.addText(diffStr);
  diffText.font = monoFont(12);
  diffText.lineLimit = 1;
  diffText.minimumScaleFactor = 0.65;
  diffText.rightAlignText();
  if (summary.diff > 0) {
    diffText.textColor = col(HEX.income);
  } else if (summary.diff < 0) {
    diffText.textColor = col(HEX.expense);
  } else {
    diffText.textColor = col(HEX.g800);
  }

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);

  return widget;
}

/**
 * 占位组件渲染器（用于尚未实现的尺寸）
 */
function renderPlaceholderWidget(family, label, { summary, cfg, widgetConfig = null }) {
  const theme = resolveWidgetTheme(cfg, widgetConfig);
  const isLcd = theme === 'lcd';
  const { widget, body } = isLcd
    ? createLcdWidgetShell(`${summary.month} ${label}`, family)
    : createPlatinumWidgetShell(`${summary.month} ${label}`, family);

  const pill = body.addStack();
  pill.backgroundColor = col(isLcd ? HEX.lcdPillBg : HEX.lav);
  if (!isLcd) {
    pill.borderColor = col(HEX.hl);
    pill.borderWidth = 1;
  }
  pill.cornerRadius = 4;
  pill.setPadding(2, 6, 2, 6);

  const badge = pill.addText(`${label} 组件预留入口`);
  badge.font = uiFont(12);
  badge.textColor = col(isLcd ? HEX.lcdPillFg : HEX.black);
  badge.lineLimit = 1;

  body.addSpacer(8);

  const info = body.addText(
    `当前分类：${summary.displayCategory}  本月 ${formatSignedYen(summary.currentTotal, summary.kind)}（较${summary.prevMonthLabel} ${formatDiffYen(summary.diff)}）`
  );
  info.font = uiFont(10);
  info.textColor = col(isLcd ? HEX.lcdInk : HEX.g800);
  info.lineLimit = 3;
  info.minimumScaleFactor = 0.8;

  body.addSpacer();

  const hint = body.addText('TODO: 后续在 ledger_widget.js 对应尺寸渲染函数中扩展布局');
  hint.font = monoFont(9);
  hint.textColor = col(isLcd ? HEX.lcdInkSub : HEX.g700);
  hint.lineLimit = 2;

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

function renderMediumCell(parent, item, { rowH, grid, theme }) {
  const cell = parent.addStack();
  cell.layoutHorizontally();
  cell.centerAlignContent();
  // width=0 交给 SwiftUI/Scriptable 按可用宽度 50/50 均分，适配所有 iPhone 机型与大图标模式
  cell.size = new Size(0, rowH);
  cell.setPadding(0, grid.cellPadX, 0, grid.cellPadX);
  cell.spacing = 4;

  if (!item) {
    cell.addSpacer();
    return cell;
  }

  const isLcd = theme === 'lcd';
  const labelHex = isLcd ? HEX.lcdInk : (theme === 'paper' ? HEX.paperInk : HEX.black);

  addAlignedLabel(cell, item.label, {
    fontSize: grid.labelFont,
    weight: 'medium',
    colorHex: labelHex,
    minimumScaleFactor: 0.7,
  });

  cell.addSpacer();

  const amtText = cell.addText(formatSignedYen(item.absAmount, item.kind));
  amtText.font = monoFont(grid.amountFont);
  amtText.lineLimit = 1;
  amtText.minimumScaleFactor = 0.65;
  amtText.rightAlignText();
  if (isLcd) {
    if (item.kind === 'expense') amtText.textColor = col(HEX.lcdDiffDown);
    else if (item.kind === 'income') amtText.textColor = col(HEX.lcdDiffUp);
    else amtText.textColor = col(HEX.lcdInkSub);
  } else {
    if (item.kind === 'expense') amtText.textColor = col(HEX.mediumExpense);
    else if (item.kind === 'income') amtText.textColor = col(HEX.mediumIncome);
    else amtText.textColor = col(labelHex);
  }

  return cell;
}

/**
 * 中号组件（4×2，方案 2：轻灰便当卡片 Soft Bento · D3 极简顶栏 + 雾感浅色小字金额）
 */
function renderMediumBentoWidget({ data, cfg, titleText }) {
  const { h } = getWidgetCanvasMetrics('medium');
  const pad = 9;
  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.bentoBg);
  widget.setPadding(pad, pad, pad, pad);

  // D3 极简居中月份顶栏（无底框、去掉右上角笔数汇总）
  const hdr = widget.addStack();
  hdr.layoutHorizontally();
  hdr.centerAlignContent();
  hdr.addSpacer();

  const mText = hdr.addText(titleText);
  mText.font = monoFont(10);
  mText.textColor = col(HEX.bentoMuted);
  mText.lineLimit = 1;
  mText.centerAlignText();

  hdr.addSpacer();

  widget.addSpacer(5);

  if (data.items.length === 0) {
    widget.addSpacer();
    const emptyRow = widget.addStack();
    emptyRow.layoutHorizontally();
    emptyRow.addSpacer();
    const emptyText = emptyRow.addText('本月暂无分类数据');
    emptyText.font = uiFont(12);
    emptyText.textColor = col(HEX.bentoInkSub);
    emptyRow.addSpacer();
    widget.addSpacer();
  } else {
    const rowCount = data.grid.rows;
    const gap = rowCount >= 4 ? 4 : 6;
    const tileRadius = rowCount >= 4 ? 9 : 13;
    const innerH = h - pad * 2 - 18;
    const rowH = Math.max(18, Math.floor((innerH - gap * (rowCount - 1)) / rowCount));

    for (let r = 0; r < rowCount; r++) {
      if (r > 0) widget.addSpacer(gap);
      const [leftItem, rightItem] = data.rows[r] || [null, null];
      const rowStack = widget.addStack();
      rowStack.layoutHorizontally();
      rowStack.centerAlignContent();
      rowStack.spacing = gap;

      for (const item of [leftItem, rightItem]) {
        const tile = rowStack.addStack();
        tile.layoutHorizontally();
        tile.centerAlignContent();
        // width=0 结合内部弹性 Spacer，确保左右两张便当卡严格 50/50 占满整行并居中
        tile.size = new Size(0, rowH);
        tile.backgroundColor = col(item ? HEX.bentoTile : HEX.bentoTileEmpty);
        tile.cornerRadius = tileRadius;
        tile.setPadding(0, 12, 0, 12);
        tile.spacing = 6;

        if (!item) {
          tile.addSpacer();
        } else {
          addAlignedLabel(tile, item.label, {
            fontSize: data.grid.labelFont,
            weight: 'semibold',
            colorHex: HEX.bentoInk,
            minimumScaleFactor: 0.7,
          });

          tile.addSpacer();

          const am = tile.addText(formatSignedYen(item.absAmount, item.kind));
          am.font = monoFont(data.grid.amountFont);
          am.lineLimit = 1;
          am.minimumScaleFactor = 0.65;
          am.rightAlignText();
          if (item.kind === 'expense') am.textColor = col(HEX.mediumExpense);
          else if (item.kind === 'income') am.textColor = col(HEX.mediumIncome);
          else am.textColor = col(HEX.bentoInkSub);
        }
      }
    }
  }

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/**
 * 中号组件（4×2，方案 3：暖纸极简账本 Warm Paper · D3 极简居中顶栏 + 雾感浅色小字金额）
 */
function renderMediumPaperWidget({ data, cfg, titleText }) {
  const { h } = getWidgetCanvasMetrics('medium');
  const padX = 14;
  const padY = 11;
  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.paperBg);
  widget.setPadding(padY, padX, padY, padX);

  const hdr = widget.addStack();
  hdr.layoutHorizontally();
  hdr.centerAlignContent();
  hdr.addSpacer();

  const mText = hdr.addText(titleText);
  mText.font = monoFont(10);
  mText.textColor = col(HEX.paperMuted);
  mText.lineLimit = 1;
  mText.centerAlignText();

  hdr.addSpacer();

  widget.addSpacer(5);

  const topRule = widget.addStack();
  topRule.backgroundColor = col(HEX.paperGridRule);
  topRule.size = new Size(0, 1);
  topRule.addSpacer();

  widget.addSpacer(3);

  if (data.items.length === 0) {
    widget.addSpacer();
    const emptyRow = widget.addStack();
    emptyRow.layoutHorizontally();
    emptyRow.addSpacer();
    const emptyText = emptyRow.addText('本月暂无分类数据');
    emptyText.font = uiFont(12);
    emptyText.textColor = col(HEX.paperInkSub);
    emptyRow.addSpacer();
    widget.addSpacer();
  } else {
    const rowCount = data.grid.rows;
    const tableH = h - padY * 2 - 20;
    const rowH = Math.max(17, Math.floor((tableH - (rowCount - 1)) / rowCount));

    for (let r = 0; r < rowCount; r++) {
      if (r > 0) {
        const hLine = widget.addStack();
        hLine.backgroundColor = col(HEX.paperGridRule);
        hLine.size = new Size(0, 1);
        hLine.addSpacer();
      }
      const [leftItem, rightItem] = data.rows[r] || [null, null];
      const rowStack = widget.addStack();
      rowStack.layoutHorizontally();
      rowStack.centerAlignContent();
      rowStack.spacing = 0;

      renderMediumCell(rowStack, leftItem, { rowH, grid: data.grid, theme: 'paper' });

      const vLine = rowStack.addStack();
      vLine.backgroundColor = col(HEX.paperRule);
      vLine.size = new Size(1, Math.max(12, rowH - 6));

      renderMediumCell(rowStack, rightItem, { rowH, grid: data.grid, theme: 'paper' });
    }
  }

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/**
 * 中号组件（4×2）：当前月份全部分类汇总的 2 列表格（2×2 ~ 2×5 动态行数），
 * 按金额绝对值从大到小、从左到右排列，支持 bento / paper / lcd / platinum 四套主题。
 */
function renderMediumWidget({
  transactions = [],
  breakdown = null,
  cfg = {},
  tagConfig = null,
  widgetConfig = null,
  meta = {},
}) {
  const baseData =
    breakdown ||
    buildMonthlyCategoryBreakdown(
      transactions,
      cfg,
      new Date(),
      tagConfig ?? cfg.tagConfig,
      widgetConfig ?? cfg.widgetConfig
    );
  const effectiveGrid = resolveMediumGridSpec(
    baseData.items.length,
    widgetConfig ?? cfg.widgetConfig
  );
  const data = { ...baseData, grid: effectiveGrid };
  const titleSuffix = meta.isMock ? ' DEMO' : (meta.fromCache ? '*' : '');
  const titleText = `${data.month}${titleSuffix}`;
  const theme = resolveWidgetTheme(cfg, widgetConfig);

  if (theme === 'bento') {
    return renderMediumBentoWidget({ data, cfg, titleText });
  }
  if (theme === 'paper') {
    return renderMediumPaperWidget({ data, cfg, titleText });
  }

  const isLcd = theme === 'lcd';

  const { widget, body, metrics } = isLcd
    ? createLcdWidgetShell(titleText, 'medium')
    : createPlatinumWidgetShell(titleText, 'medium');

  const ruleHex = isLcd ? HEX.lcdRule : HEX.g300;

  if (data.items.length === 0) {
    body.addSpacer();
    const emptyRow = body.addStack();
    emptyRow.layoutHorizontally();
    emptyRow.centerAlignContent();
    emptyRow.addSpacer();
    const emptyText = emptyRow.addText('本月暂无分类数据');
    emptyText.font = uiFont(12);
    emptyText.textColor = col(isLcd ? HEX.lcdInkSub : HEX.g700);
    emptyText.centerAlignText();
    emptyRow.addSpacer();
    body.addSpacer();
  } else {
    const tableH = isLcd
      ? metrics.h - metrics.padTop - metrics.padBottom - 20
      : metrics.h - metrics.padTop - metrics.titlebarHeight - 3 - metrics.padBottom - 14;

    const rowCount = data.grid.rows;
    const rowH = Math.max(17, Math.floor((tableH - (rowCount - 1)) / rowCount));

    for (let r = 0; r < rowCount; r++) {
      if (r > 0) {
        const hLine = body.addStack();
        hLine.backgroundColor = col(ruleHex);
        hLine.size = new Size(0, 1);
        hLine.addSpacer();
      }

      const [leftItem, rightItem] = data.rows[r] || [null, null];
      const rowStack = body.addStack();
      rowStack.layoutHorizontally();
      rowStack.centerAlignContent();
      rowStack.spacing = 0;

      renderMediumCell(rowStack, leftItem, { rowH, grid: data.grid, theme });

      const vLine = rowStack.addStack();
      vLine.backgroundColor = col(ruleHex);
      vLine.size = new Size(1, rowH);

      renderMediumCell(rowStack, rightItem, { rowH, grid: data.grid, theme });
    }
  }

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/** 大号组件（4×4）预留入口 — 后续扩展可直接替换此函数实现 */
function renderLargeWidget(ctx) {
  return renderPlaceholderWidget('large', 'LARGE', ctx);
}

/** 超大号组件（iPad）预留入口 — 后续扩展可直接替换此函数实现 */
function renderExtraLargeWidget(ctx) {
  return renderPlaceholderWidget('extraLarge', 'XL', ctx);
}

/** 锁屏组件（Accessory）预留入口 — 后续扩展可直接替换此函数实现 */
function renderAccessoryWidget(family, { summary, cfg }) {
  const widget = new ListWidget();

  const signedAmount = formatSignedYen(summary.currentTotal, summary.kind);
  if (family === 'accessoryInline') {
    widget.addText(`${summary.displayCategory} ${signedAmount}`);
  } else {
    const title = widget.addText(summary.displayCategory);
    title.font = uiFont(12);
    title.lineLimit = 1;
    const val = widget.addText(signedAmount);
    val.font = monoFont(15);
    val.lineLimit = 1;
    val.minimumScaleFactor = 0.6;
  }

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/** 尺寸 → 渲染函数注册表（新增或替换不同尺寸只需维护此处） */
const WIDGET_RENDERERS = {
  small: renderSmallWidget,
  medium: renderMediumWidget,
  large: renderLargeWidget,
  extraLarge: renderExtraLargeWidget,
  accessoryCircular: (ctx) => renderAccessoryWidget('accessoryCircular', ctx),
  accessoryRectangular: (ctx) => renderAccessoryWidget('accessoryRectangular', ctx),
  accessoryInline: (ctx) => renderAccessoryWidget('accessoryInline', ctx),
};

function renderWidgetByFamily(family, ctx) {
  const renderer = WIDGET_RENDERERS[family] || renderSmallWidget;
  return renderer(ctx);
}

function renderStatusWidget(titleText, heading, message, family = 'small', theme = DEFAULT_THEME) {
  const shellFamily = SHELL_FAMILIES.has(family) ? family : 'small';
  const resolved = normalizeWidgetTheme(theme);
  if (resolved === 'bento' || resolved === 'paper') {
    const isBento = resolved === 'bento';
    const widget = new ListWidget();
    widget.backgroundColor = col(isBento ? HEX.bentoBg : HEX.paperBg);
    widget.setPadding(12, 12, 12, 12);

    const card = widget.addStack();
    card.layoutVertically();
    card.backgroundColor = col(isBento ? HEX.bentoTile : HEX.paperBg);
    if (isBento) {
      card.cornerRadius = 16;
      card.setPadding(10, 12, 10, 12);
    }

    const headRow = card.addStack();
    headRow.layoutHorizontally();
    const tLabel = headRow.addText(titleText);
    tLabel.font = monoFont(10.5);
    tLabel.textColor = col(isBento ? HEX.bentoInkSub : HEX.paperInkSub);
    headRow.addSpacer();

    card.addSpacer(6);

    const hText = card.addText(heading);
    hText.font = uiFont(13, 'semibold');
    hText.textColor = col(isBento ? HEX.bentoInk : HEX.paperInk);
    hText.lineLimit = 1;

    card.addSpacer(6);

    const msgText = card.addText(message);
    msgText.font = uiFont(10.5);
    msgText.textColor = col(isBento ? HEX.bentoInkSub : HEX.paperInkSub);
    msgText.lineLimit = 4;
    msgText.minimumScaleFactor = 0.75;

    card.addSpacer();
    widget.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
    return widget;
  }

  const isLcd = resolved === 'lcd';
  const { widget, body } = isLcd
    ? createLcdWidgetShell(titleText, shellFamily)
    : createPlatinumWidgetShell(titleText, shellFamily);

  const pill = body.addStack();
  pill.backgroundColor = col(isLcd ? HEX.lcdPillBg : HEX.lav);
  if (!isLcd) {
    pill.borderColor = col(HEX.hl);
    pill.borderWidth = 1;
  }
  pill.cornerRadius = 4;
  pill.setPadding(2, 6, 2, 6);

  const headText = pill.addText(heading);
  headText.font = uiFont(12);
  headText.textColor = col(isLcd ? HEX.lcdPillFg : HEX.black);
  headText.lineLimit = 1;

  body.addSpacer(8);

  const msgText = body.addText(message);
  msgText.font = uiFont(10);
  msgText.textColor = col(isLcd ? HEX.lcdInk : HEX.g800);
  msgText.lineLimit = 4;
  msgText.minimumScaleFactor = 0.75;

  body.addSpacer();

  widget.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
  return widget;
}

async function presentPreviewByFamily(widget, family) {
  if (family === 'medium' && typeof widget.presentMedium === 'function') {
    await widget.presentMedium();
  } else if (family === 'large' && typeof widget.presentLarge === 'function') {
    await widget.presentLarge();
  } else if (family === 'extraLarge' && typeof widget.presentExtraLarge === 'function') {
    await widget.presentExtraLarge();
  } else if (family === 'accessoryCircular' && typeof widget.presentAccessoryCircular === 'function') {
    await widget.presentAccessoryCircular();
  } else if (family === 'accessoryRectangular' && typeof widget.presentAccessoryRectangular === 'function') {
    await widget.presentAccessoryRectangular();
  } else if (family === 'accessoryInline' && typeof widget.presentAccessoryInline === 'function') {
    await widget.presentAccessoryInline();
  } else if (typeof widget.presentSmall === 'function') {
    await widget.presentSmall();
  }
}

async function promptPreviewFamilyIfNeeded(cfg, runtimeFamily) {
  const runsInWidget = typeof config !== 'undefined' && Boolean(config.runsInWidget);
  const explicit = normalizeWidgetFamily(cfg?.family);
  if (runsInWidget || explicit || typeof Alert === 'undefined') {
    return resolveWidgetFamily(cfg, runtimeFamily);
  }

  const sheet = new Alert();
  sheet.title = '选择预览组件尺寸';
  sheet.message = '桌面运行时会自动适配尺寸，此处仅用于 App 内预览';
  sheet.addAction('小号组件 (Small · 2×2)');
  sheet.addAction('中号组件 (Medium · 4×2)');
  sheet.addCancelAction('取消');

  const idx = await sheet.presentSheet();
  if (idx === 0) return 'small';
  if (idx === 1) return 'medium';
  return null;
}

// ============================================================================
// 8. 入口函数（供 loader 调用或独立运行）
// ============================================================================

async function run(loaderConfig = {}) {
  const rawParam = typeof args !== 'undefined' ? args.widgetParameter : '';
  const cfg = parseWidgetParameter(rawParam, loaderConfig);
  const runtimeFamily = typeof config !== 'undefined' ? config.widgetFamily : '';
  const family = await promptPreviewFamilyIfNeeded(cfg, runtimeFamily);
  if (!family) {
    if (typeof Script !== 'undefined' && typeof Script.complete === 'function') {
      Script.complete();
    }
    return null;
  }

  activeFontUi = cfg.fontUi;
  activeFontMono = cfg.fontMono;

  let widget;
  try {
    if (!cfg.baseUrl) {
      if (cfg.useMockOnUnconfigured) {
        const mockData = buildMockTransactions(cfg.category);
        const tagConfig = normalizeTagConfig(cfg.tagConfig);
        const widgetConfig = normalizeWidgetConfig(cfg.widgetConfig);
        const summary = buildCategoryMonthlySummary(mockData, cfg, new Date(), tagConfig);
        const breakdown = buildMonthlyCategoryBreakdown(
          mockData,
          cfg,
          new Date(),
          tagConfig,
          widgetConfig
        );
        widget = renderWidgetByFamily(family, {
          transactions: mockData,
          summary,
          breakdown,
          tagConfig,
          widgetConfig,
          cfg,
          meta: { isMock: true },
        });
      } else {
        widget = renderStatusWidget('未配置', '缺少地址', '请在 loader 中配置 baseUrl', family, resolveWidgetTheme(cfg));
      }
    } else {
      const resp = await fetchTransactions(cfg);
      const widgetConfig = normalizeWidgetConfig(resp.widgetConfig);
      const resolvedTheme = resolveWidgetTheme(cfg, widgetConfig);
      if (!resp.hasFullAccess) {
        widget = renderStatusWidget(
          currentYearMonth(),
          '未授权',
          '数据已脱敏，请在 loader 中配置 accessToken 或 adminToken',
          family,
          resolvedTheme
        );
      } else {
        const tagConfig = normalizeTagConfig(resp.tagConfig);
        const summary = buildCategoryMonthlySummary(resp.data, cfg, new Date(), tagConfig);
        const breakdown = buildMonthlyCategoryBreakdown(
          resp.data,
          cfg,
          new Date(),
          tagConfig,
          widgetConfig
        );
        widget = renderWidgetByFamily(family, {
          transactions: resp.data,
          summary,
          breakdown,
          tagConfig,
          widgetConfig,
          cfg,
          meta: { fromCache: resp.fromCache },
        });
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    widget = renderStatusWidget(
      currentYearMonth(),
      '加载失败',
      errMsg.slice(0, 80),
      family,
      resolveWidgetTheme(cfg)
    );
  }

  if (typeof config !== 'undefined' && config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await presentPreviewByFamily(widget, family);
  }

  if (typeof Script !== 'undefined' && typeof Script.complete === 'function') {
    Script.complete();
  }
  return widget;
}

const exported = {
  WIDGET_VERSION,
  DEFAULT_CONFIG,
  DEFAULT_WIDGET_FONT_SIZES,
  WIDGET_RENDERERS,
  run,
  normalizeConfigUrls,
  normalizeWidgetFamily,
  normalizeWidgetTheme,
  normalizeThemePref,
  normalizeWidgetFontSizes,
  normalizeWidgetConfig,
  resolveWidgetTheme,
  resolveSmallFontSpec,
  normalizeTagConfig,
  resolveSummaryLevel,
  resolveWidgetFamily,
  promptPreviewFamilyIfNeeded,
  parseWidgetParameter,
  parseCategoryTargets,
  rawSummaryKey,
  summaryKey,
  formatSummaryDisplayLabel,
  matchesCategoryTargets,
  prevYearMonth,
  monthNumberLabel,
  resolveEffectiveMonth,
  buildCategoryMonthlySummary,
  resolveMediumGridSpec,
  buildMonthlyCategoryBreakdown,
  renderWidgetByFamily,
  getWidgetCanvasMetrics,
  getWidgetOuterRadius,
  getPlatinumShellMetrics,
  getLcdShellMetrics,
  pickHeroFontSize,
  formatYen,
  formatSignedYen,
  formatDiffYen,
  splitLeadingEmoji,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = exported;
}

// 独立直接复制到 Scriptable 运行时自动启动
if (
  typeof Script !== 'undefined' &&
  typeof LOADER_CONFIG === 'undefined' &&
  (typeof module === 'undefined' || !module.exports)
) {
  run().catch((err) => {
    console.error(err);
    Script.complete();
  });
}
