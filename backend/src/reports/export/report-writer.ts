/**
 * Product of the Factory Method: builds one file. Writers accumulate the
 * output, so every export needs a new instance.
 */
export interface ReportWriter {
  begin(title: string, columns: string[]): void;
  row(cells: string[]): void;
  /** Completes the file and returns its content. */
  end(): string;
}

/** RFC 4180 CSV with a UTF-8 BOM, which Excel needs to read Turkish letters. */
export class CsvReportWriter implements ReportWriter {
  private readonly lines: string[] = [];

  begin(_title: string, columns: string[]): void {
    this.row(columns);
  }

  row(cells: string[]): void {
    this.lines.push(cells.map((cell) => CsvReportWriter.escape(cell)).join(','));
  }

  end(): string {
    return `\uFEFF${this.lines.join('\r\n')}\r\n`;
  }

  private static escape(cell: string): string {
    // Names are user input: a leading = + - @ would run as a formula in a spreadsheet.
    const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  }
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Standalone page meant for printing or saving as PDF from the browser. */
export class HtmlReportWriter implements ReportWriter {
  private readonly parts: string[] = [];

  begin(title: string, columns: string[]): void {
    const name = HtmlReportWriter.escape(title);
    this.parts.push(
      '<!DOCTYPE html>',
      `<html lang="en"><head><meta charset="utf-8"><title>${name}</title>`,
      '<style>body{font-family:sans-serif}table{border-collapse:collapse}' +
        'th,td{border:1px solid #999;padding:4px 8px;text-align:left}</style></head>',
      `<body><h1>${name}</h1><table>`,
      `<thead><tr>${HtmlReportWriter.cells('th', columns)}</tr></thead><tbody>`,
    );
  }

  row(cells: string[]): void {
    this.parts.push(`<tr>${HtmlReportWriter.cells('td', cells)}</tr>`);
  }

  end(): string {
    return [...this.parts, '</tbody></table></body></html>', ''].join('\n');
  }

  private static cells(tag: 'th' | 'td', values: string[]): string {
    return values.map((v) => `<${tag}>${HtmlReportWriter.escape(v)}</${tag}>`).join('');
  }

  private static escape(value: string): string {
    return value.replace(/[&<>"']/g, (c) => HTML_ENTITIES[c]);
  }
}
