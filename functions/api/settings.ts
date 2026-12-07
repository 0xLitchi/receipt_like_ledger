import {
  DEFAULT_TAG_CONFIG,
  ensureAppSettingsTable,
  getCorsHeaders,
  getTableNames,
  isAdminAuthorized,
  normalizeTagConfig,
  recordActivityLog,
  type SharedEnv,
  type TagConfig,
} from './_shared';

interface Env extends SharedEnv {}

interface AppSettingsPayload {
  theme_style: 'receipt';
  tag_config: TagConfig;
}

// 目前仅保留「拟真热敏小票」一种主题；历史数据若为已下线主题，读取时回退为 receipt
const ALLOWED_THEME_STYLES = ['receipt'] as const;
const ALLOWED_KEYS = ['theme_style', 'tag_config'] as const;

const createDefaultSettings = (): AppSettingsPayload => ({
  theme_style: 'receipt',
  tag_config: {
    aliases: {},
    summaryLevels: { ...DEFAULT_TAG_CONFIG.summaryLevels },
  },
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
    }
  });
  return data;
};

// 公开读取全局设置（主题与标签展示配置无需敏感鉴权）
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

// 管理员写入全局设置（支持 theme_style 与 tag_config 设置）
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
