import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from './store';

@Component({
  selector: 'app-root',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <p class="demo-strip"><b>This demo is only for Yusuf.</b> Every company, vehicle and rule in it is invented. Not for live use.</p>
    @if (store.signedIn()) {
      <header class="topbar">
        <div class="topbar-in">
          <div class="row between">
            <span class="brand">Gatehouse Assist</span>
            <div class="row">
              <label><span>View as</span>
                <select [ngModel]="store.role()" (ngModelChange)="store.setRole($event)">
                  <option value="SUPERVISOR">Supervisor</option>
                  <option value="OFFICER">Officer</option>
                </select>
              </label>
              <button type="button" (click)="dark.set(!dark())">{{ dark() ? 'Day view' : 'Night view' }}</button>
              <button type="button" (click)="logout()">Log out</button>
            </div>
          </div>
          <nav class="tabs" aria-label="Main">
            <a routerLink="/" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">Dashboard</a>
            <a routerLink="/book-in" routerLinkActive="active" ariaCurrentWhenActive="page">Book in</a>
            <a routerLink="/book-out" routerLinkActive="active" ariaCurrentWhenActive="page">Book out</a>
            <a routerLink="/traffic" routerLinkActive="active" ariaCurrentWhenActive="page">Traffic</a>
            <a routerLink="/rulebook" routerLinkActive="active" ariaCurrentWhenActive="page">Rulebook</a>
            @if (store.role() === 'SUPERVISOR') {
              <a routerLink="/audit" routerLinkActive="active" ariaCurrentWhenActive="page">Audit</a>
            }
            <a routerLink="/feedback" routerLinkActive="active" ariaCurrentWhenActive="page">Feedback</a>
          </nav>
        </div>
      </header>
    }
    <main class="shell">
      @if (!store.storageWorks()) {
        <p class="note stop" role="alert"><b>Not saved.</b> This browser is blocking storage, so nothing can be recorded. Try a normal window rather than a private one.</p>
      }
      <router-outlet />
    </main>
    <div role="status" aria-live="polite">@if (store.toast()) { <div class="toast">{{ store.toast() }}</div> }</div>
  `,
})
export class App {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly dark = signal(false);

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
    });
  }
  protected logout() {
    this.store.logout();
    this.router.navigateByUrl('/login');
  }
}
