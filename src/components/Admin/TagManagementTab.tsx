import React, { useEffect, useMemo, useState } from 'react';
import type { TagConfig, TagSummaryLevel, Transaction } from '../../types';
import {
  DEFAULT_TAG_CONFIG,
  findTagAliasConflicts,
  isTransferTransaction,
  normalizeTagConfig,
  rawSummaryKey,
  resolveSummaryLevel,
} from '../../features/ledger/use-ledger';

interface TagManagementTabProps {
  transactions: Transaction[];
  tagConfig: TagConfig;
  saving: boolean;
  onSave: (nextConfig: TagConfig) => Promise<void>;
}

interface MainCategoryInfo {
  name: string;
  count: number;
  subcategories: string[];
  level: TagSummaryLevel;
}

interface RawTagRow {
  rawTag: string;
  count: number;
  alias: string;
  isCustomOnly: boolean;
}

function stableConfigSignature(cfg: TagConfig): string {
  const norm = normalizeTagConfig(cfg);
  const aliasKeys = Object.keys(norm.aliases).sort();
  const levelKeys = Object.keys(norm.summaryLevels).sort();
  return JSON.stringify({
    aliases: aliasKeys.map((k) => [k, norm.aliases[k]]),
    summaryLevels: levelKeys.map((k) => [k, norm.summaryLevels[k]]),
  });
}

