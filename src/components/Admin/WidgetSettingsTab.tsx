import React, { useEffect, useMemo, useState } from 'react';
import type { TagConfig, Transaction, WidgetConfig, WidgetTheme } from '../../types';
import {
  formatSummaryDisplayLabel,
  isTransferTransaction,
  summaryKey,
} from '../../features/ledger/use-ledger';

interface WidgetSettingsTabProps {
  transactions: Transaction[];
  tagConfig: TagConfig;
  widgetConfig: WidgetConfig;
  saving: boolean;
  onSave: (nextConfig: WidgetConfig) => Promise<void>;
}

const THEME_OPTIONS: { value: WidgetTheme; label: string; desc: string }[] = [
  {
    value: 'bento',
    label: '轻灰便当卡片（方案 2 · Soft Bento）',
    desc: '浅灰外托盘包裹独立圆角白卡，搭配 DIN Alternate 金融数字 + 苹方，2×5 表格依然清爽隔离。',
  },
  {
    value: 'paper',
    label: '暖纸极简账本（方案 3 · Warm Paper）',
    desc: '暖米白纸感 + 暖灰细线分隔 + 左侧收支竖色标，搭配 DIN Alternate 金融数字，柔和耐看。',
  },
  {
    value: 'lcd',
    label: '复古 LCD 掌机（方案 C · Retro LCD）',
    desc: '哑光灰硬件外壳 + 同心圆角豆绿 LCD 屏与点阵底纹，复古工业质感。',
  },
  {
    value: 'platinum',
    label: '经典 Platinum 窗口（Classic Platinum）',
    desc: 'Mac OS 8/9 银灰窗体与网页端同源，同心圆角 + 居中条纹标题栏。',
  },
];

type PreviewWallpaper = 'purple' | 'light' | 'dark';

interface PreviewCategoryItem {
  rawKey: string;
  label: string;
  net: number;
  absAmount: number;
  count: number;
  kind: 'expense' | 'income' | 'neutral';
}

