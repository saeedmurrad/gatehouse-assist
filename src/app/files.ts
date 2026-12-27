import { Table } from '../core/register';

const NOTE = 'Demo records. No data in this file is real.';

/** Makes an Excel workbook. Every value is written as text, a number or a date, never as a formula. */
export async function toExcel(tables: Table[]): Promise<Blob> {
  const { default: write } = await import('write-excel-file/browser');
  const head = { fontWeight: 'bold', textColor: '#ffffff', backgroundColor: '#17683f', alignVertical: 'center', height: 22 } as const;
  const sheets = tables.map((t) => ({
    sheet: t.name,
    stickyRowsCount: 1,
    orientation: 'landscape' as const,
    columns: t.columns.map((c) => ({ width: c.width })),
    data: [
      t.columns.map((c) => ({ value: c.head, ...head })),
      ...t.rows.map((r) => r.map((value, i) => {
        if (value === '') return null;
        if (typeof value === 'number') return { value, type: Number };
        if (t.columns[i].id === 'date') return { value: new Date(`${value.split('/').reverse().join('-')}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' };
        return { value, type: String };
      })),
    ],
  }));
  return write([...sheets, { sheet: 'About', columns: [{ width: 60 }], data: [[{ value: NOTE, type: String }]] }] as Parameters<typeof write>[0]).toBlob();
}

/** Makes a PDF with one table for each sheet, on A4 landscape pages. */
export async function toPdf(tables: Table[], site: string, made: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  tables.forEach((t, i) => {
    if (i) pdf.addPage();
    pdf.setFont('helvetica', 'bold').setFontSize(16).setTextColor('#1b2a22').text(t.title, 12, 16);
    pdf.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor('#56655b').text(`${site}. ${t.rows.length} ${t.rows.length === 1 ? 'entry' : 'entries'}. Made ${made}.`, 12, 22);
    autoTable(pdf, {
      startY: 27, margin: { left: 12, right: 12, bottom: 14 }, head: [t.columns.map((c) => c.head)], body: t.rows.map((r) => r.map(String)),
      styles: { fontSize: t.columns.length > 10 ? 7 : 8.5, cellPadding: 1.8, lineColor: '#e2e6da', lineWidth: 0.1, textColor: '#1b2a22' },
      headStyles: { fillColor: '#17683f', textColor: '#ffffff' }, alternateRowStyles: { fillColor: '#f3f5ec' },
    });
    if (!t.rows.length) pdf.setFontSize(10).text('No entries.', 12, 46);
  });
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) pdf.setPage(p).setFontSize(8).setTextColor('#56655b').text(`${NOTE} Page ${p} of ${pages}`, 12, 203);
  return pdf.output('blob');
}

export function download(file: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
