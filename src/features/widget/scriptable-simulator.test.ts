import { describe, expect, it } from 'vitest';
import {
  SCRIPTABLE_DEVICE_PRESETS,
  simulateLedgerWidgets,
  type SimStackNode,
  type SimTextNode,
  type SimWidgetNode,
} from './scriptable-simulator';
import type { TagConfig, Transaction, WidgetTheme } from '../../types';

function collectTexts(nodes: SimWidgetNode[], out: SimTextNode[] = []): SimTextNode[] {
  for (const node of nodes) {
    if (node.kind === 'text') out.push(node);
    else if (node.kind === 'stack') collectTexts(node.children, out);
  }
  return out;
}

function collectStacks(nodes: SimWidgetNode[], out: SimStackNode[] = []): SimStackNode[] {
  for (const node of nodes) {
    if (node.kind === 'stack') {
      out.push(node);
      collectStacks(node.children, out);
    }
  }
  return out;
}

const SAMPLE_TXS: Transaction[] = [
  {
    id: '1',
    title: '物业电费',
    date: '2026-12-01',
    amount: -3870.72,
    member: 'A',
    category: '账单',
    subcategory: '',
    ledger: 'Default',
    tx_type: 'normal',
  },
  {
    id: '2',
    title: '报销',
    date: '2026-12-02',
    amount: 1900,
    member: 'A',
    category: '杂项',
    subcategory: '其它',
    ledger: 'Default',
    tx_type: 'normal',
  },
  {
    id: '3',
    title: '机票',
    date: '2026-12-03',
    amount: -1785,
    member: 'A',
    category: 'Trip Fund',
    subcategory: '',
    ledger: 'Default',
    tx_type: 'normal',
  },
  {
    id: '4',
    title: '牌局',
    date: '2026-12-04',
    amount: -339.5,
    member: 'A',
    category: '杂项',
    subcategory: '麻将',
    ledger: 'Default',
    tx_type: 'normal',
  },
];

const TAG_CFG: TagConfig = {
  aliases: { '杂项/麻将': '麻将' },
  summaryLevels: { 杂项: 2 },
};

