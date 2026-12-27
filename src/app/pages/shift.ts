import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';

@Component({
  imports: [FormsModule, RouterLink, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Shift handover</h1><p>What the next officer needs to know, in one place.</p></div></header>
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      <div class="split">
        <div class="stack">
          <section class="panel stack">
            <h2>Carried over</h2>
            <div class="carry">
              <div><b>{{ open().length }}</b><span>vehicles still here</span></div>
              <div [class.hot]="stuck().length > 0"><b>{{ stuck().length }}</b><span>awaiting direction</span></div>
              <div><b>{{ summary().longStays }}</b><span>here over {{ store.site.longStayMinutes }} min</span></div>
            </div>
            @for (v of stuck(); track v.id) {
              <a class="item" [routerLink]="['/visit', v.id]"><span class="plate">{{ v.registration }}</span><span class="grow">{{ v.company }}<br /><span class="muted small">{{ missing(v) }}</span></span><app-icon name="chevron-right" [size]="16" /></a>
            }
          </section>
          <section class="panel stack">
            <h2>Before you go</h2>
            <div>@for (c of store.site.handoverChecks; track c) {
              <label class="check"><input type="checkbox" [ngModel]="done().includes(c)" (ngModelChange)="tick(c, $event)" /><span>{{ c }}</span></label>
            }</div>
            <label class="field"><span>Notes for the next officer</span><textarea [ngModel]="notes()" (ngModelChange)="notes.set($event)"></textarea><small>Keep to general notes. Leave out real names and vehicles in this demo.</small></label>
            <label class="field" style="max-width: 320px"><span>Who is taking over</span><input [ngModel]="to()" (ngModelChange)="to.set($event)" autocomplete="off" /></label>
            <div><button type="button" class="btn primary lg" (click)="handOver()"><app-icon name="clipboard-check" />Hand over</button></div>
          </section>
        </div>
        <section class="panel"><div class="phead"><h2>Earlier handovers</h2></div>
          @for (h of past(); track h.id) {
            <div class="past stack tight">
              <p class="strong">{{ h.at | ukDate }}, {{ h.at | ukTime }}. {{ h.from }} to {{ h.to }}</p>
              <p class="muted">{{ h.openVisits.length }} vehicles open{{ h.openVisits.length ? ': ' + h.openVisits.join(', ') : '' }}</p>
              @if (h.notDone.length) { <p class="note wait">Not done: {{ h.notDone.join(', ') }}</p> }
              @if (h.notes) { <p>{{ h.notes }}</p> }
            </div>
          } @empty { <p class="muted">No handover has been recorded yet. The first one you make appears here.</p> }
        </section>
      </div>
    </div>
  `,
  styles: `
    .carry { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .carry div { background: var(--sunken); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; display: grid; }
    .carry b { font-size: 30px; line-height: 1.1; letter-spacing: -0.02em; } .carry span { color: var(--muted); font-size: 13px; }
    .carry .hot { background: var(--amber-soft); border-color: var(--amber-line); color: var(--amber); } .carry .hot span { color: inherit; }
    .item { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; border-top: 1px solid var(--line); padding-top: 12px; }
    .grow { flex: 1; }
    .past + .past { border-top: 1px solid var(--line); margin-top: 16px; padding-top: 16px; }
  `,
})
export class Shift {
  protected readonly store = inject(Store);
  protected readonly done = signal<string[]>([]);
  protected readonly notes = signal('');
  protected readonly to = signal('');
  protected readonly error = signal('');
  protected readonly open = computed(() => this.store.records().openVisits());
  protected readonly summary = computed(() => this.store.records().summary());
  protected readonly stuck = computed(() => this.open().filter((v) => v.activities.some((a) => a.status === 'AWAITING')));
  protected readonly past = computed(() => this.store.records().handovers());
  protected missing = (v: { activities: { status: string; missing: string[] }[] }) => v.activities.find((a) => a.status === 'AWAITING')?.missing[0] ?? '';

  protected tick(check: string, on: boolean) {
    this.done.update((d) => (on ? [...d, check] : d.filter((c) => c !== check)));
  }
  protected handOver() {
    const r = this.store.run((c) => c.handOver(this.to(), this.notes(), this.done()));
    this.error.set(r.ok ? '' : r.error);
    if (!r.ok) return;
    this.done.set([]);
    this.notes.set('');
    this.to.set('');
    this.store.say('Handover recorded');
  }
}
