import React, { useEffect, useMemo, useState } from 'react';
import type {
  TagConfig,
  Transaction,
  WidgetConfig,
  WidgetFontSizes,
  WidgetLayoutKey,
  WidgetTheme,
} from '../../types';
import {
  DEFAULT_WIDGET_FONT_SIZES,
  SCRIPTABLE_DEVICE_PRESETS,
  WIDGET_FONT_SIZE_BOUNDS,
  normalizeWidgetFontSizes,
  simulateLedgerWidgets,
  type MediumPreviewRowsMode,
  type ScriptableDevicePreset,
} from '../../features/widget/scriptable-simulator';
import { ScriptableWidgetPreview } from '../../features/widget/ScriptableWidgetPreview';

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
    label: '轻灰便当卡片（Soft Bento）',
    desc: '浅灰外托盘包裹独立圆角白卡，搭配 DIN Alternate 金融数字 + 苹方，2×5 表格依然清爽隔离。',
  },
  {
    value: 'paper',
    label: '暖纸极简账本（Warm Paper）',
    desc: '暖米白纸感 + 暖灰细线分隔 + 左侧收支竖色标，搭配 DIN Alternate 金融数字，柔和耐看。',
  },
  {
    value: 'lcd',
    label: '复古 LCD 掌机（Retro LCD）',
    desc: '哑光灰硬件外壳 + 同心圆角豆绿 LCD 屏与点阵底纹，复古工业质感。',
  },
  {
    value: 'platinum',
    label: '经典 Platinum 窗口（Classic Platinum）',
    desc: 'Mac OS 8/9 银灰窗体与网页端同源，同心圆角 + 居中条纹标题栏。',
  },
];

const LAYOUT_FONT_ROWS: Array<{
  key: WidgetLayoutKey;
  title: string;
  hint: string;
  mediumRows: 2 | 3 | 4 | 5 | null;
}> = [
  { key: 'small', title: 'Small（2×2）', hint: '单分类卡片', mediumRows: null },
  { key: 'medium2x2', title: 'Medium · 2×2', hint: '1–4 个分类', mediumRows: 2 },
  { key: 'medium2x3', title: 'Medium · 2×3', hint: '5–6 个分类', mediumRows: 3 },
  { key: 'medium2x4', title: 'Medium · 2×4', hint: '7–8 个分类', mediumRows: 4 },
  { key: 'medium2x5', title: 'Medium · 2×5', hint: '9–10 个分类', mediumRows: 5 },
];

type PreviewWallpaper = 'purple' | 'light' | 'dark';

function areFontSizesEqual(a: WidgetFontSizes, b: WidgetFontSizes): boolean {
  const keys: WidgetLayoutKey[] = ['small', 'medium2x2', 'medium2x3', 'medium2x4', 'medium2x5'];
  return keys.every(
    (k) => a[k].labelFont === b[k].labelFont && a[k].amountFont === b[k].amountFont
  );
}