describe('scriptable-simulator', () => {
  it('renders real ledger_widget.js across all 4 themes with flexible 50/50 Medium columns', () => {
    const themes: WidgetTheme[] = ['bento', 'paper', 'lcd', 'platinum'];

    for (const theme of themes) {
      const res = simulateLedgerWidgets({
        transactions: SAMPLE_TXS,
        tagConfig: TAG_CFG,
        theme,
        devicePresetId: 'iphone-large-icons',
        now: new Date(2026, 11, 7),
      });

      expect(res.month).toBe('2026-12');
      expect(res.isFallbackDemo).toBe(false);
      expect(res.medium.rows).toBe(2);
      expect(res.medium.width).toBe(376);
      expect(res.medium.height).toBe(178);

      const medTexts = collectTexts(res.medium.widget.children).map((t) => t.text);
      expect(medTexts).toContain('2026-12');
      expect(medTexts).toContain('账单');
      expect(medTexts).toContain('-¥3,870.72');
      expect(medTexts).toContain('麻将');
      expect(medTexts).toContain('-¥339.50');
      expect(medTexts.some((t) => t.includes('分类汇总'))).toBe(false);

      // 验证单元格采用 width=0 弹性宽度，避免在大图标/宽屏机型下偏左
      const stacks = collectStacks(res.medium.widget.children);
      const billCell = stacks.find((s) =>
        s.children.some((c) => c.kind === 'text' && c.text === '账单')
      );
      expect(billCell).toBeDefined();
      expect(billCell?.size?.width).toBe(0);
      expect(billCell?.children.some((c) => c.kind === 'spacer' && c.length === null)).toBe(true);

      if (theme === 'platinum') {
        expect(res.small.widget.backgroundImage).not.toBeNull();
        expect(res.medium.widget.backgroundImage).not.toBeNull();
      } else if (theme === 'lcd') {
        // LCD 外壳采用原生渐变 + 四边等距留白，内框与内屏采用同心圆角栈（避免等比裁切导致弧度失真）
        expect(res.small.widget.backgroundGradient).not.toBeNull();
        expect(res.medium.widget.backgroundGradient).not.toBeNull();
        expect(res.small.widget.padding).toEqual([9, 9, 9, 9]);
        expect(res.medium.widget.padding).toEqual([9, 9, 9, 9]);
        const smBezel = res.small.widget.children[0];
        const mdBezel = res.medium.widget.children[0];
        expect(smBezel?.kind).toBe('stack');
        expect(mdBezel?.kind).toBe('stack');
        if (smBezel?.kind === 'stack' && mdBezel?.kind === 'stack') {
          expect(smBezel.cornerRadius).toBe(mdBezel.cornerRadius);
          expect(Math.abs(smBezel.cornerRadius - (res.outerRadius - 9))).toBeLessThanOrEqual(1);
          const smScreen = smBezel.children[0];
          const mdScreen = mdBezel.children[0];
          expect(smScreen?.kind === 'stack' && smScreen.backgroundImage !== null).toBe(true);
          expect(mdScreen?.kind === 'stack' && mdScreen.backgroundImage !== null).toBe(true);
          if (smScreen?.kind === 'stack' && mdScreen?.kind === 'stack') {
            expect(smScreen.cornerRadius).toBe(smBezel.cornerRadius - 1.5);
            expect(mdScreen.cornerRadius).toBe(mdBezel.cornerRadius - 1.5);
          }
        }
      }
    }
  });

  it('supports all device presets and falls back to demo data when transactions are empty', () => {
    for (const preset of SCRIPTABLE_DEVICE_PRESETS) {
      const res = simulateLedgerWidgets({
        transactions: [],
        tagConfig: { aliases: {}, summaryLevels: {} },
        theme: 'paper',
        devicePresetId: preset.id,
        now: new Date(2026, 11, 7),
      });

      expect(res.isFallbackDemo).toBe(true);
      expect(res.small.width).toBe(preset.small.width);
      expect(res.medium.width).toBe(preset.medium.width);
      expect(res.outerRadius).toBeGreaterThanOrEqual(24);
    }
  });

  it('applies per-layout custom font sizes accurately in Small and Medium 2x2~2x5 simulator outputs', () => {
    const customFonts = {
      small: { labelFont: 16.5, amountFont: 26 },
      medium2x2: { labelFont: 15, amountFont: 12 },
      medium2x3: { labelFont: 13.5, amountFont: 11 },
      medium2x4: { labelFont: 12, amountFont: 10 },
      medium2x5: { labelFont: 10.5, amountFont: 8.5 },
    };

    const res2x2 = simulateLedgerWidgets({
      transactions: SAMPLE_TXS,
      tagConfig: TAG_CFG,
      theme: 'paper',
      fontSizes: customFonts,
      mediumPreviewRows: 2,
      now: new Date(2026, 11, 7),
    });

    const smallTexts = collectTexts(res2x2.small.widget.children);
    expect(smallTexts.find((t) => t.text === '账单')?.font?.size).toBe(16.5);
    expect(smallTexts.find((t) => t.text === '-¥3,870.72')?.font?.size).toBe(26);

    const med2x2Texts = collectTexts(res2x2.medium.widget.children);
    expect(res2x2.medium.rows).toBe(2);
    expect(med2x2Texts.find((t) => t.text === '账单')?.font?.size).toBe(15);
    expect(med2x2Texts.find((t) => t.text === '-¥3,870.72')?.font?.size).toBe(12);

    const res2x5 = simulateLedgerWidgets({
      transactions: SAMPLE_TXS,
      tagConfig: TAG_CFG,
      theme: 'bento',
      fontSizes: customFonts,
      mediumPreviewRows: 5,
      now: new Date(2026, 11, 7),
    });

    const med2x5Texts = collectTexts(res2x5.medium.widget.children);
    expect(res2x5.isMediumLayoutOverridden).toBe(true);
    expect(res2x5.medium.rows).toBe(5);
    expect(res2x5.medium.naturalRows).toBe(2);
    expect(med2x5Texts.find((t) => t.text === '账单')?.font?.size).toBe(10.5);
    expect(med2x5Texts.find((t) => t.text === '-¥3,870.72')?.font?.size).toBe(8.5);
  });
});
