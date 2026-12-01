import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { ReportPayload } from './report.service';

export interface PdfChartImage {
  title: string;
  subtitle?: string;
  imageDataUrl: string;
}

export interface PdfExportOptions {
  viewMode?: 'both' | 'charts' | 'table';
  chartImages?: PdfChartImage[];
}

export class ExportService {
  private static pdfSafeText(value: unknown): string {
    if (value === undefined || value === null) return '-';
    return String(value)
      .replace(/₵/g, 'GHS ')
      .replace(/₦/g, 'NGN ')
      .replace(/—/g, '-')
      .replace(/–/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Computes proportional PDF column widths based on header + data content
   * so narrow columns (codes, numbers, dates) stay compact while text-heavy
   * columns (company, officer, notes, details) get generous space.
   */
  private static computePdfColumnWidths(
    doc: PDFKit.PDFDocument,
    report: ReportPayload,
    usableWidth: number
  ): number[] {
    const colCount = Math.max(1, report.columns.length);
    const cellPadding = 10;
    const sampleRows = report.rows.slice(0, 60);

    const desiredWidths = report.columns.map((col) => {
      doc.font('Helvetica-Bold').fontSize(7.5);
      const headerWidth = doc.widthOfString(this.pdfSafeText(col.label)) + cellPadding;

      doc.font('Helvetica').fontSize(7.5);
      let maxDataWidth = 0;
      for (const row of sampleRows) {
        const text = this.pdfSafeText(row[col.key]);
        // Cap single-line measurement so one very long note doesn't starve every other column
        const measured = Math.min(doc.widthOfString(text) + cellPadding, 170);
        if (measured > maxDataWidth) maxDataWidth = measured;
      }

      const minWidth = col.align === 'right' || col.align === 'center' ? 42 : 48;
      return Math.max(minWidth, Math.min(Math.max(headerWidth, maxDataWidth), 180));
    });

    const totalDesired = desiredWidths.reduce((sum, w) => sum + w, 0);
    if (totalDesired <= 0) {
      return Array(colCount).fill(usableWidth / colCount);
    }

    // Scale smoothly to fill usableWidth cleanly with a guaranteed minimum column width
    const scale = usableWidth / totalDesired;
    const clamped = desiredWidths.map((w) => Math.max(36, w * scale));
    const clampedTotal = clamped.reduce((sum, w) => sum + w, 0);
    return clamped.map((w) => (w / clampedTotal) * usableWidth);
  }

  /**
   * Builds a concise visual summary bar-chart dataset for any of the 9 report types
   * so exported PDFs include an easy-to-scan graphical section above the data table.
   */
  private static extractPdfVisualChart(report: ReportPayload): {
    title: string;
    bars: Array<{ label: string; value: number; valueLabel: string; color: string }>;
  } | null {
    const palette = ['#FF7518', '#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ef4444'];
    const rows = report.rows || [];
    if (rows.length === 0) return null;

    const sym = this.pdfSafeText(report.currencySymbol || 'GHS');
    let title = 'Visual Summary';
    let bars: Array<{ label: string; value: number; valueLabel: string; color: string }> = [];

    if (report.reportType === 'summary') {
      title = 'Key Funnel Metrics (Current Period)';
      const picks = [
        { match: 'Total New Leads', label: 'New Leads', color: '#FF7518' },
        { match: 'Qualified Leads', label: 'Qualified', color: '#8b5cf6' },
        { match: 'Conversions (Won Deals)', label: 'Won Deals', color: '#10b981' },
        { match: 'Lost Leads', label: 'Lost Leads', color: '#ef4444' },
      ];
      bars = picks.map((p) => {
        const found = rows.find((r) => String(r.metric || '').startsWith(p.match));
        const val = Number(found?.currentValue || 0);
        return { label: p.label, value: val, valueLabel: String(val), color: p.color };
      });
    } else if (report.reportType === 'channel-performance') {
      title = 'Top Channels by Leads & Revenue';
      bars = rows
        .filter((r) => Number(r.leads || 0) > 0 || Number(r.revenue || 0) > 0)
        .slice(0, 6)
        .map((r, i) => ({
          label: this.pdfSafeText(r.name),
          value: Number(r.leads || 0),
          valueLabel: `${Number(r.leads || 0)} leads (${sym} ${Number(r.revenue || 0).toLocaleString()})`,
          color: palette[i % palette.length],
        }));
    } else if (report.reportType === 'campaign-performance') {
      title = 'Top Campaigns by Leads & Revenue';
      bars = rows.slice(0, 6).map((r, i) => ({
        label: this.pdfSafeText(r.name),
        value: Math.max(Number(r.revenue || 0), Number(r.spend || 0), Number(r.leads || 0)),
        valueLabel: `${Number(r.leads || 0)} leads | ${sym} ${Number(r.revenue || 0).toLocaleString()}`,
        color: palette[i % palette.length],
      }));
    } else if (report.reportType === 'pipeline-funnel') {
      title = 'Leads by Pipeline Stage';
      bars = rows.slice(0, 6).map((r, i) => ({
        label: this.pdfSafeText(r.stage),
        value: Number(r.leadsCount || 0),
        valueLabel: `${Number(r.leadsCount || 0)} (${Number(r.sharePct || 0)}%)`,
        color: palette[i % palette.length],
      }));
    } else if (report.reportType === 'officer-performance') {
      title = 'Team Performance (Leads Handled & Won)';
      bars = rows.slice(0, 6).map((r, i) => ({
        label: this.pdfSafeText(r.officerName),
        value: Number(r.leadsHandled || 0),
        valueLabel: `${Number(r.leadsHandled || 0)} handled | ${Number(r.wonLeads || 0)} won`,
        color: palette[i % palette.length],
      }));
    } else if (report.reportType === 'source-trends') {
      title = 'Monthly Enquiries Trend';
      const byMonth = new Map<string, { leads: number; won: number }>();
      for (const r of rows) {
        const m = String(r.month || '');
        const cur = byMonth.get(m) || { leads: 0, won: 0 };
        cur.leads += Number(r.leads || 0);
        cur.won += Number(r.won || 0);
        byMonth.set(m, cur);
      }
      bars = Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-6)
        .map(([month, d], i) => ({
          label: month,
          value: d.leads,
          valueLabel: `${d.leads} leads (${d.won} won)`,
          color: palette[i % palette.length],
        }));
    } else if (report.reportType === 'lost-leads') {
      title = 'Lost Deals by Reason';
      const byReason = new Map<string, { count: number; value: number }>();
      for (const r of rows) {
        const key = this.pdfSafeText(r.lossReason || 'Other');
        const cur = byReason.get(key) || { count: 0, value: 0 };
        cur.count += 1;
        cur.value += Number(r.estimatedValue || 0);
        byReason.set(key, cur);
      }
      bars = Array.from(byReason.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 6)
        .map(([reason, d], i) => ({
          label: reason,
          value: d.count,
          valueLabel: `${d.count} deals (${sym} ${d.value.toLocaleString()})`,
          color: palette[i % palette.length],
        }));
    } else if (report.reportType === 'activity-followup') {
      title = 'Sales Activities by Touchpoint Type';
      const byType = new Map<string, number>();
      for (const r of rows) {
        const key = this.pdfSafeText(String(r.type || 'OTHER').replace(/_/g, ' '));
        byType.set(key, (byType.get(key) || 0) + 1);
      }
      bars = Array.from(byType.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([type, count], i) => ({
          label: type,
          value: count,
          valueLabel: `${count} logged`,
          color: palette[i % palette.length],
        }));
    } else {
      title = 'Leads Breakdown by Stage';
      const byStage = new Map<string, number>();
      for (const r of rows) {
        const st = this.pdfSafeText(r.stage || 'Other');
        byStage.set(st, (byStage.get(st) || 0) + 1);
      }
      bars = Array.from(byStage.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([st, count], i) => ({
          label: st,
          value: count,
          valueLabel: `${count} leads`,
          color: palette[i % palette.length],
        }));
    }

    const maxVal = Math.max(0, ...bars.map((b) => b.value));
    if (bars.length === 0 || maxVal <= 0) return null;
    return { title, bars };
  }

  /**
   * Renders a compact, crisp 2-column vector horizontal bar chart inside the PDF.
   */
  private static drawPdfVisualSummary(
    doc: PDFKit.PDFDocument,
    report: ReportPayload,
    startY: number,
    usableWidth: number
  ): number {
    const chart = this.extractPdfVisualChart(report);
    if (!chart) return startY;

    const maxVal = Math.max(1, ...chart.bars.map((b) => b.value));
    const perCol = Math.ceil(chart.bars.length / 2);
    const rowStep = 22;
    const boxHeight = 26 + perCol * rowStep + 6;

    // Container card
    doc.rect(32, startY, usableWidth, boxHeight).fillAndStroke('#faf9f7', '#e5e2de');

    // Card header
    doc
      .fillColor('#3d3a39')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`VISUAL SUMMARY - ${chart.title.toUpperCase()}`, 42, startY + 8, {
        width: usableWidth - 20,
      });

    const colGap = 24;
    const colWidth = (usableWidth - 20 - colGap) / 2;

    chart.bars.forEach((bar, idx) => {
      const colIdx = idx < perCol ? 0 : 1;
      const rowIdx = idx < perCol ? idx : idx - perCol;
      const x = 42 + colIdx * (colWidth + colGap);
      const rowY = startY + 24 + rowIdx * rowStep;

      const labelText = bar.label.length > 26 ? `${bar.label.slice(0, 25)}...` : bar.label;
      doc
        .fillColor('#272524')
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(labelText, x, rowY, { width: colWidth * 0.58, lineBreak: false });

      doc
        .fillColor('#5a5552')
        .font('Helvetica')
        .fontSize(7)
        .text(bar.valueLabel, x + colWidth * 0.56, rowY, {
          width: colWidth * 0.44,
          align: 'right',
          lineBreak: false,
        });

      const trackY = rowY + 10;
      const trackH = 6;
      doc.rect(x, trackY, colWidth, trackH).fill('#ece9e5');

      const fillW = Math.max(bar.value > 0 ? 4 : 0, (bar.value / maxVal) * colWidth);
      if (fillW > 0) {
        doc.rect(x, trackY, fillW, trackH).fill(bar.color);
      }
    });

    return startY + boxHeight + 12;
  }

