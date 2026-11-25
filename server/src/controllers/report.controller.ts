import { Request, Response, NextFunction } from 'express';
import { ReportService, ReportType } from '../services/report.service';
import { ExportService } from '../services/export.service';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';

export class ReportController {
  static async getReport(req: Request, res: Response, next: NextFunction) {
    try {
      const reportType = req.params.reportType as ReportType;
      const payload = await ReportService.generateReport(reportType, req.query as any);
      return sendSuccess(res, payload, 'Report generated');
    } catch (err) {
      next(err);
    }
  }

  static async exportReport(req: Request, res: Response, next: NextFunction) {
    try {
      const reportType = req.params.reportType as ReportType;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mergedParams = { ...req.query, ...body };
      const format = String(mergedParams.format || 'pdf').toLowerCase();

      const rawViewMode = String(mergedParams.viewMode || 'both').toLowerCase();
      const viewMode: 'both' | 'charts' | 'table' =
        rawViewMode === 'charts' || rawViewMode === 'table' ? rawViewMode : 'both';

      const chartImages = Array.isArray(body.chartImages)
        ? body.chartImages
            .slice(0, 4)
            .filter(
              (c: any) =>
                c &&
                typeof c.imageDataUrl === 'string' &&
                c.imageDataUrl.startsWith('data:image/png;base64,')
            )
            .map((c: any) => ({
              title: typeof c.title === 'string' ? c.title.slice(0, 120) : 'Chart',
              subtitle: typeof c.subtitle === 'string' ? c.subtitle.slice(0, 180) : undefined,
              imageDataUrl: c.imageDataUrl as string,
            }))
        : undefined;

      const payload = await ReportService.generateReport(reportType, mergedParams as any);

      if (format === 'pdf') {
        await ExportService.streamPdf(payload, res, { viewMode, chartImages });
        return;
      }
      if (format === 'xlsx' || format === 'excel') {
        await ExportService.streamExcel(payload, res);
        return;
      }
      if (format === 'csv') {
        await ExportService.streamCsv(payload, res);
        return;
      }

      throw new AppError(`Unsupported export format '${format}'. Use pdf, xlsx, or csv.`, 400);
    } catch (err) {
      next(err);
    }
  }

  static async listPresets(_req: Request, res: Response, next: NextFunction) {
    try {
      const presets = await ReportService.listPresets();
      return sendSuccess(res, presets, 'Report presets retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async savePreset(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, reportType, filters } = req.body;
      if (!name || !reportType) {
        throw new AppError('Preset name and reportType are required.', 400);
      }
      const presets = await ReportService.savePreset(
        { name, reportType, filters },
        req.user!.name
      );
      return sendSuccess(res, presets, 'Report preset saved', 201);
    } catch (err) {
      next(err);
    }
  }

  static async deletePreset(req: Request, res: Response, next: NextFunction) {
    try {
      const presets = await ReportService.deletePreset(req.params.presetId as string);
      return sendSuccess(res, presets, 'Report preset deleted');
    } catch (err) {
      next(err);
    }
  }
}
