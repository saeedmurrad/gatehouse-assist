import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ColumnId, COLUMNS, table } from '../../core/register';
import { ukDate, ukDay, ukTime, ukWeekday } from '../../core/text';
import { download, toExcel, toPdf } from '../files';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Workbook } from '../workbook';

@Component({
  imports: [FormsModule, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Excel and PDF</h1><p>Keep the register in an Excel file, and take a report for any day.</p></div></header>
      @if (store.role() !== 'SUPERVISOR') { <p class="note">Linking and exporting are for supervisors.{{ book.linked() ? ' The linked file still saves while you work.' : '' }}</p> }
      <div class="split">
        <div class="stack">
          <section class="panel stack linkbox" [class.on]="book.linked()" aria-labelledby="linked">
            <div class="top"><span class="xl"><app-icon name="file-spreadsheet" [size]="26" /></span>
              <div><h2 id="linked">{{ book.linked() ? book.name() : 'Link an Excel file' }}</h2>
                <p class="muted">@if (book.linked()) { {{ book.savedAt() ? 'Last saved ' + (book.savedAt() | ukTime) + '. It saves again after every change.' : 'Waiting for the first save.' }} } @else { Every sign in, sign out and bay change is then saved into it for you. }</p></div>
              @if (book.linked() && !book.problem()) { <span class="badge ok">Linked</span> }
            </div>
            @if (book.problem()) { <p class="note wait" role="alert">{{ book.problem() }}</p> }
            @if (!book.possible) { <p class="note wait"><b>This browser cannot save into an Excel file by itself.</b> Use Chrome or Edge on a computer for that. The Excel and PDF downloads work here.</p> }
            @else if (store.role() === 'SUPERVISOR') {
              <div class="row">
                @if (!book.linked()) { <button type="button" class="btn primary lg" (click)="book.link()"><app-icon name="file-spreadsheet" />Choose where to save it</button> }
                @else {
                  @if (book.problem()) { <button type="button" class="btn primary" (click)="book.reconnect()">Reconnect</button> }
                  <button type="button" class="btn" (click)="book.save()">Save now</button><button type="button" class="btn danger" (click)="book.unlink()">Stop saving to it</button>
                }
              </div>
              <p class="muted small">Give it a new file name. The whole file is written again at each save, so anything typed into it in Excel is replaced. Keep it closed in Excel while you work, or the save may fail and the app will tell you.</p>
            }
          </section>

          <section class="panel stack" aria-labelledby="report">
            <div><h2 id="report">Daily report</h2><p class="muted">Every vehicle that arrived on one day.</p></div>
            <div class="row daypick"><label class="field"><span>Day</span><input type="date" [max]="today()" [ngModel]="day()" (ngModelChange)="day.set($event)" /></label>
              <button type="button" class="btn" [disabled]="!can()" (click)="save('xlsx')"><app-icon name="file-spreadsheet" [size]="17" />Excel</button>
              <button type="button" class="btn" [disabled]="!can()" (click)="save('pdf')"><app-icon name="download" [size]="17" />PDF</button></div>
            <p class="strong">{{ preview().rows.length }} {{ preview().rows.length === 1 ? 'entry' : 'entries' }} on {{ weekday() }}</p>
            <div class="tablewrap sheet"><table><thead><tr>@for (c of preview().columns; track c.id) { <th>{{ c.head }}</th> }</tr></thead>
              <tbody>@for (r of preview().rows.slice(0, 6); track $index) { <tr>@for (c of r; track $index) { <td class="num">{{ c }}</td> }</tr> } @empty { <tr><td class="empty" [attr.colspan]="preview().columns.length">No vehicles arrived on this day.</td></tr> }</tbody></table></div>
            @if (preview().rows.length > 6) { <p class="muted small">And {{ preview().rows.length - 6 }} more in the file.</p> }
          </section>
          <section class="panel row between"><div><h2>Everything</h2><p class="muted">The whole register, {{ all().length }} entries.</p></div>
            <div class="row"><button type="button" class="btn" [disabled]="!can()" (click)="everything('xlsx')"><app-icon name="file-spreadsheet" [size]="17" />Excel, all records</button><button type="button" class="btn" [disabled]="!can()" (click)="everything('pdf')"><app-icon name="download" [size]="17" />PDF, all records</button></div></section>
        </div>

        <aside class="panel stack" aria-labelledby="layout">
          <div><h2 id="layout">How it is saved</h2><p class="muted">Used by the linked file and by both exports.</p></div>
          <fieldset><legend>Sheets in the linked file</legend><div class="choices">
            <label><input type="radio" name="sheets" value="ONE" [ngModel]="book.saveAs().sheets" (ngModelChange)="book.set({ sheets: $event })" />One running list</label>
            <label><input type="radio" name="sheets" value="DAILY" [ngModel]="book.saveAs().sheets" (ngModelChange)="book.set({ sheets: $event })" />A sheet for each day</label></div></fieldset>
          <fieldset><legend>Columns</legend>
            @for (c of columns; track c.id) { <label class="check col"><input type="checkbox" [ngModel]="book.saveAs().columns.includes(c.id)" (ngModelChange)="column(c.id, $event)" /><span>{{ c.head }}</span></label> }
          </fieldset>
          <p class="note">This is a starting layout. Tell us the sheets, columns and order you use now, and the live system can be set to match.</p>
        </aside>
      </div>
    </div>
  `,
  styles: `
    .top { display: flex; gap: 14px; align-items: center; } .top > div { flex: 1; }
    .xl { width: 54px; height: 54px; flex: none; border-radius: 13px; display: grid; place-items: center; background: #1a7f4b; color: #fff; }
    .linkbox.on { border-color: var(--ok-line); }
    .daypick { align-items: flex-end; } .daypick .field { flex: 0 1 190px; }
    .sheet { border: 1px solid var(--line); border-radius: 9px; } .sheet th, .sheet td { padding: 7px 11px; font-size: 13px; white-space: nowrap; border-right: 1px solid var(--line); }
    .col { padding: 5px 0; min-height: 32px; }
  `,
})
export class Records {
  protected readonly store = inject(Store);
  protected readonly book = inject(Workbook);
  protected readonly columns = COLUMNS;
  protected readonly today = computed(() => ukDay(this.store.clock()));
  protected readonly day = signal(ukDay(this.store.clock()));
  protected readonly weekday = computed(() => (this.day() ? ukWeekday(`${this.day()}T12:00:00Z`) : 'no day chosen'));
  protected readonly all = computed(() => this.store.records().traffic({}));
  protected readonly can = computed(() => this.store.role() === 'SUPERVISOR' && !!this.day());
  protected readonly preview = computed(() => {
    const day = this.day();
    return table(this.store.site, day ? this.store.records().traffic({ from: day, to: day }) : [], this.book.saveAs().columns, 'Daily report', `Gatehouse register, ${this.weekday()}`);
  });
  protected column(id: ColumnId, on: boolean) {
    const now = this.book.saveAs().columns;
    const next = COLUMNS.map((c) => c.id).filter((c) => (c === id ? on : now.includes(c)));
    if (next.length) this.book.set({ columns: next });
    else this.store.say('Keep at least one column');
  }
  protected save(kind: 'xlsx' | 'pdf') {
    return this.make(kind, [this.preview()], `gatehouse-${this.day()}`, `Exported ${this.preview().rows.length} entries for ${this.weekday()}`);
  }
  protected everything(kind: 'xlsx' | 'pdf') {
    const t = kind === 'xlsx' ? this.book.tables() : [table(this.store.site, this.all(), this.book.saveAs().columns, 'Register', 'Gatehouse register')];
    return this.make(kind, t, `gatehouse-register-${this.today()}`, `Exported all ${this.all().length} entries`);
  }
  private async make(kind: 'xlsx' | 'pdf', tables: ReturnType<typeof table>[], name: string, summary: string) {
    const r = this.store.run((c) => c.recordExport(`${summary} to ${kind === 'xlsx' ? 'Excel' : 'PDF'}`));
    if (!r.ok) return this.store.say(r.error);
    const now = new Date().toISOString();
    try {
      download(kind === 'xlsx' ? await toExcel(tables) : await toPdf(tables, this.store.site.siteName, `${ukDate(now)} ${ukTime(now)}`), `${name}.${kind}`);
      this.store.say(`${kind === 'xlsx' ? 'Excel file' : 'PDF'} downloaded`);
    } catch {
      this.store.say('The file could not be made. Check the connection and try again.');
    }
  }
}
