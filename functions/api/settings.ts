import {
  ALLOWED_WIDGET_THEMES,
  DEFAULT_TAG_CONFIG,
  DEFAULT_WIDGET_CONFIG,
  ensureAppSettingsTable,
  ensureTransactionTransferColumns,
  findTagAliasConflicts,
  getCorsHeaders,
  getTableNames,
  isAdminAuthorized,
  normalizeTagConfig,
  normalizeWidgetConfig,
  recordActivityLog,
  type SharedEnv,
  type TagConfig,
  type WidgetConfig,
} from './_shared';

interface Env extends SharedEnv {}

interface AppSettingsPayload {
  theme_style: 'receipt';
  tag_config: TagConfig;
  widget_config: WidgetConfig;
}

// 目前仅保留「拟真热敏小票」一种主题；历史数据若为已下线主题，读取时回退为 receipt
const ALLOWED_THEME_STYLES = ['receipt'] as const;
const ALLOWED_KEYS = ['theme_style', 'tag_config', 'widget_config'] as const;

const createDefaultSettings = (): AppSettingsPayload => ({
  theme_style: 'receipt',
  tag_config: {
    aliases: {},
    summaryLevels: { ...DEFAULT_TAG_CONFIG.summaryLevels },
  },
  widget_config: { ...DEFAULT_WIDGET_CONFIG },
});

const jsonHeaders = (request: Request, env: Env, extra: Record<string, string> = {}): Record<string, string> => ({
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  ...getCorsHeaders(request, env),
  ...extra,
});

export const onRequestOptions: PagesFunction<Env> = async (context) => {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, context.env),
  });
};

const hydrateSettings = (rows: { key: string; value: string }[] | undefined): AppSettingsPayload => {
  const data = createDefaultSettings();
  (rows || []).forEach((row) => {
    if (row.key === 'theme_style') {
      if ((ALLOWED_THEME_STYLES as readonly string[]).includes(row.value)) {
        data.theme_style = row.value as 'receipt';
      }
    } else if (row.key === 'tag_config') {
      data.tag_config = normalizeTagConfig(row.value);
    } else if (row.key === 'widget_config') {
      data.widget_config = normalizeWidgetConfig(row.value);
    }
  });
  return data;
};

const readExistingRawSummaryTags = async (
  db: D1Database,
  env: SharedEnv,
  tagConfig: TagConfig
): Promise<string[]> => {
  try {
    await ensureTransactionTransferColumns(db, env);
    const { transactions } = getTableNames(env);
    const { results } = await db
      .prepare(
        `SELECT DISTINCT category, subcategory FROM ${transactions}
         WHERE (tx_type IS NULL OR tx_type != 'transfer')
           AND (to_ledger IS NULL OR TRIM(to_ledger) = '')`
      )
      .all<{ category?: string; subcategory?: string }>();
    const set = new Set<string>();
    for (const row of results || []) {
      const main = String(row.category ?? '').trim() || '其它';
      const sub = String(row.subcategory ?? '').trim();
      const levels = tagConfig.summaryLevels;
      const lv = Object.prototype.hasOwnProperty.call(levels, main)
        ? levels[main]
        : (main === '杂项' ? 2 : 1);
      set.add(lv === 2 && sub ? `${main}/${sub}` : main);
    }
    return Array.from(set);
  } catch {
    return [];
  }
};

// 公开读取全局设置（主题、标签展示与 iOS 组件设置无需敏感鉴权）
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const data = createDefaultSettings();

  if (!env.DB) {
    return new Response(JSON.stringify({ success: true, data }), {
      headers: jsonHeaders(request, env),
    });
  }

  try {
    await ensureAppSettingsTable(env.DB, env);
    const { appSettings } = getTableNames(env);
    const { results } = await env.DB.prepare(
      `SELECT key, value FROM ${appSettings}`
    ).all<{ key: string; value: string }>();

    return new Response(JSON.stringify({ success: true, data: hydrateSettings(results) }), {
      headers: jsonHeaders(request, env),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: jsonHeaders(request, env),
    });
  }
};