export const TagManagementTab: React.FC<TagManagementTabProps> = ({
  transactions,
  tagConfig,
  saving,
  onSave,
}) => {
  const normalizedServerConfig = useMemo(() => normalizeTagConfig(tagConfig), [tagConfig]);

  const [draftAliases, setDraftAliases] = useState<Record<string, string>>(
    () => ({ ...normalizedServerConfig.aliases })
  );
  const [draftLevels, setDraftLevels] = useState<Record<string, TagSummaryLevel>>(
    () => ({ ...normalizedServerConfig.summaryLevels })
  );
  const [filterQuery, setFilterQuery] = useState('');
  const [newRawTag, setNewRawTag] = useState('');
  const [newDisplayTag, setNewDisplayTag] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setDraftAliases({ ...normalizedServerConfig.aliases });
    setDraftLevels({ ...normalizedServerConfig.summaryLevels });
    setLocalError(null);
  }, [normalizedServerConfig]);

  const draftConfig = useMemo<TagConfig>(
    () => ({
      aliases: draftAliases,
      summaryLevels: draftLevels,
    }),
    [draftAliases, draftLevels]
  );

  const isDirty = useMemo(
    () => stableConfigSignature(draftConfig) !== stableConfigSignature(normalizedServerConfig),
    [draftConfig, normalizedServerConfig]
  );

  // 功能二：统计所有出现过的一级分类及其子分类
  const mainCategories = useMemo<MainCategoryInfo[]>(() => {
    const map = new Map<string, { count: number; subs: Set<string> }>();

    transactions.forEach((t) => {
      if (isTransferTransaction(t)) return;
      const main = (t.category || '').trim() || '其它';
      const sub = (t.subcategory || '').trim();
      const entry = map.get(main) || { count: 0, subs: new Set<string>() };
      entry.count += 1;
      if (sub) entry.subs.add(sub);
      map.set(main, entry);
    });

    // 确保配置里已有的一级分类也展示出来
    Object.keys(draftLevels).forEach((k) => {
      const main = k.trim();
      if (main && !map.has(main)) {
        map.set(main, { count: 0, subs: new Set<string>() });
      }
    });

    return Array.from(map.entries())
      .map(([name, info]) => ({
        name,
        count: info.count,
        subcategories: Array.from(info.subs).sort((a, b) => a.localeCompare(b, 'zh-CN')),
        level: resolveSummaryLevel(name, draftConfig),
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.name.localeCompare(b.name, 'zh-CN');
      });
  }, [transactions, draftLevels, draftConfig]);

  // 功能一：基于当前汇总层级草稿，列出全部可重写的原始标签 + 已配置但暂无数据的规则
  const rawTagRows = useMemo<RawTagRow[]>(() => {
    const countMap = new Map<string, number>();

    transactions.forEach((t) => {
      if (isTransferTransaction(t)) return;
      const key = rawSummaryKey(t, draftConfig);
      countMap.set(key, (countMap.get(key) || 0) + 1);
    });

    const allKeys = new Set<string>([...countMap.keys(), ...Object.keys(draftAliases)]);
    const rows: RawTagRow[] = Array.from(allKeys).map((rawTag) => ({
      rawTag,
      count: countMap.get(rawTag) || 0,
      alias: draftAliases[rawTag] ?? '',
      isCustomOnly: !countMap.has(rawTag),
    }));

    return rows.sort((a, b) => {
      const aHas = a.alias.trim() !== '' && a.alias.trim() !== a.rawTag ? 1 : 0;
      const bHas = b.alias.trim() !== '' && b.alias.trim() !== b.rawTag ? 1 : 0;
      if (bHas !== aHas) return bHas - aHas;
      if (b.count !== a.count) return b.count - a.count;
      return a.rawTag.localeCompare(b.rawTag, 'zh-CN');
    });
  }, [transactions, draftConfig, draftAliases]);

  // 检测不同原标签的最终显示名是否重名冲突（禁止重命名为相同显示名称）
  const aliasConflicts = useMemo(
    () => findTagAliasConflicts(draftAliases, rawTagRows.map((r) => r.rawTag)),
    [draftAliases, rawTagRows]
  );

  const conflictedRawTagSet = useMemo(() => {
    const set = new Set<string>();
    aliasConflicts.forEach((c) => c.rawTags.forEach((t) => set.add(t)));
    return set;
  }, [aliasConflicts]);

  const conflictSummaryText = useMemo(() => {
    if (aliasConflicts.length === 0) return '';
    return aliasConflicts
      .map((c) => `「${c.displayName}」(${c.rawTags.join(' / ')})`)
      .join('、');
  }, [aliasConflicts]);

  const q = filterQuery.trim().toLowerCase();

  const filteredRawTagRows = useMemo(() => {
    if (!q) return rawTagRows;
    return rawTagRows.filter(
      (r) => r.rawTag.toLowerCase().includes(q) || r.alias.toLowerCase().includes(q)
    );
  }, [rawTagRows, q]);

  const filteredMainCategories = useMemo(() => {
    if (!q) return mainCategories;
    return mainCategories.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.subcategories.some((s) => s.toLowerCase().includes(q))
    );
  }, [mainCategories, q]);

  const activeAliasCount = useMemo(
    () =>
      Object.entries(draftAliases).filter(([k, v]) => {
        const trimmed = v.trim();
        return Boolean(trimmed && trimmed !== k);
      }).length,
    [draftAliases]
  );

  const level2Count = useMemo(
    () => mainCategories.filter((m) => m.level === 2).length,
    [mainCategories]
  );

  const handleAliasChange = (rawTag: string, value: string) => {
    setDraftAliases((prev) => ({
      ...prev,
      [rawTag]: value,
    }));
  };

  const handleClearAlias = (rawTag: string) => {
    setDraftAliases((prev) => {
      const next = { ...prev };
      delete next[rawTag];
      return next;
    });
  };

  const handleSetLevel = (mainCategory: string, level: TagSummaryLevel) => {
    setDraftLevels((prev) => ({
      ...prev,
      [mainCategory]: level,
    }));
  };

  const handleAddCustomAlias = () => {
    const raw = newRawTag.trim();
    const target = newDisplayTag.trim();
    if (!raw || !target) {
      setLocalError('请同时填写「原标签」和「转换后显示名」');
      return;
    }
    if (raw === target) {
      setLocalError('转换后显示名与原标签相同，无需添加规则');
      return;
    }
    const nextAliases = { ...draftAliases, [raw]: target };
    const nextConflicts = findTagAliasConflicts(nextAliases, [
      ...rawTagRows.map((r) => r.rawTag),
      raw,
    ]);
    if (nextConflicts.length > 0) {
      const detail = nextConflicts
        .map((c) => `「${c.displayName}」(${c.rawTags.join(' / ')})`)
        .join('、');
      setLocalError(`不同标签不可以重命名为相同的显示名称：${detail}`);
      return;
    }
    setLocalError(null);
    setDraftAliases(nextAliases);
    setNewRawTag('');
    setNewDisplayTag('');
  };

  const handleResetDefault = () => {
    setDraftAliases({});
    setDraftLevels({ ...DEFAULT_TAG_CONFIG.summaryLevels });
    setLocalError(null);
  };

  const handleSaveClick = async () => {
    if (aliasConflicts.length > 0) {
      setLocalError(`存在重名冲突，无法保存：${conflictSummaryText}`);
      return;
    }
    setLocalError(null);
    // 显式保留所有已展示一级分类的层级状态，避免未落盘的“杂项=1”回退
    const fullLevels: Record<string, TagSummaryLevel> = {};
    mainCategories.forEach((m) => {
      if (m.level === 2 || m.name === '杂项') {
        fullLevels[m.name] = m.level;
      }
    });
    Object.entries(draftLevels).forEach(([k, v]) => {
      const trimmed = k.trim();
      if (trimmed && (v === 2 || trimmed === '杂项')) {
        fullLevels[trimmed] = v;
      }
    });

    const payload = normalizeTagConfig({
      aliases: draftAliases,
      summaryLevels: fullLevels,
    });

    try {
      await onSave(payload);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : '保存失败');
    }
  };

  return (
    <>
      <div className="pt-strip" style={{ background: '#eee' }}>
        <input
          type="search"
          className="pt-input"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="筛选原标签 / 转换名 / 一级分类…"
          style={{ width: 'clamp(210px, 22vw, 320px)', maxWidth: '100%' }}
        />
        <button
          type="button"
          className="pt-btn tab"
          disabled={saving}
          onClick={handleResetDefault}
          title="清空所有转换规则，恢复仅「杂项」按二级汇总"
        >
          恢复默认
        </button>
        <button
          type="button"
          className={`pt-btn tab${isDirty && aliasConflicts.length === 0 ? ' primary' : ''}`}
          style={{ marginLeft: 'auto' }}
          disabled={saving || !isDirty || aliasConflicts.length > 0}
          onClick={() => void handleSaveClick()}
        >
          {saving ? '保存中…' : isDirty ? '保存标签配置 *' : '保存标签配置'}
        </button>
      </div>

      {(localError || aliasConflicts.length > 0) && (
        <div
          style={{
            padding: '6px 12px',
            borderBottom: '1px solid #262626',
            background: '#fee2e2',
            color: '#991b1b',
            fontWeight: 'bold',
            fontSize: 11,
          }}
        >
          {localError || `不同标签不可以重命名为相同的显示名称：${conflictSummaryText}`}
        </div>
      )}

      <div className="pt-admin-panel-body">
        <div className="pt-tag-mgr-stack">
          {/* ── 功能一：标签显示转换 ── */}
          <section className="pt-tag-section">
            <div className="pt-tag-section-head">
              <h3>功能一 · 标签显示转换</h3>
              <p>
                仅修改前端与小组件中的汇总显示名称（如 <code>杂项/麻将</code> →{' '}
                <code>麻将</code>），不影响原始标签汇总逻辑；留空则保持原标签，不同标签不可重命名为相同名称。
              </p>
            </div>

            <div className="pt-tag-add-bar">
              <input
                type="text"
                className="pt-input"
                value={newRawTag}
                onChange={(e) => setNewRawTag(e.target.value)}
                placeholder="原标签，如 杂项/麻将"
                style={{ flex: 1, minWidth: 110 }}
              />
              <span style={{ color: '#666', fontWeight: 'bold' }}>→</span>
              <input
                type="text"
                className="pt-input"
                value={newDisplayTag}
                onChange={(e) => setNewDisplayTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCustomAlias();
                }}
                placeholder="转换后显示名，如 麻将"
                style={{ flex: 1, minWidth: 110 }}
              />
              <button type="button" className="pt-btn tab" onClick={handleAddCustomAlias}>
                + 添加
              </button>
            </div>

            <div className="pt-tag-table-box">
              <table className="pt-table">
                <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                  <tr>
                    <th style={{ width: '38%' }}>原标签</th>
                    <th style={{ width: '44%' }}>前端显示 / 汇总名</th>
                    <th style={{ width: '18%', textAlign: 'center' }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRawTagRows.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: 18, color: '#666' }}>
                        暂无匹配的标签
                      </td>
                    </tr>
                  ) : (
                    filteredRawTagRows.map((row) => {
                      const trimmedAlias = row.alias.trim();
                      const isRewritten = Boolean(trimmedAlias && trimmedAlias !== row.rawTag);
                      const isConflicted = conflictedRawTagSet.has(row.rawTag);
                      return (
                        <tr
                          key={row.rawTag}
                          style={{
                            background: isConflicted
                              ? '#fee2e2'
                              : isRewritten
                              ? '#eef2ff'
                              : undefined,
                          }}
                        >
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: isRewritten ? 'bold' : 'normal' }}>
                                {row.rawTag}
                              </span>
                              <span
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: 10,
                                  color: '#666',
                                }}
                              >
                                {row.count}笔
                              </span>
                              {row.isCustomOnly && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    color: '#333399',
                                    background: '#e0e7ff',
                                    padding: '0 4px',
                                    border: '1px solid #333399',
                                  }}
                                >
                                  自定义
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="text"
                                className="pt-input"
                                style={{
                                  width: '100%',
                                  borderColor: isConflicted ? '#b91c1c' : undefined,
                                }}
                                value={row.alias}
                                placeholder={row.rawTag}
                                onChange={(e) => handleAliasChange(row.rawTag, e.target.value)}
                              />
                              {isConflicted && (
                                <span
                                  title="不同标签不可重命名为相同的显示名称"
                                  style={{
                                    fontSize: 10,
                                    whiteSpace: 'nowrap',
                                    color: '#991b1b',
                                    background: '#fecaca',
                                    border: '1px solid #b91c1c',
                                    padding: '1px 5px',
                                    fontWeight: 'bold',
                                  }}
                                >
                                  重名冲突
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {isRewritten || row.isCustomOnly ? (
                              <button
                                type="button"
                                className="pt-btn tab"
                                onClick={() => handleClearAlias(row.rawTag)}
                              >
                                {row.isCustomOnly ? '删除' : '重置'}
                              </button>
                            ) : (
                              <span style={{ color: '#888', fontSize: 10 }}>默认</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* ── 功能二：汇总层级配置 ── */}
          <section className="pt-tag-section">
            <div className="pt-tag-section-head">
              <h3>功能二 · 汇总层级配置</h3>
              <p>
                列出所有出现过的一级标签，可独立设置按 <b>一级分类</b> 还是 <b>二级分类</b>{' '}
                汇总（此前默认仅「杂项」按二级汇总）。切换后上方「标签显示转换」列表会实时联动。
              </p>
            </div>

            <div className="pt-tag-table-box">
              <table className="pt-table">
                <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                  <tr>
                    <th style={{ width: '28%' }}>一级标签</th>
                    <th style={{ width: '40%' }}>已出现子分类</th>
                    <th style={{ width: '32%', textAlign: 'center' }}>汇总层级</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMainCategories.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: 18, color: '#666' }}>
                        暂无一级分类记录
                      </td>
                    </tr>
                  ) : (
                    filteredMainCategories.map((cat) => (
                      <tr
                        key={cat.name}
                        style={{ background: cat.level === 2 ? '#f5f3ff' : undefined }}
                      >
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <b>{cat.name}</b>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: 10,
                                color: '#666',
                              }}
                            >
                              {cat.count}笔
                            </span>
                          </div>
                        </td>
                        <td style={{ color: '#555', fontSize: 11, wordBreak: 'break-word' }}>
                          {cat.subcategories.length > 0
                            ? cat.subcategories.join('、')
                            : '（无子分类）'}
                        </td>
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-flex', gap: 4 }}>
                            <button
                              type="button"
                              className={`pt-btn tab${cat.level === 1 ? ' on' : ''}`}
                              aria-pressed={cat.level === 1}
                              onClick={() => handleSetLevel(cat.name, 1)}
                            >
                              一级
                            </button>
                            <button
                              type="button"
                              className={`pt-btn tab${cat.level === 2 ? ' on' : ''}`}
                              aria-pressed={cat.level === 2}
                              onClick={() => handleSetLevel(cat.name, 2)}
                            >
                              二级
                            </button>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      <div className="pt-statusbar">
        <span>
          一级标签 {mainCategories.length} 个（二级汇总 {level2Count} 个）· 显示转换规则{' '}
          {activeAliasCount} 条
        </span>
        <span>{isDirty ? '有未保存修改' : '已同步'}</span>
      </div>
    </>
  );
};