export const WidgetSettingsTab: React.FC<WidgetSettingsTabProps> = ({
  transactions,
  tagConfig,
  widgetConfig,
  saving,
  onSave,
}) => {
  const savedTheme: WidgetTheme = widgetConfig.theme || 'bento';
  const savedFontSizes = useMemo(
    () => normalizeWidgetFontSizes(widgetConfig.fontSizes),
    [widgetConfig.fontSizes]
  );

  const [draftTheme, setDraftTheme] = useState<WidgetTheme>(savedTheme);
  const [draftFontSizes, setDraftFontSizes] = useState<WidgetFontSizes>(savedFontSizes);
  const [wallpaper, setWallpaper] = useState<PreviewWallpaper>('purple');
  const [devicePresetId, setDevicePresetId] =
    useState<ScriptableDevicePreset['id']>('iphone-pro-max');
  const [mediumPreviewRows, setMediumPreviewRows] = useState<MediumPreviewRowsMode>('auto');
  const [selectedSmallKey, setSelectedSmallKey] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setDraftTheme(savedTheme);
    setDraftFontSizes(savedFontSizes);
    setLocalError(null);
  }, [savedTheme, savedFontSizes]);

  const isDirty =
    draftTheme !== savedTheme || !areFontSizesEqual(draftFontSizes, savedFontSizes);

  const isDefaultFontSizes = areFontSizesEqual(draftFontSizes, DEFAULT_WIDGET_FONT_SIZES);

  // 直接在浏览器沙箱中执行真实 scriptable-widget/ledger_widget.js，1:1 复刻 Scriptable 渲染结果
  const simulation = useMemo(
    () =>
      simulateLedgerWidgets({
        transactions,
        tagConfig,
        theme: draftTheme,
        fontSizes: draftFontSizes,
        smallCategory: selectedSmallKey,
        devicePresetId,
        mediumPreviewRows,
      }),
    [
      transactions,
      tagConfig,
      draftTheme,
      draftFontSizes,
      selectedSmallKey,
      devicePresetId,
      mediumPreviewRows,
    ]
  );

  const effectiveSmallKey = useMemo(() => {
    if (
      selectedSmallKey &&
      simulation.medium.items.some((it) => it.rawKey === selectedSmallKey)
    ) {
      return selectedSmallKey;
    }
    return simulation.medium.items[0]?.rawKey || '';
  }, [selectedSmallKey, simulation.medium.items]);

  const selectedThemeMeta =
    THEME_OPTIONS.find((opt) => opt.value === draftTheme) || THEME_OPTIONS[0];

  const handleUpdateFontSize = (
    layoutKey: WidgetLayoutKey,
    field: 'labelFont' | 'amountFont',
    rawValue: string,
    mediumRows: 2 | 3 | 4 | 5 | null
  ) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const [min, max] =
      field === 'labelFont'
        ? WIDGET_FONT_SIZE_BOUNDS[layoutKey].label
        : WIDGET_FONT_SIZE_BOUNDS[layoutKey].amount;
    const clamped = Math.round(Math.min(max, Math.max(min, parsed)) * 2) / 2;

    setDraftFontSizes((prev) => ({
      ...prev,
      [layoutKey]: {
        ...prev[layoutKey],
        [field]: clamped,
      },
    }));

    // 调整某一个 Medium 布局字号时，自动把模拟器切到对应 2×N 布局以便实时看到变化
    if (mediumRows !== null) {
      setMediumPreviewRows(mediumRows);
    }
  };

  const handleResetFonts = () => {
    setDraftFontSizes(normalizeWidgetFontSizes(DEFAULT_WIDGET_FONT_SIZES));
  };

  const handleSave = async () => {
    setLocalError(null);
    try {
      await onSave({ theme: draftTheme, fontSizes: draftFontSizes });
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : '保存失败');
    }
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
            style={{ minWidth: 220 }}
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
            value={effectiveSmallKey}
            onChange={(e) => setSelectedSmallKey(e.target.value)}
            style={{ minWidth: 110 }}
          >
            {simulation.medium.items.map((it) => (
              <option key={it.rawKey} value={it.rawKey}>
                {it.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span>模拟机型:</span>
          <select
            className="pt-input"
            value={devicePresetId}
            onChange={(e) => setDevicePresetId(e.target.value as ScriptableDevicePreset['id'])}
            style={{ minWidth: 185 }}
          >
            {SCRIPTABLE_DEVICE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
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
              <h3>Scriptable 引擎实时仿真 · {selectedThemeMeta.label}</h3>
              <p>
                直接运行 <code>ledger_widget.js v{simulation.version}</code> 真实渲染树与{' '}
                <code>DrawContext</code> 画布（数据源：{simulation.month}
                {simulation.isFallbackDemo ? ' 演示数据' : ' 真实账本汇总'}，当前预览 Medium{' '}
                <b>2×{simulation.medium.rows}</b>
                {simulation.isMediumLayoutOverridden
                  ? `，已锁定模拟布局 · 实际当月为 2×${simulation.medium.naturalRows}`
                  : ''}
                ）
              </p>
            </div>
            <div className={`pt-widget-preview-stage wp-${wallpaper}`}>
              <div className="pt-widget-preview-slot">
                <ScriptableWidgetPreview
                  widget={simulation.small.widget}
                  width={simulation.small.width}
                  height={simulation.small.height}
                  outerRadius={simulation.outerRadius}
                />
                <span className="pt-widget-preview-cap">
                  Small · {simulation.small.width}×{simulation.small.height}pt（标签{' '}
                  {draftFontSizes.small.labelFont}pt / 金额 {draftFontSizes.small.amountFont}pt）
                </span>
              </div>
              <div className="pt-widget-preview-slot">
                <ScriptableWidgetPreview
                  widget={simulation.medium.widget}
                  width={simulation.medium.width}
                  height={simulation.medium.height}
                  outerRadius={simulation.outerRadius}
                />
                <span className="pt-widget-preview-cap">
                  Medium · {simulation.medium.width}×{simulation.medium.height}pt（2×
                  {simulation.medium.rows} · 标签{' '}
                  {draftFontSizes[`medium2x${simulation.medium.rows}` as WidgetLayoutKey].labelFont}
                  pt / 金额{' '}
                  {
                    draftFontSizes[`medium2x${simulation.medium.rows}` as WidgetLayoutKey]
                      .amountFont
                  }
                  pt）
                </span>
              </div>
            </div>
          </section>

          <section className="pt-tag-section">
            <div className="pt-tag-section-head pt-font-section-head">
              <div>
                <h3>分布局字号控制（标签字体大小 / 金额字体大小）</h3>
                <p>
                  按组件布局分别设置字号（单位 <code>pt</code>，步进 <code>0.5pt</code>），拖动滑块或输入数值后上方
                  Scriptable 模拟器将实时 1:1 还原；点击「保存组件设置」后同步至手机端。
                </p>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {mediumPreviewRows !== 'auto' && (
                  <button
                    type="button"
                    className="pt-btn tab"
                    onClick={() => setMediumPreviewRows('auto')}
                  >
                    恢复自动布局 (2×{simulation.medium.naturalRows})
                  </button>
                )}
                <button
                  type="button"
                  className="pt-btn tab"
                  disabled={isDefaultFontSizes}
                  onClick={handleResetFonts}
                >
                  恢复默认字号
                </button>
              </div>
            </div>

            <div className="pt-font-grid-wrap">
              <table className="pt-font-table">
                <thead>
                  <tr>
                    <th style={{ width: 170 }}>组件布局</th>
                    <th>标签字体大小 (pt)</th>
                    <th>金额字体大小 (pt)</th>
                    <th style={{ width: 108, textAlign: 'center' }}>模拟器预览</th>
                  </tr>
                </thead>
                <tbody>
                  {LAYOUT_FONT_ROWS.map((row) => {
                    const spec = draftFontSizes[row.key];
                    const defSpec = DEFAULT_WIDGET_FONT_SIZES[row.key];
                    const bounds = WIDGET_FONT_SIZE_BOUNDS[row.key];
                    const isPreviewActive =
                      row.mediumRows === null
                        ? true
                        : simulation.medium.rows === row.mediumRows;

                    return (
                      <tr
                        key={row.key}
                        className={isPreviewActive && row.mediumRows !== null ? 'active' : undefined}
                      >
                        <td>
                          <div className="pt-font-layout-name">{row.title}</div>
                          <div className="pt-font-layout-hint">{row.hint}</div>
                        </td>
                        <td>
                          <div className="pt-font-ctrl">
                            <input
                              type="range"
                              min={bounds.label[0]}
                              max={bounds.label[1]}
                              step={0.5}
                              value={spec.labelFont}
                              aria-label={`${row.title} 标签字体大小滑块`}
                              onChange={(e) =>
                                handleUpdateFontSize(
                                  row.key,
                                  'labelFont',
                                  e.target.value,
                                  row.mediumRows
                                )
                              }
                            />
                            <input
                              type="number"
                              className="pt-input pt-font-num"
                              min={bounds.label[0]}
                              max={bounds.label[1]}
                              step={0.5}
                              value={spec.labelFont}
                              aria-label={`${row.title} 标签字体大小`}
                              onChange={(e) =>
                                handleUpdateFontSize(
                                  row.key,
                                  'labelFont',
                                  e.target.value,
                                  row.mediumRows
                                )
                              }
                            />
                            <span className="pt-font-unit">
                              pt{spec.labelFont !== defSpec.labelFont ? ` (默认 ${defSpec.labelFont})` : ''}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="pt-font-ctrl">
                            <input
                              type="range"
                              min={bounds.amount[0]}
                              max={bounds.amount[1]}
                              step={0.5}
                              value={spec.amountFont}
                              aria-label={`${row.title} 金额字体大小滑块`}
                              onChange={(e) =>
                                handleUpdateFontSize(
                                  row.key,
                                  'amountFont',
                                  e.target.value,
                                  row.mediumRows
                                )
                              }
                            />
                            <input
                              type="number"
                              className="pt-input pt-font-num"
                              min={bounds.amount[0]}
                              max={bounds.amount[1]}
                              step={0.5}
                              value={spec.amountFont}
                              aria-label={`${row.title} 金额字体大小`}
                              onChange={(e) =>
                                handleUpdateFontSize(
                                  row.key,
                                  'amountFont',
                                  e.target.value,
                                  row.mediumRows
                                )
                              }
                            />
                            <span className="pt-font-unit">
                              pt
                              {spec.amountFont !== defSpec.amountFont
                                ? ` (默认 ${defSpec.amountFont})`
                                : ''}
                            </span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {row.mediumRows === null ? (
                            <span className="pt-font-badge on">始终预览</span>
                          ) : (
                            <button
                              type="button"
                              className={`pt-btn tab${
                                mediumPreviewRows === row.mediumRows ? ' on' : ''
                              }`}
                              onClick={() =>
                                setMediumPreviewRows((prev) =>
                                  prev === row.mediumRows ? 'auto' : row.mediumRows!
                                )
                              }
                            >
                              {mediumPreviewRows === row.mediumRows
                                ? '预览中'
                                : `预览 2×${row.mediumRows}`}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
                <code>const THEME = &apos;AUTO&apos;;</code>，即可自动同步本页面所选的 UI 主题与各布局字号设置。
              </div>
              <div>
                2. 如需某个桌面小组件单独使用其他主题，可在 iOS 桌面「编辑小组件 → Parameter」填写{' '}
                <code>theme=bento</code> / <code>theme=paper</code> / <code>theme=lcd</code> /{' '}
                <code>theme=platinum</code>。
              </div>
              <div>
                3. 小组件已关闭点击跳转网页；如需点击桌面小组件完全无动作，请长按小组件 →{' '}
                <b>编辑小组件 → 交互时 (When Interacting)</b> 选择 <code>打开 URL (Open URL)</code>{' '}
                并将 URL 留空。
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="pt-statusbar">
        <span>
          当前已选主题: <b>{draftTheme}</b> · 仿真引擎: Scriptable Runtime (v{simulation.version})
        </span>
        <span>{isDirty ? '有未保存修改' : '已同步'}</span>
      </div>
    </>
  );
};
