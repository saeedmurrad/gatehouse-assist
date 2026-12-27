import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

@Component({
  imports: [RouterLink, FORMAT],
  template: `
    <div class="stack">
      <h1>Gatehouse</h1>
      <div class="big-actions">
        <a class="big" routerLink="/book-in"><b>Book in</b>A vehicle has arrived</a>
        <a class="big alt" routerLink="/book-out"><b>Book out</b>A vehicle is leaving</a>
      </div>
      <div class="stats panel">
        <div><b>{{ summary().onSite }}</b>on site</div>
        <div><b>{{ summary().atGate }}</b>at the gate</div>
        <div><b>{{ summary().awaiting }}</b>awaiting confirmation</div>
        <div><b>{{ summary().arrivalsToday }}</b>arrivals today</div>
      </div>
      <section class="panel">
        <h2>Vehicles here now</h2>
        @if (open().length) {
          <table class="cards">
            <thead><tr><th>Registration</th><th>Company</th><th>Doing</th><th>Send to</th><th>In</th><th>Time here</th><th>Status</th></tr></thead>
            <tbody>
              @for (v of open(); track v.id) {
                <tr>
                  <td data-label="Registration"><a class="plate" [routerLink]="['/visit', v.id]">{{ v.registration }}</a></td>
                  <td data-label="Company">{{ v.company }}</td>
                  <td data-label="Doing"><div>@for (a of v.activities; track a.id) { <div>{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</div> }</div></td>
                  <td data-label="Send to"><div>@for (a of v.activities; track a.id) { <div>{{ a.reportingPoint || 'Not confirmed' }}</div> }</div></td>
                  <td data-label="In" class="num">{{ v.arrivedAt | ukTime }}</td>
                  <td data-label="Time here" class="num">{{ store.records().elapsed(v) }}</td>
                  <td data-label="Status"><span class="row" style="gap: 6px"><span [class]="v.status | tone">{{ v.status | words }}</span>
                    @if (waiting(v)) { <span class="badge wait">Needs an answer</span> }</span></td>
                </tr>
              }
            </tbody>
          </table>
        } @else { <p class="empty">No vehicles are booked in. New arrivals appear here.</p> }
      </section>
      <p class="muted small">Emergencies are not monitored by this demo. Follow your official site procedure.</p>
    </div>
  `,
})
export class Dashboard {
  protected readonly store = inject(Store);
  protected readonly open = computed(() => this.store.records().openVisits());
  protected readonly summary = computed(() => this.store.records().summary());
  protected waiting = (v: { activities: { status: string }[] }) => v.activities.some((a) => a.status === 'AWAITING');
}
