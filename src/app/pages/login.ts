import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '../store';
import { Icon } from '../ui/icon';
import { YardMap } from '../ui/yard-map';

@Component({
  imports: [FormsModule, Icon, YardMap],
  template: `
    <div class="login">
      <section class="hero">
        <p class="brandline"><span class="mark"><app-icon name="truck" [size]="18" style="color: #111" /></span>Gatehouse Assist</p>
        <div class="pitch">
          <h1>Know what is at the gate, where it is going and what to say.</h1>
          <p>Sign vehicles in and out, with the bay, the radio call and the paperwork check on screen.</p>
        </div>
        <app-yard-map [visits]="open()" [still]="true" route="Bay 7" />
        <ul class="points">
          <li><app-icon name="map-pin" />Live bays on a plan of the yard</li>
          <li><app-icon name="radio" />Radio calls timed and logged</li>
          <li><app-icon name="stamp" />No vehicle leaves unchecked</li>
        </ul>
      </section>
      <div class="side2"><form class="card" (ngSubmit)="submit()">
        <div class="stack tight"><h2>Log in</h2><p class="muted">Use the details you were sent with this link. This is a demo product, and no data in it is real.</p></div>
        <label class="field"><span>Username</span>
          <input name="username" autocomplete="username" autocapitalize="none" [(ngModel)]="username" /></label>
        <label class="field"><span>Password</span>
          <input name="password" type="password" autocomplete="current-password" [(ngModel)]="password" /></label>
        @if (wrong()) { <p class="note stop" role="alert">That username or password is not right. Try again.</p> }
        <button class="btn primary lg">Log in<app-icon name="arrow-right" /></button>
      </form></div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .login { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(340px, 1fr); min-height: calc(100dvh - 40px); }
    .hero { background: #101418; color: #c9d0da; padding: clamp(24px, 4vw, 56px); display: grid; gap: 28px; align-content: center; }
    .brandline { display: flex; align-items: center; gap: 10px; color: #fff; font-weight: 700; font-size: 17px; }
    .pitch { display: grid; gap: 12px; max-width: 620px; }
    .hero h1 { color: #fff; font-size: clamp(30px, 3.4vw, 46px); line-height: 1.05; letter-spacing: -0.03em; }
    .pitch p { font-size: 17px; max-width: 52ch; }
    app-yard-map { border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 1px #ffffff1f, 0 30px 60px #0008; max-width: 760px; }
    .points { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 10px 26px; font-weight: 550; }
    .points li { display: flex; gap: 9px; align-items: center; }
    .points app-icon { color: #ffd400; }
    .side2 { background: var(--surface); display: grid; }
    .card { align-self: center; justify-self: center; width: min(100%, 420px); display: grid; gap: 20px; padding: 32px; }
    .card h2 { font-size: 28px; letter-spacing: -0.02em; }
    @media (max-width: 900px) {
      .login { grid-template-columns: minmax(0, 1fr); min-height: 0; }
      .side2 { order: -1; } .card { padding: 28px 20px 32px; }
    }
  `,
})
export class Login {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly open = computed(() => this.store.records().openVisits());
  protected username = '';
  protected password = '';
  protected readonly wrong = signal(false);

  protected submit() {
    if (this.store.login(this.username, this.password)) this.router.navigateByUrl('/');
    else this.wrong.set(true);
  }
}
