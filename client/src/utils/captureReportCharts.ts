export interface CapturedChartImage {
  title: string;
  subtitle?: string;
  imageDataUrl: string;
}

const DARK_TEXT_FILLS = new Set([
  '#b5afaa',
  '#faf9f7',
  '#e2e8f0',
  '#cbd5e1',
  '#94a3b8',
  '#ffffff',
  'rgb(181, 175, 170)',
  'rgb(250, 249, 247)',
]);

function normalizeColorForLightPrint(raw: string | null): string | null {
  if (!raw) return null;
  const lowered = raw.trim().toLowerCase();
  if (DARK_TEXT_FILLS.has(lowered)) {
    return '#3d3a39';
  }
  return raw;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

/**
 * Captures every rendered Recharts card inside `container` into crisp 2.5x PNG
 * images (always light-themed for clean PDF printing, including legends).
 */
export async function captureReportCharts(
  container: HTMLElement | null
): Promise<CapturedChartImage[]> {
  if (!container) return [];

  const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-report-chart-card]'));
  const results: CapturedChartImage[] = [];

  for (const card of cards) {
    const title = card.dataset.chartTitle || 'Chart';
    const subtitle = card.dataset.chartSubtitle || undefined;

    // Pick the largest Recharts <svg> (not the small 14px legend icon SVGs)
    const svgs = Array.from(card.querySelectorAll<SVGSVGElement>('svg.recharts-surface'));
    const mainSvg = svgs
      .map((el) => ({ el, rect: el.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width >= 100 && rect.height >= 80)
      .sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height)[0];

    if (!mainSvg) continue;

    const width = Math.round(mainSvg.rect.width);
    const height = Math.round(mainSvg.rect.height);

    // Extract HTML legend items rendered by Recharts outside the main SVG
    const legendItems = Array.from(card.querySelectorAll<HTMLElement>('.recharts-legend-item'))
      .map((item) => {
        const textEl = item.querySelector<HTMLElement>('.recharts-legend-item-text');
        const svgPath = item.querySelector<SVGElement>('path, rect, circle');
        const label = (textEl?.textContent || item.textContent || '').trim();
        const color =
          svgPath?.getAttribute('fill') ||
          svgPath?.getAttribute('stroke') ||
          item.style.color ||
          '#FF7518';
        return { label, color };
      })
      .filter((item) => item.label.length > 0);

    // Clone and prepare SVG for crisp print rendering
    const cloned = mainSvg.el.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('width', String(width));
    cloned.setAttribute('height', String(height));
    if (!cloned.getAttribute('viewBox')) {
      cloned.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }

    // Recolor light dark-mode text elements to print charcoal
    cloned.querySelectorAll<SVGElement>('text, tspan').forEach((node) => {
      node.style.fontFamily = 'Helvetica, Arial, sans-serif';
      const fillAttr = node.getAttribute('fill');
      const normalized = normalizeColorForLightPrint(fillAttr);
      if (normalized && normalized !== fillAttr) {
        node.setAttribute('fill', normalized);
      }
      if (!fillAttr && !node.style.fill) {
        node.setAttribute('fill', '#3d3a39');
      }
    });

    const svgXml = new XMLSerializer().serializeToString(cloned);
    const svgBlob = new Blob([svgXml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = await loadImage(url);
      const scale = 2.5;
      const legendHeight = legendItems.length > 0 ? 30 : 0;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round((height + legendHeight) * scale);

      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height + legendHeight);
      ctx.drawImage(img, 0, 0, width, height);

      // Draw crisp centered legend bar if present
      if (legendItems.length > 0) {
        ctx.font = '500 11px Helvetica, Arial, sans-serif';
        const swatchSize = 9;
        const swatchGap = 5;
        const itemGap = 14;

        const measured = legendItems.map((it) => ({
          ...it,
          itemW: swatchSize + swatchGap + ctx.measureText(it.label).width,
        }));
        const totalW =
          measured.reduce((s, m) => s + m.itemW, 0) +
          Math.max(0, measured.length - 1) * itemGap;

        let cursorX = Math.max(8, (width - totalW) / 2);
        const baselineY = height + 18;

        for (const item of measured) {
          if (cursorX + item.itemW > width - 6) break;
          ctx.fillStyle = item.color === 'none' ? '#FF7518' : item.color;
          ctx.fillRect(cursorX, baselineY - 8, swatchSize, swatchSize);
          ctx.fillStyle = '#3d3a39';
          ctx.fillText(item.label, cursorX + swatchSize + swatchGap, baselineY);
          cursorX += item.itemW + itemGap;
        }
      }

      results.push({
        title,
        subtitle,
        imageDataUrl: canvas.toDataURL('image/png'),
      });
    } catch {
      // Skip any chart that fails to rasterize
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return results;
}
