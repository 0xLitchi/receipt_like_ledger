// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: cloud-download-alt;

/**
 * 小票记账本 (Receipt Like Ledger) — Scriptable 远程加载器 (固定代码)
 *
 * 用途：
 *   只需将本文件复制粘贴进手机端 Scriptable 一次，填写下方顶部的常量配置。
 *   之后每次更新并部署 Cloudflare Pages 上的 scriptable-widget/ledger_widget.js，
 *   手机端小组件会自动拉取最新版本执行，无需再次手动粘贴代码。
 *
 * 特性：
 *   - 自动从 Cloudflare Pages 拉取最新 ledger_widget.js（禁用缓存，及时生效）
 *   - 写入前校验脚本标记与语法，防止误缓存异常页面或损坏脚本
 *   - 本地持久化缓存（隐藏在 Library 目录，不污染 Scriptable 脚本列表），断网自动回退
 *   - 支持同一份 loader 添加多个小号桌面小组件，在各自「Parameter」里分别填不同分类即可：
 *       餐饮
 *       交通
 *       餐饮,咖啡
 *       category=杂项/麻将;ledger=Default
 *       category=工资;type=INCOME
 */

const LOADER_VERSION = '1.2.0';
const MODULE_SIGNATURE = 'LEDGER_WIDGET_MODULE';

// 必填：你的 Cloudflare Pages 部署地址，例如 'https://your-ledger.pages.dev'
// 支持直接粘贴带 ?token=xxx 的访问链接（会自动提取 token）
const BASE_URL = '';
// 可选：Cloudflare 环境变量 ACCESS_TOKEN（若上面链接已含 ?token= 可留空）
const ACCESS_TOKEN = '';
// 可选：管理员会话 token（请求头 X-Admin-Token）
const ADMIN_TOKEN = '';
// 可选：管理员密码（请求头 X-Admin-Password）
const ADMIN_PASSWORD = '';
// 默认统计分类（在桌面添加小组件时可通过 Parameter 单独覆盖，如直接填：餐饮）
const CATEGORY = '杂项/麻将';
// 可选：自定义分类徽章展示名
const LABEL = '';
// 默认账本：'ALL'（全部账本）| 'Default' | 具体账本名
const LEDGER = 'ALL';
// 可选：成员过滤：'ALL' | 具体成员名
const MEMBER = 'ALL';
// 默认月份：'CURRENT'（当前自然月）| 'LATEST'（最新有数据月份）| 'YYYY-MM'
const MONTH = 'CURRENT';
// 明细类型：'ALL'（默认，按类目净额自动识别收支）| 'EXPENSE' | 'INCOME'
const TYPE = 'ALL';
// 组件尺寸：'AUTO'（自动识别桌面组件尺寸）| 'small' | 'medium' | 'large' | 'extraLarge'
const FAMILY = 'AUTO';
// 视觉主题：'AUTO'（自动跟随后台「iOS Widget」设置，推荐）| 'bento' | 'paper' | 'lcd' | 'platinum'
const THEME = 'AUTO';
// Cloudflare Pages 上托管的远程组件路径（默认无需修改）
const WIDGET_PATH = '/scriptable-widget/ledger_widget.js';
// 拉取远程脚本超时时间（秒）
const FETCH_TIMEOUT_SECONDS = 8;
// 是否每次运行都检查远程最新代码（true = 总是拉最新，失败回退本地缓存；false = 按 CACHE_TTL_MINUTES 复用）
const ALWAYS_FETCH_LATEST = true;
// 仅当 ALWAYS_FETCH_LATEST 为 false 时生效：本地代码缓存有效期（分钟）
const CACHE_TTL_MINUTES = 60;

// ============================================================================
// 1. 地址规范化与缓存路径
// ============================================================================

