import { ReportTable } from './report-table';
import { CsvReportWriter, HtmlReportWriter, ReportWriter } from './report-writer';

export enum ExportFormat {
  CSV = 'csv',
  HTML = 'html',
}

export interface ExportedReport {
  fileName: string;
  contentType: string;
  content: string;
}

/**
 * GoF Factory Method. export() is the same for every format and works only with
 * the ReportWriter interface; subclasses decide which writer is created by
 * overriding createWriter(). A new format is a new writer and a new exporter,
 * registered in REPORT_EXPORTERS.
 */
export abstract class ReportExporter {
  protected abstract readonly extension: string;
  protected abstract readonly contentType: string;

  /** The factory method. */
  protected abstract createWriter(): ReportWriter;

  export(table: ReportTable): ExportedReport {
    const writer = this.createWriter();
    writer.begin(table.title, table.columns);
    for (const row of table.rows) writer.row(row);
    return {
      fileName: `${table.fileName}.${this.extension}`,
      contentType: this.contentType,
      content: writer.end(),
    };
  }
}

export class CsvReportExporter extends ReportExporter {
  protected readonly extension = 'csv';
  protected readonly contentType = 'text/csv; charset=utf-8';

  protected createWriter(): ReportWriter {
    return new CsvReportWriter();
  }
}

export class HtmlReportExporter extends ReportExporter {
  protected readonly extension = 'html';
  protected readonly contentType = 'text/html; charset=utf-8';

  protected createWriter(): ReportWriter {
    return new HtmlReportWriter();
  }
}

/** Typed by ExportFormat, so a format without an exporter does not compile. */
export const REPORT_EXPORTERS: Readonly<Record<ExportFormat, ReportExporter>> = {
  [ExportFormat.CSV]: new CsvReportExporter(),
  [ExportFormat.HTML]: new HtmlReportExporter(),
};