  /**
   * Renders captured high-DPI preview charts (matching the live Reports UI)
   * side-by-side inside crisp executive cards in the PDF.
   */
  private static drawPdfCapturedCharts(
    doc: PDFKit.PDFDocument,
    chartImages: PdfChartImage[],
    startY: number,
    usableWidth: number,
    isChartsOnly: boolean
  ): number {
    const validCharts = chartImages.slice(0, 2);
    if (validCharts.length === 0) return startY;

    const gap = 14;
    const count = validCharts.length;
    const cardW = count === 1 ? usableWidth : (usableWidth - gap) / 2;
    const maxCardH = isChartsOnly
      ? Math.max(240, doc.page.height - startY - 40)
      : 225;

    const headerPad = 36;
    const innerPad = 10;
    const imgBoxW = cardW - innerPad * 2;
    const imgBoxH = Math.max(120, maxCardH - headerPad - innerPad);

    validCharts.forEach((chart, idx) => {
      const x = 32 + idx * (cardW + gap);
      doc.rect(x, startY, cardW, maxCardH).fillAndStroke('#ffffff', '#e5e2de');

      doc
        .fillColor('#272524')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(this.pdfSafeText(chart.title), x + innerPad, startY + 10, {
          width: imgBoxW,
          lineBreak: false,
        });

      if (chart.subtitle) {
        doc
          .fillColor('#6f6965')
          .font('Helvetica')
          .fontSize(7.2)
          .text(this.pdfSafeText(chart.subtitle), x + innerPad, startY + 22, {
            width: imgBoxW,
            lineBreak: false,
          });
      }

      try {
        const base64 = chart.imageDataUrl.replace(/^data:image\/png;base64,/, '');
        const imgBuffer = Buffer.from(base64, 'base64');
        doc.image(imgBuffer, x + innerPad, startY + headerPad, {
          fit: [imgBoxW, imgBoxH],
          align: 'center',
          valign: 'center',
        });
      } catch {
        doc
          .fillColor('#94a3b8')
          .font('Helvetica')
          .fontSize(8)
          .text('Chart image unavailable', x + innerPad, startY + headerPad + 40, {
            width: imgBoxW,
            align: 'center',
          });
      }
    });

    return startY + maxCardH + 14;
  }

