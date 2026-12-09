import React, { useLayoutEffect, useRef } from 'react';
import {
  colorToCss,
  type SimFont,
  type SimImageNode,
  type SimLinearGradient,
  type SimListWidget,
  type SimSpacerNode,
  type SimStackNode,
  type SimTextNode,
  type SimWidgetNode,
} from './scriptable-simulator';

function gradientToCss(grad: SimLinearGradient | null | undefined): string | undefined {
  if (!grad || !Array.isArray(grad.colors) || grad.colors.length === 0) return undefined;
  const stops = grad.colors.map((c, idx) => {
    const loc =
      Array.isArray(grad.locations) && typeof grad.locations[idx] === 'number'
        ? ` ${(grad.locations[idx] * 100).toFixed(1)}%`
        : '';
    return `${colorToCss(c)}${loc}`;
  });
  return `linear-gradient(180deg, ${stops.join(', ')})`;
}

function expandsHorizontally(node: SimWidgetNode, parentLayout: 'horizontal' | 'vertical'): boolean {
  if (node.kind === 'spacer') {
    return parentLayout === 'horizontal' && node.length === null;
  }
  if (node.kind !== 'stack') return false;
  if (node.size && node.size.width > 0) return false;
  if (node.layout === 'horizontal') {
    return node.children.some((child) => expandsHorizontally(child, 'horizontal'));
  }
  return node.children.some((child) => expandsHorizontally(child, 'vertical'));
}

function expandsVertically(node: SimWidgetNode, parentLayout: 'horizontal' | 'vertical'): boolean {
  if (node.kind === 'spacer') {
    return parentLayout === 'vertical' && node.length === null;
  }
  if (node.kind !== 'stack') return false;
  if (node.size && node.size.height > 0) return false;
  if (node.layout === 'vertical') {
    return node.children.some((child) => expandsVertically(child, 'vertical'));
  }
  return node.children.some((child) => expandsVertically(child, 'horizontal'));
}

function containsShrinkableText(node: SimWidgetNode): boolean {
  if (node.kind === 'text') {
    return node.minimumScaleFactor !== null && node.minimumScaleFactor < 1;
  }
  if (node.kind === 'stack') {
    return node.children.some(containsShrinkableText);
  }
  return false;
}

function fontToCssStyle(font: SimFont | null): React.CSSProperties {
  if (!font) {
    return {
      fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Text", sans-serif',
      fontSize: 14,
      fontWeight: 400,
    };
  }

  const isDin = /DINAlternate/i.test(font.name);
  const fontFamily = isDin
    ? '"DIN Alternate", "Avenir Next Condensed", "SF Compact Display", "Helvetica Neue", sans-serif'
    : font.monospaced
    ? 'ui-monospace, "SF Mono", Menlo, Monaco, monospace'
    : '-apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Text", sans-serif';

  return {
    fontFamily,
    fontSize: font.size,
    fontWeight: font.weight,
    fontVariantNumeric: isDin || font.monospaced ? 'tabular-nums' : undefined,
    letterSpacing: isDin ? '0.01em' : undefined,
  };
}

interface SimTextViewProps {
  node: SimTextNode;
  parentLayout: 'horizontal' | 'vertical';
  layoutKey: string;
}

const SimTextView: React.FC<SimTextViewProps> = ({ node, parentLayout, layoutKey }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const baseSize = node.font?.size ?? 14;
  const minFactor = node.minimumScaleFactor;
  const isSingleLine = node.lineLimit === 1;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.fontSize = `${baseSize}px`;
    if (!isSingleLine || !minFactor || minFactor >= 1) return;

    const available = el.clientWidth;
    const needed = el.scrollWidth;
    if (available > 0 && needed > available + 0.5) {
      const ratio = Math.max(minFactor, available / needed);
      el.style.fontSize = `${(baseSize * ratio).toFixed(2)}px`;
    }
  }, [node.text, baseSize, minFactor, isSingleLine, layoutKey]);

  const fontStyle = fontToCssStyle(node.font);
  const style: React.CSSProperties = {
    ...fontStyle,
    color: node.textColor ? colorToCss(node.textColor) : '#000000',
    textAlign: node.align,
    lineHeight: 1.15,
    display: 'block',
    maxWidth: '100%',
    minWidth: 0,
    // 在横向行内：右对齐金额和不可缩放文本（如前缀 Emoji）保持完整，允许缩放的左对齐标题在空间不足时先收缩
    flexShrink:
      parentLayout === 'horizontal'
        ? node.align === 'right' || !minFactor || minFactor >= 1
          ? 0
          : 1
        : 0,
    whiteSpace: isSingleLine ? 'nowrap' : 'normal',
    overflow: node.lineLimit ? 'hidden' : undefined,
    textOverflow: isSingleLine ? 'ellipsis' : undefined,
  };

  if (node.lineLimit && node.lineLimit > 1) {
    style.display = '-webkit-box';
    style.WebkitLineClamp = node.lineLimit;
    style.WebkitBoxOrient = 'vertical';
  }

  return (
    <span ref={ref} style={style}>
      {node.text}
    </span>
  );
};

function renderSpacer(node: SimSpacerNode, parentLayout: 'horizontal' | 'vertical', key: number) {
  if (node.length !== null) {
    const style: React.CSSProperties =
      parentLayout === 'horizontal'
        ? { width: node.length, flexShrink: 0 }
        : { height: node.length, flexShrink: 0 };
    return <div key={key} style={style} />;
  }
  return <div key={key} style={{ flex: '1 1 0%', minWidth: 0, minHeight: 0 }} />;
}