const FALLBACK_PREVIEW_ITEMS: PreviewCategoryItem[] = [
  { rawKey: '工资', label: '工资', net: 15800, absAmount: 15800, count: 2, kind: 'income' },
  { rawKey: '住房', label: '住房', net: -3200, absAmount: 3200, count: 1, kind: 'expense' },
  { rawKey: '餐饮', label: '餐饮', net: -1286.5, absAmount: 1286.5, count: 28, kind: 'expense' },
  { rawKey: '购物', label: '购物', net: -520, absAmount: 520, count: 6, kind: 'expense' },
  { rawKey: '杂项/麻将', label: '麻将', net: -287.95, absAmount: 287.95, count: 24, kind: 'expense' },
  { rawKey: '交通', label: '交通', net: -195, absAmount: 195, count: 11, kind: 'expense' },
];

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function prevYearMonth(ym: string): string {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return currentYearMonth();
  let y = Number(m[1]);
  let mo = Number(m[2]) - 1;
  if (mo < 1) {
    y -= 1;
    mo = 12;
  }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

function formatNumber(n: number): string {
  return Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSignedYen(absAmount: number, kind: 'expense' | 'income' | 'neutral'): string {
  const rounded = Math.round(Math.abs(absAmount) * 100) / 100;
  if (rounded === 0) return '¥0.00';
  if (kind === 'expense') return `-¥${formatNumber(rounded)}`;
  if (kind === 'income') return `+¥${formatNumber(rounded)}`;
  return `¥${formatNumber(rounded)}`;
}

function formatDiffYen(diff: number): string {
  const rounded = Math.round(diff * 100) / 100;
  if (rounded > 0) return `+¥${formatNumber(rounded)}`;
  if (rounded < 0) return `-¥${formatNumber(rounded)}`;
  return '¥0.00';
}

function resolveGridSpec(count: number) {
  const rows = Math.min(5, Math.max(2, Math.ceil(count / 2)));
  if (rows === 2) return { rows, labelFont: 13, amountFont: 10.5, padX: 8 };
  if (rows === 3) return { rows, labelFont: 12, amountFont: 10, padX: 7 };
  if (rows === 4) return { rows, labelFont: 11, amountFont: 9.5, padX: 6 };
  return { rows, labelFont: 10, amountFont: 9, padX: 6 };
}

export const WidgetSettingsTab: React.FC<WidgetSettingsTabProps> = ({
  transactions,
  tagConfig,
  widgetConfig,
  saving,
  onSave,
}) => {
  const [draftTheme, setDraftTheme] = useState<WidgetTheme>(widgetConfig.theme || 'bento');
  const [wallpaper, setWallpaper] = useState<PreviewWallpaper>('purple');
  const [selectedSmallKey, setSelectedSmallKey] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setDraftTheme(widgetConfig.theme || 'bento');
    setLocalError(null);
  }, [widgetConfig]);

  const isDirty = draftTheme !== (widgetConfig.theme || 'bento');

  // 预览月份：优先当前自然月，若当月暂无数据则回退最新有数据月份
  const previewScope = useMemo(() => {
    const curYm = currentYearMonth();
    const nonTransfers = transactions.filter((t) => !isTransferTransaction(t));
    const hasCur = nonTransfers.some((t) => t.date?.startsWith(curYm));
    let month = curYm;
    let isFallbackDemo = false;

    if (!hasCur) {
      const months = Array.from(
        new Set(
          nonTransfers
            .map((t) => t.date?.slice(0, 7) || '')
            .filter((ym) => /^\d{4}-\d{2}$/.test(ym))
        )
      )
        .sort()
        .reverse();
      if (months.length > 0) {
        month = months[0];
      } else {
        isFallbackDemo = true;
      }
    }

    if (isFallbackDemo) {
      return {
        month,
        prevMonth: prevYearMonth(month),
        isFallbackDemo: true,
        items: FALLBACK_PREVIEW_ITEMS,
        prevNetMap: new Map<string, number>([
          ['杂项/麻将', -258],
          ['餐饮', -1442.5],
          ['工资', 15000],
        ]),
      };
    }

    const prevMonth = prevYearMonth(month);
    const curMap = new Map<string, { net: number; count: number }>();
    const prevNetMap = new Map<string, number>();

    for (const t of nonTransfers) {
      const rawKey = summaryKey(t, tagConfig);
      if (t.date?.startsWith(month)) {
        const entry = curMap.get(rawKey) || { net: 0, count: 0 };
        entry.net += Number(t.amount) || 0;
        entry.count += 1;
        curMap.set(rawKey, entry);
      } else if (t.date?.startsWith(prevMonth)) {
        prevNetMap.set(rawKey, (prevNetMap.get(rawKey) || 0) + (Number(t.amount) || 0));
      }
    }

    const items: PreviewCategoryItem[] = Array.from(curMap.entries())
      .map(([rawKey, v]) => {
        const net = Math.round(v.net * 100) / 100;
        return {
          rawKey,
          label: formatSummaryDisplayLabel(rawKey, tagConfig),
          net,
          absAmount: Math.round(Math.abs(net) * 100) / 100,
          count: v.count,
          kind: (net < 0 ? 'expense' : net > 0 ? 'income' : 'neutral') as
            | 'expense'
            | 'income'
            | 'neutral',
        };
      })
      .sort((a, b) => {
        if (b.absAmount !== a.absAmount) return b.absAmount - a.absAmount;
        if (b.count !== a.count) return b.count - a.count;
        return a.label.localeCompare(b.label, 'zh-CN');
      });

    return { month, prevMonth, isFallbackDemo: false, items, prevNetMap };
  }, [transactions, tagConfig]);

  const effectiveSmallItem = useMemo(() => {
    if (previewScope.items.length === 0) return FALLBACK_PREVIEW_ITEMS[4];
    const matched = previewScope.items.find((it) => it.rawKey === selectedSmallKey);
    return matched || previewScope.items[0];
  }, [previewScope.items, selectedSmallKey]);

  const smallDiff = useMemo(() => {
    const prevNet = previewScope.prevNetMap.get(effectiveSmallItem.rawKey) || 0;
    const dominantSign =
      effectiveSmallItem.net !== 0
        ? Math.sign(effectiveSmallItem.net)
        : prevNet !== 0
        ? Math.sign(prevNet)
        : -1;
    const curSigned = dominantSign < 0 ? -effectiveSmallItem.net : effectiveSmallItem.net;
    const prevSigned = dominantSign < 0 ? -prevNet : prevNet;
    return Math.round((curSigned - prevSigned) * 100) / 100;
  }, [effectiveSmallItem, previewScope.prevNetMap]);

  const prevMonthNumLabel = `${Number(previewScope.prevMonth.slice(5, 7))}月`;
  const gridSpec = resolveGridSpec(previewScope.items.length);
  const mediumVisibleItems = previewScope.items.slice(0, gridSpec.rows * 2);

  const selectedThemeMeta =
    THEME_OPTIONS.find((opt) => opt.value === draftTheme) || THEME_OPTIONS[0];

  const handleSave = async () => {
    setLocalError(null);
    try {
      await onSave({ theme: draftTheme });
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : '保存失败');
    }
  };

  const amountColor = (kind: 'expense' | 'income' | 'neutral', theme: WidgetTheme) => {
    if (theme === 'lcd') {
      if (kind === 'expense') return '#1f4d28';
      if (kind === 'income') return '#6e221b';
      return '#364528';
    }
    if (kind === 'expense') return '#15803d';
    if (kind === 'income') return '#c22525';
    return '#262626';
  };

  const diffColor = (val: number, theme: WidgetTheme) => {
    if (theme === 'lcd') {
      if (val > 0) return '#6e221b';
      if (val < 0) return '#1f4d28';
      return '#364528';
    }
    if (val > 0) return '#c22525';
    if (val < 0) return '#15803d';
    return '#64748b';
  };

  const renderSmallPreview = () => {
    const amtText = formatSignedYen(effectiveSmallItem.absAmount, effectiveSmallItem.kind);
    const diffText = formatDiffYen(smallDiff);

    if (draftTheme === 'bento') {
      return (
        <div className="pt-ios-w pt-ios-small pt-w-bento">
          <div className="pt-w-bento-main">
            <div className="pt-w-bento-top">
              <span className="pt-w-bento-month pt-w-din">{previewScope.month}</span>
              <span className="pt-w-bento-cnt pt-w-din">{effectiveSmallItem.count}笔</span>
            </div>
            <div className="pt-w-bento-cat">{effectiveSmallItem.label}</div>
            <div
              className="pt-w-bento-hero pt-w-din"
              style={{ color: amountColor(effectiveSmallItem.kind, 'bento') }}
            >
              {amtText}
            </div>
          </div>
          <div className="pt-w-bento-foot">
            <span className="pt-w-bento-prev">较{prevMonthNumLabel}</span>
            <span className="pt-w-bento-diff pt-w-din" style={{ color: diffColor(smallDiff, 'bento') }}>
              {diffText}
            </span>
          </div>
        </div>
      );
    }

    if (draftTheme === 'paper') {
      return (
        <div className="pt-ios-w pt-ios-small pt-w-paper">
          <div className="pt-w-paper-hdr">
            <span className="pt-w-paper-month pt-w-din">{previewScope.month}</span>
            <span className="pt-w-paper-cnt pt-w-din">{effectiveSmallItem.count}笔</span>
          </div>
          <div className="pt-w-paper-cat-row">
            <span
              className="pt-w-paper-accent"
              style={{ background: amountColor(effectiveSmallItem.kind, 'paper') }}
            />
            <span className="pt-w-paper-cat">{effectiveSmallItem.label}</span>
          </div>
          <div
            className="pt-w-paper-hero pt-w-din"
            style={{ color: amountColor(effectiveSmallItem.kind, 'paper') }}
          >
            {amtText}
          </div>
          <div className="pt-w-paper-foot">
            <span className="pt-w-paper-prev">较{prevMonthNumLabel}</span>
            <span className="pt-w-paper-diff pt-w-din" style={{ color: diffColor(smallDiff, 'paper') }}>
              {diffText}
            </span>
          </div>
        </div>
      );
    }

    if (draftTheme === 'lcd') {
      return (
        <div className="pt-ios-w pt-ios-small pt-w-lcd">
          <div className="pt-w-lcd-bezel">
            <div className="pt-w-lcd-hdr pt-w-din">{previewScope.month}</div>
            <div className="pt-w-lcd-top">
              <span className="pt-w-lcd-pill">{effectiveSmallItem.label}</span>
              <span className="pt-w-lcd-cnt pt-w-din">{effectiveSmallItem.count}笔</span>
            </div>
            <div className="pt-w-lcd-hero pt-w-din">{amtText}</div>
            <div className="pt-w-lcd-dash" />
            <div className="pt-w-lcd-foot">
              <span className="pt-w-lcd-prev">较{prevMonthNumLabel}</span>
              <span className="pt-w-lcd-diff pt-w-din" style={{ color: diffColor(smallDiff, 'lcd') }}>
                {diffText}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // platinum
    return (
      <div className="pt-ios-w pt-ios-small pt-w-plat">
        <div className="pt-w-plat-win">
          <div className="pt-w-plat-bar">
            <span className="pt-w-plat-close" />
            <div className="pt-w-plat-stripes" />
            <span className="pt-w-plat-title pt-w-din">{previewScope.month}</span>
          </div>
          <div className="pt-w-plat-body">
            <div className="pt-w-plat-top">
              <span className="pt-w-plat-pill">{effectiveSmallItem.label}</span>
              <span className="pt-w-plat-cnt pt-w-din">{effectiveSmallItem.count}笔</span>
            </div>
            <div
              className="pt-w-plat-hero pt-w-din"
              style={{ color: amountColor(effectiveSmallItem.kind, 'platinum') }}
            >
              {amtText}
            </div>
            <div className="pt-w-plat-div" />
            <div className="pt-w-plat-foot">
              <span className="pt-w-plat-prev">较{prevMonthNumLabel}</span>
              <span
                className="pt-w-plat-diff pt-w-din"
                style={{ color: diffColor(smallDiff, 'platinum') }}
              >
                {diffText}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const mediumAmountColor = (kind: 'expense' | 'income' | 'neutral', theme: WidgetTheme) => {
    if (theme === 'lcd') {
      if (kind === 'expense') return '#1f4d28';
      if (kind === 'income') return '#6e221b';
      return '#364528';
    }
    if (kind === 'expense') return '#85ad96';
    if (kind === 'income') return '#db9b9b';
    return '#64748b';
  };

  const renderMediumTableRows = (theme: 'paper' | 'lcd' | 'platinum') => {
    const rows: React.ReactNode[] = [];
    const ruleColor =
      theme === 'paper' ? '#ece6da' : theme === 'lcd' ? '#8fa07b' : '#dddddd';
    const labelColor =
      theme === 'paper' ? '#292524' : theme === 'lcd' ? '#1b2814' : '#262626';

    for (let r = 0; r < gridSpec.rows; r++) {
      const left = mediumVisibleItems[r * 2] || null;
      const right = mediumVisibleItems[r * 2 + 1] || null;
      const renderCell = (it: PreviewCategoryItem | null) => (
        <div className="pt-w-tcell" style={{ padding: `0 ${gridSpec.padX}px` }}>
          {it && (
            <>
              <span
                className="pt-w-ell"
                style={{ fontSize: gridSpec.labelFont, fontWeight: 600, color: labelColor }}
              >
                {it.label}
              </span>
              <span
                className="pt-w-din"
                style={{
                  fontSize: gridSpec.amountFont,
                  fontWeight: 600,
                  color: mediumAmountColor(it.kind, theme),
                  whiteSpace: 'nowrap',
                }}
              >
                {formatSignedYen(it.absAmount, it.kind)}
              </span>
            </>
          )}
        </div>
      );

      rows.push(
        <div
          key={r}
          className="pt-w-trow"
          style={r > 0 ? { borderTop: `1px solid ${ruleColor}` } : undefined}
        >
          {renderCell(left)}
          <div className="pt-w-vdiv" style={{ background: ruleColor }} />
          {renderCell(right)}
        </div>
      );
    }

    return <div className="pt-w-tbl">{rows}</div>;
  };

  const renderMediumPreview = () => {
    if (draftTheme === 'bento') {
      const cap = gridSpec.rows * 2;
      const tiles: React.ReactNode[] = [];
      for (let i = 0; i < cap; i++) {
        const it = mediumVisibleItems[i] || null;
        tiles.push(
          <div
            key={i}
            className={`pt-w-bento-tile${it ? '' : ' empty'}`}
            style={{ borderRadius: gridSpec.rows >= 4 ? 9 : 13, padding: '0 12px' }}
          >
            {it && (
              <>
                <span
                  className="pt-w-ell"
                  style={{ fontSize: gridSpec.labelFont, fontWeight: 600, color: '#1e293b' }}
                >
                  {it.label}
                </span>
                <span
                  className="pt-w-din"
                  style={{
                    fontSize: gridSpec.amountFont,
                    fontWeight: 600,
                    color: mediumAmountColor(it.kind, 'bento'),
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatSignedYen(it.absAmount, it.kind)}
                </span>
              </>
            )}
          </div>
        );
      }

      return (
        <div className="pt-ios-w pt-ios-medium pt-w-bento">
          <div
            className="pt-w-bento-med-hdr"
            style={{ justifyContent: 'center', padding: '0 0 1px' }}
          >
            <span
              className="pt-w-din"
              style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.4 }}
            >
              {previewScope.month}
            </span>
          </div>
          <div
            className="pt-w-bento-med-grid"
            style={{
              gridTemplateRows: `repeat(${gridSpec.rows}, 1fr)`,
              gap: gridSpec.rows >= 4 ? 4 : 6,
            }}
          >
            {tiles}
          </div>
        </div>
      );
    }

    if (draftTheme === 'paper') {
      return (
        <div className="pt-ios-w pt-ios-medium pt-w-paper">
          <div
            className="pt-w-paper-hdr"
            style={{ justifyContent: 'center', borderBottomColor: '#ece6da' }}
          >
            <span
              className="pt-w-din"
              style={{ fontSize: 10, fontWeight: 700, color: '#a8a29e', letterSpacing: 0.4 }}
            >
              {previewScope.month}
            </span>
          </div>
          {renderMediumTableRows('paper')}
        </div>
      );
    }

    if (draftTheme === 'lcd') {
      return (
        <div className="pt-ios-w pt-ios-medium pt-w-lcd">
          <div className="pt-w-lcd-bezel" style={{ padding: '8px 11px' }}>
            <div className="pt-w-lcd-hdr pt-w-din">{previewScope.month}</div>
            {renderMediumTableRows('lcd')}
          </div>
        </div>
      );
    }

    // platinum
    return (
      <div className="pt-ios-w pt-ios-medium pt-w-plat">
        <div className="pt-w-plat-win">
          <div className="pt-w-plat-bar">
            <span className="pt-w-plat-close" />
            <div className="pt-w-plat-stripes" />
            <span className="pt-w-plat-title pt-w-din">{previewScope.month}</span>
          </div>
          <div className="pt-w-plat-body" style={{ padding: '6px 8px' }}>
            {renderMediumTableRows('platinum')}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="pt-strip" style={{ background: '#eee' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <b>UI 主题:</b>
          <select
            className="pt-input"
            value={draftTheme}
            onChange={(e) => setDraftTheme(e.target.value as WidgetTheme)}
            style={{ minWidth: 230 }}
          >
            {THEME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span>Small 预览标签:</span>
          <select
            className="pt-input"
            value={effectiveSmallItem.rawKey}
            onChange={(e) => setSelectedSmallKey(e.target.value)}
            style={{ minWidth: 110 }}
          >
            {previewScope.items.map((it) => (
              <option key={it.rawKey} value={it.rawKey}>
                {it.label}
              </option>
            ))}
          </select>
        </label>

        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className={`pt-btn tab${wallpaper === 'purple' ? ' on' : ''}`}
            onClick={() => setWallpaper('purple')}
          >
            紫色壁纸
          </button>
          <button
            type="button"
            className={`pt-btn tab${wallpaper === 'light' ? ' on' : ''}`}
            onClick={() => setWallpaper('light')}
          >
            浅色壁纸
          </button>
          <button
            type="button"
            className={`pt-btn tab${wallpaper === 'dark' ? ' on' : ''}`}
            onClick={() => setWallpaper('dark')}
          >
            深色壁纸
          </button>
        </span>

        <button
          type="button"
          className={`pt-btn tab${isDirty ? ' primary' : ''}`}
          style={{ marginLeft: 'auto' }}
          disabled={saving || !isDirty}
          onClick={() => void handleSave()}
        >
          {saving ? '保存中…' : isDirty ? '保存组件设置 *' : '保存组件设置'}
        </button>
      </div>

      {localError && (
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
          {localError}
        </div>
      )}

      <div className="pt-admin-panel-body">
        <div className="pt-tag-mgr-stack">
          <section className="pt-tag-section">
            <div className="pt-tag-section-head">
              <h3>实时预览 · {selectedThemeMeta.label}</h3>
              <p>
                {selectedThemeMeta.desc}{' '}
                （预览数据源：{previewScope.month}
                {previewScope.isFallbackDemo ? ' 演示数据' : ' 真实账本汇总'}，Medium 动态布局{' '}
                <b>2×{gridSpec.rows}</b>）
              </p>
            </div>
            <div className={`pt-widget-preview-stage wp-${wallpaper}`}>
              <div className="pt-widget-preview-slot">
                {renderSmallPreview()}
                <span className="pt-widget-preview-cap">Small · 2×2</span>
              </div>
              <div className="pt-widget-preview-slot">
                {renderMediumPreview()}
                <span className="pt-widget-preview-cap">
                  Medium · 4×2（动态 2×{gridSpec.rows}）
                </span>
              </div>
            </div>
          </section>

          <section className="pt-tag-section">
            <div className="pt-tag-section-head">
              <h3>手机端 Scriptable Loader 同步说明</h3>
              <p>
                字体统一采用 <b>DIN Alternate 金融数字 + 苹方</b>（iOS 原生内置，无需额外安装字体）。
              </p>
            </div>
            <div style={{ padding: '10px 12px', fontSize: 12, lineHeight: 1.7, color: '#333' }}>
              <div>
                1. 将手机端 <code>ledger_widget_loader.js</code> 顶部的主题常量设为{' '}
                <code>const THEME = &apos;AUTO&apos;;</code>，即可自动同步本页面所选的 UI 主题。
              </div>
              <div>
                2. 如需某个桌面小组件单独使用其他主题，可在 iOS 桌面「编辑小组件 → Parameter」填写{' '}
                <code>theme=bento</code> / <code>theme=paper</code> / <code>theme=lcd</code> /{' '}
                <code>theme=platinum</code>。
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="pt-statusbar">
        <span>
          当前已选主题: <b>{draftTheme}</b> · 字体: DIN Alternate + PingFang SC
        </span>
        <span>{isDirty ? '有未保存修改' : '已同步'}</span>
      </div>
    </>
  );
};
