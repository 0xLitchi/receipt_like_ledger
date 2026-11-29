// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: receipt;

/* LEDGER_WIDGET_MODULE v1.0.0 */
/**
 * 小票记账本 (Receipt Like Ledger) — iOS Scriptable 小号 (2×2) 桌面小组件
 *
 * 视觉风格：Mac OS 8/9 Platinum 像素窗口风格（与网页端保持一致）+ Fusion Pixel 字体
 * 功能：按配置的分类，汇总当前月份该分类的汇总金额，并展示与上个月同类目汇总数的差异值。
 *
 * 推荐通过 ledger_widget_loader.js 从 Cloudflare Pages 自动拉取最新版本运行，
 * 也可以直接复制进 Scriptable 独立调试。
 *
 * Parameter 覆盖语法（多个条件用 ; / & / 换行分隔）：
 *   直接填分类名：
 *     餐饮
 *     餐饮,咖啡
 *     杂项/麻将
 *   或使用键值覆盖：
 *     category=餐饮;ledger=Default
 *     category=餐饮,外卖;label=吃喝;month=2026-11
 *     category=工资;type=INCOME
 */

const WIDGET_VERSION = '1.0.0';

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
  // Fusion Pixel Font PostScript 字体名（未安装时自动回退系统字体）
  fontUi: 'Fusion-Pixel-12px-Prop-zh-Hans-Regular',
  fontMono: 'Fusion-Pixel-12px-Mono-zh-Hans-Regular',
  // 建议系统刷新间隔（分钟）
  refreshMinutes: 30,
  // 请求超时时间（秒）
  requestTimeoutSeconds: 10,
  // 未配置 baseUrl 时展示演示数据，方便直接预览
  useMockOnUnconfigured: true,
};

// ============================================================================
// 1. 视觉常量（严格对齐 src/index.css 的 Platinum 调色板）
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
  income: '#b91c1c', // 收入红 / 增加
  expense: '#15803d', // 支出绿 / 减少
  stripeDark: '#777777',
};

const VALID_TYPES = new Set(['ALL', 'EXPENSE', 'INCOME']);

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

function uiFont(size) {
  return activeFontUi ? new Font(activeFontUi, size) : Font.systemFont(size);
}

