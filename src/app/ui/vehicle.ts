import { Component, computed, input } from '@angular/core';
import { VehicleType } from '../../core/types';

/** How long each vehicle is drawn, on a scale where a lorry stands 62 high. */
export const DRAWN: Record<VehicleType, number> = { ARTIC: 176, RIGID: 122, VAN: 84, OTHER: 84 };
const LIVERY = ['#2f7d5b', '#3b6fc0', '#c04f7b', '#7a5bbd', '#23879a', '#b8603a', '#5a6b7d'];

/** Each haulier keeps its own colour, so an officer starts to know them at a glance. */
export function livery(company: string): string {
  let n = 0;
  for (const c of company.toUpperCase()) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return LIVERY[n % LIVERY.length];
}

/** A side view of a vehicle facing left, standing on y = 0. Goes inside an svg. */
@Component({
  selector: 'g[appVehicle]',
  template: `
    <svg:ellipse [attr.cx]="length() / 2" cy="1" [attr.rx]="length() / 2" ry="3.5" fill="#000" opacity="0.16" />
    @switch (type()) {
      @case ('ARTIC') {
        <svg:rect x="26" y="-17" width="146" height="6" rx="2" fill="#2b352f" />
        <svg:rect class="box" x="45" y="-62" width="131" height="46" rx="4" /><svg:path [attr.fill]="paint()" d="M45 -25H176V-20a4 4 0 0 1-4 4H49a4 4 0 0 1-4-4z" />
        <svg:text x="110" y="-37" [attr.fill]="paint()">{{ short() }}</svg:text>
      }
      @case ('RIGID') {
        <svg:rect x="26" y="-17" width="92" height="6" rx="2" fill="#2b352f" />
        <svg:rect class="box" x="42" y="-59" width="80" height="43" rx="4" /><svg:path [attr.fill]="paint()" d="M42 -25H122V-20a4 4 0 0 1-4 4H46a4 4 0 0 1-4-4z" />
        <svg:text x="82" y="-36" [attr.fill]="paint()" style="font-size: 13px">{{ short() }}</svg:text>
      }
    }
    @if (type() === 'ARTIC' || type() === 'RIGID') {
      <svg:path [attr.fill]="paint()" d="M2 -11V-29q0-3 1.5-6L10-48q2.5-5 8-5H37a3 3 0 0 1 3 3V-11z" />
      <svg:path class="glass" d="M8.5 -31 14 -43.5q1-2.5 4-2.5H25V-31z" /><svg:rect x="1" y="-19" width="6" height="5" rx="2" fill="#ffe28a" />
      <svg:rect x="29" y="-34" width="6" height="2.5" rx="1.2" fill="#fff" opacity="0.7" />
    } @else {
      <svg:path [attr.fill]="paint()" d="M2 -9V-20q0-4 4-6L18-30 28-42q2.5-3 6.5-3H78a4 4 0 0 1 4 4V-9z" />
      <svg:path class="glass" d="M22 -29 31 -39.5q1-1.5 3-1.5H42V-29z" /><svg:rect x="1.5" y="-20" width="5.5" height="5" rx="2" fill="#ffe28a" />
      <svg:text x="62" y="-20" fill="#fff" style="font-size: 9.5px">{{ short() }}</svg:text>
    }
    @for (w of wheels(); track w) { <svg:circle [attr.cx]="w" cy="-8" r="8.5" fill="#1f2823" /><svg:circle [attr.cx]="w" cy="-8" r="3.6" fill="#c9d2cb" /> }
  `,
  styles: `
    .box { fill: #fff; stroke: #0003; stroke-width: 1; } .glass { fill: #cfe6ee; }
    text { text-anchor: middle; font: 700 15px 'Bricolage Grotesque Variable', sans-serif; letter-spacing: -0.01em; }
  `,
})
export class VehicleDrawing {
  readonly type = input.required<VehicleType>();
  readonly company = input('');
  /** Writes the haulier's name on the side. Left off when it is drawn small. */
  readonly named = input(true);
  protected readonly length = computed(() => DRAWN[this.type()]);
  protected readonly paint = computed(() => livery(this.company()));
  protected readonly short = computed(() => (this.named() ? this.company().split(' ')[0].slice(0, 11) : ''));
  protected readonly wheels = computed(() => ({ ARTIC: [18, 56, 136, 157], RIGID: [18, 84, 103], VAN: [19, 66], OTHER: [19, 66] })[this.type()]);
}

/** The same drawing as a small picture beside a name. */
@Component({
  selector: 'app-lorry',
  imports: [VehicleDrawing],
  template: `<svg [attr.viewBox]="'-3 -66 182 72'" aria-hidden="true"><g appVehicle [type]="type()" [company]="company()" [named]="false" /></svg>`,
  styles: `:host { display: inline-block; flex: none; width: 66px; } svg { display: block; width: 100%; height: auto; }`,
})
export class Lorry {
  readonly type = input.required<VehicleType>();
  readonly company = input('');
}
