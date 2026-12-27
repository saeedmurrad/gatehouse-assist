import { inject, Injectable } from '@angular/core';
import { Table } from '../core/register';
import { ukDate, ukTime } from '../core/text';
import { download, toExcel, toPdf } from './files';
import { Store } from './store';

type Kind = 'xlsx' | 'pdf';
const TYPE: Record<Kind, string> = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' };

/** Makes an Excel or PDF file of the records, notes it in the audit, and saves or shares it. */
@Injectable({ providedIn: 'root' })
export class Exporter {
  private readonly store = inject(Store);
  /** True where the device has its own share sheet for files: most phones, and some computers. */
  readonly canShare = (() => {
    try {
      return navigator.canShare?.({ files: [new File(['x'], 'x.xlsx', { type: TYPE.xlsx })] }) ?? false;
    } catch {
      return false;
    }
  })();

  async make(kind: Kind, tables: Table[], name: string, summary: string, share = false) {
    const r = this.store.run((c) => c.recordExport(`${summary} to ${kind === 'xlsx' ? 'Excel' : 'PDF'}`));
    if (!r.ok) return this.store.say(r.error);
    const now = new Date().toISOString();
    try {
      const file = new File([kind === 'xlsx' ? await toExcel(tables) : await toPdf(tables, this.store.site.siteName, `${ukDate(now)} ${ukTime(now)}`)], `${name}.${kind}`, { type: TYPE[kind] });
      if (share) return await navigator.share({ files: [file], title: file.name });
      download(file, file.name);
      this.store.say(`${kind === 'xlsx' ? 'Excel file' : 'PDF'} downloaded`);
    } catch (e) {
      // Closing the share sheet is a choice, not a fault.
      if ((e as Error).name !== 'AbortError') this.store.say('The file could not be made. Check the connection and try again.');
    }
  }
}
