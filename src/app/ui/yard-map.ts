import { Component, computed, inject, input, output, signal } from '@angular/core';
import { placeFor } from '../../core/places';
import { Place, VehicleType, VisitView } from '../../core/types';
import { Store } from '../store';

const TURN = { E: 0, S: 90, W: 180, N: 270 };
const STEP = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };
const LENGTH: Record<VehicleType, number> = { ARTIC: 60, RIGID: 44, VAN: 26, OTHER: 26 };
const ENTRANCE: [number, number][] = [[866, 454], [96, 454]];

interface Spot {
  visit: VisitView;
  x: number;
  y: number;
  turn: number;
  labelX: number;
  labelY: number;
  labelWidth: number;
  waiting: boolean;
  where: string;
  doing: string;
  destination?: Place;
}

/** A plan of the site. It shows where each vehicle was sent, which is not a tracked position. */
@Component({
  selector: 'app-yard-map',
  template: `
    <div class="frame" [class.paper]="paper()" [class.plain]="plain()">
      <svg viewBox="0 0 866 486" role="group" aria-label="Site plan">
        <rect class="verge" width="866" height="486" />
        <rect class="tarmac" x="20" y="14" width="826" height="398" rx="10" />
        <rect class="road" y="430" width="866" height="48" />
        <rect class="tarmac" x="74" y="410" width="44" height="22" />
        <path class="fence" d="M74 412H30a10 10 0 0 1-10-10V24a10 10 0 0 1 10-10h806a10 10 0 0 1 10 10v378a10 10 0 0 1-10 10H118" />
        <path class="kerb" d="M0 430H74M118 430H866M0 478H866" />
        <path class="lane" d="M96 410V50H822V336H96" />

        <path class="bay" d="M128 34h100v32H128zM262 34h220v32H262zM560 364h140v28H560zM130 364h300v28H130z" />
        @for (x of bayLines; track x) { <path class="bay" [attr.d]="'M' + x + ' 232v66'" /> }

        <rect class="shadow" x="158" y="98" width="630" height="140" />
        <rect class="roof" x="150" y="90" width="630" height="140" />
        <path class="ridge" d="M150 160H713M279 90V230M403 90V230M465 90V230M713 90V230M713 176H780" />
        @for (d of bays; track d.name) {
          <rect class="shutter" [attr.x]="d.x - 16" y="223" width="32" height="7" />
          <text class="bayno" [attr.x]="d.x" y="214">{{ plain() ? d.name.slice(4) : d.name }}</text>
        }
        <rect class="shutter" x="730" y="223" width="32" height="7" /><rect class="shutter" x="773" y="120" width="7" height="32" />
        <text class="bayno" [attr.x]="plain() ? 760 : 744" y="140">{{ plain() ? '12' : 'Bay 12' }}</text>
        <text class="zone" x="214" y="130">Goods in</text><text class="zone" x="341" y="130">Chilled</text><text class="zone" x="434" y="130">Packing</text>
        <text class="zone" x="589" y="130">Main</text><text class="zone" x="746" y="112">Garden</text><text class="zone" x="746" y="202">Parcel Desk</text>

        <rect class="shadow" x="39" y="389" width="34" height="20" /><rect class="roof" x="34" y="384" width="34" height="20" />
        <path class="barrier" [class.shut]="closed()" d="M76 420h40" />
        <text class="ground" x="51" y="376">Gatehouse</text><text class="ground" x="372" y="28">Rear yard</text><text class="ground" x="178" y="28">Recycling</text>
        <text class="ground" x="630" y="405">Lorry park</text><text class="ground" x="280" y="405">Holding area</text>

        @if (path(); as p) {
          <polyline class="route" [attr.points]="p.points" />
          <circle class="pin" [attr.cx]="p.end[0]" [attr.cy]="p.end[1]" [attr.r]="plain() ? 11 : 7" />
        }

        @for (s of spots(); track s.visit.id) {
          <g class="vehicle" [class.waiting]="s.waiting" [class.on]="active() === s.visit.id" [class.dim]="!!focus() && focus() !== s.visit.id"
            [attr.tabindex]="still() ? null : 0" [attr.role]="still() ? null : 'link'" [attr.aria-label]="still() ? null : s.visit.registration + ', ' + s.visit.company + ', ' + s.where"
            (pointerenter)="hover.set(s.visit.id)" (pointerleave)="hover.set('')" (focus)="hover.set(s.visit.id)" (blur)="hover.set('')" (click)="pick.emit(s.visit.id)" (keydown.enter)="pick.emit(s.visit.id)">
            <g [attr.transform]="'translate(' + s.x + ' ' + s.y + ') rotate(' + s.turn + ')'">
              @switch (s.visit.vehicle) {
                @case ('ARTIC') { <rect class="cast" x="3" y="-5" width="60" height="16" rx="2" /><rect class="body" y="-8" width="44" height="16" rx="1.5" /><rect class="cab" x="46" y="-7" width="14" height="14" rx="3" /><rect class="glass" x="54" y="-5.5" width="3" height="11" rx="1" /> }
                @case ('RIGID') { <rect class="cast" x="3" y="-5" width="44" height="16" rx="2" /><rect class="body" y="-8" width="30" height="16" rx="1.5" /><rect class="cab" x="32" y="-7" width="12" height="14" rx="3" /><rect class="glass" x="39" y="-5.5" width="3" height="11" rx="1" /> }
                @default { <rect class="cast" x="3" y="-4" width="26" height="13" rx="3" /><rect class="cab" y="-6.5" width="26" height="13" rx="3.5" /><rect class="glass" x="18" y="-5" width="3.5" height="10" rx="1" /> }
              }
            </g>
            @if (!plain()) {
              <rect class="tag" [attr.x]="s.labelX - s.labelWidth / 2" [attr.y]="s.labelY - 9" [attr.width]="s.labelWidth" height="18" rx="3" />
              <text class="regtext" [attr.x]="s.labelX" [attr.y]="s.labelY + 4.5">{{ s.visit.registration }}</text>
            }
          </g>
        }
      </svg>
      @if (tip(); as s) {
        <div class="tip" [style.left.%]="(s.labelX / 866) * 100" [style.top.%]="(s.y / 486) * 100" [class.low]="s.y < 150">
          <b>{{ s.visit.company }}</b><span>{{ s.doing }}</span><span>{{ s.where }}</span><span>Here {{ store.records().elapsed(s.visit) }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .frame { position: relative; --t: #1d2229; --v: #14181d; --rd: #232931; --roof: #343d4b; --shade: #0d1014; --mark: #ffffff3d; --text: #aab4c2; --cab: #5b82ff; }
    svg { display: block; width: 100%; height: auto; border-radius: inherit; }
    .verge { fill: var(--v); } .tarmac { fill: var(--t); } .road { fill: var(--rd); }
    .fence { fill: none; stroke: #ffffff26; stroke-width: 1.5; stroke-dasharray: 1 5; stroke-linecap: round; }
    .kerb { fill: none; stroke: #ffffff24; stroke-width: 1.5; }
    .lane { fill: none; stroke: var(--mark); stroke-width: 1.5; stroke-dasharray: 10 12; }
    .bay { fill: none; stroke: var(--mark); stroke-width: 1.5; }
    .shadow { fill: var(--shade); opacity: 0.55; } .roof { fill: var(--roof); }
    .ridge { fill: none; stroke: #ffffff1f; stroke-width: 1; }
    .shutter { fill: #8a97a8; }
    text { font-family: inherit; text-anchor: middle; }
    .bayno { fill: #e6ebf2; font-size: 12.5px; font-weight: 700; }
    .zone { fill: var(--text); font-size: 13px; font-weight: 600; }
    .ground { fill: var(--text); font-size: 11.5px; opacity: 0.85; }
    .barrier { stroke: #7ee0a4; stroke-width: 5; stroke-linecap: round; }
    .barrier.shut { stroke: #ff5d52; }
    .route { fill: none; stroke: #ffd400; stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1 9; }
    .pin { fill: #ffd400; stroke: var(--t); stroke-width: 3; }
    .vehicle { cursor: pointer; outline: none; transition: opacity 0.15s; }
    .vehicle:not([tabindex]) { cursor: default; }
    .vehicle.dim { opacity: 0.35; }
    .cast { fill: #000; opacity: 0.35; } .body { fill: #eef1f5; } .cab { fill: var(--cab); } .glass { fill: #0d1014; opacity: 0.55; }
    .waiting .cab { fill: #ffab1a; }
    .tag { fill: #ffd400; } .regtext { fill: #111; font: 700 13px 'Barlow Semi Condensed', sans-serif; letter-spacing: 0.02em; }
    .plain .route { stroke-width: 6; stroke-dasharray: 1 13; } .plain .zone, .plain .ground { display: none; } .plain .bayno { font-size: 17px; }
    .vehicle.on .tag, .vehicle:focus-visible .tag { stroke: #fff; stroke-width: 2.5; }
    .tip { position: absolute; transform: translate(-50%, calc(-100% - 22px)); background: #fff; color: #101418; border-radius: 8px; padding: 9px 12px; font-size: 13px; line-height: 1.4; display: grid; white-space: nowrap; pointer-events: none; box-shadow: 0 8px 24px #0006; z-index: 2; }
    .tip.low { transform: translate(-50%, 34px); }
    .tip span { color: #4d5562; }
    .paper { --t: #fff; --v: #fff; --rd: #f1f2f4; --roof: #e3e6ea; --shade: #fff; --mark: #0003; --text: #333; --cab: #111; }
    .paper .fence { stroke: #0005; } .paper .bayno { fill: #111; } .paper .shutter { fill: #555; } .paper .ridge { stroke: #0002; }
    .paper .route { stroke: #111; } .paper .pin { fill: #111; stroke: #fff; } .paper .barrier { stroke: #111; } .paper .kerb { stroke: #0003; }
    @media (prefers-reduced-motion: no-preference) {
      .route { animation: travel 1.2s linear infinite; }
      @keyframes travel { to { stroke-dashoffset: -20; } }
    }
    @media print { .route { animation: none; } }
  `,
})
export class YardMap {
  readonly visits = input<VisitView[]>([]);
  /** Draws the way in to this reporting point. */
  readonly route = input('');
  /** Keeps one vehicle lit and fades the rest. */
  readonly focus = input('');
  readonly still = input(false);
  /** For small plans: hides the registrations and thickens the route. */
  readonly plain = input(false);
  readonly paper = input(false);
  readonly pick = output<string>();

