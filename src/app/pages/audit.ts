import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { JsonPipe } from '@angular/common';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

@Component({
  imports: [RouterLink, JsonPipe, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Audit</h1><p>Every change, who made it, and the record before and after. Entries are added and never edited.</p></div></header>
      @if (store.role() !== 'SUPERVISOR') {
        <p class="note wait">Only a supervisor can see the audit trail. Change the role under your name to look at it.</p>
      } @else {
        <div class="chips">@for (k of kinds; track k[0]) { <button type="button" class="chip" [class.on]="kind() === k[0]" (click)="kind.set(k[0]); shown.set(40)">{{ k[1] }}</button> }</div>
        <section class="panel">
          <ul class="log wide">
            @for (e of events().slice(0, shown()); track e.id) {
              <li><span class="when">{{ e.at | ukDate }}<br />{{ e.at | ukTime }}</span>
                <div><p class="row" style="gap: 8px"><span class="badge">{{ label(e.action) }}</span>{{ e.summary }}</p><p class="muted small">{{ e.actor }}, {{ e.role.toLowerCase() }}@if (e.visitId) { <span>, <a [routerLink]="['/visit', e.visitId]">open visit</a></span> }</p>
                  <details><summary class="small">Record before and after</summary><pre>{{ { before: e.before, after: e.after } | json }}</pre></details></div></li>
            } @empty { <li>Nothing recorded yet.</li> }
          </ul>
          @if (events().length > shown()) { <button type="button" class="btn" (click)="shown.set(shown() + 40)">Show more</button> }
        </section>
      }
    </div>
  `,
  styles: `.wide li { grid-template-columns: 96px 1fr; } details summary { min-height: 32px; color: var(--muted); } details summary::after { margin-left: 4px; } pre { font-size: 13px; overflow: auto; max-height: 320px; background: var(--sunken); padding: 12px; border-radius: 6px; margin: 0; } div { min-width: 0; }`,
})
export class Audit {
  protected readonly store = inject(Store);
  protected readonly shown = signal(40);
  protected readonly kind = signal('');
  protected readonly kinds = [['', 'Everything'], ['ARRIVAL', 'Arrivals'], ['ENTRY', 'Entries'], ['DEPARTURE', 'Departures'], ['CALL', 'Radio calls'], ['DECISION', 'Decisions'], ['CORRECTION', 'Corrections'], ['EMERGENCY', 'Emergencies'], ['EXPORT', 'Exports']];
  protected readonly events = computed(() => (this.store.role() === 'SUPERVISOR' ? this.store.records().audit().filter((e) => !this.kind() || e.action.startsWith(this.kind())) : []));
  protected label = (action: string) => action.charAt(0) + action.slice(1).toLowerCase().replace('_', ' ');
}
