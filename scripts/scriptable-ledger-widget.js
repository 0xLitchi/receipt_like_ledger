// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: receipt;

/**
 * 小票记账本 (Receipt Like Ledger) — iOS Scriptable 桌面小组件
 *
 * 视觉风格：1:1 还原 Web 端 Classic Mac OS 8/9 Platinum 桌面窗体，并针对 iOS 小组件同心圆角深度适配
 * 适配尺寸：覆盖从最小到最大的 4 种主屏幕小组件类型
 *   1. small      (2×2)  — 紧凑收支总览窗体（支出 / 收入 / 净计）
 *   2. medium     (4×2)  — 收支总览 + Top 4 分类统计条（或最近明细）
 *   3. large      (4×4)  — 双窗体纵向桌面（总览与分类 + 账单明细流）
 *   4. extraLarge (8×4)  — iPad 双栏完整桌面（左：总览 + 分类统计，右：账单明细流）
 *   (附带锁屏 accessoryRectangular / accessoryCircular / accessoryInline 兜底适配)
 *
 * 使用方法：
 * 1. 修改下方 DEFAULT_CONFIG.baseUrl 为你的 Cloudflare Pages 部署地址（支持直接粘贴带 ?token= 的访问链接）。
 * 2. 若后端配置了 ACCESS_TOKEN，填入 accessToken（通过 ?token= 鉴权）；
 *    或填写管理员凭证 adminToken / adminPassword（通过请求头鉴权，不拼进 URL）。
 * 3. 添加 Scriptable 小组件时，可在「Parameter」中按实例覆盖筛选参数，例如：
 *      ledger=Default;month=2026-11;type=EXPENSE
 *      ledger=储蓄;mediumRight=live
 *    支持简写：直接填账本名（如 Default）、月份（如 2026-11 / CURRENT / ALL）或尺寸名（small/medium/large/extraLarge）。
 * 4. 在 Scriptable App 内直接运行本脚本，可弹窗预览全部 4 种尺寸效果。
 */

const DEFAULT_CONFIG = {
  // 必填：你的部署域名，例如 'https://receipt-ledger.pages.dev'（也可直接粘贴带 ?token= 的链接）
  baseUrl: '',
  // 可选：Cloudflare 环境变量 ACCESS_TOKEN（GET /api/transactions?token=...）
  accessToken: '',
  // 可选：管理员会话 token（请求头 X-Admin-Token）
  adminToken: '',
  // 可选：管理员密码（请求头 X-Admin-Password）
  adminPassword: '',
  // 默认账本：'ALL'（全部账本）| 'Default' | 具体账本名
  ledger: 'ALL',
  // 默认月份：'LATEST'（最新有数据月份）| 'CURRENT'（当前自然月）| 'ALL' | 'YYYY-MM'
  month: 'LATEST',
  // 明细类型：'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER'
  type: 'ALL',
  // medium 尺寸右栏模式：'categories'（分类柱状图）| 'live'（最近明细）
  mediumRight: 'categories',
  // 建议系统刷新间隔（分钟）
  refreshMinutes: 30,
  // 未填写 baseUrl 时展示演示数据，方便先直接预览 4 种尺寸 UI
  useMockOnUnconfigured: true,
};

// ============================================================================
// 1. Platinum 视觉常量（同步自 src/index.css & src/components/Platinum/colors.ts）
// ============================================================================

const HEX = {
  black: '#262626',
  white: '#ffffff',
  g100: '#f6f6f6',
  g200: '#eeeeee',
  g300: '#dddddd',
  g400: '#cccccc',
  g500: '#bbbbbb',
  g600: '#999999',
  g700: '#808080',
  g800: '#666666',
  stripeDark: '#777777',
  textMuted: '#555555',
  textSub: '#444444',
  textDark: '#333333',
  rowDivider: '#f0f0f0',
  hl: '#333399',
  lav: '#ccccff',
  orange: '#ff6600',
  income: '#b91c1c', // 收入红（与 src/index.css --income 一致）
  expense: '#15803d', // 支出绿（与 src/index.css --expense 一致）
  transfer: '#333399', // 转账靛蓝
  unlockedDot: '#336633',
};

const MEMBER_COLORS = [
  '#333399', // 靛蓝
  '#ff6600', // 橙色
  '#008080', // 青绿
  '#cc3366', // 玫红
  '#339933', // 翠绿
  '#9933cc', // 紫色
  '#cc9900', // 琥珀
  '#3366cc', // 钴蓝
  '#996633', // 棕褐
  '#669900', // 橄榄
];

const colorCache = new Map();
function col(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    c = new Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}

const imageCache = new Map();

// ============================================================================
// 2. 配置解析与参数覆盖
// ============================================================================

const VALID_TYPES = new Set(['ALL', 'EXPENSE', 'INCOME', 'TRANSFER']);

function parseWidgetParameter(rawParam, baseConfig) {
  const cfg = { ...baseConfig, familyOverride: '' };
  const raw = String(rawParam || '').trim();
  if (!raw) return normalizeConfigUrls(cfg);

  const tokens = raw
    .split(/[;,&\n]+/)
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
      } else if (k === 'ledger' || k === 'book') {
        cfg.ledger = v.toUpperCase() === 'ALL' ? 'ALL' : v;
      } else if (k === 'month' || k === 'ym') {
        const up = v.toUpperCase();
        cfg.month = up === 'ALL' || up === 'LATEST' || up === 'CURRENT' ? up : v;
      } else if (k === 'type' || k === 'filter') {
        const up = v.toUpperCase();
        if (VALID_TYPES.has(up)) cfg.type = up;
      } else if (k === 'size' || k === 'family') {
        const matched = normalizeFamilyInput(v);
        if (matched) cfg.familyOverride = matched;
      } else if (k === 'right' || k === 'mediumright' || k === 'mode') {
        cfg.mediumRight = v.toLowerCase() === 'live' ? 'live' : 'categories';
      }
    } else {
      // 位置简写：自动识别尺寸 / 月份 / 类型 / 账本名
      const familyMatch = normalizeFamilyInput(token);
      const up = token.toUpperCase();
      if (familyMatch) {
        cfg.familyOverride = familyMatch;
      } else if (/^\d{4}-\d{2}$/.test(token) || up === 'LATEST' || up === 'CURRENT') {
        cfg.month = up === 'LATEST' || up === 'CURRENT' ? up : token;
      } else if (VALID_TYPES.has(up) && up !== 'ALL') {
        cfg.type = up;
      } else if (token.toLowerCase() === 'live' || token.toLowerCase() === 'categories') {
        cfg.mediumRight = token.toLowerCase();
      } else {
        cfg.ledger = up === 'ALL' ? 'ALL' : token;
      }
    }
  }

  return normalizeConfigUrls(cfg);
}

/** 清洗 baseUrl：剥离 hash/query/尾斜杠；若直接粘贴了 ?token=xxx 或 ?admin_token=xxx 自动提取 */
function normalizeConfigUrls(cfg) {
  const raw = String(cfg.baseUrl || '').trim();
  if (!raw) return { ...cfg, baseUrl: '' };

  const withoutHash = raw.split('#')[0];
  const qIdx = withoutHash.indexOf('?');
  let cleanBase = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const queryStr = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : '';

  cleanBase = cleanBase.replace(/\/api\/transactions\/?$/i, '').replace(/\/+$/, '');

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

function normalizeFamilyInput(val) {
  const lower = String(val || '').trim().toLowerCase();
  if (lower === 'small' || lower === 's' || lower === '1') return 'small';
  if (lower === 'medium' || lower === 'm' || lower === '2') return 'medium';
  if (lower === 'large' || lower === 'l' || lower === '3') return 'large';
  if (lower === 'extralarge' || lower === 'xl' || lower === 'xlarge' || lower === '4') return 'extraLarge';
  return '';
}

// ============================================================================
// 3. 业务计算逻辑（严格对齐 src/features/ledger/use-ledger.ts & formatters.ts）
// ============================================================================

/** 将日期字符串规范化为 YYYY-MM-DD（兼容 YYYY/M/D、YYYY-M-D、带时间戳等格式） */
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
  if (!t || !t.category) return '';
  return t.subcategory ? `${t.category}/${t.subcategory}` : t.category;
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
    ledger: normalizeLedgerName(t.ledger),
    tx_type: isTransferTransaction(t) ? 'transfer' : 'normal',
    to_ledger: String(t.to_ledger || '').trim(),
  }));
}

function expandTransactionsForDisplay(transactions) {
  const result = [];
  for (const t of transactions) {
    if (!isTransferTransaction(t)) {
      result.push(t);
      continue;
    }
    const absAmount = Math.abs(Number(t.amount) || 0);
    const fromLedger = normalizeLedgerName(t.ledger);
    const toLedger = normalizeLedgerName(t.to_ledger);

    result.push({
      ...t,
      id: `${t.id}::in`,
      sourceId: t.id,
      member: '',
      amount: absAmount,
      ledger: toLedger,
      to_ledger: toLedger,
      tx_type: 'transfer',
      transferLeg: 'in',
      counterpartyLedger: fromLedger,
    });

    result.push({
      ...t,
      id: `${t.id}::out`,
      sourceId: t.id,
      member: '',
      amount: absAmount === 0 ? 0 : -absAmount,
      ledger: fromLedger,
      to_ledger: toLedger,
      tx_type: 'transfer',
      transferLeg: 'out',
      counterpartyLedger: toLedger,
    });
  }
  return result;
}