// 管理员写入全局设置（支持 theme_style、tag_config、widget_config）
export const onRequestPut: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);

  if (!(await isAdminAuthorized(env.DB, env, request, url))) {
    return new Response(JSON.stringify({ success: false, message: '未授权：管理员凭证错误或未配置' }), {
      status: 401,
      headers: jsonHeaders(request, env),
    });
  }

  if (!env.DB) {
    return new Response(JSON.stringify({ success: false, message: 'D1 DB binding not found' }), {
      status: 500,
      headers: jsonHeaders(request, env),
    });
  }

  try {
    const body = await request.json() as Record<string, unknown>;
    const entries = Object.entries(body).filter(([key]) =>
      (ALLOWED_KEYS as readonly string[]).includes(key)
    );

    if (entries.length === 0) {
      return new Response(JSON.stringify({
        success: false,
        message: `至少需要一个可写设置键: ${ALLOWED_KEYS.join(', ')}`,
      }), {
        status: 400,
        headers: jsonHeaders(request, env),
      });
    }

    await ensureAppSettingsTable(env.DB, env);
    const { appSettings } = getTableNames(env);
    for (const [key, rawValue] of entries) {
      let serializedValue = '';
      if (key === 'theme_style') {
        const value = String(rawValue);
        if (!(ALLOWED_THEME_STYLES as readonly string[]).includes(value)) {
          return new Response(JSON.stringify({
            success: false,
            message: `theme_style 必须是 ${ALLOWED_THEME_STYLES.join(', ')} 之一`,
          }), {
            status: 400,
            headers: jsonHeaders(request, env),
          });
        }
        serializedValue = value;
      } else if (key === 'tag_config') {
        if (!rawValue || (typeof rawValue !== 'object' && typeof rawValue !== 'string')) {
          return new Response(JSON.stringify({
            success: false,
            message: 'tag_config 必须是对象或合法 JSON 字符串',
          }), {
            status: 400,
            headers: jsonHeaders(request, env),
          });
        }
        const normalized = normalizeTagConfig(rawValue);
        const existingRawTags = await readExistingRawSummaryTags(env.DB, env, normalized);
        const conflicts = findTagAliasConflicts(normalized.aliases, existingRawTags);
        if (conflicts.length > 0) {
          const detail = conflicts
            .map((c) => `「${c.displayName}」(${c.rawTags.join(' / ')})`)
            .join('、');
          return new Response(JSON.stringify({
            success: false,
            message: `不同标签不可以重命名为相同的显示名称：${detail}`,
          }), {
            status: 400,
            headers: jsonHeaders(request, env),
          });
        }

        serializedValue = JSON.stringify(normalized);
        const aliasCount = Object.keys(normalized.aliases).length;
        const level2List = Object.entries(normalized.summaryLevels)
          .filter(([, lv]) => lv === 2)
          .map(([k]) => k);
        await recordActivityLog(
          env.DB,
          'web',
          'update',
          `更新标签配置: ${aliasCount} 条显示转换规则，二级汇总一级分类=[${level2List.join(', ') || '无'}]`,
          env
        );
      } else if (key === 'widget_config') {
        if (!rawValue || (typeof rawValue !== 'object' && typeof rawValue !== 'string')) {
          return new Response(JSON.stringify({
            success: false,
            message: 'widget_config 必须是对象或合法 JSON 字符串',
          }), {
            status: 400,
            headers: jsonHeaders(request, env),
          });
        }
        const rawTheme =
          typeof rawValue === 'object' && rawValue !== null
            ? String((rawValue as Record<string, unknown>).theme ?? '').trim().toLowerCase()
            : '';
        if (rawTheme && !(ALLOWED_WIDGET_THEMES as readonly string[]).includes(rawTheme)) {
          return new Response(JSON.stringify({
            success: false,
            message: `widget_config.theme 必须是 ${ALLOWED_WIDGET_THEMES.join(', ')} 之一`,
          }), {
            status: 400,
            headers: jsonHeaders(request, env),
          });
        }
        const normalized = normalizeWidgetConfig(rawValue);
        serializedValue = JSON.stringify(normalized);
        await recordActivityLog(
          env.DB,
          'web',
          'update',
          `更新 iOS Widget 配置: theme=${normalized.theme}, small=${normalized.fontSizes.small.labelFont}/${normalized.fontSizes.small.amountFont}, m2x2=${normalized.fontSizes.medium2x2.labelFont}/${normalized.fontSizes.medium2x2.amountFont}`,
          env
        );
      }

      await env.DB.prepare(
        `INSERT INTO ${appSettings} (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
      ).bind(key, serializedValue).run();
    }

    const { results } = await env.DB.prepare(
      `SELECT key, value FROM ${appSettings}`
    ).all<{ key: string; value: string }>();

    return new Response(JSON.stringify({ success: true, data: hydrateSettings(results) }), {
      headers: jsonHeaders(request, env),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: jsonHeaders(request, env),
    });
  }
};
