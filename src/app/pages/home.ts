import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { stageOf } from '../../core/jobs';
import { listed, ukDay, ukTime, ukWeekday } from '../../core/text';
import { VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { GateScene } from '../ui/gate-scene';
import { Icon } from '../ui/icon';
import { Instructions } from '../ui/instructions';
import { NoticeList } from '../ui/notices';
import { Offer, PlateSearch } from '../ui/plate-search';
import { Lorry } from '../ui/vehicle';

/** Something the officer can do now, with one button to do it. */
interface Job {
  visit: VisitView;
  text: string;
  tone: 'go' | 'wait' | '';
  button: string;
  /** Without a link, the button confirms the entry there and then. */
  link?: string[];
  query?: Record<string, string>;
}

@Component({
  imports: [RouterLink, GateScene, Icon, Instructions, Lorry, NoticeList, PlateSearch, FORMAT],
  template: `
    <div class="wide">
      <app-gate-scene [dark]="store.dark()" (pick)="go($event.id)">
        <div class="hello"><h1>{{ greeting() }}, {{ store.name }}</h1><p>{{ today() }}, {{ store.clock() | ukTime }}</p>
          <p class="now"><b>{{ summary().atGate }}</b> at the gate, <b>{{ summary().onSite }}</b> on site, <b>{{ free() }}</b> bays free</p></div>
      </app-gate-scene>

      <div class="body">
        <div class="two">
          <section class="card in" aria-labelledby="arriving">
            <header><span class="round"><app-icon name="log-in" [size]="24" /></span><div><h2 id="arriving">Arriving</h2><p>Type the plate, or pick a load that is due</p></div></header>
            <app-plate-search way="IN" label="Registration arriving" button="Sign in" [(text)]="arriving" (chosen)="arrive($event)" (typed)="signIn($event)" />
          </section>
          <section class="card out" aria-labelledby="leaving">
            <header><span class="round"><app-icon name="log-out" [size]="24" /></span><div><h2 id="leaving">Leaving</h2><p>Type a plate, haulier or bay, or just pick one</p></div></header>
            <app-plate-search way="OUT" label="Registration leaving" hint="Plate or bay" button="Sign out" [(text)]="departing" (chosen)="leave($event.id)" (typed)="signOut($event)" />
          </section>
        </div>

        <div class="split">
          <div class="stack">
            <section class="panel" aria-labelledby="next">
              <div class="phead"><h2 id="next">Do next</h2>@if (jobs().length) { <span class="muted small">{{ jobs().length }} waiting for you</span> }</div>
              @for (j of jobs(); track j.visit.id + j.button) {
                <div class="job">
                  <app-lorry [type]="j.visit.vehicle" [company]="j.visit.company" />
                  <div class="what"><p class="row" style="gap: 4px 10px"><a class="plate" [routerLink]="['/visit', j.visit.id]">{{ j.visit.registration }}</a><b>{{ j.visit.company }}</b></p><p class="muted">{{ j.text }}</p></div>
                  @if (j.link) { <a [class]="j.tone === 'wait' ? 'btn dark' : 'btn'" [routerLink]="j.link" [queryParams]="j.query">{{ j.button }}</a> }
                  @else { <button type="button" class="btn primary" (click)="letIn(j.visit)" [attr.aria-label]="j.button + ' for ' + j.visit.registration"><app-icon name="check" [size]="16" />{{ j.button }}</button> }
                </div>
              } @empty { <p class="calm"><app-icon name="sprout" [size]="26" /><span><b>All caught up.</b> Nothing at the gate needs you right now.</span></p> }
            </section>
            <section class="panel" aria-labelledby="bays">
              <div class="phead"><h2 id="bays">Bays now</h2><a class="act" routerLink="/yard">Open the live map<app-icon name="chevron-right" [size]="16" /></a></div>
              <div class="bays">
                @for (b of bays(); track b.name) {
                  <a [class]="b.status" [routerLink]="b.visit ? ['/visit', b.visit.id] : ['/yard']" [attr.aria-label]="b.name + ', ' + b.say" [title]="b.name + ', ' + b.say"><b>{{ b.number }}</b><span>{{ b.visit?.registration }}</span></a>
                }
              </div>
              <p class="legend"><span><i class="k FREE"></i>Free</span><span><i class="k ALLOCATED"></i>Given, not there yet</span><span><i class="k IN_USE"></i>In use</span></p>
            </section>
            @if (plan().loads) {
              <section class="panel stack tight" aria-labelledby="plan">
                <div class="phead" style="margin: 0"><h2 id="plan">Today's collections</h2><a class="act" routerLink="/plan">Daily plan<app-icon name="chevron-right" [size]="16" /></a></div>
                <div class="meter" aria-hidden="true">@for (d of dots(); track $index) { <i [class]="d"></i> }</div>
                <p><b>{{ plan().collected }} of {{ plan().loads }}</b> collected, {{ plan().here }} here now, {{ plan().due }} to come.</p>
                @if (plan().overdue.length) { <p class="note wait">Not arrived: {{ overdue() }}.</p> }
              </section>
            }
          </div>
          <div class="stack">
            @if (!store.noticesShown() && (notices().length || instructions().length)) {
              <section class="panel stack first" aria-labelledby="before">
                <div><h2 id="before">Before you start</h2><p class="muted">A quick read, then you are ready.</p></div>
                @if (instructions().length) { <div class="stack tight" role="region" aria-label="Left for you by the last shift"><h3>Left for you by the last shift</h3><app-instructions [items]="instructions()" [actions]="false" /></div> }
                @if (notices().length) { <div class="stack tight" role="region" aria-label="Notices for whoever is on duty"><h3>Notices for whoever is on duty</h3><app-notice-list [notices]="notices()" /></div> }
                <button type="button" class="btn primary lg" (click)="store.closeNotices()"><app-icon name="check" />Got it</button>
              </section>
            } @else {
              @if (instructions().length) {
                <section class="panel" aria-labelledby="left-for-you"><div class="phead"><h2 id="left-for-you">Left for you by the last shift</h2></div><app-instructions [items]="instructions()" /></section>
              }
              @if (notices().length) {
                <section class="panel" aria-labelledby="duty-notices"><div class="phead"><h2 id="duty-notices">Notices for whoever is on duty</h2><a class="act" routerLink="/notices">Read<app-icon name="chevron-right" [size]="16" /></a></div><app-notice-list [notices]="notices()" [brief]="true" /></section>
              }
            }
          </div>
        </div>
      </div>
    </div>
  `,
  styles: `
    app-gate-scene { min-height: 372px; --tall: 280px; }
    .hello { max-width: 1360px; margin: 0 auto; padding: 26px 28px; } .hello h1 { color: inherit; font-size: clamp(30px, 3.6vw, 46px); } .hello p { margin-top: 4px; font-weight: 550; } .now { font-size: 17px; }
    .body { max-width: 1360px; margin: 0 auto; padding: 24px 28px 56px; display: grid; gap: 24px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .card { background: var(--surface); border-radius: 24px; padding: 24px; display: grid; gap: 16px; align-content: start; box-shadow: var(--shadow); border: 1px solid var(--line); border-top: 6px solid var(--tone); }
    .card.in { --tone: var(--primary); --soft: var(--primary-soft); } .card.out { --tone: var(--out); --soft: var(--out-soft); }
    .card header { display: flex; gap: 14px; align-items: center; } .card h2 { font-size: 27px; } .card header p { color: var(--muted); }
    .round { width: 50px; height: 50px; border-radius: 50%; display: grid; place-items: center; background: var(--soft); color: var(--tone); flex: none; }
    .job { display: flex; align-items: center; gap: 14px; padding: 13px 0; border-top: 1px solid var(--line); } .phead + .job { border-top: 0; padding-top: 0; } .job:last-child { padding-bottom: 0; } .what { flex: 1; }
    .calm { display: flex; gap: 14px; align-items: center; color: var(--muted); } .calm app-icon { color: var(--primary); } .calm b { color: var(--text); }
    .act { display: inline-flex; align-items: center; color: var(--primary); font-weight: 600; text-decoration: none; white-space: nowrap; } .act:hover { text-decoration: underline; }
    .bays { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 6px; margin-bottom: 14px; }
    .bays a { display: grid; align-content: center; justify-items: center; min-height: 52px; border-radius: 11px; text-decoration: none; line-height: 1.15; border: 1.5px solid transparent; }
    .bays b { font: 700 16px/1.1 var(--display); } .bays span { font: 700 11px/1.2 'Barlow Semi Condensed', sans-serif; white-space: nowrap; } .bays a:hover { border-color: var(--text); }
    .FREE { background: var(--ok-soft); color: var(--ok); } .bays .ALLOCATED, .k.ALLOCATED { background: var(--surface); color: var(--violet); border: 1.5px dashed currentColor; } .IN_USE { background: var(--plate); color: #111; } .CLASH { background: var(--alarm); color: #fff; }
    .first { border-color: var(--amber-line); }
    .meter { display: flex; gap: 5px; } .meter i { flex: 1; height: 12px; border-radius: 99px; background: var(--line); } .meter .done { background: var(--primary); } .meter .here { background: #ffb733; }
    @media (max-width: 1240px) { .bays { grid-template-columns: repeat(7, minmax(0, 1fr)); } }
    @media (max-width: 1000px) { .split:has(.first) > :last-child { order: -1; } }
    @media (max-width: 860px) { .bays span { font-size: 10px; } .bays { gap: 5px; } .two { grid-template-columns: minmax(0, 1fr); gap: 16px; } .body { padding: 16px 12px 32px; gap: 16px; } .card { padding: 20px 16px; } }
    @media (max-width: 720px) { app-gate-scene { min-height: 330px; --tall: 210px; } .hello { padding: 18px 16px; } .job { flex-wrap: wrap; } .job app-lorry { width: 52px; } .job .btn { flex: 1 1 100%; } }
  `,
})
export class Home {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly arriving = signal('');
  protected readonly departing = signal('');
  protected readonly summary = computed(() => this.store.records().summary());
  protected readonly instructions = computed(() => this.store.records().openInstructions());
  protected readonly notices = computed(() => this.store.records().notices());
  protected readonly today = computed(() => ukWeekday(this.store.clock()));
  protected readonly greeting = computed(() => {
    const hour = Number(ukTime(this.store.clock()).slice(0, 2));
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly plan = computed(() => this.store.records().planSummary(ukDay(this.store.clock())));
  protected readonly dots = computed(() => [...Array(this.plan().collected).fill('done'), ...Array(this.plan().here).fill('here'), ...Array(this.plan().due).fill('')] as string[]);
  protected readonly overdue = computed(() => listed(this.plan().overdue.map((l) => `${l.reference} (${l.haulier}, due ${l.collect})`)));

  protected readonly bays = computed(() =>
    this.store.records().bayBoard().filter((b) => /^Bay \d+$/.test(b.place.name)).map((b) => {
      const say = { FREE: 'free', ALLOCATED: 'given to', IN_USE: 'in use by', CLASH: 'given to two vehicles,' }[b.status];
      return { name: b.place.name, number: b.place.name.slice(4), status: b.status, visit: b.uses[0]?.visit, say: [say, ...b.uses.map((u) => u.visit.registration)].join(' ') };
    }),
  );
  protected readonly free = computed(() => this.bays().filter((b) => b.status === 'FREE').length);

  protected readonly jobs = computed<Job[]>(() => {
    const core = this.store.records();
    const shared = core.bayBoard().filter((b) => b.status === 'CLASH').map((b): Job => {
      const visit = b.uses.at(-1)!.visit;
      return { visit, tone: 'wait', text: `${b.place.name} has been given to ${listed(b.uses.map((u) => u.visit.registration))}.`, button: 'Choose a bay', link: ['/yard'], query: { visit: visit.id } };
    });
    const closed = !!core.activeIncident();
    const rest = core.openVisits().slice().reverse().flatMap((visit): Job[] => {
      const open = ['/visit', visit.id];
      if (visit.status === 'AT_GATE' && core.restriction(visit.registration) && !visit.authorisedBy) return [{ visit, tone: 'wait', text: 'Not authorised to enter. Keep it at the gate.', button: 'Get a decision', link: open }];
      const { stage, now, next } = stageOf(visit);
      const bay = (reg: string) => core.bayTaken(reg, visit.id)[0]?.visit.registration;
      if (visit.status === 'ON_SITE' && visit.activities.length > 1) {
        const last = visit.activities.find((a) => a.doneAt)?.reportingPoint;
        if (stage === 'SEND' && bay(now!.reportingPoint)) return [{ visit, tone: 'wait', text: `${last ? `Empty at ${last}. ` : ''}${now!.reportingPoint} is still in use by ${bay(now!.reportingPoint)}.`, button: 'Choose a bay', link: ['/yard'], query: { visit: visit.id } }];
        if (stage === 'SEND') return [{ visit, tone: 'wait', text: `${last ? `Empty at ${last}. ` : ''}Send it to ${now!.reportingPoint}.`, button: 'Send it on', link: open }];
        if (stage === 'HOLD') return [{ visit, tone: 'wait', text: `${last ? `Empty at ${last}. ` : ''}Its next job has no bay yet.`, button: 'Get a bay', link: open }];
        if (next) return [{ visit, tone: next.status === 'BOOKED' ? '' : 'wait', text: `Unloading at ${now!.reportingPoint}. ${next.reportingPoint ? `Then to ${next.reportingPoint} to collect` : 'Its collection has no bay yet'}.`, button: 'Is it empty?', link: open }];
      }
      const stuck = now?.status === 'AWAITING' ? now : undefined;
      if (stuck) return [{ visit, tone: 'wait', text: stuck.reportingPoint ? (stuck.missing[0] ?? 'Details not confirmed.') : `No bay yet. ${stuck.purpose === 'COLLECTING' ? 'Collecting' : 'Delivering'} ${this.store.load(stuck.goods)}.`, button: stuck.reportingPoint ? 'Finish details' : 'Get a bay', link: open }];
      if (visit.status === 'AT_GATE' && closed) return [{ visit, tone: '', text: 'Hold it here. No vehicle may enter during the emergency.', button: 'Open', link: open }];
      if (visit.status === 'AT_GATE') return [{ visit, tone: 'go', text: `Ready to go in, to ${now!.reportingPoint}${next ? ' to unload first' : ''}.`, button: 'Confirm entry' }];
      if (core.isLongStay(visit)) return [{ visit, tone: '', text: `Here for ${core.elapsed(visit)}. Has it left?`, button: 'Sign out', link: ['/book-out'], query: { visit: visit.id } }];
      return [];
    });
    const order = { go: 0, wait: 1, '': 2 };
    return [...shared, ...rest].sort((a, b) => order[a.tone] - order[b.tone]);
  });

  protected letIn(v: VisitView) {
    const r = this.store.run((c) => c.confirmEntry(v.id, v.rowVersion));
    this.store.say(r.ok ? `${v.registration} is in, going to ${stageOf(v).now!.reportingPoint}` : r.error);
  }
  protected arrive(o: Offer) {
    this.router.navigate(['/book-in'], { queryParams: o.load ? { company: o.load.haulier, reference: o.load.reference } : { seen: o.id } });
  }
  protected signIn(plate: string) {
    this.router.navigate(['/book-in'], { queryParams: plate ? { reg: plate.toUpperCase() } : {} });
  }
  protected leave(visit: string) {
    this.router.navigate(['/book-out'], { queryParams: { visit } });
  }
  protected signOut(find: string) {
    this.router.navigate(['/book-out'], { queryParams: find ? { find } : {} });
  }
  protected go(id: string) {
    this.router.navigate(['/visit', id]);
  }
}