function buildAvailableMonths(transactions) {
  const set = new Set();
  for (const t of transactions) {
    const ym = String(t.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
  }
  return Array.from(set).sort().reverse();
}

function currentYearMonth(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function resolveEffectiveMonth(monthPref, availableMonths, now = new Date()) {
  const pref = String(monthPref || 'LATEST').trim().toUpperCase();
  if (pref === 'ALL') return 'ALL';
  if (pref === 'CURRENT') return currentYearMonth(now);
  if (/^\d{4}-\d{2}$/.test(monthPref)) return monthPref;
  return availableMonths[0] || currentYearMonth(now);
}

function filterTransactions(expanded, filters) {
  return expanded.filter((t) => {
    const isExpandedTransfer = Boolean(t.transferLeg);
    if (isExpandedTransfer) {
      if (filters.ledger && filters.ledger !== 'ALL' && normalizeLedgerName(t.ledger) !== filters.ledger) {
        return false;
      }
    } else if (!matchesLedgerFilter(t, filters.ledger)) {
      return false;
    }

    if (filters.month !== 'ALL' && !String(t.date || '').startsWith(filters.month)) {
      return false;
    }

    const transfer = isExpandedTransfer || isTransferTransaction(t);
    if (filters.type === 'TRANSFER' && !transfer) return false;
    if (filters.type === 'EXPENSE') {
      if (isExpandedTransfer) {
        if (t.transferLeg !== 'out') return false;
      } else if (transfer || Number(t.amount) >= 0) {
        return false;
      }
    }
    if (filters.type === 'INCOME') {
      if (isExpandedTransfer) {
        if (t.transferLeg !== 'in') return false;
      } else if (transfer || Number(t.amount) <= 0) {
        return false;
      }
    }

    return true;
  });
}

function computeStats(transactions, ledgerFilter = 'ALL') {
  let income = 0;
  let expense = 0;
  const includeTransferLegs = Boolean(ledgerFilter && ledgerFilter !== 'ALL');

  for (const t of transactions) {
    const transfer = Boolean(t.transferLeg) || isTransferTransaction(t);
    const amt = Number(t.amount) || 0;
    if (transfer) {
      if (!includeTransferLegs) continue;
      if (t.transferLeg === 'in' || (!t.transferLeg && String(t.to_ledger || '').trim() === ledgerFilter)) {
        income += Math.abs(amt);
      } else if (t.transferLeg === 'out' || (!t.transferLeg && normalizeLedgerName(t.ledger) === ledgerFilter)) {
        expense += Math.abs(amt);
      }
      continue;
    }
    if (amt > 0) income += amt;
    else expense += Math.abs(amt);
  }

  return {
    totalIncome: income,
    totalExpense: expense,
    netBalance: income - expense,
    count: transactions.length,
  };
}

function computeCategoryBarWidths(values) {
  if (values.length === 0) return [];
  let maxVal = 0;
  let minPositive = Infinity;
  for (const raw of values) {
    const v = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    if (v > maxVal) maxVal = v;
    if (v > 0 && v < minPositive) minPositive = v;
  }
  if (maxVal <= 0) return values.map(() => 0);

  const TARGET_MIN_RATIO = 0.06;
  const ratio = minPositive < Infinity && minPositive > 0 ? maxVal / minPositive : 1;
  const exponent =
    ratio > 1
      ? Math.min(1, Math.max(0.3, Math.log(1 / TARGET_MIN_RATIO) / Math.log(ratio)))
      : 1;

  return values.map((raw) => {
    const v = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    if (v <= 0) return 0;
    return Math.max(3, Math.pow(v / maxVal, exponent) * 100);
  });
}

function computeCategoryRows(monthTransactions, typeFilter, hasFullAccess) {
  if (typeFilter === 'TRANSFER') return [];
  const scope = monthTransactions.filter((t) => {
    if (isTransferTransaction(t)) return false;
    const amt = Number(t.amount) || 0;
    if (typeFilter === 'EXPENSE') return amt < 0;
    if (typeFilter === 'INCOME') return amt > 0;
    return true;
  });

  const map = new Map();
  for (const t of scope) {
    const key = summaryKey(t);
    const cur = map.get(key) || { net: 0, count: 0 };
    cur.net += hasFullAccess ? (Number(t.amount) || 0) : 0;
    cur.count += 1;
    map.set(key, cur);
  }

  const list = Array.from(map.entries()).map(([name, v]) => ({
    name,
    netTotal: v.net,
    absVal: Math.abs(v.net),
    count: v.count,
    barPct: 0,
  }));

  list.sort((a, b) => (hasFullAccess ? b.absVal - a.absVal : b.count - a.count));
  const widths = computeCategoryBarWidths(list.map((r) => (hasFullAccess ? r.absVal : r.count)));
  for (let i = 0; i < list.length; i++) {
    list[i].barPct = widths[i] ?? 0;
  }
  return list;
}

/** 按规范日期倒序分组，同日保留服务端 created_at DESC 顺序 */
function groupByDate(transactions) {
  const map = new Map();
  for (const t of transactions) {
    const d = normalizeDateStr(t.date) || '未知日期';
    const list = map.get(d) || [];
    list.push(t);
    map.set(d, list);
  }
  return Array.from(map.keys())
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((d) => ({
      date: d,
      shortDate: d.length >= 10 ? d.slice(5) : d,
      items: map.get(d) || [],
    }));
}

function flattenDateGroups(dateGroups) {
  const out = [];
  for (const g of dateGroups || []) {
    for (const item of g.items) out.push(item);
  }
  return out;
}

function memberDotColor(name) {
  if (!name) return '#808080';
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return MEMBER_COLORS[hash % MEMBER_COLORS.length];
}

function buildMemberColorMap(allTransactions) {
  const set = new Set();
  for (const t of allTransactions) {
    if (isTransferTransaction(t)) continue;
    const m = String(t.member || '').trim();
    if (m) set.add(m);
  }
  const unique = Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const map = new Map();
  unique.forEach((name, idx) => {
    map.set(name, MEMBER_COLORS[idx % MEMBER_COLORS.length]);
  });
  return map;
}

function formatNumber2(absNum) {
  const fixed = Math.abs(Number(absNum) || 0).toFixed(2);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${parts[0]}.${parts[1]}`;
}

function formatCurrency(amount, showPlus = false, showSymbol = true) {
  const num = Number(amount) || 0;
  const isNegative = num < 0;
  const absVal = formatNumber2(num);
  const symbol = showSymbol ? '￥' : '';
  if (isNegative) return `${symbol}-${absVal}`;
  if (showPlus && num > 0) return `${symbol}+${absVal}`;
  return `${symbol}${absVal}`;
}

function formatMonthLong(ym) {
  if (ym === 'ALL') return '全部';
  const [y, m] = String(ym || '').split('-');
  if (!y || !m) return String(ym || '');
  return `${y}年${m.padStart(2, '0')}月`;
}

function formatMonthCompact(ym) {
  if (ym === 'ALL') return '全部';
  const [y, m] = String(ym || '').split('-');
  if (!y || !m) return String(ym || '');
  return `${y}.${m.padStart(2, '0')}`;
}

function formatClockTime(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function truncateText(text, maxUnits) {
  const str = String(text || '');
  if (!str || maxUnits <= 0) return '';
  let units = 0;
  let out = '';
  for (const ch of str) {
    const w = ch.charCodeAt(0) > 127 ? 1.85 : 1;
    if (units + w > maxUnits) return `${out}…`;
    units += w;
    out += ch;
  }
  return out;
}

// ============================================================================
// 4. 数据获取、本地缓存与演示数据
// ============================================================================

const DEMO_TRANSACTIONS = [
  { id: 't0', title: '早餐·豆浆油条', date: '2026-10-20', amount: -12.5, member: '荔枝', category: '餐饮', subcategory: '早餐', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
  { id: 't1', title: '超市采购', date: '2026-10-20', amount: -238.9, member: '扶正', category: '杂项', subcategory: '日用', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
  { id: 't6', title: '地铁通勤', date: '2026-10-19', amount: -48, member: '扶正', category: '交通', subcategory: '地铁', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
  { id: 't7', title: '', date: '2026-10-19', amount: -6, member: '荔枝', category: '交通', subcategory: '公交', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
  { id: 't5', title: '奶茶', date: '2026-10-18', amount: -18, member: '荔枝', category: '餐饮', subcategory: '饮料', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
  { id: 't2', title: '月度定存', date: '2026-10-16', amount: 2000, member: '', category: '转账', subcategory: '储蓄划转', ledger: 'Default', tx_type: 'transfer', to_ledger: '储蓄' },
  { id: 't8', title: '理财利息', date: '2026-10-15', amount: 85.6, member: '扶正', category: '收入', subcategory: '理财', ledger: '储蓄', tx_type: 'normal', to_ledger: '' },
  { id: 't4', title: '本月工资', date: '2026-10-10', amount: 12800, member: '扶正', category: '收入', subcategory: '工资', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
  { id: 't3', title: '房租', date: '2026-10-05', amount: -3900, member: '荔枝', category: '住房', subcategory: '押金', ledger: 'Default', tx_type: 'normal', to_ledger: '' },
];

function getCacheFilePath(cfg) {
  const fm = FileManager.local();
  const baseKey = String(cfg.baseUrl || 'default').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 40);
  const authScope = cfg.adminToken || cfg.adminPassword ? 'admin' : cfg.accessToken ? 'tok' : 'pub';
  return fm.joinPath(fm.cacheDirectory(), `receipt_ledger_${baseKey}_${authScope}.json`);
}

function readCache(cfg) {
  try {
    const fm = FileManager.local();
    const path = getCacheFilePath(cfg);
    if (!fm.fileExists(path)) return null;
    const raw = fm.readString(path);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCache(cfg, payload) {
  try {
    const fm = FileManager.local();
    const path = getCacheFilePath(cfg);
    fm.writeString(path, JSON.stringify({ ...payload, cachedAt: Date.now() }));
  } catch {
    // 忽略缓存写入异常
  }
}

function clearCache(cfg) {
  try {
    const fm = FileManager.local();
    const path = getCacheFilePath(cfg);
    if (fm.fileExists(path)) fm.remove(path);
  } catch {
    // 忽略删除异常
  }
}

function buildTransactionsApiUrl(cfg) {
  const params = [`_t=${Date.now()}`];
  if (cfg.accessToken) {
    params.push(`token=${encodeURIComponent(cfg.accessToken.trim())}`);
  }
  return `${cfg.baseUrl}/api/transactions?${params.join('&')}`;
}

function buildWebOpenUrl(cfg) {
  if (!cfg.baseUrl) return '';
  if (cfg.accessToken) {
    return `${cfg.baseUrl}/?token=${encodeURIComponent(cfg.accessToken.trim())}`;
  }
  return `${cfg.baseUrl}/`;
}

async function fetchLedgerPayload(cfg) {
  if (!cfg.baseUrl) {
    if (cfg.useMockOnUnconfigured) {
      return {
        transactions: DEMO_TRANSACTIONS,
        hasFullAccess: true,
        isAdmin: false,
        source: 'demo',
        updatedAt: new Date(),
        errorMessage: '',
      };
    }
    return {
      transactions: [],
      hasFullAccess: false,
      isAdmin: false,
      source: 'error',
      updatedAt: new Date(),
      errorMessage: '请先在脚本顶部填写 DEFAULT_CONFIG.baseUrl',
    };
  }

  const req = new Request(buildTransactionsApiUrl(cfg));
  req.method = 'GET';
  req.timeoutInterval = 10;
  const headers = {
    Accept: 'application/json',
    'Cache-Control': 'no-cache, no-store',
  };
  const isAdminCred = Boolean(cfg.adminToken || cfg.adminPassword);
  if (cfg.adminToken) headers['X-Admin-Token'] = cfg.adminToken.trim();
  if (cfg.adminPassword) headers['X-Admin-Password'] = cfg.adminPassword.trim();
  req.headers = headers;

  try {
    const json = await req.loadJSON();
    if (!json || json.success === false || !Array.isArray(json.data)) {
      throw new Error((json && (json.message || json.error)) || 'API 返回格式异常');
    }
    const payload = {
      transactions: json.data,
      hasFullAccess: json.hasFullAccess !== false,
      isAdmin: isAdminCred && json.hasFullAccess !== false,
      source: 'live',
      updatedAt: new Date(),
      errorMessage: '',
    };
    writeCache(cfg, {
      transactions: payload.transactions,
      hasFullAccess: payload.hasFullAccess,
      isAdmin: payload.isAdmin,
    });
    return payload;
  } catch (err) {
    const cached = readCache(cfg);
    if (cached && Array.isArray(cached.transactions)) {
      return {
        transactions: cached.transactions,
        hasFullAccess: cached.hasFullAccess !== false,
        isAdmin: Boolean(cached.isAdmin),
        source: 'cache',
        updatedAt: cached.cachedAt ? new Date(cached.cachedAt) : new Date(),
        errorMessage: '',
      };
    }
    return {
      transactions: [],
      hasFullAccess: false,
      isAdmin: false,
      source: 'error',
      updatedAt: new Date(),
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

function deriveLedgerViewModel(payload, cfg) {
  const allTransactions = normalizeTransactions(payload.transactions || []);
  const ledgerFilter = cfg.ledger || 'ALL';
  const typeFilter = cfg.type || 'ALL';
  const hasFullAccess = Boolean(payload.hasFullAccess);

  const ledgerTransactions = allTransactions.filter((t) => matchesLedgerFilter(t, ledgerFilter));
  const availableMonths = buildAvailableMonths(ledgerTransactions);
  const effectiveMonth = resolveEffectiveMonth(cfg.month, availableMonths);

  const monthTransactions =
    effectiveMonth && effectiveMonth !== 'ALL'
      ? ledgerTransactions.filter((t) => String(t.date || '').startsWith(effectiveMonth))
      : ledgerTransactions;

  const hasTransfersInRange = monthTransactions.some((t) => isTransferTransaction(t));
  const effectiveType = !hasTransfersInRange && typeFilter === 'TRANSFER' ? 'ALL' : typeFilter;

  const expanded = expandTransactionsForDisplay(allTransactions);
  const filtered = filterTransactions(expanded, {
    ledger: ledgerFilter,
    month: effectiveMonth,
    type: effectiveType,
  });

  const stats = computeStats(filtered, ledgerFilter);
  const dateGroups = groupByDate(filtered);
  const sortedFeed = flattenDateGroups(dateGroups);
  const categoryRows = computeCategoryRows(monthTransactions, effectiveType, hasFullAccess);
  const memberColorMap = buildMemberColorMap(allTransactions);

  let statusText = '脱敏模式';
  let statusDotColor = HEX.g600;
  if (payload.source === 'demo') {
    statusText = '演示数据';
    statusDotColor = HEX.orange;
  } else if (payload.source === 'cache') {
    statusText = '离线缓存';
    statusDotColor = HEX.orange;
  } else if (payload.source === 'error') {
    statusText = '请求失败';
    statusDotColor = HEX.income;
  } else if (payload.isAdmin) {
    statusText = '管理员';
    statusDotColor = HEX.hl;
  } else if (hasFullAccess) {
    statusText = '已解锁';
    statusDotColor = HEX.unlockedDot;
  }

  return {
    allTransactions,
    monthTransactions,
    filtered,
    sortedFeed,
    stats,
    dateGroups,
    categoryRows,
    memberColorMap,
    hasTransfersInRange,
    ledgerFilter,
    effectiveMonth,
    effectiveType,
    hasFullAccess,
    isAdmin: Boolean(payload.isAdmin),
    source: payload.source,
    updatedAt: payload.updatedAt || new Date(),
    errorMessage: payload.errorMessage || '',
    statusText,
    statusDotColor,
  };
}

// ============================================================================
// 5. 响应式设备尺寸与 Platinum 像素绘图原语（DrawContext + 缓存）
// ============================================================================

function getCanvasMetrics(family) {
  let screenW = 390;
  let screenH = 844;
  try {
    const s = Device.screenSize();
    if (s && s.width && s.height) {
      screenW = Math.min(s.width, s.height);
      screenH = Math.max(s.width, s.height);
    }
  } catch {
    // 回退标准 iPhone 尺寸
  }

  const isPad = screenW >= 744;
  const isMaxPhone = !isPad && screenW >= 428;
  const isPro16Phone = !isPad && screenW >= 400 && screenW < 428;
  const isCompactPhone = !isPad && screenW <= 375;

  if (family === 'small') {
    const side = isMaxPhone ? 170 : isPro16Phone ? 162 : isCompactPhone ? 155 : 158;
    return { w: side, h: side };
  }
  if (family === 'medium') {
    const w = isMaxPhone ? 364 : isPro16Phone ? 344 : isCompactPhone ? 329 : isPad ? 330 : 338;
    const h = isMaxPhone ? 170 : isPro16Phone ? 162 : isCompactPhone ? 155 : 158;
    return { w, h };
  }
  if (family === 'large') {
    const w = isMaxPhone ? 364 : isPro16Phone ? 344 : isCompactPhone ? 329 : isPad ? 330 : 338;
    const h = isMaxPhone ? 382 : isPro16Phone ? 366 : isCompactPhone ? 345 : 354;
    return { w, h };
  }
  // extraLarge (iPad 8×4)
  const w = isPad ? (screenH >= 1194 ? 715 : 680) : 680;
  const h = isPad ? (screenH >= 1194 ? 360 : 345) : 354;
  return { w, h };
}

/** 绘制 Classic Platinum 标题栏关闭方块 (.pt-tbox) */
function drawCloseBoxImage(size = 10) {
  const key = `closeBox:${size}`;
  if (imageCache.has(key)) return imageCache.get(key);

  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  ctx.setFillColor(col(HEX.g700));
  ctx.fillRect(new Rect(0, 0, size, size));
  ctx.setFillColor(col(HEX.white));
  ctx.fillRect(new Rect(1, 1, size - 1, size - 1));

  ctx.setFillColor(col(HEX.black));
  ctx.fillRect(new Rect(1, 1, size - 2, size - 2));

  ctx.setFillColor(col(HEX.white));
  ctx.fillRect(new Rect(2, 2, size - 4, size - 4));
  ctx.setFillColor(col(HEX.g700));
  ctx.fillRect(new Rect(3, 3, size - 5, size - 5));

  ctx.setFillColor(col('#d4d4d4'));
  ctx.fillRect(new Rect(3, 3, size - 6, size - 6));

  const img = ctx.getImage();
  imageCache.set(key, img);
  return img;
}

/** 逐像素还原 PlatinumChrome.tsx 的 12×12 PixelDot 圆球 */
function drawPixelDotImage(hexColor, size = 10) {
  const key = `dot:${hexColor}:${size}`;
  if (imageCache.has(key)) return imageCache.get(key);

  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const u = size / 12;
  const px = (x, y, w, h, hex) => {
    ctx.setFillColor(col(hex));
    ctx.fillRect(new Rect(x * u, y * u, w * u, h * u));
  };

  px(4, 1, 4, 1, hexColor);
  px(2, 2, 8, 2, hexColor);
  px(1, 4, 10, 4, hexColor);
  px(2, 8, 8, 2, hexColor);
  px(4, 10, 4, 1, hexColor);

  px(3, 2, 1, 1, HEX.white);
  px(2, 3, 1, 1, HEX.white);

  px(4, 0, 4, 1, HEX.black);
  px(2, 1, 2, 1, HEX.black);
  px(8, 1, 2, 1, HEX.black);
  px(1, 2, 1, 2, HEX.black);
  px(10, 2, 1, 2, HEX.black);
  px(0, 4, 1, 4, HEX.black);
  px(11, 4, 1, 4, HEX.black);
  px(1, 8, 1, 2, HEX.black);
  px(10, 8, 1, 2, HEX.black);
  px(2, 10, 2, 1, HEX.black);
  px(8, 10, 2, 1, HEX.black);
  px(4, 11, 4, 1, HEX.black);

  const img = ctx.getImage();
  imageCache.set(key, img);
  return img;
}

/** 绘制带淡紫底条 (.pt-row .bar) 的分类统计条 */
function drawCategoryBarImage(label, barPct, width, height = 16, fontSize = 10, countTag = '') {
  const w = Math.max(40, Math.round(width));
  const h = Math.max(13, Math.round(height));
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const clampedPct = Math.max(0, Math.min(100, Number(barPct) || 0));
  if (clampedPct > 0) {
    const barW = Math.max(3, Math.round((w * clampedPct) / 100));
    ctx.setFillColor(col(HEX.lav));
    ctx.fillRect(new Rect(0, 0, barW, h));
  }

  const tagText = countTag ? ` ${countTag}` : '';
  const maxUnits = Math.max(4, Math.floor((w - 8) / (fontSize * 0.6)));
  const mainText = truncateText(label, Math.max(3, maxUnits - tagText.length));
  const fullText = tagText ? `${mainText}${tagText}` : mainText;

  ctx.setFont(Font.systemFont(fontSize));
  ctx.setTextColor(col(HEX.black));
  ctx.setTextAlignedLeft();
  const yOff = Math.max(0, Math.floor((h - fontSize * 1.25) / 2));
  ctx.drawTextInRect(fullText, new Rect(4, yOff, w - 6, h - yOff));

  return ctx.getImage();
}

// ============================================================================
// 6. 同心圆角 Platinum 窗体与组件构建器（适配 iOS Widget ~23pt 圆角）
// ============================================================================

function addHairline(parent, hexColor = HEX.black, height = 1) {
  const line = parent.addStack();
  line.layoutHorizontally();
  line.backgroundColor = col(hexColor);
  line.size = new Size(0, height);
  line.addSpacer();
  return line;
}

function addVerticalDivider(parent, hexColor = HEX.g300, width = 1, height = 0) {
  const div = parent.addStack();
  div.layoutVertically();
  div.backgroundColor = col(hexColor);
  div.size = new Size(width, height);
  if (height === 0) div.addSpacer();
  return div;
}

function addDot(parent, hexColor, size = 10) {
  const img = parent.addImage(drawPixelDotImage(hexColor, size));
  img.imageSize = new Size(size, size);
  img.resizable = false;
  return img;
}

/**
 * 纯弹性矢量横纹条（等效 CSS `.pt-stripe { flex: 1 }`）：
 * 无论设备宽度、字号或标题长度如何，左右横纹始终自动撑满至标题栏两端并严格居中标题。
 */
function addFlexPinstripe(bar, pairs = 4) {
  const stripe = bar.addStack();
  stripe.layoutVertically();
  stripe.spacing = 0;
  for (let i = 0; i < pairs; i++) {
    const hi = stripe.addStack();
    hi.layoutHorizontally();
    hi.backgroundColor = col(HEX.white);
    hi.size = new Size(0, 1);
    hi.addSpacer();

    const lo = stripe.addStack();
    lo.layoutHorizontally();
    lo.backgroundColor = col(HEX.stripeDark);
    lo.size = new Size(0, 1);
    lo.addSpacer();
  }
  return stripe;
}

/**
 * 构建适配 iOS 小组件同心圆角的 Classic Platinum 窗体：
 * 同心圆角 2px 硬投影 + 1px 炭黑边框 + #cccccc 外框 + 弹性全宽横纹标题栏 + 内凹纯白圆角内容区
 */
function createPlatinumWindow(parent, options) {
  const {
    title,
    showCloseBox = true,
    titleFontSize = 10.5,
    closeBoxSize = 10,
    stripePairs = 4,
    outerRadius = 14,
    frameRadius = 9,
    titleInsetX = 6,
  } = options;

  // 2px 同心圆角硬投影包装
  const shadow = parent.addStack();
  shadow.layoutVertically();
  shadow.backgroundColor = col(HEX.black);
  shadow.cornerRadius = outerRadius + 1;
  shadow.setPadding(0, 0, 2, 2);

  // 窗体银灰壳 (.pt-window)
  const win = shadow.addStack();
  win.layoutVertically();
  win.backgroundColor = col(HEX.g400);
  win.borderColor = col(HEX.black);
  win.borderWidth = 1;
  win.cornerRadius = outerRadius;
  win.setPadding(3, 5, 5, 5);
  win.spacing = 2;

  // 标题栏 (.pt-titlebar)：左右缩进避让圆角弧线，两侧横纹自适应撑满
  const bar = win.addStack();
  bar.layoutHorizontally();
  bar.centerAlignContent();
  bar.setPadding(0.5, titleInsetX, 0.5, titleInsetX);
  bar.spacing = 4;

  if (showCloseBox) {
    const cb = bar.addImage(drawCloseBoxImage(closeBoxSize));
    cb.imageSize = new Size(closeBoxSize, closeBoxSize);
    cb.resizable = false;
  }

  addFlexPinstripe(bar, stripePairs);

  const titleEl = bar.addText(title);
  titleEl.font = Font.boldSystemFont(titleFontSize);
  titleEl.textColor = col(HEX.black);
  titleEl.lineLimit = 1;
  titleEl.minimumScaleFactor = 0.72;

  addFlexPinstripe(bar, stripePairs);

  // 内凹纯白圆角内容框 (.pt-frame)
  const frame = win.addStack();
  frame.layoutVertically();
  frame.backgroundColor = col(HEX.white);
  frame.borderColor = col(HEX.black);
  frame.borderWidth = 1;
  frame.cornerRadius = frameRadius;
  frame.spacing = 0;

  return { shadow, win, frame };
}

function addStrip(frame, pad = [2.5, 8, 2.5, 8]) {
  const strip = frame.addStack();
  strip.layoutHorizontally();
  strip.centerAlignContent();
  strip.backgroundColor = col(HEX.g300);
  strip.setPadding(pad[0], pad[1], pad[2], pad[3]);
  strip.spacing = 4;
  return strip;
}

function addTabPill(strip, label, active) {
  const pill = strip.addStack();
  pill.setPadding(1, 5, 1, 5);
  pill.cornerRadius = 3;
  pill.borderWidth = 1;
  pill.borderColor = col(HEX.black);
  pill.backgroundColor = col(active ? HEX.g800 : HEX.g300);
  const t = pill.addText(label);
  t.font = Font.boldSystemFont(8.5);
  t.textColor = col(active ? HEX.white : HEX.black);
  t.lineLimit = 1;
  return pill;
}

function addStatusBar(frame, leftText, vm, pad = [2.5, 8, 2.5, 8], dotSize = 9) {
  addHairline(frame, HEX.black, 1);
  const bar = addStrip(frame, pad);

  if (leftText) {
    const lt = bar.addText(leftText);
    lt.font = Font.mediumMonospacedSystemFont(8.5);
    lt.textColor = col(HEX.textMuted);
    lt.lineLimit = 1;
    lt.minimumScaleFactor = 0.72;
  }

  bar.addSpacer();

  const right = bar.addStack();
  right.layoutHorizontally();
  right.centerAlignContent();
  right.spacing = 3;
  addDot(right, vm.statusDotColor, dotSize);
  const badge = right.addText(vm.statusText);
  badge.font = Font.boldSystemFont(8.5);
  badge.textColor = col(HEX.textDark);
  badge.lineLimit = 1;
}

function maskAmount(val, hasFullAccess, showPlus = false, showSymbol = true) {
  if (!hasFullAccess) return showSymbol ? '￥***.**' : '***.**';
  return formatCurrency(val, showPlus, showSymbol);
}

function amountColorHex(amount, hasFullAccess) {
  if (!hasFullAccess) return HEX.g800;
  return Number(amount) >= 0 ? HEX.income : HEX.expense;
}

function ledgerDisplayLabel(ledgerFilter) {
  return !ledgerFilter || ledgerFilter === 'ALL' ? '全部账本' : ledgerFilter;
}

function typeDisplayLabel(typeFilter) {
  if (typeFilter === 'EXPENSE') return '支出';
  if (typeFilter === 'INCOME') return '收入';
  if (typeFilter === 'TRANSFER') return '转账';
  return '全部';
}

function renderCategoryRows(container, rows, vm, options) {
  const {
    maxRows,
    barWidth,
    rowHeight = 15,
    fontSize = 9.5,
    amountFontSize = 9.5,
    showCount = false,
    emptyText = '本月暂无分类数据',
  } = options;

  if (!rows || rows.length === 0) {
    const empty = container.addText(emptyText);
    empty.font = Font.systemFont(fontSize);
    empty.textColor = col(HEX.g700);
    empty.lineLimit = 1;
    return 0;
  }

  const visible = rows.slice(0, maxRows);
  for (const item of visible) {
    const row = container.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    row.spacing = 4;

    const countTag = showCount ? `(${item.count})` : '';
    const barImg = row.addImage(
      drawCategoryBarImage(item.name, item.barPct, barWidth, rowHeight, fontSize, countTag)
    );
    barImg.imageSize = new Size(barWidth, rowHeight);
    barImg.resizable = false;

    row.addSpacer();

    const amtText = maskAmount(item.netTotal, vm.hasFullAccess, true, false);
    const amtEl = row.addText(amtText);
    amtEl.font = Font.mediumMonospacedSystemFont(amountFontSize);
    amtEl.textColor = col(amountColorHex(item.netTotal, vm.hasFullAccess));
    amtEl.rightAlignText();
    amtEl.lineLimit = 1;
    amtEl.minimumScaleFactor = 0.72;
  }
  return visible.length;
}

/** 渲染单条明细行（对齐 LedgerDesk.tsx .pt-live-row，保护金额列不被长备注挤压） */
function renderLiveTxRow(container, tx, vm, options) {
  const {
    showWho = true,
    whoWidth = 46,
    catWidth = 66,
    maxNoteUnits = 12,
    dotSize = 9,
    fontSize = 9.5,
    pad = [2, 8, 2, 8],
  } = options;

  const isTransfer = Boolean(tx.transferLeg) || isTransferTransaction(tx);
  const isTransferIn = tx.transferLeg === 'in';
  const isTransferOut = tx.transferLeg === 'out';
  const legLedger = normalizeLedgerName(tx.ledger);
  const fromLedger = isTransferIn ? tx.counterpartyLedger || 'Default' : legLedger;
  const toLedger = isTransferOut ? tx.counterpartyLedger || normalizeLedgerName(tx.to_ledger) : legLedger;
  const isNonDefaultLedger = legLedger !== 'Default';
  const cat = categoryLabel(tx);
  const rowCatLabel = isTransferIn ? '转账/转入' : isTransferOut ? '转账/转出' : cat || '—';
  const memberName = tx.member || '默认';
  const dotColor = vm.memberColorMap.get(memberName) || memberDotColor(memberName);
  const noteText = vm.hasFullAccess ? String(tx.title || '').trim() : tx.title ? '***' : '';
  const transferLedgerLabel = isTransferOut ? fromLedger : isTransferIn ? toLedger : legLedger;

  const row = container.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  row.setPadding(pad[0], pad[1], pad[2], pad[3]);
  row.spacing = 4;

  // 1. 成员列（PixelDot + 名称；转账留白对齐）
  if (showWho) {
    const who = row.addStack();
    who.layoutHorizontally();
    who.centerAlignContent();
    who.spacing = 3;
    who.size = new Size(whoWidth, 0);
    if (!isTransfer) {
      addDot(who, dotColor, dotSize);
      const mEl = who.addText(memberName);
      mEl.font = isNonDefaultLedger ? Font.italicSystemFont(fontSize) : Font.systemFont(fontSize);
      mEl.textColor = col(HEX.black);
      mEl.lineLimit = 1;
      mEl.minimumScaleFactor = 0.78;
    }
    who.addSpacer();
  }

  // 2. 分类列
  const ccBox = row.addStack();
  ccBox.layoutHorizontally();
  ccBox.centerAlignContent();
  if (catWidth > 0) ccBox.size = new Size(catWidth, 0);
  const ccEl = ccBox.addText(rowCatLabel);
  ccEl.font = isNonDefaultLedger ? Font.italicSystemFont(fontSize - 0.5) : Font.mediumMonospacedSystemFont(fontSize - 0.5);
  ccEl.textColor = col(HEX.textMuted);
  ccEl.lineLimit = 1;
  ccEl.minimumScaleFactor = 0.75;
  if (catWidth > 0) ccBox.addSpacer();

  // 3. 备注 / 转账账本列（按字符宽度安全截断，避免挤压右侧金额）
  const rawNote = isTransfer ? transferLedgerLabel : noteText;
  const noteVal = maxNoteUnits > 0 ? truncateText(rawNote, maxNoteUnits) : '';
  if (noteVal) {
    const noteEl = row.addText(noteVal);
    noteEl.font = isTransfer || isNonDefaultLedger ? Font.italicSystemFont(fontSize - 0.5) : Font.systemFont(fontSize - 0.5);
    noteEl.textColor = col(HEX.black);
    noteEl.lineLimit = 1;
    noteEl.minimumScaleFactor = 0.78;
  }

  row.addSpacer();

  // 4. 金额列
  const amtText = maskAmount(tx.amount, vm.hasFullAccess, true, false);
  const amtEl = row.addText(amtText);
  amtEl.font = Font.boldMonospacedSystemFont(fontSize);
  amtEl.textColor = col(amountColorHex(tx.amount, vm.hasFullAccess));
  amtEl.rightAlignText();
  amtEl.lineLimit = 1;
  amtEl.minimumScaleFactor = 0.72;
}

/** 按实际像素高度预算渲染带日期分组头的明细流，填满可用视口并避免无故提前截断 */
function renderGroupedLiveFeed(frame, vm, options) {
  const {
    maxHeightPx,
    showWho = true,
    whoWidth = 46,
    catWidth = 66,
    maxNoteUnits = 12,
    dotSize = 9,
    fontSize = 9.5,
    pad = [2, 8, 2, 8],
    headerPadY = 1.5,
    showGroupCount = false,
  } = options;

  if (!vm.dateGroups || vm.dateGroups.length === 0) {
    const emptyBox = frame.addStack();
    emptyBox.layoutVertically();
    emptyBox.setPadding(16, 8, 16, 8);
    emptyBox.centerAlignContent();
    const empty = emptyBox.addText('当前筛选条件下暂无记账明细');
    empty.font = Font.systemFont(fontSize);
    empty.textColor = col(HEX.g700);
    empty.centerAlignText();
    return 0;
  }

  const headerH = Math.ceil((fontSize - 0.5) * 1.2) + headerPadY * 2 + 2;
  const rowH = Math.ceil(fontSize * 1.22) + pad[0] + pad[2] + 1;

  let usedPx = 0;
  let renderedItems = 0;

  for (let gIdx = 0; gIdx < vm.dateGroups.length; gIdx++) {
    const group = vm.dateGroups[gIdx];
    const groupLeadPx = (gIdx > 0 ? 1 : 0) + headerH + rowH;
    if (usedPx + groupLeadPx > maxHeightPx) break;

    if (gIdx > 0) {
      addHairline(frame, HEX.g300, 1);
      usedPx += 1;
    }

    const header = frame.addStack();
    header.layoutHorizontally();
    header.centerAlignContent();
    header.backgroundColor = col(HEX.g200);
    header.setPadding(headerPadY, pad[1], headerPadY, pad[3]);

    const dEl = header.addText(group.date);
    dEl.font = Font.boldMonospacedSystemFont(fontSize - 0.5);
    dEl.textColor = col(HEX.textSub);
    dEl.lineLimit = 1;

    header.addSpacer();

    if (showGroupCount) {
      const cEl = header.addText(`${group.items.length} 笔`);
      cEl.font = Font.mediumMonospacedSystemFont(fontSize - 1);
      cEl.textColor = col(HEX.g700);
      cEl.lineLimit = 1;
    }

    addHairline(frame, HEX.g300, 1);
    usedPx += headerH;

    for (let i = 0; i < group.items.length; i++) {
      if (i > 0 && usedPx + rowH > maxHeightPx) break;
      if (i > 0) addHairline(frame, HEX.rowDivider, 1);
      renderLiveTxRow(frame, group.items[i], vm, {
        showWho,
        whoWidth,
        catWidth,
        maxNoteUnits,
        dotSize,
        fontSize,
        pad,
      });
      usedPx += rowH;
      renderedItems += 1;
    }
  }

  return renderedItems;
}

// ============================================================================
// 7. 四种主屏幕 Widget 布局构建器（small → medium → large → extraLarge）
// ============================================================================

/** 类型 1：Small (2×2) — 同心圆角紧凑 Platinum 收支总览窗体 */
function buildSmallWidget(widget, vm) {
  widget.setPadding(8, 8, 8, 8);

  const { frame } = createPlatinumWindow(widget, {
    title: 'Ledger',
    showCloseBox: true,
    titleFontSize: 9.5,
    closeBoxSize: 9,
    stripePairs: 4,
    outerRadius: 14,
    frameRadius: 9,
    titleInsetX: 5,
  });

  // 账本 + 月份条
  const strip = addStrip(frame, [2, 7, 2, 7]);
  const lEl = strip.addText(vm.ledgerFilter === 'ALL' ? '全部账本' : vm.ledgerFilter);
  lEl.font = Font.boldSystemFont(8.5);
  lEl.textColor = col(HEX.black);
  lEl.lineLimit = 1;
  lEl.minimumScaleFactor = 0.72;
  strip.addSpacer();
  const mEl = strip.addText(formatMonthCompact(vm.effectiveMonth));
  mEl.font = Font.boldMonospacedSystemFont(8.5);
  mEl.textColor = col(HEX.textMuted);
  mEl.lineLimit = 1;

  addHairline(frame, HEX.black, 1);

  // KPI 垂直堆叠（支出 + 收入）
  const body = frame.addStack();
  body.layoutVertically();
  body.setPadding(3, 7, 3, 7);
  body.spacing = 1.5;

  const expLab = body.addText('支出');
  expLab.font = Font.systemFont(8.5);
  expLab.textColor = col(HEX.textMuted);
  const expVal = body.addText(maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, true));
  expVal.font = Font.boldMonospacedSystemFont(14);
  expVal.textColor = col(vm.hasFullAccess ? HEX.expense : HEX.g800);
  expVal.lineLimit = 1;
  expVal.minimumScaleFactor = 0.56;

  body.addSpacer(1);
  addHairline(body, HEX.g300, 1);
  body.addSpacer(1);

  const incLab = body.addText('收入');
  incLab.font = Font.systemFont(8.5);
  incLab.textColor = col(HEX.textMuted);
  const incVal = body.addText(maskAmount(vm.stats.totalIncome, vm.hasFullAccess, true, true));
  incVal.font = Font.boldMonospacedSystemFont(14);
  incVal.textColor = col(vm.hasFullAccess ? HEX.income : HEX.g800);
  incVal.lineLimit = 1;
  incVal.minimumScaleFactor = 0.56;

  frame.addSpacer();

  // 底部状态栏：净计 + 状态圆点 + 笔数
  addHairline(frame, HEX.black, 1);
  const status = addStrip(frame, [2, 7, 2.5, 7]);
  const netShort = maskAmount(vm.stats.netBalance, vm.hasFullAccess, true, false);
  const netEl = status.addText(`净 ${netShort}`);
  netEl.font = Font.mediumMonospacedSystemFont(8);
  netEl.textColor = col(HEX.textDark);
  netEl.lineLimit = 1;
  netEl.minimumScaleFactor = 0.65;

  status.addSpacer();

  addDot(status, vm.statusDotColor, 8);
  const cntEl = status.addText(`${vm.stats.count}笔`);
  cntEl.font = Font.mediumMonospacedSystemFont(8);
  cntEl.textColor = col(HEX.textSub);
  cntEl.lineLimit = 1;
}

/** 类型 2：Medium (4×2) — 同心圆角双栏 Platinum 窗体（左 KPI 总览，右 Top 4 分类柱状图或最近明细） */
function buildMediumWidget(widget, vm, metrics, cfg) {
  widget.setPadding(8, 8, 8, 8);
  const frameInnerW = metrics.w - 30;

  const ledgerSuffix = vm.ledgerFilter === 'ALL' ? '' : ` · ${vm.ledgerFilter}`;
  const title = `Ledger${ledgerSuffix} · ${formatMonthLong(vm.effectiveMonth)}`;

  const { frame } = createPlatinumWindow(widget, {
    title,
    showCloseBox: true,
    titleFontSize: 10,
    closeBoxSize: 9.5,
    stripePairs: 4,
    outerRadius: 14,
    frameRadius: 9,
    titleInsetX: 6,
  });

  // 顶部信息条
  const strip = addStrip(frame, [2, 8, 2, 8]);
  const metaLeft = strip.addText(`${ledgerDisplayLabel(vm.ledgerFilter)} · 共 ${vm.stats.count} 笔`);
  metaLeft.font = Font.boldSystemFont(8.5);
  metaLeft.textColor = col(HEX.textSub);
  metaLeft.lineLimit = 1;
  metaLeft.minimumScaleFactor = 0.78;
  strip.addSpacer();
  const netEl = strip.addText(`净计: ${maskAmount(vm.stats.netBalance, vm.hasFullAccess, true, true)}`);
  netEl.font = Font.boldMonospacedSystemFont(8.5);
  netEl.textColor = col(HEX.textDark);
  netEl.lineLimit = 1;
  netEl.minimumScaleFactor = 0.75;

  addHairline(frame, HEX.black, 1);

  // 主体左右双栏
  const body = frame.addStack();
  body.layoutHorizontally();
  body.topAlignContent();

  const leftW = Math.round(frameInnerW * 0.41);
  const rightW = frameInnerW - leftW - 1;

  // 左栏：支出 / 收入 KPI
  const leftPane = body.addStack();
  leftPane.layoutVertically();
  leftPane.size = new Size(leftW, 0);
  leftPane.setPadding(4, 8, 4, 6);
  leftPane.spacing = 1.5;

  const expLab = leftPane.addText('支出');
  expLab.font = Font.systemFont(9);
  expLab.textColor = col(HEX.textMuted);
  const expVal = leftPane.addText(maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, true));
  expVal.font = Font.boldMonospacedSystemFont(14);
  expVal.textColor = col(vm.hasFullAccess ? HEX.expense : HEX.g800);
  expVal.lineLimit = 1;
  expVal.minimumScaleFactor = 0.58;

  leftPane.addSpacer(2);
  addHairline(leftPane, HEX.g300, 1);
  leftPane.addSpacer(2);

  const incLab = leftPane.addText('收入');
  incLab.font = Font.systemFont(9);
  incLab.textColor = col(HEX.textMuted);
  const incVal = leftPane.addText(maskAmount(vm.stats.totalIncome, vm.hasFullAccess, true, true));
  incVal.font = Font.boldMonospacedSystemFont(14);
  incVal.textColor = col(vm.hasFullAccess ? HEX.income : HEX.g800);
  incVal.lineLimit = 1;
  incVal.minimumScaleFactor = 0.58;

  addVerticalDivider(body, HEX.g300, 1, 74);

  // 右栏：分类柱状图（默认）或按日期倒序最近 4 笔明细
  const rightPane = body.addStack();
  rightPane.layoutVertically();
  rightPane.size = new Size(rightW, 0);
  rightPane.setPadding(4, 6, 4, 8);
  rightPane.spacing = 2.5;

  let footerLeft = `更新 ${formatClockTime(vm.updatedAt)}`;
  if (cfg.mediumRight === 'live') {
    const recent = vm.sortedFeed.slice(0, 4);
    if (recent.length === 0) {
      const empty = rightPane.addText('暂无记账明细');
      empty.font = Font.systemFont(9.5);
      empty.textColor = col(HEX.g700);
    } else {
      for (let i = 0; i < recent.length; i++) {
        if (i > 0) addHairline(rightPane, HEX.rowDivider, 1);
        renderLiveTxRow(rightPane, recent[i], vm, {
          showWho: false,
          catWidth: Math.round(rightW * 0.44),
          maxNoteUnits: 6,
          dotSize: 8,
          fontSize: 9,
          pad: [1, 0, 1, 0],
        });
      }
    }
    footerLeft = `最近 ${recent.length}/${vm.stats.count} 笔 · 更新 ${formatClockTime(vm.updatedAt)}`;
  } else {
    const barW = Math.max(62, rightW - 72);
    const shown = renderCategoryRows(rightPane, vm.categoryRows, vm, {
      maxRows: 4,
      barWidth: barW,
      rowHeight: 14,
      fontSize: 9,
      amountFontSize: 9,
      emptyText: vm.effectiveMonth === 'ALL' ? '暂无分类数据' : '本月暂无分类数据',
    });
    footerLeft = `分类 TOP ${shown} · 更新 ${formatClockTime(vm.updatedAt)}`;
  }

  frame.addSpacer();
  addStatusBar(frame, footerLeft, vm, [2, 8, 2.5, 8], 9);
}

/** 类型 3：Large (4×4) — 同心圆角双窗体纵向 Platinum 桌面（窗体1: 总览+分类 / 窗体2: 账单明细流） */
function buildLargeWidget(widget, vm, metrics) {
  widget.setPadding(9, 9, 9, 9);
  widget.spacing = 6;
  const frameInnerW = metrics.w - 32;

  // ── Window 1: Main Overview + Top Categories ──
  const ledgerSuffix = vm.ledgerFilter === 'ALL' ? '' : ` · ${vm.ledgerFilter}`;
  const w1Title = `Ledger${ledgerSuffix} · ${formatMonthLong(vm.effectiveMonth)}`;

  const win1 = createPlatinumWindow(widget, {
    title: w1Title,
    showCloseBox: true,
    titleFontSize: 10,
    closeBoxSize: 9.5,
    stripePairs: 4,
    outerRadius: 13,
    frameRadius: 9,
    titleInsetX: 6,
  });

  // KPI 两列卡片 (.pt-tiles)
  const tiles = win1.frame.addStack();
  tiles.layoutHorizontally();
  tiles.centerAlignContent();

  const tileW = Math.floor((frameInnerW - 1) / 2);

  const expTile = tiles.addStack();
  expTile.layoutVertically();
  expTile.size = new Size(tileW, 0);
  expTile.setPadding(4, 9, 4, 6);
  expTile.spacing = 1;
  const expL = expTile.addText('支出');
  expL.font = Font.systemFont(9);
  expL.textColor = col(HEX.textMuted);
  const expV = expTile.addText(maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, true));
  expV.font = Font.boldMonospacedSystemFont(15);
  expV.textColor = col(vm.hasFullAccess ? HEX.expense : HEX.g800);
  expV.lineLimit = 1;
  expV.minimumScaleFactor = 0.6;

  addVerticalDivider(tiles, HEX.g300, 1, 38);

  const incTile = tiles.addStack();
  incTile.layoutVertically();
  incTile.size = new Size(tileW, 0);
  incTile.setPadding(4, 9, 4, 6);
  incTile.spacing = 1;
  const incL = incTile.addText('收入');
  incL.font = Font.systemFont(9);
  incL.textColor = col(HEX.textMuted);
  const incV = incTile.addText(maskAmount(vm.stats.totalIncome, vm.hasFullAccess, true, true));
  incV.font = Font.boldMonospacedSystemFont(15);
  incV.textColor = col(vm.hasFullAccess ? HEX.income : HEX.g800);
  incV.lineLimit = 1;
  incV.minimumScaleFactor = 0.6;

  addHairline(win1.frame, HEX.g300, 1);

  // Top 3 分类统计条
  const catWrap = win1.frame.addStack();
  catWrap.layoutVertically();
  catWrap.setPadding(4, 8, 5, 8);
  catWrap.spacing = 2.5;

  const largeBarW = Math.max(116, frameInnerW - 88);
  renderCategoryRows(catWrap, vm.categoryRows, vm, {
    maxRows: 3,
    barWidth: largeBarW,
    rowHeight: 15,
    fontSize: 9.5,
    amountFontSize: 9.5,
    emptyText: vm.effectiveMonth === 'ALL' ? '暂无分类数据' : '本月暂无分类数据',
  });

  // ── Window 2: Transactions Live Feed ──
  const win2 = createPlatinumWindow(widget, {
    title: '账单明细 · Transactions',
    showCloseBox: true,
    titleFontSize: 10,
    closeBoxSize: 9.5,
    stripePairs: 4,
    outerRadius: 13,
    frameRadius: 9,
    titleInsetX: 6,
  });

  // 控制条：类型标签 + 笔数/净计
  const strip2 = addStrip(win2.frame, [2.5, 8, 2.5, 8]);
  addTabPill(strip2, typeDisplayLabel(vm.effectiveType), true);
  if (vm.ledgerFilter !== 'ALL') {
    const lTag = strip2.addText(vm.ledgerFilter);
    lTag.font = Font.boldSystemFont(8.5);
    lTag.textColor = col(HEX.hl);
    lTag.lineLimit = 1;
  }
  strip2.addSpacer();
  const meta2 = strip2.addText(
    `共 ${vm.stats.count} 笔 · 净计: ${maskAmount(vm.stats.netBalance, vm.hasFullAccess, true, true)}`
  );
  meta2.font = Font.mediumMonospacedSystemFont(8.5);
  meta2.textColor = col(HEX.textDark);
  meta2.lineLimit = 1;
  meta2.minimumScaleFactor = 0.72;

  addHairline(win2.frame, HEX.black, 1);

  // 明细行（按实测像素高度动态排满视口，避免半屏留白）
  const availableListH = metrics.h >= 375 ? 188 : metrics.h >= 360 ? 176 : 166;
  const shownCount = renderGroupedLiveFeed(win2.frame, vm, {
    maxHeightPx: availableListH,
    showWho: true,
    whoWidth: 46,
    catWidth: 66,
    maxNoteUnits: 10,
    dotSize: 9,
    fontSize: 9.5,
    pad: [2, 8, 2, 8],
    headerPadY: 1,
    showGroupCount: false,
  });

  win2.frame.addSpacer();
  const countHint = shownCount < vm.stats.count ? `显示 ${shownCount}/${vm.stats.count} 笔 · ` : '';
  addStatusBar(
    win2.frame,
    `${ledgerDisplayLabel(vm.ledgerFilter)} · ${countHint}更新 ${formatClockTime(vm.updatedAt)}`,
    vm,
    [2.5, 8, 2.5, 8],
    9
  );
}

/** 类型 4：Extra Large (iPad 8×4) — 同心圆角完整双栏 Platinum Desktop（复刻 LedgerDesk.tsx 宽屏版） */
function buildExtraLargeWidget(widget, vm, metrics) {
  widget.setPadding(10, 10, 10, 10);
  const totalInnerW = metrics.w - 20;
  const colGap = 7;
  const leftColW = Math.round((totalInnerW - colGap) * 0.42);
  const rightColW = totalInnerW - colGap - leftColW;

  const desk = widget.addStack();
  desk.layoutHorizontally();
  desk.topAlignContent();
  desk.spacing = colGap;

  // ── 左栏 (pt-desk-side)：Window 1 总览 + Window 2 分类统计 ──
  const sideCol = desk.addStack();
  sideCol.layoutVertically();
  sideCol.size = new Size(leftColW, 0);
  sideCol.spacing = 6;

  // Window 1: Main Overview
  const ledgerSuffix =
    vm.ledgerFilter === 'ALL'
      ? ' · 全部账本'
      : vm.ledgerFilter !== 'Default'
      ? ` · ${vm.ledgerFilter}`
      : '';
  const w1 = createPlatinumWindow(sideCol, {
    title: `Ledger${ledgerSuffix} · ${formatMonthLong(vm.effectiveMonth)}`,
    showCloseBox: true,
    titleFontSize: 10,
    closeBoxSize: 9.5,
    stripePairs: 4,
    outerRadius: 12,
    frameRadius: 8,
    titleInsetX: 6,
  });

  // 账本/年月信息条
  const strip1 = addStrip(w1.frame, [2.5, 8, 2.5, 8]);
  addTabPill(strip1, ledgerDisplayLabel(vm.ledgerFilter), false);
  addTabPill(strip1, formatMonthLong(vm.effectiveMonth), false);
  strip1.addSpacer();
  const cnt1 = strip1.addText(`${vm.stats.count} 笔`);
  cnt1.font = Font.mediumMonospacedSystemFont(9);
  cnt1.textColor = col(HEX.textMuted);
  cnt1.lineLimit = 1;

  addHairline(w1.frame, HEX.black, 1);

  // KPI 两列卡片
  const tiles = w1.frame.addStack();
  tiles.layoutHorizontally();
  tiles.centerAlignContent();
  const halfTileW = Math.floor((leftColW - 17) / 2);

  const expTile = tiles.addStack();
  expTile.layoutVertically();
  expTile.size = new Size(halfTileW, 0);
  expTile.setPadding(5, 8, 5, 6);
  expTile.spacing = 1.5;
  const eLab = expTile.addText('支出');
  eLab.font = Font.systemFont(10);
  eLab.textColor = col(HEX.textMuted);
  const eVal = expTile.addText(maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, true));
  eVal.font = Font.boldMonospacedSystemFont(15.5);
  eVal.textColor = col(vm.hasFullAccess ? HEX.expense : HEX.g800);
  eVal.lineLimit = 1;
  eVal.minimumScaleFactor = 0.6;

  addVerticalDivider(tiles, HEX.g300, 1, 42);

  const incTile = tiles.addStack();
  incTile.layoutVertically();
  incTile.size = new Size(halfTileW, 0);
  incTile.setPadding(5, 8, 5, 6);
  incTile.spacing = 1.5;
  const iLab = incTile.addText('收入');
  iLab.font = Font.systemFont(10);
  iLab.textColor = col(HEX.textMuted);
  const iVal = incTile.addText(maskAmount(vm.stats.totalIncome, vm.hasFullAccess, true, true));
  iVal.font = Font.boldMonospacedSystemFont(15.5);
  iVal.textColor = col(vm.hasFullAccess ? HEX.income : HEX.g800);
  iVal.lineLimit = 1;
  iVal.minimumScaleFactor = 0.6;

  addHairline(w1.frame, HEX.g300, 1);

  // 净计汇总行
  const netRow = w1.frame.addStack();
  netRow.layoutHorizontally();
  netRow.centerAlignContent();
  netRow.backgroundColor = col(HEX.g100);
  netRow.setPadding(3, 8, 3, 8);
  const netLab = netRow.addText('本月净计');
  netLab.font = Font.systemFont(9.5);
  netLab.textColor = col(HEX.textMuted);
  netRow.addSpacer();
  const netVal = netRow.addText(maskAmount(vm.stats.netBalance, vm.hasFullAccess, true, true));
  netVal.font = Font.boldMonospacedSystemFont(10.5);
  netVal.textColor = col(amountColorHex(vm.stats.netBalance, vm.hasFullAccess));
  netVal.lineLimit = 1;

  // Window 2: Category Breakdown
  const w2 = createPlatinumWindow(sideCol, {
    title: '分类统计 · Categories',
    showCloseBox: true,
    titleFontSize: 10,
    closeBoxSize: 9.5,
    stripePairs: 4,
    outerRadius: 12,
    frameRadius: 8,
    titleInsetX: 6,
  });

  const catBox = w2.frame.addStack();
  catBox.layoutVertically();
  catBox.setPadding(5, 8, 6, 8);
  catBox.spacing = 2.5;

  const xlBarW = Math.max(96, leftColW - 102);
  renderCategoryRows(catBox, vm.categoryRows, vm, {
    maxRows: 8,
    barWidth: xlBarW,
    rowHeight: 15.5,
    fontSize: 9.5,
    amountFontSize: 9.5,
    showCount: true,
    emptyText: vm.effectiveMonth === 'ALL' ? '暂无分类数据' : '本月暂无分类数据',
  });
  w2.frame.addSpacer();

  // ── 右栏 (pt-desk-main)：Window 3 账单明细流 ──
  const mainCol = desk.addStack();
  mainCol.layoutVertically();
  mainCol.size = new Size(rightColW, 0);

  const w3 = createPlatinumWindow(mainCol, {
    title: '账单明细 · Transactions',
    showCloseBox: true,
    titleFontSize: 10,
    closeBoxSize: 9.5,
    stripePairs: 4,
    outerRadius: 12,
    frameRadius: 8,
    titleInsetX: 6,
  });

  // 顶部类型 Tabs Strip（复刻全部 / 支出 / 收入 / 转账）
  const strip3 = addStrip(w3.frame, [3, 8, 3, 8]);
  const tabs = vm.hasTransfersInRange ? ['ALL', 'EXPENSE', 'INCOME', 'TRANSFER'] : ['ALL', 'EXPENSE', 'INCOME'];
  for (const tp of tabs) {
    addTabPill(strip3, typeDisplayLabel(tp), vm.effectiveType === tp);
  }
  strip3.addSpacer();
  const meta3 = strip3.addText(
    `共 ${vm.stats.count} 笔 · 净计: ${maskAmount(vm.stats.netBalance, vm.hasFullAccess, true, true)}`
  );
  meta3.font = Font.mediumMonospacedSystemFont(9);
  meta3.textColor = col(HEX.textDark);
  meta3.lineLimit = 1;
  meta3.minimumScaleFactor = 0.72;

  addHairline(w3.frame, HEX.black, 1);

  // 完整多列明细流（按实际可用像素高度填充）
  const xlListH = metrics.h >= 355 ? 236 : 220;
  const xlShown = renderGroupedLiveFeed(w3.frame, vm, {
    maxHeightPx: xlListH,
    showWho: true,
    whoWidth: 62,
    catWidth: 84,
    maxNoteUnits: 16,
    dotSize: 10,
    fontSize: 9.5,
    pad: [2.5, 8, 2.5, 8],
    headerPadY: 1.5,
    showGroupCount: true,
  });

  w3.frame.addSpacer();

  const xlHint = xlShown < vm.stats.count ? `显示 ${xlShown}/${vm.stats.count} 笔 · ` : '';
  addStatusBar(
    w3.frame,
    `${ledgerDisplayLabel(vm.ledgerFilter)} · ${xlHint}更新 ${formatClockTime(vm.updatedAt)}`,
    vm,
    [3, 8, 3, 8],
    10
  );
}

/** 锁屏小组件兜底（若用户误添加到锁屏位，优雅降级） */
function buildAccessoryWidget(widget, vm, family) {
  widget.setPadding(2, 4, 2, 4);
  if (family === 'accessoryInline') {
    const t = widget.addText(
      `支 ${maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, false)} · 收 ${maskAmount(vm.stats.totalIncome, vm.hasFullAccess, true, false)}`
    );
    t.font = Font.mediumMonospacedSystemFont(12);
    return;
  }
  if (family === 'accessoryCircular') {
    const l = widget.addText('支出');
    l.font = Font.systemFont(9);
    l.centerAlignText();
    const v = widget.addText(maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, false));
    v.font = Font.boldMonospacedSystemFont(11);
    v.centerAlignText();
    v.lineLimit = 1;
    v.minimumScaleFactor = 0.5;
    return;
  }
  // accessoryRectangular
  const head = widget.addText(`Ledger · ${formatMonthCompact(vm.effectiveMonth)} (${vm.stats.count}笔)`);
  head.font = Font.boldSystemFont(10.5);
  head.lineLimit = 1;
  const exp = widget.addText(`支出 ${maskAmount(-vm.stats.totalExpense, vm.hasFullAccess, false, true)}`);
  exp.font = Font.mediumMonospacedSystemFont(11);
  exp.lineLimit = 1;
  const inc = widget.addText(`收入 ${maskAmount(vm.stats.totalIncome, vm.hasFullAccess, true, true)}`);
  inc.font = Font.mediumMonospacedSystemFont(11);
  inc.lineLimit = 1;
}

/** 请求失败且无本地缓存时的同心圆角 Platinum 错误对话框 */
function buildErrorWidget(widget, vm, family) {
  const pad = family === 'small' || family === 'medium' ? 8 : 9;
  const outerRadius = 23 - pad;
  widget.setPadding(pad, pad, pad, pad);
  const { frame } = createPlatinumWindow(widget, {
    title: 'Ledger · 错误',
    showCloseBox: true,
    titleFontSize: 9.5,
    closeBoxSize: 9,
    stripePairs: 4,
    outerRadius,
    frameRadius: Math.max(7, outerRadius - 5),
    titleInsetX: 5,
  });

  const body = frame.addStack();
  body.layoutVertically();
  body.setPadding(8, 8, 8, 8);
  body.spacing = 4;

  const title = body.addText('无法获取账单数据');
  title.font = Font.boldSystemFont(11);
  title.textColor = col(HEX.income);
  title.lineLimit = 1;

  const msg = body.addText(vm.errorMessage || '请检查网络连接与 API 配置');
  msg.font = Font.systemFont(9.5);
  msg.textColor = col(HEX.textDark);
  msg.lineLimit = family === 'small' ? 3 : 5;

  frame.addSpacer();
  addStatusBar(frame, `更新 ${formatClockTime(vm.updatedAt)}`, vm, [2, 7, 2.5, 7], 8);
}

// ============================================================================
// 8. 组装与入口调度
// ============================================================================

function buildWidgetForFamily(family, vm, cfg) {
  const widget = new ListWidget();
  const isAccessory = String(family || '').startsWith('accessory');

  if (!isAccessory) {
    widget.backgroundColor = col(HEX.g400); // Classic Platinum #cccccc 桌面底色
  }

  const openUrl = buildWebOpenUrl(cfg);
  if (openUrl) widget.url = openUrl;

  const refreshMins = Math.max(5, Number(cfg.refreshMinutes) || 30);
  widget.refreshAfterDate = new Date(Date.now() + refreshMins * 60 * 1000);

  const metrics = getCanvasMetrics(family);

  if (isAccessory) {
    buildAccessoryWidget(widget, vm, family);
    return widget;
  }

  if (vm.source === 'error') {
    buildErrorWidget(widget, vm, family);
    return widget;
  }

  if (family === 'small') {
    buildSmallWidget(widget, vm);
  } else if (family === 'medium') {
    buildMediumWidget(widget, vm, metrics, cfg);
  } else if (family === 'extraLarge') {
    buildExtraLargeWidget(widget, vm, metrics);
  } else {
    buildLargeWidget(widget, vm, metrics);
  }

  return widget;
}

async function presentPreview(widget, family) {
  if (family === 'small') {
    await widget.presentSmall();
  } else if (family === 'medium') {
    await widget.presentMedium();
  } else if (family === 'extraLarge') {
    if (typeof widget.presentExtraLarge === 'function') {
      await widget.presentExtraLarge();
    } else {
      await widget.presentLarge();
    }
  } else {
    await widget.presentLarge();
  }
}

async function pickPreviewFamilyInApp(cfg) {
  const alert = new Alert();
  alert.title = '小票记账本 · Widget 预览';
  alert.message = cfg.baseUrl
    ? `数据源：${cfg.baseUrl}`
    : '当前未配置 baseUrl，将展示演示数据。选择要预览的小组件尺寸：';
  alert.addAction('Small (小号 · 2×2)');
  alert.addAction('Medium (中号 · 4×2)');
  alert.addAction('Large (大号 · 4×4)');
  alert.addAction('Extra Large (超大号 · iPad 8×4)');
  if (cfg.baseUrl) {
    alert.addDestructiveAction('清除本地缓存');
  }
  alert.addCancelAction('取消');

  const idx = await alert.presentSheet();
  if (idx === 0) return 'small';
  if (idx === 1) return 'medium';
  if (idx === 2) return 'large';
  if (idx === 3) return 'extraLarge';
  if (idx === 4 && cfg.baseUrl) {
    clearCache(cfg);
    const done = new Alert();
    done.title = '已清除本地缓存';
    done.addAction('确定');
    await done.presentAlert();
  }
  return '';
}

async function main() {
  const cfg = parseWidgetParameter(
    typeof args !== 'undefined' ? args.widgetParameter : '',
    DEFAULT_CONFIG
  );

  const runningInWidget = typeof config !== 'undefined' && Boolean(config.runsInWidget);
  let family = cfg.familyOverride;

  if (runningInWidget) {
    family = family || (config.widgetFamily || 'medium');
  } else if (!family) {
    family = await pickPreviewFamilyInApp(cfg);
    if (!family) {
      Script.complete();
      return;
    }
  }

  const payload = await fetchLedgerPayload(cfg);
  const vm = deriveLedgerViewModel(payload, cfg);
  const widget = buildWidgetForFamily(family, vm, cfg);

  if (runningInWidget) {
    Script.setWidget(widget);
  } else {
    await presentPreview(widget, family);
  }
  Script.complete();
}

if (typeof Script !== 'undefined' && typeof ListWidget !== 'undefined') {
  await main();
}