function monoFont(size) {
  return activeFontMono ? new Font(activeFontMono, size) : Font.mediumMonospacedSystemFont(size);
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

function categoryLabel(t) {
  const main = String(t?.category || '').trim();
  if (!main) return '';
  const sub = String(t?.subcategory || '').trim();
  return sub ? `${main}/${sub}` : main;
}

function summaryKey(t) {
  if (isTransferTransaction(t)) return String(t.category || '').trim() || '转账';
  const main = String(t.category || '').trim() || '其它';
  const sub = String(t.subcategory || '').trim();
  if (main === '杂项' && sub) return `杂项/${sub}`;
  return main;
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

function matchesCategoryTargets(t, targets) {
  const isTransfer = isTransferTransaction(t);
  if (targets.length === 0) {
    return !isTransfer;
  }

  const key = summaryKey(t);
  const full = categoryLabel(t);
  const main = String(t.category || '').trim() || '其它';

  if (isTransfer) {
    return targets.some((target) => target === '转账' || target === key || target === full);
  }

  return targets.some((target) => target === key || target === full || target === main);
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

function aggregateMonthCategory(transactions, { ym, targets, ledger, member, type }) {
  let net = 0;
  let expense = 0;
  let income = 0;
  let count = 0;

  for (const t of transactions) {
    if (!matchesLedgerFilter(t, ledger)) continue;
    if (!String(t.date || '').startsWith(ym)) continue;
    if (member && member !== 'ALL' && t.member !== member) continue;
    if (!matchesCategoryTargets(t, targets)) continue;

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
function buildCategoryMonthlySummary(rawTransactions, cfg, now = new Date()) {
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

  const cur = aggregateMonthCategory(transactions, { ym: month, targets, ledger, member, type });
  const prev = aggregateMonthCategory(transactions, { ym: prevMonth, targets, ledger, member, type });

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

  const displayCategory =
    String(cfg.label || '').trim() ||
    (targets.length === 0 ? '全部分类' : targets.join('+'));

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

function formatDiffYen(diff) {
  const val = round2(diff);
  if (val > 0) return `+¥${formatNumber(val, 2)}`;
  if (val < 0) return `-¥${formatNumber(val, 2)}`;
  return '¥0.00';
}

function pickHeroFontSize(amountText) {
  const len = amountText.length;
  if (len <= 7) return 23; // ¥328.00
  if (len <= 9) return 20; // ¥1,286.50
  if (len <= 10) return 18; // ¥12,860.50
  if (len <= 11) return 16; // ¥128,600.50
  return 14;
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

function buildWebAppUrl(cfg) {
  if (!cfg.baseUrl) return '';
  if (cfg.accessToken) {
    return `${cfg.baseUrl}/?token=${encodeURIComponent(cfg.accessToken)}`;
  }
  return `${cfg.baseUrl}/`;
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
    { id: 'm1', title: '午饭', date: `${curYm}-03`, amount: -38.5, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm2', title: '聚餐', date: `${curYm}-09`, amount: -420.0, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm3', title: '晚饭', date: `${curYm}-15`, amount: -168.0, member: 'B', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'm4', title: '采购', date: `${curYm}-21`, amount: -660.0, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'p1', title: '上月聚餐', date: `${prevYm}-05`, amount: -520.0, member: 'A', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
    { id: 'p2', title: '上月日常', date: `${prevYm}-18`, amount: -922.5, member: 'B', category: cat, subcategory: '', ledger: 'Default', tx_type: 'normal' },
  ];
}

// ============================================================================
// 6. Platinum 像素窗口绘图（DrawContext）
// ============================================================================

function drawPlatinumWindowBg(width = 340, height = 340) {
  const dc = new DrawContext();
  dc.size = new Size(width, height);
  dc.opaque = true;
  dc.respectScreenScale = false;

  // 外围桌面灰（平滑衔接 iOS 小组件圆角）
  dc.setFillColor(col(HEX.g400));
  dc.fillRect(new Rect(0, 0, width, height));

  const m = 16;
  const shadowOffset = 4;
  const winW = width - m * 2 - shadowOffset;
  const winH = height - m * 2 - shadowOffset;

  // 经典 2pt 硬黑阴影
  dc.setFillColor(col(HEX.black));
  dc.fillRect(new Rect(m + shadowOffset, m + shadowOffset, winW, winH));

  // 窗口外框（1pt 实线黑框）
  dc.setFillColor(col(HEX.black));
  dc.fillRect(new Rect(m, m, winW, winH));

  // 窗口灰底
  const b = 2;
  dc.setFillColor(col(HEX.g400));
  dc.fillRect(new Rect(m + b, m + b, winW - b * 2, winH - b * 2));

  // 左/上高光斜角（Platinum 3D bevel）
  dc.setFillColor(col(HEX.white));
  dc.fillRect(new Rect(m + b, m + b, winW - b * 2, 2));
  dc.fillRect(new Rect(m + b, m + b, 2, winH - b * 2));

  // 右/下暗部斜角
  dc.setFillColor(col(HEX.g600));
  dc.fillRect(new Rect(m + b, m + winH - b - 2, winW - b * 2, 2));
  dc.fillRect(new Rect(m + winW - b - 2, m + b, 2, winH - b * 2));

  return dc.getImage();
}

function drawCloseBoxImage() {
  const s = 22;
  const dc = new DrawContext();
  dc.size = new Size(s, s);
  dc.opaque = true;
  dc.respectScreenScale = false;

  dc.setFillColor(col(HEX.black));
  dc.fillRect(new Rect(0, 0, s, s));

  dc.setFillColor(col(HEX.g200));
  dc.fillRect(new Rect(2, 2, s - 4, s - 4));

  dc.setFillColor(col(HEX.white));
  dc.fillRect(new Rect(2, 2, s - 4, 2));
  dc.fillRect(new Rect(2, 2, 2, s - 4));

  dc.setFillColor(col(HEX.g600));
  dc.fillRect(new Rect(2, s - 4, s - 4, 2));
  dc.fillRect(new Rect(s - 4, 2, 2, s - 4));

  return dc.getImage();
}

function drawTitlebarStripesImage(widthPt = 24, heightPt = 10) {
  const scale = 2;
  const w = Math.max(8, Math.round(widthPt * scale));
  const h = Math.max(8, Math.round(heightPt * scale));
  const dc = new DrawContext();
  dc.size = new Size(w, h);
  dc.opaque = true;
  dc.respectScreenScale = false;

  dc.setFillColor(col(HEX.g400));
  dc.fillRect(new Rect(0, 0, w, h));

  // 经典 Mac OS 8/9 水平双色条纹（白/深灰交替）
  for (let y = 0; y < h; y += 4) {
    dc.setFillColor(col(HEX.white));
    dc.fillRect(new Rect(0, y, w, 2));
    if (y + 2 < h) {
      dc.setFillColor(col(HEX.stripeDark));
      dc.fillRect(new Rect(0, y + 2, w, 2));
    }
  }

  return dc.getImage();
}

// ============================================================================
// 7. 多尺寸组件渲染与分发（Style B: Platinum 像素窗口）
// ============================================================================

const SHELL_SPECS = {
  small: { bgW: 340, bgH: 340, leftStripe: 14, rightStripe: 28 },
  medium: { bgW: 720, bgH: 340, leftStripe: 68, rightStripe: 86 },
  large: { bgW: 720, bgH: 740, leftStripe: 68, rightStripe: 86 },
  extraLarge: { bgW: 1120, bgH: 740, leftStripe: 140, rightStripe: 158 },
};

function createPlatinumWidgetShell(titleText, webUrl, family = 'small') {
  const spec = SHELL_SPECS[family] || SHELL_SPECS.small;
  const widget = new ListWidget();
  widget.backgroundColor = col(HEX.g400);
  widget.backgroundImage = drawPlatinumWindowBg(spec.bgW, spec.bgH);
  widget.setPadding(12, 12, 14, 14);

  if (webUrl) {
    widget.url = webUrl;
  }

  // 顶部 Platinum 标题栏
  const titlebar = widget.addStack();
  titlebar.layoutHorizontally();
  titlebar.centerAlignContent();
  titlebar.spacing = 4;

  const closeImg = titlebar.addImage(drawCloseBoxImage());
  closeImg.imageSize = new Size(10, 10);

  const leftStripe = titlebar.addImage(drawTitlebarStripesImage(spec.leftStripe, 9));
  leftStripe.imageSize = new Size(spec.leftStripe, 9);

  const titleLabel = titlebar.addText(titleText);
  titleLabel.font = monoFont(10);
  titleLabel.textColor = col(HEX.black);
  titleLabel.lineLimit = 1;
  titleLabel.minimumScaleFactor = 0.75;

  const rightStripe = titlebar.addImage(drawTitlebarStripesImage(spec.rightStripe, 9));
  rightStripe.imageSize = new Size(spec.rightStripe, 9);

  widget.addSpacer(5);

  // 内部白底黑框面板
  const body = widget.addStack();
  body.layoutVertically();
  body.backgroundColor = col(HEX.white);
  body.borderColor = col(HEX.black);
  body.borderWidth = 1;
  body.cornerRadius = 0;
  body.setPadding(8, 8, 8, 8);

  return { widget, body };
}

/**
 * 小号组件（2×2）：按配置的分类展示当月汇总金额 + 较上月同类目差异值
 */
function renderSmallWidget({ summary, cfg, meta = {} }) {
  const titleSuffix = meta.isMock ? ' DEMO' : (meta.fromCache ? '*' : '');
  const { widget, body } = createPlatinumWidgetShell(
    `${summary.month}${titleSuffix}`,
    buildWebAppUrl(cfg),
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
  pill.cornerRadius = 0;
  pill.setPadding(2, 5, 2, 5);

  const catText = pill.addText(summary.displayCategory);
  catText.font = uiFont(10);
  catText.textColor = col(HEX.black);
  catText.lineLimit = 1;
  catText.minimumScaleFactor = 0.7;

  topRow.addSpacer();

  const countText = topRow.addText(`${summary.currentCount}笔`);
  countText.font = monoFont(9.5);
  countText.textColor = col(HEX.g800);
  countText.lineLimit = 1;
  countText.minimumScaleFactor = 0.8;

  body.addSpacer();

  // 中央主金额（本月汇总）
  const amountStr = formatYen(summary.currentTotal);
  const amountRow = body.addStack();
  amountRow.layoutHorizontally();
  amountRow.centerAlignContent();

  const amountText = amountRow.addText(amountStr);
  amountText.font = monoFont(pickHeroFontSize(amountStr));
  amountText.lineLimit = 1;
  amountText.minimumScaleFactor = 0.55;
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
  diffText.font = monoFont(10);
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
function renderPlaceholderWidget(family, label, { summary, cfg }) {
  const { widget, body } = createPlatinumWidgetShell(
    `${summary.month} ${label}`,
    buildWebAppUrl(cfg),
    family
  );

  const pill = body.addStack();
  pill.backgroundColor = col(HEX.lav);
  pill.borderColor = col(HEX.hl);
  pill.borderWidth = 1;
  pill.setPadding(2, 6, 2, 6);

  const badge = pill.addText(`${label} 组件预留入口`);
  badge.font = uiFont(10);
  badge.textColor = col(HEX.black);
  badge.lineLimit = 1;

  body.addSpacer(8);

  const info = body.addText(
    `当前分类：${summary.displayCategory}  本月 ${formatYen(summary.currentTotal)}（较${summary.prevMonthLabel} ${formatDiffYen(summary.diff)}）`
  );
  info.font = uiFont(10);
  info.textColor = col(HEX.g800);
  info.lineLimit = 3;
  info.minimumScaleFactor = 0.8;

  body.addSpacer();

  const hint = body.addText('TODO: 后续在 ledger_widget.js 对应尺寸渲染函数中扩展布局');
  hint.font = monoFont(9);
  hint.textColor = col(HEX.g700);
  hint.lineLimit = 2;

  const refreshMs = Math.max(5, Number(cfg.refreshMinutes) || 30) * 60 * 1000;
  widget.refreshAfterDate = new Date(Date.now() + refreshMs);
  return widget;
}

/** 中号组件（4×2）预留入口 — 后续扩展可直接替换此函数实现 */
function renderMediumWidget(ctx) {
  return renderPlaceholderWidget('medium', 'MEDIUM', ctx);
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
  const webUrl = buildWebAppUrl(cfg);
  if (webUrl) widget.url = webUrl;

  if (family === 'accessoryInline') {
    widget.addText(`${summary.displayCategory} ${formatYen(summary.currentTotal)}`);
  } else {
    const title = widget.addText(summary.displayCategory);
    title.font = uiFont(10);
    title.lineLimit = 1;
    const val = widget.addText(formatYen(summary.currentTotal));
    val.font = monoFont(13);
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

function renderStatusWidget(titleText, heading, message, webUrl, family = 'small') {
  const shellFamily = SHELL_SPECS[family] ? family : 'small';
  const { widget, body } = createPlatinumWidgetShell(titleText, webUrl, shellFamily);

  const pill = body.addStack();
  pill.backgroundColor = col(HEX.lav);
  pill.borderColor = col(HEX.hl);
  pill.borderWidth = 1;
  pill.setPadding(2, 5, 2, 5);

  const headText = pill.addText(heading);
  headText.font = uiFont(10);
  headText.textColor = col(HEX.black);
  headText.lineLimit = 1;

  body.addSpacer(8);

  const msgText = body.addText(message);
  msgText.font = uiFont(10);
  msgText.textColor = col(HEX.g800);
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

// ============================================================================
// 8. 入口函数（供 loader 调用或独立运行）
// ============================================================================

async function run(loaderConfig = {}) {
  const rawParam = typeof args !== 'undefined' ? args.widgetParameter : '';
  const cfg = parseWidgetParameter(rawParam, loaderConfig);
  const runtimeFamily = typeof config !== 'undefined' ? config.widgetFamily : '';
  const family = resolveWidgetFamily(cfg, runtimeFamily);

  activeFontUi = cfg.fontUi;
  activeFontMono = cfg.fontMono;

  let widget;
  try {
    if (!cfg.baseUrl) {
      if (cfg.useMockOnUnconfigured) {
        const mockData = buildMockTransactions(cfg.category);
        const summary = buildCategoryMonthlySummary(mockData, cfg);
        widget = renderWidgetByFamily(family, {
          transactions: mockData,
          summary,
          cfg,
          meta: { isMock: true },
        });
      } else {
        widget = renderStatusWidget('未配置', '缺少地址', '请在 loader 中配置 baseUrl', '', family);
      }
    } else {
      const resp = await fetchTransactions(cfg);
      if (!resp.hasFullAccess) {
        widget = renderStatusWidget(
          currentYearMonth(),
          '未授权',
          '数据已脱敏，请在 loader 中配置 accessToken 或 adminToken',
          buildWebAppUrl(cfg),
          family
        );
      } else {
        const summary = buildCategoryMonthlySummary(resp.data, cfg);
        widget = renderWidgetByFamily(family, {
          transactions: resp.data,
          summary,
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
      buildWebAppUrl(cfg),
      family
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
  WIDGET_RENDERERS,
  run,
  normalizeConfigUrls,
  normalizeWidgetFamily,
  resolveWidgetFamily,
  parseWidgetParameter,
  parseCategoryTargets,
  matchesCategoryTargets,
  prevYearMonth,
  monthNumberLabel,
  resolveEffectiveMonth,
  buildCategoryMonthlySummary,
  renderWidgetByFamily,
  formatYen,
  formatDiffYen,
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
