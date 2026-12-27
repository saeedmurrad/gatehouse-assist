import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from './store';
import { FORMAT } from './ui/format';
import { Icon } from './ui/icon';
import { TipsDrawer } from './ui/tips';
import { Workbook } from './workbook';

@Component({
  selector: 'app-root',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, Icon, TipsDrawer, FORMAT],
  host: { '(document:click)': 'outside($event)', '(document:keydown.escape)': 'escape()' },
  template: `
    <div class="app" [class.locked]="!store.signedIn()">
      @if (store.signedIn()) {
        <header class="masthead no-print">
          <div class="topin">
            <a class="brand" routerLink="/"><span class="mark"><app-icon name="truck" /></span><span class="name">Gatehouse Assist</span></a>
            <div class="dock">
              <nav aria-label="Main">
                @for (l of main; track l.path) {
                  <a [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: l.path === '/' }" [class.desk]="l.desk"><app-icon [name]="l.icon" />{{ l.label }}
                    @if (l.path === '/' && waiting()) { <span class="count" [attr.aria-label]="waiting() + ' awaiting direction'">{{ waiting() }}</span> }</a>
                }
              </nav>
              <div class="quick" role="group" aria-label="Vehicles">
                <a class="in" routerLink="/book-in" routerLinkActive="on"><app-icon name="log-in" />Sign in</a>
                <a class="out" routerLink="/book-out" routerLinkActive="on"><app-icon name="log-out" />Sign out</a>
              </div>
              <button #opener type="button" class="tool" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()" aria-controls="more"><app-icon name="menu" />More</button>
            </div>
            @if (book.linked()) { <a class="tool sheet" routerLink="/records" [class.bad]="book.problem()" [title]="book.name()"><app-icon name="file-spreadsheet" /><span>{{ book.problem() ? 'Excel file needs you' : 'Saved ' + (book.savedAt() | ukTime) }}</span></a> }
            <app-tips-drawer />
            <a class="tool alarm" routerLink="/emergency"><app-icon name="siren" />Emergency</a>
          </div>
          @if (menu()) {
            <div class="moremenu" id="more" #sheet>
              <nav aria-label="More">
                @for (g of more(); track g.name) {
                  <div [class.phone]="g.phone"><h2>{{ g.name }}</h2>@for (l of g.links; track l.path) { <a [routerLink]="l.path" (click)="menu.set(false)" routerLinkActive="active" ariaCurrentWhenActive="page"><app-icon [name]="l.icon" />{{ l.label }}</a> }</div>
                }
              </nav>
              <div><h2>This screen</h2>
                <button type="button" class="tool" (click)="dark.set(!dark())"><app-icon [name]="dark() ? 'sun' : 'moon'" />{{ dark() ? 'Day view' : 'Night view' }}</button>
                @if (store.installer(); as i) { <button type="button" class="tool" (click)="i.prompt()"><app-icon name="download" />Install app</button> }</div>
              <div class="who"><span class="avatar">{{ store.name[0] }}</span>
                <span><b>{{ store.name }}</b><select aria-label="View as" [ngModel]="store.role()" (ngModelChange)="store.setRole($event)"><option value="SUPERVISOR">Supervisor</option><option value="OFFICER">Officer</option></select></span>
                <button type="button" class="btn sm" (click)="logout()">Log out</button></div>
            </div>
          }
        </header>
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
    <div role="status" aria-live="polite">@if (store.toast()) { <div class="toast">{{ store.toast() }}</div> }</div>
  `,
})
export class App {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly book = inject(Workbook);
  protected readonly dark = this.store.dark;
  protected readonly menu = signal(false);
  protected readonly incident = computed(() => this.store.records().activeIncident());
  protected readonly waiting = computed(() => this.store.records().summary().awaiting);
  /** What an officer uses all day. On a phone, the ones marked desk move into More. */
  protected readonly main = [
    { path: '/', icon: 'house', label: 'Home', desk: false },
    { path: '/yard', icon: 'warehouse', label: 'Live bays', desk: false },
    { path: '/plan', icon: 'clipboard-list', label: 'Daily plan', desk: true },
    { path: '/traffic', icon: 'table-2', label: 'Register', desk: true },
  ];
  /** Everything used now and then. */
  protected readonly more = computed(() => [
    { name: 'Vehicles', phone: true, links: this.main.filter((l) => l.desk) },
    { name: 'Look something up', phone: false, links: [{ path: '/bays', icon: 'signpost', label: 'Bay guide' }, { path: '/rulebook', icon: 'book-open', label: 'Rulebook' }] },
    { name: 'This shift', phone: false, links: [{ path: '/shift', icon: 'clipboard-check', label: 'Handover' }, { path: '/notices', icon: 'bell', label: 'Notices' }] },
    { name: 'Records', phone: false, links: [{ path: '/records', icon: 'file-spreadsheet', label: 'Excel and PDF' }, ...(this.store.role() === 'SUPERVISOR' ? [{ path: '/audit', icon: 'history', label: 'Audit' }] : [])] },
  ]);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  private readonly opener = viewChild<ElementRef<HTMLElement>>('opener');

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
    });
    this.router.events.subscribe((e) => e instanceof NavigationStart && this.menu.set(false));
  }
  protected outside(e: Event) {
    const at = e.target as Node;
    if (this.menu() && at.isConnected && !this.sheet()?.nativeElement.contains(at) && !this.opener()?.nativeElement.contains(at)) this.menu.set(false);
  }
  protected escape() {
    if (!this.menu()) return;
    this.menu.set(false);
    this.opener()?.nativeElement.focus();
  }
  protected restore() {
    if (!confirm('Restore the dummy data? Everything signed in or out in this browser will be removed.')) return;
    this.store.resetDemo();
  }
  protected logout() {
    this.menu.set(false);
    this.store.logout();
    this.router.navigateByUrl('/login');
  }
}
