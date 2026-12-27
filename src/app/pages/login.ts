import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '../store';
import { GateScene } from '../ui/gate-scene';
import { Icon } from '../ui/icon';

@Component({
  imports: [FormsModule, GateScene, Icon],
  template: `
    <div class="wide"><app-gate-scene [plain]="true">
      <div class="login">
        <p class="brandline"><span class="mark"><app-icon name="truck" /></span>Gatehouse Assist</p>
        <form class="card" (ngSubmit)="submit()">
          <div class="stack tight"><h1>Welcome to the gate</h1><p class="muted">Log in with the details you were sent with this link. This is a demo product, and no data in it is real.</p></div>
          <label class="field"><span>Username</span>
            <input name="username" autocomplete="username" autocapitalize="none" [(ngModel)]="username" /></label>
          <label class="field"><span>Password</span>
            <input name="password" type="password" autocomplete="current-password" [(ngModel)]="password" /></label>
          @if (wrong()) { <p class="note stop" role="alert">That username or password is not right. Try again.</p> }
          <button class="btn primary lg">Log in<app-icon name="arrow-right" /></button>
        </form>
      </div>
    </app-gate-scene></div>
  `,
  styles: `
    app-gate-scene { min-height: calc(100dvh - 44px); --tall: min(38vh, 380px); }
    .login { display: grid; justify-items: center; gap: 22px; padding: clamp(20px, 5vh, 56px) 16px 0; min-height: calc(100dvh - 44px); align-content: start; }
    .brandline { display: flex; align-items: center; gap: 11px; font: 700 21px/1 var(--display); letter-spacing: -0.02em; }
    .card { width: min(100%, 420px); display: grid; gap: 18px; padding: 30px; color: var(--text); background: var(--surface); border-radius: 26px; box-shadow: 0 24px 70px -20px #1b2a2280; }
    .card h1 { font-size: 30px; }
  `,
})
export class Login {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  protected username = '';
  protected password = '';
  protected readonly wrong = signal(false);

  protected submit() {
    if (this.store.login(this.username, this.password)) this.router.navigateByUrl('/');
    else this.wrong.set(true);
  }
}