function renderImage(node: SimImageNode, key: number) {
  const width = node.imageSize?.width ?? node.image?.width ?? undefined;
  const height = node.imageSize?.height ?? node.image?.height ?? undefined;
  if (!node.image?.dataUrl) {
    return <div key={key} style={{ width, height, flexShrink: 0 }} />;
  }
  return (
    <img
      key={key}
      src={node.image.dataUrl}
      alt=""
      draggable={false}
      style={{
        display: 'block',
        width,
        height,
        borderRadius: node.cornerRadius ?? undefined,
        flexShrink: 0,
      }}
    />
  );
}

function renderStack(
  node: SimStackNode,
  parentLayout: 'horizontal' | 'vertical',
  key: number,
  layoutKey: string
): React.ReactNode {
  const isHoriz = node.layout === 'horizontal';
  const expH = expandsHorizontally(node, parentLayout);
  const expV = expandsVertically(node, parentLayout);

  const alignItemsMap: Record<SimStackNode['alignContent'], React.CSSProperties['alignItems']> = {
    top: 'flex-start',
    center: 'center',
    bottom: 'flex-end',
  };

  const style: React.CSSProperties = {
    display: 'flex',
    flexDirection: isHoriz ? 'row' : 'column',
    alignItems: alignItemsMap[node.alignContent],
    gap: node.spacing || 0,
    paddingTop: node.padding[0],
    paddingLeft: node.padding[1],
    paddingBottom: node.padding[2],
    paddingRight: node.padding[3],
    backgroundColor: node.backgroundColor ? colorToCss(node.backgroundColor) : undefined,
    backgroundImage: node.backgroundImage?.dataUrl
      ? `url(${node.backgroundImage.dataUrl})`
      : gradientToCss(node.backgroundGradient),
    backgroundSize: node.backgroundImage?.dataUrl ? '100% 100%' : undefined,
    backgroundRepeat: node.backgroundImage?.dataUrl ? 'no-repeat' : undefined,
    border:
      node.borderWidth > 0 && node.borderColor
        ? `${node.borderWidth}px solid ${colorToCss(node.borderColor)}`
        : undefined,
    borderRadius: node.cornerRadius > 0 ? node.cornerRadius : undefined,
    boxSizing: 'border-box',
    overflow: node.cornerRadius > 0 ? 'hidden' : undefined,
    minWidth: 0,
    minHeight: 0,
  };

  // 显式尺寸（width/height > 0 固定，0 表示自适应/弹性）
  if (node.size && node.size.width > 0) {
    style.width = node.size.width;
    style.flexShrink = 0;
  } else if (expH) {
    if (parentLayout === 'horizontal') {
      // 同 SwiftUI HStack：多个均含弹性 Spacer 的子栈等分剩余宽度（50/50）
      style.flex = '1 1 0%';
    } else {
      style.alignSelf = 'stretch';
      style.width = '100%';
    }
  } else {
    // 仅含可缩放文本的内容块（如分类徽章/标签行）在溢出时收缩，纯图标/Emoji 包装栈保持自然宽度不被裁切
    style.flexShrink = parentLayout === 'horizontal' && containsShrinkableText(node) ? 1 : 0;
  }

  if (node.size && node.size.height > 0) {
    style.height = node.size.height;
    if (parentLayout === 'vertical') style.flexShrink = 0;
  } else if (expV) {
    if (parentLayout === 'vertical') {
      style.flex = '1 1 0%';
    } else {
      style.alignSelf = 'stretch';
    }
  }

  return (
    <div key={key} style={style}>
      {node.children.map((child, idx) => renderNode(child, node.layout, idx, layoutKey))}
    </div>
  );
}

function renderNode(
  node: SimWidgetNode,
  parentLayout: 'horizontal' | 'vertical',
  key: number,
  layoutKey: string
): React.ReactNode {
  switch (node.kind) {
    case 'spacer':
      return renderSpacer(node, parentLayout, key);
    case 'text':
      return <SimTextView key={key} node={node} parentLayout={parentLayout} layoutKey={layoutKey} />;
    case 'image':
      return renderImage(node, key);
    case 'stack':
      return renderStack(node, parentLayout, key, layoutKey);
  }
}

export interface ScriptableWidgetPreviewProps {
  widget: SimListWidget;
  width: number;
  height: number;
  outerRadius: number;
  className?: string;
}

export const ScriptableWidgetPreview: React.FC<ScriptableWidgetPreviewProps> = ({
  widget,
  width,
  height,
  outerRadius,
  className = '',
}) => {
  const style: React.CSSProperties = {
    width,
    height,
    borderRadius: outerRadius,
    paddingTop: widget.padding[0],
    paddingLeft: widget.padding[1],
    paddingBottom: widget.padding[2],
    paddingRight: widget.padding[3],
    backgroundColor: widget.backgroundColor ? colorToCss(widget.backgroundColor) : '#ffffff',
    backgroundImage: widget.backgroundImage?.dataUrl
      ? `url(${widget.backgroundImage.dataUrl})`
      : gradientToCss(widget.backgroundGradient),
    backgroundSize: widget.backgroundImage?.dataUrl ? '100% 100%' : undefined,
    backgroundRepeat: 'no-repeat',
    display: 'flex',
    flexDirection: 'column',
    // 严格复刻 iOS Scriptable ListWidget：水平左对齐 (.leading)、垂直居中
    alignItems: 'flex-start',
    justifyContent: 'center',
    boxSizing: 'border-box',
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
    userSelect: 'none',
    WebkitFontSmoothing: 'antialiased',
  };

  const layoutKey = `${width}x${height}`;

  return (
    <div className={`pt-ios-w ${className}`.trim()} style={style}>
      {widget.children.map((child, idx) => renderNode(child, 'vertical', idx, layoutKey))}
    </div>
  );
};
