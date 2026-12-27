import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { JsonPipe } from '@angular/common';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

@Component({
  imports: [RouterLink, JsonPipe, FORMAT],
  template: `
    <div class="stack">
      <h1>Audit</h1>
      @if (store.role() !== 'SUPERVISOR') {
        <p class="note wait">Only a supervisor can see the audit trail. Change "View as" at the top to look at it.</p>
      } @else {
        <p class="lead">Every change, who made it and what the record looked like before and after. Entries are added and never edited.</p>
        <section class="panel">
          <ul class="log">
            @for (e of events().slice(0, shown()); track e.id) {
              <li><span class="muted num">{{ e.at | ukDate }}<br />{{ e.at | ukTime }}</span>
                <div><p>{{ e.summary }}</p><p class="muted small">{{ e.actor }}, {{ e.role.toLowerCase() }}@if (e.visitId) { <span>, <a [routerLink]="['/visit', e.visitId]">open visit</a></span> }</p>
                  <details><summary class="small">Record before and after</summary><pre>{{ { before: e.before, after: e.after } | json }}</pre></details></div></li>
            } @empty { <li>Nothing recorded yet.</li> }
          </ul>
          @if (events().length > shown()) { <button type="button" class="btn" (click)="shown.set(shown() + 40)">Show more</button> }
        </section>
      }
    </div>
  `,
  styles: `pre { font-size: 13px; overflow: auto; max-height: 320px; background: var(--sunken); padding: 12px; border-radius: 6px; margin: 0; } div { min-width: 0; }`,
})
export class Audit {
  protected readonly store = inject(Store);
  protected readonly shown = signal(40);
  protected readonly events = computed(() => (this.store.role() === 'SUPERVISOR' ? this.store.records().audit() : []));
}
