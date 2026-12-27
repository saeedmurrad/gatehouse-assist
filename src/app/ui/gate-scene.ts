import { stageOf } from '../../core/jobs';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ukTime } from '../../core/text';
import { VisitView } from '../../core/types';
import { Store } from '../store';
import { DRAWN, VehicleDrawing } from './vehicle';

/** Tulips in the beds: x, height and colour. */
const BLOOMS = ['#e5678f', '#ffc83d', '#8d6fd1', '#ff8f6b', '#f7f3ff'];
const bed = (from: number, count: number, gap: number) => Array.from({ length: count }, (_, i) => ({ x: from + i * gap + ((i * 7) % 5), h: 15 + ((i * 11) % 9), paint: BLOOMS[(i * 3 + (i >> 2)) % BLOOMS.length], late: (i % 7) * -0.6 }));

/** The view from the gatehouse window: the barrier, and the vehicles waiting at it. */
@Component({
  selector: 'app-gate-scene',
  imports: [VehicleDrawing],
  template: `
    <svg viewBox="0 0 1280 280" preserveAspectRatio="xMinYMax slice" role="group" aria-label="At the gate">
      <g class="sun"><circle cx="1010" cy="74" r="58" class="halo" /><circle cx="1010" cy="74" r="32" class="disc" /><path class="bite" d="M1010 42a32 32 0 1 0 28 47 27 27 0 0 1-28-47z" /></g>
      <g class="stars">@for (s of stars; track $index) { <circle [attr.cx]="s[0]" [attr.cy]="s[1]" r="1.5" /> }</g>
      <g class="clouds"><path d="M620 78a17 17 0 0 1 32-8 13 13 0 0 1 22 8z" /><path d="M800 48a21 21 0 0 1 39-9 16 16 0 0 1 27 9z" /><path d="M1140 98a17 17 0 0 1 32-8 13 13 0 0 1 22 8z" /></g>
      <path class="hill far" d="M0 196q170-60 360-22t350-10 330-6 240 26v60H0z" /><path class="hill" d="M0 222q240-44 520-18t430-10 330 16v70H0z" />
      @for (t of trees; track t[0]) { <g class="tree" [attr.transform]="'translate(' + t[0] + ' ' + t[1] + ') scale(' + t[2] + ')'"><rect x="-2.5" y="-20" width="5" height="22" rx="2" /><circle cx="0" cy="-36" r="19" /><circle cx="-12" cy="-26" r="12" /><circle cx="12" cy="-27" r="13" /></g> }

      <g class="shed">
        <path class="wall" d="M-10 142H262V232H-10z" /><path class="roof" d="M-20 142 -4 124H256L272 142z" />
        <text x="126" y="162">{{ site }}</text>
        @for (x of [6, 72, 138, 204]; track x; let i = $index) { <g [attr.transform]="'translate(' + x + ' 174)'"><rect class="door" width="46" height="58" rx="3" /><path class="slats" d="M0 12h46M0 23h46M0 34h46M0 45h46" /><rect class="no" x="14" y="-5" width="18" height="13" rx="3" /><text class="not" x="23" y="5">{{ i + 9 }}</text></g> }
      </g>
      <path class="grass" d="M0 230H1280V280H0z" />
      <path class="road" d="M0 240H1280V280H0z" /><path class="dash" d="M0 275H1280" />

      <g class="booth">
        <path class="bwall" d="M300 172h72v62h-72z" /><path class="broof" d="M292 172l8-14h72l10 14z" />
        <rect class="pane" x="332" y="182" width="33" height="26" rx="2" /><g class="officer"><circle cx="349" cy="195" r="5.5" /><path d="M339 208a10 9 0 0 1 20 0z" /></g><path class="bar" d="M332 208h33" />
        <rect class="bdoor" x="306" y="184" width="19" height="50" rx="2" />
      </g>
      <g class="beds">@for (f of flowers; track $index) { <g [attr.transform]="'translate(' + f.x + ' 239)'"><g class="bloom" [style.animation-delay.s]="f.late"><path class="stem" [attr.d]="'M0 0V-' + f.h + 'M0 -3q5-3 5-8'" /><path [attr.fill]="f.paint" [attr.transform]="'translate(0 -' + f.h + ')'" d="M-4.5 1.5q-1.5-6 0-9.5l2.5 2.5L0 -9.5l2-0-0 4 2.5-2.5q1.5 3.5 0 9.5-4.5 3-9 0z" /></g></g> }</g>

      @for (q of queue(); track q.visit.id; let i = $index) {
        <g class="spot" [style.transition-delay.ms]="going().length ? 1300 : 0" [style.transform]="'translate(' + q.x + 'px, 264px)'">
          <g class="arrive" [style.animation-delay.ms]="i * 140">
            <g appVehicle [type]="q.visit.vehicle" [company]="q.visit.company" />
            <g class="pick" [class.live]="!plain()" [attr.role]="plain() ? null : 'link'" [attr.tabindex]="plain() ? null : 0" [attr.aria-label]="q.visit.registration + ', ' + q.visit.company + ', ' + q.say"
              (click)="pick.emit(q.visit)" (keydown.enter)="pick.emit(q.visit)">
              <rect class="hit" x="0" y="-108" [attr.width]="q.length" height="108" />
              <g [attr.transform]="'translate(' + q.length / 2 + ' -80)'">
                <g class="pill" [class.go]="q.ready"><rect [attr.x]="-q.wide / 2" y="-27" [attr.width]="q.wide" height="20" rx="10" /><text y="-13">{{ q.say }}</text></g>
                <rect class="plate" x="-35" y="-3" width="70" height="18" rx="4" /><text class="reg" y="11">{{ q.visit.registration }}</text>
              </g>
            </g>
          </g>
        </g>
      }
      @for (g of going(); track g.visit.id) { <g class="spot" [style.transform]="'translate(' + g.x + 'px, 264px)'"><g class="enter"><g appVehicle [type]="g.visit.vehicle" [company]="g.visit.company" /></g></g> }
      <g class="post"><rect x="386" y="206" width="12" height="40" rx="3" /><g class="arm" [class.up]="going().length > 0"><rect x="388" y="211" width="78" height="7" rx="3.5" /><path d="M404 211l-6 7M420 211l-6 7M436 211l-6 7M452 211l-6 7" /></g><circle cx="392" cy="214.5" r="4" /></g>
    </svg>
    <div class="over"><ng-content /></div>
  `,
  host: { '[class]': '"sky " + light()' },
  styles: `
    :host { display: block; position: relative; overflow: hidden; --ink: #14241b; --hill: #a9cf9b; --far: #c6dfc0; --leaf: #5f9f63; --wall: #fbfaf4; --road: #8d9992; --glow: #cfe6ee; color: var(--ink); }
    :host(.morning) { background: linear-gradient(#bfe0ee, #fdeed3 78%); } :host(.day) { background: linear-gradient(#a9d8ee, #e6f4ee 78%); }
    :host(.dusk) { background: linear-gradient(#3f3a78, #b8628f 52%, #ffb57a 84%); --ink: #fff; --hill: #57786a; --far: #8a6f8c; --leaf: #3d6552; --wall: #f0dfd6; --road: #5e6169; --glow: #ffd98a; }
    :host(.night) { background: linear-gradient(#101c38, #26406a 84%); --ink: #fff; --hill: #20443c; --far: #2a4860; --leaf: #1d4a3b; --wall: #c3ccd6; --road: #3c464e; --glow: #ffd98a; }
    svg { position: absolute; inset: auto 0 0; width: 100%; height: var(--tall, 280px); overflow: visible; }
    @media (max-width: 720px) { svg { width: 960px; left: -218px; right: auto; } }
    .over { position: relative; }
    .disc { fill: #ffd454; } .halo { fill: #ffe9a3; opacity: 0.45; } .bite, .stars { display: none; } .stars { fill: #fff; opacity: 0.8; }
    :host(.dusk) .disc { fill: #ffe0a0; } :host(.dusk) .sun { transform: translateY(78px); }
    :host(.night) .disc { display: none; } :host(.night) .halo { opacity: 0.1; } :host(.night) .bite, :host(.night) .stars { display: inline; } .bite { fill: #fdf3cf; }
    .clouds { fill: #fff; opacity: 0.85; } :host(.night) .clouds { opacity: 0.1; } :host(.dusk) .clouds { opacity: 0.3; }
    .hill { fill: var(--hill); } .far { fill: var(--far); } .tree rect { fill: #7c6a55; } .tree circle { fill: var(--leaf); } .grass { fill: var(--leaf); }
    .road { fill: var(--road); } .dash { stroke: #fff; opacity: 0.55; stroke-width: 2.5; stroke-dasharray: 26 20; }
    .wall { fill: var(--wall); } .shed .roof { fill: #2d6b4d; } .shed text { fill: #245c41; font: 700 17px 'Bricolage Grotesque Variable', sans-serif; text-anchor: middle; }
    .door { fill: #d5ddd2; } .slats { stroke: #0000001a; stroke-width: 1.5; } .no { fill: #245c41; } .shed .not { fill: #fff; font-size: 10px; }
    .bwall { fill: #fff6df; } .broof { fill: #c04f7b; } .bdoor { fill: #2d6b4d; } .pane { fill: var(--glow); } .bar { stroke: #b89b6a; stroke-width: 3; } .officer { fill: #2b3f58; }
    .stem { fill: none; stroke: #3f8a52; stroke-width: 1.8; stroke-linecap: round; }
    .post > rect { fill: #46534b; } .post circle { fill: #ffc83d; } .arm { transform-box: view-box; transform-origin: 392px 214.5px; transition: transform 0.7s cubic-bezier(0.3, 0, 0.2, 1); } .arm rect { fill: #fff; } .arm path { stroke: #d6453d; stroke-width: 6; } .arm.up { transform: rotate(-72deg); }
    .spot { transition: transform 0.9s cubic-bezier(0.3, 0, 0.2, 1); }
    .hit { fill: transparent; } .pick { outline: none; } .pick.live { cursor: pointer; }
    .plate { fill: #ffd12e; stroke: #0003; } .reg { fill: #111; font: 700 14px 'Barlow Semi Condensed', sans-serif; letter-spacing: 0.03em; text-anchor: middle; }
    .pill rect { fill: #fff0cc; stroke: #e2b13f; } .pill text { fill: #6e4300; font: 650 12px var(--font); text-anchor: middle; } .pill.go rect { fill: #e0f5e6; stroke: #7cc79a; } .pill.go text { fill: #0f5b38; }
    .pick.live:hover .pill rect, .pick:focus-visible .pill rect { stroke-width: 2.5; stroke: #14241b; }
    @media (prefers-reduced-motion: no-preference) {
      .arrive { animation: arrive 1.1s cubic-bezier(0.15, 0.7, 0.2, 1) backwards; } @keyframes arrive { from { transform: translateX(900px); } }
      .enter { animation: enter 2.3s 0.45s cubic-bezier(0.5, 0, 0.8, 0.6) forwards; } @keyframes enter { to { transform: translateX(-760px); } }
      .bloom { animation: sway 4.2s ease-in-out infinite alternate; } @keyframes sway { from { transform: rotate(-3deg); } to { transform: rotate(4deg); } }
      .clouds { animation: drift 90s linear infinite alternate; } @keyframes drift { to { transform: translateX(-120px); } }
    }
    @media (prefers-reduced-motion: reduce) { .enter { display: none; } }
  `,
})
export class GateScene {
  /** Decoration only: the vehicles cannot be selected. */
  readonly plain = input(false);
  readonly dark = input(false);
  readonly pick = output<VisitView>();
  private readonly store = inject(Store);
  protected readonly site = this.store.site.siteName;
  protected readonly flowers = [...bed(268, 3, 9), ...bed(478, 46, 17.5)];
  protected readonly trees = [[560, 226, 0.9], [612, 230, 1.15], [905, 220, 1], [1120, 226, 1.2], [1180, 230, 0.9], [1246, 226, 1.1]];
  protected readonly stars = [[420, 40], [505, 88], [590, 30], [700, 62], [770, 24], [850, 96], [930, 36], [1090, 30], [1160, 70], [1230, 40], [330, 92], [660, 112]];
  protected readonly light = computed(() => {
    const h = Number(ukTime(this.store.clock()).slice(0, 2));
    return this.dark() || h < 6 || h >= 19 ? 'night' : h < 9 ? 'morning' : h < 16 ? 'day' : 'dusk';
  });
  protected readonly queue = computed(() => {
    let x = 492;
    return this.store.records().openVisits().filter((v) => v.status === 'AT_GATE').reverse().map((visit) => {
      const length = DRAWN[visit.vehicle];
      const ready = stageOf(visit).now?.status === 'BOOKED';
      const say = ready ? 'Ready to go in' : 'Needs a bay';
      const spot = { visit, x, length, ready, say, wide: ready ? 98 : 84 };
      x += Math.max(length, 104) + 34;
      return spot;
    });
  });
  /** Vehicles that have just been let in, kept until they have driven past the barrier. */
  protected readonly going = signal<{ visit: VisitView; x: number }[]>([]);
  private before = new Map<string, { visit: VisitView; x: number }>();

  constructor() {
    effect(() => {
      const now = this.queue();
      untracked(() => {
        for (const [id, old] of this.before) {
          if (now.some((q) => q.visit.id === id) || this.store.records().visit(id)?.status !== 'ON_SITE') continue;
          this.going.update((g) => [...g, old]);
          setTimeout(() => this.going.update((g) => g.filter((x) => x.visit.id !== id)), 2900);
        }
        this.before = new Map(now.map(({ visit, x }) => [visit.id, { visit, x }]));
      });
    });
  }
}
