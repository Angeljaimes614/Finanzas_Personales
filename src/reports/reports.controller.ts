import { BadRequestException, Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ReportsService } from './reports.service';
import { renderPdf } from './renderers/pdf.renderer';
import { renderXlsx } from './renderers/xlsx.renderer';
import { renderCsv } from './renderers/csv.renderer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ReportData } from './reports.types';

type Format = 'pdf' | 'xlsx' | 'csv';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('monthly')
  @ApiOperation({ summary: 'Reporte mensual en PDF/XLSX/CSV' })
  @ApiQuery({ name: 'year', required: true })
  @ApiQuery({ name: 'month', required: true })
  @ApiQuery({ name: 'format', required: false, enum: ['pdf', 'xlsx', 'csv'] })
  async monthly(
    @CurrentUser('id') userId: string,
    @Query('year') year: string,
    @Query('month') month: string,
    @Query('format') format: Format = 'pdf',
    @Res() res: Response,
  ) {
    const y = parseInt(year, 10);
    const m = parseInt(month, 10);
    if (!y || !m || m < 1 || m > 12) throw new BadRequestException('year/month inválidos');
    const data = await this.reports.buildMonthly(userId, y, m);
    return this.respond(res, data, `mensual-${y}-${String(m).padStart(2, '0')}`, format);
  }

  @Get('yearly')
  async yearly(
    @CurrentUser('id') userId: string,
    @Query('year') year: string,
    @Query('format') format: Format = 'pdf',
    @Res() res: Response,
  ) {
    const y = parseInt(year, 10);
    if (!y) throw new BadRequestException('year inválido');
    const data = await this.reports.buildYearly(userId, y);
    return this.respond(res, data, `anual-${y}`, format);
  }

  @Get('comparison')
  async comparison(
    @CurrentUser('id') userId: string,
    @Query('fromYear') fromYear: string,
    @Query('fromMonth') fromMonth: string,
    @Query('toYear') toYear: string,
    @Query('toMonth') toMonth: string,
    @Query('format') format: Format = 'pdf',
    @Res() res: Response,
  ) {
    const fy = parseInt(fromYear, 10), fm = parseInt(fromMonth, 10);
    const ty = parseInt(toYear, 10), tm = parseInt(toMonth, 10);
    if (!fy || !fm || !ty || !tm) throw new BadRequestException('fechas inválidas');
    const data = await this.reports.buildComparison(userId, fy, fm, ty, tm);
    return this.respond(res, data, `comparativa-${fy}${fm}-vs-${ty}${tm}`, format);
  }

  @Get('transactions')
  async transactions(
    @CurrentUser('id') userId: string,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('format') format: Format = 'csv',
    @Res() res: Response,
  ) {
    if (format === 'pdf') throw new BadRequestException('Exportación cruda solo en csv o xlsx');
    const data = await this.reports.buildTransactionsExport(userId, from, to);
    return this.respond(res, data, `transacciones-${data.period.from.slice(0, 10)}-${data.period.to.slice(0, 10)}`, format);
  }

  // ---------- helper ----------

  private async respond(res: Response, data: ReportData, baseName: string, format: Format) {
    if (format === 'pdf') {
      const buf = await renderPdf(data);
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${baseName}.pdf"`,
      });
      return res.send(buf);
    }
    if (format === 'xlsx') {
      const buf = await renderXlsx(data);
      res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
      });
      return res.send(buf);
    }
    if (format === 'csv') {
      const csv = renderCsv(data);
      res.set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${baseName}.csv"`,
      });
      return res.send('﻿' + csv); // BOM para Excel abrir UTF-8
    }
    throw new BadRequestException(`Formato no soportado: ${format}`);
  }
}
