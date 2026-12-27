import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { SaveAs, USUAL, workbook } from '../core/register';
import { toExcel } from './files';
import { Store } from './store';

type Handle = FileSystemFileHandle & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
};
type Picker = (o: object) => Promise<Handle>;
const SETTINGS = 'gatehouse-assist-save-as';

/** One shelf in the browser's database, which can remember a file the person chose. */
function shelf<T>(work: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('gatehouse-assist', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = work(open.result.transaction('files', 'readwrite').objectStore('files'));
      request.onsuccess = () => (resolve(request.result), open.result.close());
      request.onerror = () => (reject(request.error), open.result.close());
    };
  });
}

/**
 * Keeps an Excel file on this computer in step with the records. The file is a copy that is written again after each
 * change. Records are never read back from it, so an edit made in Excel is replaced at the next save.
 */
@Injectable({ providedIn: 'root' })
export class Workbook {
  private readonly store = inject(Store);
  /** Only some browsers let a page save into a file, and only on a computer. */
  readonly possible = 'showSaveFilePicker' in window;
  private readonly handle = signal<Handle | undefined>(undefined);
  readonly linked = computed(() => !!this.handle());
  readonly name = computed(() => this.handle()?.name ?? '');
  readonly savedAt = signal<string | null>(null);
  readonly problem = signal('');
  readonly saveAs = signal<SaveAs>(this.settings());
  private readonly rows = computed(() => this.store.records().traffic({}));
  /** Changes when a record or the layout does, and not when the clock ticks. */
  private readonly print = computed(() => JSON.stringify([this.saveAs(), this.rows().map((r) => [r.activity, r.visit.rowVersion, r.visit.status, r.visit.departedAt])]));
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    if (this.possible) this.recall();
    effect(() => {
      this.print();
      if (!this.handle()) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => untracked(() => this.save()), 600);
    });
  }
  tables() {
    return workbook(this.store.site, this.rows(), this.saveAs());
  }
  set(change: Partial<SaveAs>) {
    this.saveAs.update((s) => ({ ...s, ...change }));
    try {
      localStorage.setItem(SETTINGS, JSON.stringify(this.saveAs()));
    } catch {}
  }
  /** Asks where the file should go. It must follow a press of a button. */
  async link() {
    try {
      const pick = (window as unknown as { showSaveFilePicker: Picker }).showSaveFilePicker;
      const handle = await pick({ suggestedName: 'gatehouse-register.xlsx', types: [{ description: 'Excel workbook', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }] });
      this.handle.set(handle);
      await shelf((s) => s.put(handle, 'register')).catch(() => {});
      this.store.run((c) => c.recordExport(`Linked the Excel file ${handle.name}`));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.problem.set('That file could not be linked. Try a different folder.');
    }
  }
  async unlink() {
    this.handle.set(undefined);
    this.problem.set('');
    this.savedAt.set(null);
    await shelf((s) => s.delete('register')).catch(() => {});
  }
  /** After the page is reopened the browser asks again before it lets the page save. */
  async reconnect() {
    const h = this.handle();
    if (h && (await h.requestPermission({ mode: 'readwrite' })) === 'granted') await this.save();
  }
  async save() {
    const h = this.handle();
    if (!h) return;
    try {
      if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') return this.problem.set('The browser needs your permission again. Press Reconnect.');
      // Two windows take turns, so they never write the file at the same time.
      await navigator.locks.request('gatehouse-workbook', async () => {
        const file = await toExcel(this.tables());
        const out = await h.createWritable();
        await out.write(file);
        await out.close();
      });
      this.problem.set('');
      this.savedAt.set(new Date().toISOString());
    } catch {
      this.problem.set('The file could not be saved. If it is open in Excel, close it there and press Save now. Your records are safe in the app.');
    }
  }
  private async recall() {
    const handle = await shelf<Handle | undefined>((s) => s.get('register')).catch(() => undefined);
    if (handle) this.handle.set(handle);
  }
  private settings(): SaveAs {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS) ?? 'null') as SaveAs | null;
      if (saved?.columns?.length) return saved;
    } catch {}
    return { columns: USUAL, sheets: 'ONE' };
  }
}