  protected readonly store = inject(Store);
  protected readonly hover = signal('');
  protected readonly bays = this.store.site.places.filter((p) => /^Bay [1-9]$/.test(p.name));
  protected readonly bayLines = [...this.bays.map((d) => d.x - 31), this.bays.at(-1)!.x + 31];
  protected readonly closed = computed(() => !!this.store.records().activeIncident());
  protected readonly active = computed(() => this.hover() || this.focus());

  protected readonly spots = computed<Spot[]>(() => {
    const { site } = this.store;
    const taken = new Map<string, number>();
    let queue = 0;
    let holding = 0;
    return [...this.visits()].sort((a, b) => a.arrivedAt.localeCompare(b.arrivedAt)).map((visit) => {
      const live = visit.activities.filter((a) => a.status === 'AWAITING' || a.status === 'BOOKED');
      const destination = live.map((a) => placeFor(site, a.reportingPoint)).find((p) => !!p);
      const length = LENGTH[visit.vehicle];
      let x: number, y: number, heading: Place['heading'], where: string;
      if (visit.status === 'AT_GATE') {
        [x, y, heading, where] = [140 + queue++ * 100 + length, 454, 'W', destination ? `At the gate, going to ${destination.name}` : 'At the gate, route not confirmed'];
      } else if (destination) {
        const n = taken.get(destination.name) ?? 0;
        taken.set(destination.name, n + 1);
        const [dx, dy] = STEP[destination.heading];
        [x, y, heading, where] = [destination.x + dx * n * (length + 10), destination.y + dy * n * (length + 10), destination.heading, `Sent to ${destination.name}`];
      } else {
        [x, y, heading, where] = [140 + holding++ * 84, 378, 'E', 'On site, not on the plan'];
      }
      const [dx, dy] = STEP[heading];
      const first = live[0] ?? visit.activities[0];
      return {
        visit, x, y, turn: TURN[heading], destination, where,
        labelX: dy ? x : x + (dx * length) / 2,
        labelY: dy ? y + dy * (length + 15) : y < 300 ? y + 21 : y - 21,
        labelWidth: visit.registration.length * 6.7 + 10,
        waiting: live.some((a) => a.status === 'AWAITING'),
        doing: `${first.purpose === 'COLLECTING' ? 'Collecting' : 'Delivering'} ${this.store.goods(first.goods).toLowerCase()}${live.length > 1 ? `, and ${live.length - 1} more` : ''}`,
      };
    });
  });
  protected readonly tip = computed(() => (this.still() ? undefined : this.spots().find((s) => s.visit.id === this.hover())));
  protected readonly path = computed(() => {
    const place = placeFor(this.store.site, this.route()) ?? this.spots().find((s) => s.visit.id === this.active())?.destination;
    if (!place) return undefined;
    const points = [...ENTRANCE, ...place.route];
    return { points: points.map((p) => p.join(',')).join(' '), end: points.at(-1)! };
  });
}