  /**
   * Streams a corporate-styled PDF document using PDFKit
   */
  static async streamPdf(
    report: ReportPayload,
    res: Response,
    options: PdfExportOptions = {}
  ): Promise<void> {
    const viewMode = options.viewMode || 'both';
    const includeCharts = viewMode !== 'table';
    const includeTable = viewMode !== 'charts';
    const suffix = viewMode === 'both' ? '' : `-${viewMode}`;
    const filename = `odg-${report.reportType}${suffix}-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 32,
      bufferPages: true,
    });

    await new Promise<void>((resolve, reject) => {
      doc.on('error', reject);
      res.on('error', reject);
      res.on('finish', resolve);

      doc.pipe(res);

      // Corporate Header Banner (ODG Charcoal #3d3a39 + ODG Orange #FF7518)
      doc.rect(32, 28, doc.page.width - 64, 52).fill('#3d3a39');
      doc.rect(32, 77, doc.page.width - 64, 3).fill('#FF7518');

      const logoPath = path.resolve(__dirname, '../../../client/public/odg-logo.png');
      let titleLeft = 46;
      if (fs.existsSync(logoPath)) {
        doc.circle(58, 54, 18).fill('#ffffff');
        doc.image(logoPath, 43, 39, { width: 30, height: 30 });
        titleLeft = 86;
      }

      doc
        .fillColor('#FF7518')
        .fontSize(10)
        .font('Helvetica-Bold')
        .text('ODG SOLUTIONS - MARKETING KPI & LEAD PIPELINE HUB', titleLeft, 38);
      doc
        .fillColor('#ffffff')
        .fontSize(15)
        .font('Helvetica-Bold')
        .text(this.pdfSafeText(report.title), titleLeft, 52);
      doc
        .fillColor('#cbc6c2')
        .fontSize(8)
        .font('Helvetica')
        .text(
          `Generated: ${new Date(report.generatedAt).toLocaleString()} | Period: ${new Date(
            report.dateRange.startDate
          ).toLocaleDateString()} to ${new Date(report.dateRange.endDate).toLocaleDateString()}`,
          doc.page.width - 320,
          42,
          { width: 270, align: 'right' }
        );

      let y = 92;

      // Subtitle
      doc
        .fillColor('#5a5552')
        .fontSize(9)
        .font('Helvetica')
        .text(this.pdfSafeText(report.subtitle), 32, y);
      y += 18;

      // KPI Highlights Strip
      if (report.highlights && report.highlights.length > 0) {
        const boxWidth = (doc.page.width - 64) / report.highlights.length;
        report.highlights.forEach((h, i) => {
          const x = 32 + i * boxWidth;
          doc.rect(x, y, boxWidth - 6, 34).fillAndStroke('#fff7ed', '#fed7aa');
          doc
            .fillColor('#D95800')
            .fontSize(7)
            .font('Helvetica-Bold')
            .text(this.pdfSafeText(h.label).toUpperCase(), x + 8, y + 6, {
              width: boxWidth - 16,
            });
          doc
            .fillColor('#272524')
            .fontSize(11)
            .font('Helvetica-Bold')
            .text(this.pdfSafeText(h.value), x + 8, y + 17, { width: boxWidth - 16 });
        });
        y += 46;
      }

      // Compute proportional column widths & X offsets
      const usableWidth = doc.page.width - 64;
      const bottomLimit = doc.page.height - 36;

      // Render Charts section when viewMode is 'charts' or 'both'
      if (includeCharts) {
        if (options.chartImages && options.chartImages.length > 0) {
          y = this.drawPdfCapturedCharts(
            doc,
            options.chartImages,
            y,
            usableWidth,
            !includeTable
          );
        } else {
          const prevY = y;
          y = this.drawPdfVisualSummary(doc, report, y, usableWidth);
          if (!includeTable && y === prevY) {
            // Empty charts-only state
            doc.rect(32, y, usableWidth, 70).fillAndStroke('#faf9f7', '#e5e2de');
            doc
              .fillColor('#6f6965')
              .font('Helvetica')
              .fontSize(9)
              .text(
                'No chart data available for the selected report filters.',
                42,
                y + 28,
                { width: usableWidth - 20, align: 'center' }
              );
          }
        }
      }

      // Render Table section when viewMode is 'table' or 'both'
      if (includeTable) {
        if (y + 70 > bottomLimit) {
          doc.addPage({ size: 'A4', layout: 'landscape', margin: 32 });
          y = 32;
        }

        const colWidths = this.computePdfColumnWidths(doc, report, usableWidth);
        const colOffsets: number[] = [];
        let cursorX = 32;
        for (const w of colWidths) {
          colOffsets.push(cursorX);
          cursorX += w;
        }

        const cellPadX = 4;
        const cellPadY = 5;
        const lineGap = 1.5;

        const drawTableHeader = (topY: number): number => {
          doc.font('Helvetica-Bold').fontSize(7.5);
          let maxHeaderH = 10;
          report.columns.forEach((col, idx) => {
            const h = doc.heightOfString(this.pdfSafeText(col.label), {
              width: Math.max(12, colWidths[idx] - cellPadX * 2),
              align: col.align || 'left',
              lineGap,
            });
            if (h > maxHeaderH) maxHeaderH = h;
          });

          const headerHeight = Math.max(22, Math.ceil(maxHeaderH) + cellPadY * 2);
          doc.rect(32, topY, usableWidth, headerHeight).fill('#D95800');

          report.columns.forEach((col, idx) => {
            doc
              .fillColor('#ffffff')
              .fontSize(7.5)
              .font('Helvetica-Bold')
              .text(this.pdfSafeText(col.label), colOffsets[idx] + cellPadX, topY + cellPadY, {
                width: Math.max(12, colWidths[idx] - cellPadX * 2),
                align: col.align || 'left',
                lineGap,
              });
          });

          return topY + headerHeight;
        };

        y = drawTableHeader(y);

        // Table Rows with dynamic height calculation (prevents multi-line overlap)
        report.rows.forEach((row, rowIndex) => {
          doc.font('Helvetica').fontSize(7.5);

          const cellTexts = report.columns.map((col) => this.pdfSafeText(row[col.key]));
          let maxCellHeight = 10;

          report.columns.forEach((col, idx) => {
            const textH = doc.heightOfString(cellTexts[idx], {
              width: Math.max(12, colWidths[idx] - cellPadX * 2),
              align: col.align || 'left',
              lineGap,
            });
            if (textH > maxCellHeight) maxCellHeight = textH;
          });

          const rowHeight = Math.max(20, Math.ceil(maxCellHeight) + cellPadY * 2);

          if (y + rowHeight > bottomLimit) {
            doc.addPage({ size: 'A4', layout: 'landscape', margin: 32 });
            y = drawTableHeader(32);
          }

          const rowBg = rowIndex % 2 === 0 ? '#ffffff' : '#f8f7f6';
          doc.rect(32, y, usableWidth, rowHeight).fill(rowBg);

          // Subtle hairline bottom border between rows for crisp scanning
          doc
            .moveTo(32, y + rowHeight)
            .lineTo(32 + usableWidth, y + rowHeight)
            .lineWidth(0.4)
            .strokeColor('#e5e2de')
            .stroke();

          report.columns.forEach((col, idx) => {
            doc
              .fillColor('#272524')
              .fontSize(7.5)
              .font('Helvetica')
              .text(cellTexts[idx], colOffsets[idx] + cellPadX, y + cellPadY, {
                width: Math.max(12, colWidths[idx] - cellPadX * 2),
                align: col.align || 'left',
                lineGap,
              });
          });

          y += rowHeight;
        });
      }

      doc.end();
    });
  }

  /**
   * Streams an Excel (.xlsx) workbook using ExcelJS
   */
  static async streamExcel(report: ReportPayload, res: Response): Promise<void> {
    const filename = `odg-${report.reportType}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ODG Marketing Hub';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(report.reportType.slice(0, 30));

    // Title Banner (ODG Charcoal #3d3a39)
    const titleRow = sheet.addRow([report.title]);
    titleRow.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    titleRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF3D3A39' },
    };