function normalizeBaseUrl(rawUrl) {
  const raw = String(rawUrl || '').trim();
  if (!raw) return '';
  const withoutHash = raw.split('#')[0];
  const qIdx = withoutHash.indexOf('?');
  const cleanBase = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  return cleanBase
    .replace(/\/api\/transactions\/?$/i, '')
    .replace(/\/scriptable-widget\/ledger_widget\.js\/?$/i, '')
    .replace(/\/+$/, '');
}

function extractParamBaseUrl(rawParam) {
  const raw = String(rawParam || '').trim();
  if (!raw) return '';
  for (const token of raw.split(/[;&\n]+/)) {
    const eq = token.indexOf('=');
    if (eq <= 0) continue;
    const k = token.slice(0, eq).trim().toLowerCase();
    const v = token.slice(eq + 1).trim();
    if (v && (k === 'url' || k === 'baseurl' || k === 'base_url')) {
      return v;
    }
  }
  return '';
}

function getCacheStore() {
  const fm = FileManager.local();
  const root = typeof fm.libraryDirectory === 'function' ? fm.libraryDirectory() : fm.documentsDirectory();
  const dir = fm.joinPath(root, 'ledger_widget_cache');
  if (!fm.fileExists(dir)) {
    fm.createDirectory(dir, true);
  }
  return {
    fm,
    scriptPath: fm.joinPath(dir, 'ledger_widget.js'),
    metaPath: fm.joinPath(dir, 'ledger_widget.meta.json'),
  };
}

function readCachedScript() {
  try {
    const { fm, scriptPath, metaPath } = getCacheStore();
    if (!fm.fileExists(scriptPath)) return null;
    const code = fm.readString(scriptPath);
    if (!code || !code.includes(MODULE_SIGNATURE)) return null;
    let meta = {};
    if (fm.fileExists(metaPath)) {
      try {
        meta = JSON.parse(fm.readString(metaPath)) || {};
      } catch {
        meta = {};
      }
    }
    return { code, meta };
  } catch {
    return null;
  }
}

function writeCachedScript(code, meta) {
  try {
    const { fm, scriptPath, metaPath } = getCacheStore();
    fm.writeString(scriptPath, code);
    fm.writeString(metaPath, JSON.stringify(meta));
  } catch {
    // 缓存写入失败不影响本次渲染
  }
}

// ============================================================================
// 2. 远程拉取与语法预检
// ============================================================================

function compileWidgetModule(code) {
  const trimmed = String(code || '').trim();
  if (!trimmed || trimmed.startsWith('<') || !trimmed.includes(MODULE_SIGNATURE)) {
    throw new Error('远程内容不是有效的 ledger_widget.js（请确认 Cloudflare Pages 已部署该路径）');
  }
  return new Function('module', 'exports', 'LOADER_CONFIG', trimmed);
}

async function fetchRemoteWidgetCode(baseUrl, widgetPath, timeoutSeconds) {
  const cleanPath = String(widgetPath || '/scriptable-widget/ledger_widget.js').startsWith('/')
    ? widgetPath
    : `/${widgetPath}`;
  const sep = cleanPath.includes('?') ? '&' : '?';
  const url = `${baseUrl}${cleanPath}${sep}_t=${Date.now()}`;

  const req = new Request(url);
  req.method = 'GET';
  req.timeoutInterval = Math.max(3, Number(timeoutSeconds) || 8);
  req.headers = {
    'Cache-Control': 'no-cache, no-store, max-age=0',
    Pragma: 'no-cache',
  };

  const code = await req.loadString();
  const status = req.response ? Number(req.response.statusCode) : 200;
  if (status && (status < 200 || status >= 300)) {
    throw new Error(`拉取远程组件失败 (HTTP ${status})`);
  }

  // 在覆盖本地缓存前先验证标记与 JS 语法，防止损坏缓存
  const compiled = compileWidgetModule(code);
  return { code, compiled, url };
}

// ============================================================================
// 3. 兜底错误小组件（与 Platinum 风格一致）
// ============================================================================

