import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { listed, ukDay, ukTime, ukWeekday } from '../../core/text';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Instructions } from '../ui/instructions';
import { NoticeList } from '../ui/notices';
import { YardMap } from '../ui/yard-map';

@Component({
  imports: [FormsModule, RouterLink, Icon, Instructions, NoticeList, YardMap, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead">
        <div><h1>{{ greeting() }}, {{ store.name }}</h1><p>{{ today() }}, {{ store.clock() | ukTime }}. {{ store.site.siteName }}.</p></div>
      </header>

      <div class="gate">
        <form class="act-in" (ngSubmit)="signIn()">
          <span class="bigicon"><app-icon name="log-in" [size]="26" /></span>
          <div><h2>Sign in</h2><p>A vehicle is arriving</p></div>
          <div class="go"><input class="reg" name="in" aria-label="Registration arriving" placeholder="AB12 CDE" autocomplete="off" [ngModel]="arriving()" (ngModelChange)="arriving.set($event)" /><button class="btn lg">Sign in<app-icon name="arrow-right" /></button></div>
          <p class="hint">Or start without the plate. You check it at the vehicle.</p>
        </form>
        <form class="act-out" (ngSubmit)="signOut()">
          <span class="bigicon"><app-icon name="log-out" [size]="26" /></span>
          <div><h2>Sign out</h2><p>A vehicle is leaving</p></div>
          <div class="go"><input class="reg" name="out" aria-label="Registration leaving" placeholder="Plate" autocomplete="off" [ngModel]="departing()" (ngModelChange)="departing.set($event)" /><button class="btn lg">Sign out<app-icon name="arrow-right" /></button></div>
          <div class="hint quickplates">@for (v of onSite(); track v.id) { <a class="plate" routerLink="/book-out" [queryParams]="{ visit: v.id }">{{ v.registration }}</a> } @empty { <span>{{ departing().trim() ? 'No vehicle on site matches' : 'No vehicles are on site' }}</span> }</div>
        </form>
      </div>
      @if (instructions().length) {
        <section class="panel" aria-labelledby="left-for-you"><div class="phead"><h2 id="left-for-you">Left for you by the last shift</h2><a class="act" routerLink="/shift">Handover<app-icon name="chevron-right" [size]="16" /></a></div><app-instructions [items]="instructions()" /></section>
      }

      <div class="kpis">
        <div class="kpi"><span>On site now</span><b>{{ summary().onSite }}</b>
          <svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path [attr.d]="chart().line" /></svg></div>
        <div class="kpi"><span>At the gate</span><b>{{ summary().atGate }}</b><small>{{ longestWait() }}</small></div>
        <div class="kpi" [class.hot]="summary().awaiting > 0"><span>Awaiting direction</span><b>{{ summary().awaiting }}</b><small>{{ summary().awaiting ? 'Route or codes not confirmed' : 'Nothing waiting' }}</small></div>
        <div class="kpi"><span>Today</span><b>{{ summary().arrivalsToday }}<i> in</i> {{ summary().departuresToday }}<i> out</i></b><small>{{ summary().longStays }} on site over {{ store.site.longStayMinutes }} min</small></div>
      </div>

      <div class="main">
        <div class="stack">
        <section class="panel flush">
          <div class="phead"><h2>Yard now</h2>
            <a class="act" routerLink="/yard">Allocate and move bays<app-icon name="chevron-right" [size]="16" /></a></div>
          <div class="mapwrap flat"><app-yard-map [visits]="open()" (pick)="go($event)" /></div>
          <p class="caption"><span class="swipe">Swipe sideways to see the whole yard. </span>Green bays are free. An amber cab is awaiting direction. Vehicles are drawn where they were sent, not tracked.</p>
        </section>


          <div class="cols">
            <section class="panel">
              <div class="phead"><h2>On site, last 12 hours</h2><span class="muted small">Peak {{ chart().peak }}</span></div>
              <div class="chart" (pointermove)="point($event)" (pointerleave)="at.set(-1)">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" [attr.d]="chart().area" /><path class="line" [attr.d]="chart().line100" /></svg>
                @for (g of chart().grid; track g.value) { <span class="gl" [style.bottom.%]="g.y">{{ g.value }}</span> }
                @if (at() >= 0) {
                  <span class="cross" [style.left.%]="chart().points[at()].x"></span>
                  <span class="tipc" [style.left.%]="chart().points[at()].x" [class.flip]="chart().points[at()].x > 55">{{ chart().points[at()].count }} on site at {{ chart().points[at()].at | ukTime }}</span>
                }
              </div>
              <div class="xaxis">@for (t of chart().ticks; track t) { <span>{{ t | ukTime }}</span> }</div>
            </section>
            <section class="panel">
              <div class="phead"><h2>Average minutes on site</h2><span class="muted small">By load, 4 days</span></div>
              <div class="bars">
                @for (t of turnaround(); track t.goods) {
                  <div class="bar" [title]="t.visits + ' visits'"><span class="load"><app-icon [name]="store.goodsIcon(t.goods)" [size]="16" />{{ store.goods(t.goods) }}</span>
                    <span class="track"><i [style.width.%]="(t.minutes / turnaround()[0].minutes) * 100"></i></span><b class="num">{{ t.minutes }}</b></div>
                }
              </div>
            </section>
          </div>
          @if (notices().length) {
            <section class="panel board" aria-labelledby="duty-notices">
              <div class="phead"><h2 id="duty-notices">Notices for whoever is on duty</h2><a class="act" routerLink="/notices">All notices<app-icon name="chevron-right" [size]="16" /></a></div>
              <app-notice-list [notices]="notices()" [columns]="true" />
            </section>
          }
        </div>
        <div class="stack">
          <section class="panel">
            <div class="phead"><h2>Needs attention</h2><span class="muted small">{{ attention().length }}</span></div>
            @for (a of attention(); track a.id) {
              <a class="todo" [routerLink]="a.bay ? '/yard' : ['/visit', a.id]" [queryParams]="a.bay ? { visit: a.id } : null">
                <span class="dot" [class]="a.tone"><app-icon [name]="a.icon" [size]="16" /></span>
                <span class="grow"><span class="row between" style="gap: 8px"><span class="plate">{{ a.registration }}</span><span class="act">{{ a.action }}<app-icon name="chevron-right" [size]="16" /></span></span>
                  <span class="strong">{{ a.company }}</span><br /><span class="muted">{{ a.text }}</span></span>
              </a>
            } @empty { <p class="muted">Nothing needs you right now.</p> }
          </section>
          @if (plan().loads) {
            <section class="panel stack tight">
              <div class="phead" style="margin: 0"><h2>Today's plan</h2><a class="act" routerLink="/plan">Open plan<app-icon name="chevron-right" [size]="16" /></a></div>
              <div class="meter" role="img" [attr.aria-label]="plan().collected + ' of ' + plan().loads + ' collections done'">
                <i class="done" [style.flex-grow]="plan().collected"></i><i class="here" [style.flex-grow]="plan().here"></i><i [style.flex-grow]="plan().due"></i></div>
              <p><b>{{ plan().collected }} of {{ plan().loads }}</b> collected, {{ plan().here }} here now, {{ plan().due }} to come.</p>
              @if (plan().next; as n) { <p class="muted">Next: <b>{{ n.reference }}</b>, {{ n.haulier }}, {{ n.collect }}.</p> }
              @if (plan().overdue.length) { <p class="note wait">Not arrived: {{ overdue() }}.</p> }
            </section>
          }
          <section class="panel">
            <div class="phead"><h2>Latest</h2></div>
            <ul class="log">@for (e of feed(); track e.id) { <li><span class="when">{{ e.at | ukTime }}</span><span>{{ e.summary }}</span></li> }</ul>
          </section>
        </div>
      </div>

      <section class="panel flush">
        <div class="phead" style="padding-bottom: 14px"><h2>Vehicles here now</h2><a class="btn sm" routerLink="/traffic">All traffic</a></div>
        <div class="tablewrap"><table class="cards">
          <thead><tr><th>Vehicle</th><th>Doing</th><th>Sent to</th><th>Time in</th><th>Time here</th><th>Status</th></tr></thead>
          <tbody>
            @for (v of open(); track v.id) {
              <tr>
                <td data-label="Vehicle"><div><a class="plate" [routerLink]="['/visit', v.id]">{{ v.registration }}</a><span class="sub">{{ v.company }}</span></div></td>
                <td data-label="Doing"><div>@for (a of v.activities; track a.id) { <div class="load"><app-icon [name]="store.goodsIcon(a.goods)" [size]="16" />{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</div> }</div></td>
                <td data-label="Sent to"><div>@for (a of v.activities; track a.id) { <div [class.muted]="!a.reportingPoint">{{ a.reportingPoint || 'Not confirmed' }}</div> }</div></td>
                <td data-label="Time in" class="num">{{ v.arrivedAt | ukTime }}</td>
                <td data-label="Time here" class="num nowrap">{{ store.records().elapsed(v) }}</td>
                <td data-label="Status"><span class="row" style="gap: 6px"><span [class]="v.status | tone">{{ v.status | words }}</span>
                  @if (waiting(v)) { <span class="badge wait">Awaiting direction</span> }</span></td>
              </tr>
            } @empty { <tr><td colspan="6" class="empty">No vehicles are here. New arrivals appear here.</td></tr> }
          </tbody>
        </table></div>
      </section>
    </div>
  `,
  styles: `
    .gate { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .gate form { display: grid; grid-template-columns: auto 1fr; gap: 14px 16px; align-items: center; border-radius: 16px; padding: 22px 24px; color: #fff; }
    .act-in { background: linear-gradient(135deg, #2b58f5, #1736b0); box-shadow: 0 10px 30px -12px #1f49e0; } .act-out { background: linear-gradient(135deg, #262d37, #101418); box-shadow: 0 10px 30px -14px #101418, inset 0 0 0 1px #ffffff14; }
    .gate h2 { color: #fff; font-size: 26px; letter-spacing: -0.025em; } .gate p { opacity: 0.85; }
    .bigicon { width: 52px; height: 52px; border-radius: 14px; display: grid; place-items: center; background: #ffffff24; }
    .go { grid-column: 1 / -1; display: flex; gap: 10px; } .go .reg { flex: 1 1 0; max-width: none; min-height: 58px; font-size: 27px; } .go .btn { min-height: 58px; background: #fff; border-color: #fff; color: #101418; font-size: 17px; white-space: nowrap; } .go .btn:hover { background: #e9eeff; }
    .hint { grid-column: 1 / -1; min-height: 26px; font-size: 14px; } .quickplates { display: flex; flex-wrap: wrap; gap: 8px; } .quickplates a { text-decoration: none; }
    @media (max-width: 860px) { .gate { grid-template-columns: 1fr; } } @media (max-width: 460px) { .gate form { padding: 18px 16px; } .go .btn { padding-inline: 14px; } .go .reg { font-size: 23px; } }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    .kpi { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; display: grid; gap: 2px; position: relative; overflow: hidden; box-shadow: var(--shadow); }
    .kpi span { color: var(--muted); font-weight: 600; font-size: 13.5px; }
    .kpi b { font-size: 40px; line-height: 1.1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
    .kpi b i { font-style: normal; font-size: 15px; font-weight: 600; color: var(--muted); letter-spacing: 0; margin-right: 8px; }
    .kpi small { color: var(--muted); font-size: 13px; }
    .kpi.hot { background: var(--amber-soft); border-color: var(--amber-line); }
    .kpi.hot span, .kpi.hot small, .kpi.hot b { color: var(--amber); }
    .spark { position: absolute; right: 16px; bottom: 16px; width: 46%; height: 34px; }
    .spark path { fill: none; stroke: var(--primary); stroke-width: 2; vector-effect: non-scaling-stroke; }
    .main { display: grid; grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); gap: 20px; align-items: start; }
    .flat { border-radius: 0; margin-top: 14px; }
    .caption { padding: 10px 20px 12px; color: var(--muted); font-size: 13px; }
    .todo { display: flex; gap: 12px; align-items: flex-start; padding: 11px 0; border-top: 1px solid var(--line); text-decoration: none; color: inherit; }
    .todo:first-of-type { border-top: 0; padding-top: 0; }
    .todo:hover .act { text-decoration: underline; }
    .grow { flex: 1; line-height: 1.45; } .grow .row { margin-bottom: 4px; }
    .dot { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--sunken); color: var(--muted); }
    .dot.wait { background: var(--amber-soft); color: var(--amber); }
    .dot.go { background: var(--ok-soft); color: var(--ok); }
    .act { display: inline-flex; align-items: center; color: var(--primary); font-weight: 600; white-space: nowrap; }
    a.act { text-decoration: none; } a.act:hover { text-decoration: underline; }
    .chart { position: relative; height: 172px; margin-left: 22px; border-bottom: 1px solid var(--line-strong); touch-action: pan-y; }
    .chart svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    .area { fill: var(--primary-soft); } .line { fill: none; stroke: var(--primary); stroke-width: 2; vector-effect: non-scaling-stroke; }
    .gl { position: absolute; left: -22px; right: 0; border-top: 1px dashed var(--line); font-size: 12px; color: var(--muted); line-height: 0; pointer-events: none; }
    .cross { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--text); pointer-events: none; }
    .tipc { position: absolute; top: 6px; margin-left: 8px; background: var(--text); color: var(--surface); font-size: 13px; padding: 4px 9px; border-radius: 6px; white-space: nowrap; pointer-events: none; }
    .tipc.flip { transform: translateX(-100%); margin-left: -8px; }
    .xaxis { display: flex; justify-content: space-between; margin: 6px 0 0 22px; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .swipe { display: none; font-weight: 600; color: var(--text); }
    @media (max-width: 700px) { .swipe { display: inline; } }
    .bars { display: grid; gap: 11px; }
    .meter { display: flex; gap: 3px; height: 10px; }
    .meter i { flex: 0 0 0; min-width: 0; border-radius: 3px; background: var(--line-strong); }
    .meter i.done { background: var(--ok); } .meter i.here { background: var(--primary); }
    .cols { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
    .bar { display: grid; grid-template-columns: minmax(128px, 1fr) minmax(0, 1.1fr) 30px; gap: 12px; align-items: center; font-size: 14px; }
    .track i { display: block; height: 14px; border-radius: 0 4px 4px 0; background: var(--primary); min-width: 3px; }
    .bar b { text-align: right; }
    @media (max-width: 1100px) { .main { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 720px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } .kpi b { font-size: 32px; } .spark { display: none; } }
  `,
})
export class Dashboard {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly at = signal(-1);
  protected readonly open = computed(() => this.store.records().openVisits());
  protected readonly instructions = computed(() => this.store.records().openInstructions());
  protected readonly arriving = signal('');
  protected readonly departing = signal('');
  protected readonly onSite = computed(() => {
    const matches = this.departing().trim() ? this.store.records().findOpen(this.departing()) : this.open().slice().reverse();
    return matches.filter((v) => v.status === 'ON_SITE').slice(0, 4);
  });
  protected readonly summary = computed(() => this.store.records().summary());
  protected readonly feed = computed(() => this.store.records().feed(6));
  protected readonly notices = computed(() => this.store.records().notices());
  protected readonly plan = computed(() => this.store.records().planSummary(ukDay(this.store.clock())));
  protected readonly overdue = computed(() => listed(this.plan().overdue.map((l) => `${l.reference} (${l.haulier}, due ${l.collect})`)));
  protected readonly turnaround = computed(() => this.store.records().turnaround().slice(0, 7));
  protected readonly today = computed(() => ukWeekday(this.store.clock()));
  protected readonly greeting = computed(() => {
    const hour = Number(ukTime(this.store.clock()).slice(0, 2));
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly longestWait = computed(() => {
    const oldest = this.open().filter((v) => v.status === 'AT_GATE').at(-1);
    return oldest ? `Longest wait ${this.store.records().elapsed(oldest)}` : 'No one waiting';
  });
  protected readonly attention = computed(() => {
    const core = this.store.records();
    const clashes = core.bayBoard().filter((b) => b.status === 'CLASH').map((b) => {
      const last = b.uses.at(-1)!.visit;
      return { id: last.id, registration: last.registration, company: last.company, bay: true, tone: 'wait', icon: 'triangle-alert', text: `${b.place.name} has been given to ${listed(b.uses.map((u) => u.visit.registration))}.`, action: 'Choose a bay' };
    });
    return clashes.concat(this.open().flatMap((v) => {
      const base = { id: v.id, registration: v.registration, company: v.company, bay: false };
      const stuck = v.activities.find((a) => a.status === 'AWAITING');
      if (stuck) return [{ ...base, tone: 'wait', icon: 'phone', text: stuck.missing[0] ?? 'Details not confirmed.', action: 'Resolve' }];
      if (v.status === 'AT_GATE') return [{ ...base, tone: 'go', icon: 'check', text: `Ready to go in, to ${v.activities[0].reportingPoint}.`, action: 'Confirm entry' }];
      if (core.isLongStay(v)) return [{ ...base, tone: '', icon: 'clock', text: `On site for ${core.elapsed(v)}.`, action: 'Open' }];
      return [];
    }));
  });
  protected readonly chart = computed(() => {
    const series = this.store.records().onSiteSeries(12);
    const peak = Math.max(...series.map((s) => s.count));
    const top = Math.max(4, Math.ceil((peak + 1) / 2) * 2);
    const points = series.map((s, i) => ({ ...s, x: (i / (series.length - 1)) * 100, y: (s.count / top) * 100 }));
    const steps = (height: number) => points.map((p, i) => `${i ? 'H' + p.x.toFixed(2) + 'V' : 'M0 '}${(height - (p.y * height) / 100).toFixed(2)}`).join('');
    return {
      points, peak, line: steps(30), line100: steps(100), area: `${steps(100)}V100H0Z`,
      grid: [top / 2, top].map((value) => ({ value, y: (value / top) * 100 })),
      ticks: series.filter((_, i) => i % 12 === 0).map((s) => s.at),
    };
  });

  protected waiting = (v: { activities: { status: string }[] }) => v.activities.some((a) => a.status === 'AWAITING');
  protected signIn() {
    this.router.navigate(['/book-in'], { queryParams: this.arriving().trim() ? { reg: this.arriving().trim().toUpperCase() } : {} });
  }
  protected signOut() {
    const text = this.departing().trim();
    const found = text ? this.onSite() : [];
    this.router.navigate(['/book-out'], { queryParams: found.length === 1 ? { visit: found[0].id } : text ? { find: text } : {} });
  }
  protected go(id: string) {
    this.router.navigate(['/visit', id]);
  }
  protected point(e: PointerEvent) {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.chart().points.length - 1;
    this.at.set(Math.max(0, Math.min(n, Math.round(((e.clientX - box.left) / box.width) * n))));
  }
}