    const subRow = sheet.addRow([
      `${report.subtitle} | Period: ${new Date(
        report.dateRange.startDate
      ).toLocaleDateString()} - ${new Date(report.dateRange.endDate).toLocaleDateString()}`,
    ]);
    subRow.font = { italic: true, size: 10, color: { argb: 'FF5A5552' } };

    sheet.addRow([]);

    // Highlights
    if (report.highlights && report.highlights.length > 0) {
      const hLabels = sheet.addRow(report.highlights.map((h) => h.label));
      hLabels.font = { bold: true, size: 9, color: { argb: 'FFD95800' } };
      const hValues = sheet.addRow(report.highlights.map((h) => h.value));
      hValues.font = { bold: true, size: 11 };
      sheet.addRow([]);
    }

    // Table Header Row (ODG Orange #D95800)
    const headerRow = sheet.addRow(report.columns.map((c) => c.label));
    headerRow.height = 22;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD95800' },
      };
    });

    // Data Rows with wrapText enabled so long values never clip or spill
    report.rows.forEach((row) => {
      const added = sheet.addRow(report.columns.map((c) => row[c.key] ?? ''));
      added.eachCell((cell, colNum) => {
        const colDef = report.columns[colNum - 1];
        cell.alignment = {
          vertical: 'top',
          horizontal: colDef?.align || 'left',
          wrapText: true,
        };
      });
    });

    // Content-aware column widths (clamped between 14 and 42 characters)
    report.columns.forEach((col, idx) => {
      const excelCol = sheet.getColumn(idx + 1);
      let maxLen = col.label.length + 3;
      for (const row of report.rows.slice(0, 100)) {
        const val = row[col.key];
        const len = val !== null && val !== undefined ? String(val).length + 2 : 0;
        if (len > maxLen) maxLen = len;
      }
      excelCol.width = Math.max(14, Math.min(42, maxLen));
    });

    await workbook.xlsx.write(res);
    res.end();
  }

  /**
   * Streams a RFC-4180 UTF-8 CSV file
   */
  static async streamCsv(report: ReportPayload, res: Response): Promise<void> {
    const filename = `odg-${report.reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const escapeCsv = (val: unknown): string => {
      if (val === null || val === undefined) return '';
      let str = String(val);
      // Neutralize spreadsheet formula triggers (=, @, leading tab/CR)
      if (/^[=@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines: string[] = [];
    lines.push(report.columns.map((c) => escapeCsv(c.label)).join(','));

    for (const row of report.rows) {
      lines.push(report.columns.map((c) => escapeCsv(row[c.key])).join(','));
    }

    // Include UTF-8 BOM so Excel opens symbols cleanly
    res.send('\uFEFF' + lines.join('\r\n'));
  }
}
