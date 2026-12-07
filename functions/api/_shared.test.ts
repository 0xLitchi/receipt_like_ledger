import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TAG_CONFIG,
  DEFAULT_WIDGET_CONFIG,
  findTagAliasConflicts,
  getTableNames,
  normalizeTagConfig,
  normalizeWidgetConfig,
  resolveTablePrefix,
} from './_shared';

describe('resolveTablePrefix & getTableNames', () => {
  it('returns empty prefix and default table names when unset', () => {
    expect(resolveTablePrefix(undefined)).toBe('');
    expect(resolveTablePrefix('')).toBe('');
    expect(getTableNames({})).toEqual({
      prefix: '',
      transactions: 'transactions',
      activityLogs: 'activity_logs',
      apiRequestLogs: 'api_request_logs',
      adminSessions: 'admin_sessions',
      appSettings: 'app_settings',
    });
  });

  it('prefixes all 5 tables when DB_TABLE_PREFIX is valid', () => {
    expect(resolveTablePrefix('test_')).toBe('test_');
    expect(getTableNames({ DB_TABLE_PREFIX: 'test_' })).toEqual({
      prefix: 'test_',
      transactions: 'test_transactions',
      activityLogs: 'test_activity_logs',
      apiRequestLogs: 'test_api_request_logs',
      adminSessions: 'test_admin_sessions',
      appSettings: 'test_app_settings',
    });
  });

  it('rejects unsafe prefixes to prevent SQL injection', () => {
    expect(resolveTablePrefix('test_; DROP TABLE transactions;--')).toBe('');
    expect(resolveTablePrefix('123_invalid')).toBe('');
    expect(resolveTablePrefix('a-b')).toBe('');
  });
});

describe('normalizeTagConfig', () => {
  it('falls back to default config on empty or invalid input', () => {
    expect(normalizeTagConfig(undefined)).toEqual(DEFAULT_TAG_CONFIG);
    expect(normalizeTagConfig('')).toEqual(DEFAULT_TAG_CONFIG);
    expect(normalizeTagConfig('not-json')).toEqual(DEFAULT_TAG_CONFIG);
  });

  it('sanitizes aliases and preserves explicit summary levels including 杂项=1', () => {
    const parsed = normalizeTagConfig(
      JSON.stringify({
        aliases: {
          ' 杂项/麻将 ': ' 麻将 ',
          餐饮: '餐饮', // 相同则忽略
          '': '无效',
          交通: '   ',
        },
        summaryLevels: {
          杂项: 1,
          餐饮: 2,
          无效: 3,
        },
      })
    );
    expect(parsed).toEqual({
      aliases: { '杂项/麻将': '麻将' },
      summaryLevels: { 杂项: 1, 餐饮: 2 },
    });
  });

  it('detects duplicate display names across distinct raw tags and existing unaliased tags', () => {
    expect(findTagAliasConflicts({ '杂项/麻将': '麻将' }, ['杂项/麻将', '餐饮'])).toEqual([]);

    const dupTwo = findTagAliasConflicts(
      { '杂项/麻将': '麻将', '娱乐/麻将': '麻将' },
      ['杂项/麻将', '娱乐/麻将']
    );
    expect(dupTwo).toHaveLength(1);
    expect(dupTwo[0].displayName).toBe('麻将');
    expect(dupTwo[0].rawTags.sort()).toEqual(['娱乐/麻将', '杂项/麻将']);

    const dupExisting = findTagAliasConflicts(
      { '杂项/麻将': '麻将' },
      ['杂项/麻将', '麻将']
    );
    expect(dupExisting).toHaveLength(1);
    expect(dupExisting[0].displayName).toBe('麻将');
  });
});

describe('normalizeWidgetConfig', () => {
  it('defaults to bento and normalizes all 4 supported themes with fontSizes', () => {
    expect(normalizeWidgetConfig(undefined)).toEqual(DEFAULT_WIDGET_CONFIG);
    expect(normalizeWidgetConfig({ theme: 'paper' })).toEqual({
      theme: 'paper',
      fontSizes: DEFAULT_WIDGET_CONFIG.fontSizes,
    });
    expect(normalizeWidgetConfig(JSON.stringify({ theme: 'lcd' }))).toEqual({
      theme: 'lcd',
      fontSizes: DEFAULT_WIDGET_CONFIG.fontSizes,
    });
    expect(normalizeWidgetConfig({ theme: 'platinum' })).toEqual({
      theme: 'platinum',
      fontSizes: DEFAULT_WIDGET_CONFIG.fontSizes,
    });
    expect(normalizeWidgetConfig({ theme: 'invalid' })).toEqual(DEFAULT_WIDGET_CONFIG);
  });

  it('normalizes, rounds to 0.5pt, and clamps per-layout fontSizes', () => {
    const res = normalizeWidgetConfig({
      theme: 'paper',
      fontSizes: {
        small: { labelFont: 16.3, amountFont: 999 },
        medium2x2: { labelFont: 14.2, amountFont: 2 },
        medium2x5: { labelFont: 9.6, amountFont: 8.5 },
      },
    });
    expect(res.fontSizes.small).toEqual({ labelFont: 16.5, amountFont: 42 });
    expect(res.fontSizes.medium2x2).toEqual({ labelFont: 14, amountFont: 7 });
    expect(res.fontSizes.medium2x3).toEqual(DEFAULT_WIDGET_CONFIG.fontSizes.medium2x3);
    expect(res.fontSizes.medium2x5).toEqual({ labelFont: 9.5, amountFont: 8.5 });
  });
});
