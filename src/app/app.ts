import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from './store';
import { FORMAT } from './ui/format';
import { Icon } from './ui/icon';
import { ShiftNotices } from './ui/notices';
import { TipsDrawer } from './ui/tips';
import { Workbook } from './workbook';

@Component({
  selector: 'app-root',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, Icon, ShiftNotices, TipsDrawer, FORMAT],
  template: `
    <div class="app" [class.out]="!store.signedIn()">
      @if (store.signedIn()) {
        <aside class="side no-print" [class.open]="menu()">
          <a class="brand" routerLink="/"><span class="mark"><app-icon name="truck" [size]="18" style="color: #111" /></span><span class="name">Gatehouse Assist</span></a>
          <div class="quick" role="group" aria-label="Vehicles">
            <a class="in" routerLink="/book-in" routerLinkActive="on"><app-icon name="log-in" [size]="20" /><span>Sign in<small>Vehicle arriving</small></span></a>
            <a class="out" routerLink="/book-out" routerLinkActive="on"><app-icon name="log-out" [size]="20" /><span>Sign out<small>Vehicle leaving</small></span></a>
          </div>
          <button type="button" class="menu-btn" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()">Menu</button>
          <nav aria-label="Main">
            @for (l of links(); track l.path) {
              <a [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: l.path === '/' }">
                <app-icon [name]="l.icon" />{{ l.label }}
                @if (l.path === '/' && waiting()) { <span class="count" [attr.aria-label]="waiting() + ' awaiting direction'">{{ waiting() }}</span> }
              </a>
            }
          </nav>
          <div class="foot">
            @if (book.linked()) { <a class="tool sheet" routerLink="/records" [class.bad]="book.problem()"><app-icon name="file-spreadsheet" /><span>{{ book.problem() ? 'Excel file needs you' : 'Excel saved ' + (book.savedAt() | ukTime) }}</span></a> }
            <app-tips-drawer />
            <a class="tool alarm" routerLink="/emergency"><app-icon name="siren" />Emergency</a>
            <button type="button" class="tool" (click)="dark.set(!dark())"><app-icon [name]="dark() ? 'sun' : 'moon'" />{{ dark() ? 'Day view' : 'Night view' }}</button>
            @if (store.installer(); as i) { <button type="button" class="tool" (click)="i.prompt()"><app-icon name="download" />Install app</button> }
            <button type="button" class="tool" (click)="logout()"><app-icon name="log-out" />Log out</button>
            <div class="who"><span class="avatar">{{ store.name[0] }}</span>
              <span><b>{{ store.name }}</b>
                <select aria-label="View as" [ngModel]="store.role()" (ngModelChange)="store.setRole($event)"><option value="SUPERVISOR">Supervisor</option><option value="OFFICER">Officer</option></select></span></div>
          </div>
        </aside>
      }
      <div class="main">
        @if (store.signedIn() && incident(); as i) {
          <a class="alarm-bar no-print" routerLink="/emergency"><app-icon name="siren" />Emergency open since {{ i.startedAt | ukTime }}. No vehicles may enter. Vehicles may leave. <u>Open the emergency log</u></a>
        }
        <main class="shell">
          @if (!store.storageWorks()) {
            <p class="note stop" role="alert" style="margin-bottom: 20px"><b>Not saved.</b> This browser is blocking storage, so nothing can be recorded. Try a normal window rather than a private one.</p>
          }
          <router-outlet />
        </main>
        <footer class="demo-note no-print">Demo product. No data in it is real, and it is not for live use. @if (store.signedIn()) { <button type="button" class="linklike" (click)="restore()">Restore dummy data</button> }</footer>
      </div>
    </div>
    @if (store.signedIn() && !store.noticesShown() && hasNotices()) { <app-shift-notices /> }
    <div role="status" aria-live="polite">@if (store.toast()) { <div class="toast">{{ store.toast() }}</div> }</div>
  `,
})
export class App {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly book = inject(Workbook);
  protected readonly dark = signal(false);
  protected readonly menu = signal(false);
  protected readonly incident = computed(() => this.store.records().activeIncident());
  protected readonly waiting = computed(() => this.store.records().summary().awaiting);
  protected readonly hasNotices = computed(() => this.store.records().notices().length + this.store.records().openInstructions().length > 0);
  protected readonly links = computed(() => [
    { path: '/', icon: 'map', label: 'Dashboard' },
    { path: '/yard', icon: 'warehouse', label: 'Live bays' },
    { path: '/plan', icon: 'clipboard-list', label: 'Daily plan' },
    { path: '/bays', icon: 'signpost', label: 'Bay guide' },
    { path: '/traffic', icon: 'table-2', label: 'Traffic' },
    { path: '/rulebook', icon: 'book-open', label: 'Rulebook' },
    { path: '/notices', icon: 'bell', label: 'Notices' },
    { path: '/shift', icon: 'clipboard-check', label: 'Handover' },
    { path: '/records', icon: 'file-spreadsheet', label: 'Excel and PDF' },
    ...(this.store.role() === 'SUPERVISOR' ? [{ path: '/audit', icon: 'history', label: 'Audit' }] : []),
  ]);

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
    });
    this.router.events.subscribe((e) => e instanceof NavigationEnd && this.menu.set(false));
  }
  protected restore() {
    if (!confirm('Restore the dummy data? Everything signed in or out in this browser will be removed.')) return;
    this.store.resetDemo();
  }
  protected logout() {
    this.store.logout();
    this.router.navigateByUrl('/login');
  }
}