async function presentFallbackError(title, message) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color('#cccccc');
  widget.setPadding(12, 12, 12, 12);

  const box = widget.addStack();
  box.layoutVertically();
  box.backgroundColor = new Color('#ffffff');
  box.borderColor = new Color('#262626');
  box.borderWidth = 1;
  box.setPadding(8, 8, 8, 8);

  const head = box.addText(title);
  head.font = Font.boldMonospacedSystemFont(11);
  head.textColor = new Color('#b91c1c');
  head.lineLimit = 1;

  box.addSpacer(6);

  const body = box.addText(String(message || '未知错误').slice(0, 120));
  body.font = Font.systemFont(10);
  body.textColor = new Color('#262626');
  body.lineLimit = 5;
  body.minimumScaleFactor = 0.75;

  box.addSpacer();

  widget.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentSmall();
  }
  Script.complete();
}

// ============================================================================
// 4. Loader 主流程
// ============================================================================

async function main() {
  const paramBase = extractParamBaseUrl(args.widgetParameter);
  const cleanBase = normalizeBaseUrl(paramBase || BASE_URL);

  if (!cleanBase) {
    await presentFallbackError(
      'Loader 未配置',
      '请先在 ledger_widget_loader.js 的 BASE_URL 中填写你的 Cloudflare Pages 域名。'
    );
    return;
  }

  const cached = readCachedScript();
  const cacheAgeMin =
    cached && cached.meta && cached.meta.updatedAt
      ? (Date.now() - Number(cached.meta.updatedAt)) / 60000
      : Infinity;

  const shouldFetch =
    !cached ||
    ALWAYS_FETCH_LATEST ||
    cacheAgeMin >= (Number(CACHE_TTL_MINUTES) || 60);

  let compiled = null;
  let scriptFromCache = false;
  let fetchError = null;

  if (shouldFetch) {
    try {
      const remote = await fetchRemoteWidgetCode(
        cleanBase,
        WIDGET_PATH,
        FETCH_TIMEOUT_SECONDS
      );
      compiled = remote.compiled;
      writeCachedScript(remote.code, {
        updatedAt: Date.now(),
        sourceUrl: `${cleanBase}${WIDGET_PATH}`,
        loaderVersion: LOADER_VERSION,
      });
    } catch (err) {
      fetchError = err;
    }
  }

  if (!compiled && cached) {
    try {
      compiled = compileWidgetModule(cached.code);
      scriptFromCache = true;
    } catch (err) {
      fetchError = fetchError || err;
    }
  }

  if (!compiled) {
    const msg = fetchError instanceof Error ? fetchError.message : String(fetchError || '无法加载远程组件');
    await presentFallbackError('加载失败', msg);
    return;
  }

  const runtimeConfig = {
    baseUrl: BASE_URL,
    accessToken: ACCESS_TOKEN,
    adminToken: ADMIN_TOKEN,
    adminPassword: ADMIN_PASSWORD,
    category: CATEGORY,
    label: LABEL,
    ledger: LEDGER,
    member: MEMBER,
    month: MONTH,
    type: TYPE,
    family: FAMILY,
    theme: THEME,
    widgetPath: WIDGET_PATH,
    fetchTimeoutSeconds: FETCH_TIMEOUT_SECONDS,
    alwaysFetchLatest: ALWAYS_FETCH_LATEST,
    cacheTTLMinutes: CACHE_TTL_MINUTES,
    __loader: {
      version: LOADER_VERSION,
      scriptFromCache,
      fetchError: fetchError ? (fetchError instanceof Error ? fetchError.message : String(fetchError)) : null,
    },
  };

  try {
    const mod = { exports: {} };
    compiled(mod, mod.exports, runtimeConfig);
    if (typeof mod.exports.run !== 'function') {
      throw new Error('ledger_widget.js 未导出 run() 函数');
    }
    await mod.exports.run(runtimeConfig);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await presentFallbackError('运行失败', msg);
  }
}

await main();
