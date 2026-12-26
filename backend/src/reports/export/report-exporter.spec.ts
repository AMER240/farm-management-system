import {
  CsvReportExporter,
  ExportFormat,
  HtmlReportExporter,
  REPORT_EXPORTERS,
  ReportExporter,
} from './report-exporter';
import { ReportTable, toEmployeeTaskTable, toProductionTable } from './report-table';
import { ReportWriter } from './report-writer';

const table = (rows: string[][]): ReportTable => ({
  title: 'Milk & eggs',
  fileName: 'report',
  columns: ['Name', 'Quantity'],
  rows,
});

describe('report exporters (Factory Method)', () => {
  it('has one exporter for every format', () => {
    for (const format of Object.values(ExportFormat)) {
      expect(REPORT_EXPORTERS[format].export(table([])).fileName).toBe(`report.${format}`);
    }
  });

  it('lets a subclass choose the writer without changing export()', () => {
    class ListWriter implements ReportWriter {
      private text = '';
      begin(title: string): void {
        this.text = title;
      }
      row(cells: string[]): void {
        this.text += `|${cells.join(':')}`;
      }
      end(): string {
        return this.text;
      }
    }
    class ListExporter extends ReportExporter {
      protected readonly extension = 'txt';
      protected readonly contentType = 'text/plain';
      protected createWriter(): ReportWriter {
        return new ListWriter();
      }
    }
    expect(new ListExporter().export(table([['Süt', '1.5']]))).toEqual({
      fileName: 'report.txt',
      contentType: 'text/plain',
      content: 'Milk & eggs|Süt:1.5',
    });
  });

  it('creates a new writer per export, so files do not leak into each other', () => {
    const exporter = new CsvReportExporter();
    const first = exporter.export(table([['a', '1']])).content;
    expect(exporter.export(table([['a', '1']])).content).toBe(first);
  });

  it('writes CSV with quoting and without executable formulas', () => {
    const { content } = new CsvReportExporter().export(
      table([
        ['Yılmaz, "Ali"', '1.5'],
        ['=HYPERLINK("x")', '2'],
      ]),
    );
    expect(content).toBe(
      '\uFEFFName,Quantity\r\n"Yılmaz, ""Ali""",1.5\r\n"\'=HYPERLINK(""x"")",2\r\n',
    );
  });

  it('escapes HTML', () => {
    const { content } = new HtmlReportExporter().export(table([['<script>', "'1'"]]));
    expect(content).toContain('<h1>Milk &amp; eggs</h1>');
    expect(content).toContain('<tr><td>&lt;script&gt;</td><td>&#39;1&#39;</td></tr>');
    expect(content).not.toContain('<script>');
  });
});

describe('report tables', () => {
  it('keeps product and unit on every production row', () => {
    const result = toProductionTable({
      range: { from: '2026-12-01', to: '2026-12-01', days: 1 },
      series: [
        {
          product: 'EGGS',
          unit: 'PIECE',
          total: '3',
          points: [{ date: '2026-12-01', quantity: '3' }],
        },
        {
          product: 'MILK',
          unit: 'LITER',
          total: '1.5',
          points: [{ date: '2026-12-01', quantity: '1.5' }],
        },
      ],
    });
    expect(result.fileName).toBe('production_2026-12-01_2026-12-01');
    expect(result.rows).toEqual([
      ['2026-12-01', 'EGGS', 'PIECE', '3'],
      ['2026-12-01', 'MILK', 'LITER', '1.5'],
    ]);
  });

  it('writes one employee per row in column order', () => {
    const result = toEmployeeTaskTable({
      asOf: '2026-12-14',
      employees: [
        {
          id: 'u1',
          name: 'Ali',
          email: 'ali@farm.local',
          role: 'WORKER',
          active: false,
          totalAssigned: 6,
          completed: 4,
          open: 2,
          overdue: 1,
        },
      ],
      totals: { totalAssigned: 6, completed: 4, open: 2, overdue: 1 },
    });
    expect(result.rows).toEqual([['Ali', 'ali@farm.local', 'WORKER', 'no', '6', '4', '2', '1']]);
    expect(result.columns).toHaveLength(8);
  });
});
