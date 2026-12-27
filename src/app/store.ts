import { loadInText } from '../core/jobs';
import { Injectable, computed, signal } from '@angular/core';
import { SAMPLE_SITE } from '../content/sample-site';
import { Gatehouse, GatehouseError, Storage } from '../core/gatehouse';
import { seed } from '../core/seed';
import { Role, State } from '../core/types';

const RECORDS = 'gatehouse-assist-demo';
const SESSION = 'gatehouse-assist-session';
const NOTICES = 'gatehouse-assist-notices';

/** Keeps records in this browser. If storage is blocked, writes throw and the screen says "Not saved". */
const browserStorage: Storage = {
  read() {
    try {
      const raw = localStorage.getItem(RECORDS);
      const state = raw ? (JSON.parse(raw) as State) : null;
      return state?.schema === 10 ? state : null;
    } catch {
      return null;
    }
  },
  write: (state) => localStorage.setItem(RECORDS, JSON.stringify(state)),
};

// A demo login only. This is a static page, so anyone can read these values in its source.
const DEMO_USER = { username: 'yusuf', password: '123', name: 'Yusuf' };

@Injectable({ providedIn: 'root' })
export class Store {
  readonly site = SAMPLE_SITE;
  readonly signedIn = signal(this.session() !== null);
  readonly role = signal<Role>(this.session() === 'OFFICER' ? 'OFFICER' : 'SUPERVISOR');
  readonly name = DEMO_USER.name;
  readonly toast = signal('');
  /** Night view. */
  readonly dark = signal(false);
  readonly clock = signal(new Date().toISOString());
  readonly storageWorks = signal(true);
  /** True once this login has been shown the notices. A new login is a new shift, so it starts false again. */
  readonly noticesShown = signal(this.flag(NOTICES));
  readonly core = new Gatehouse(SAMPLE_SITE, browserStorage, () => ({ id: DEMO_USER.username, name: this.name, role: this.role() }));

  /** Set when the browser offers to install the app. */
  readonly installer = signal<(Event & { prompt(): Promise<unknown> }) | undefined>(undefined);

  private readonly version = signal(0);
  /** Read inside computed() so the value refreshes whenever records change. */
  readonly records = computed(() => (this.version(), this.core), { equal: () => false });
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    if (this.core.isEmpty) this.fill();
    addEventListener('storage', (e) => {
      if (e.key === RECORDS) this.reload();
    });
    addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.installer.set(e as Event & { prompt(): Promise<unknown> });
    });
    addEventListener('appinstalled', () => this.installer.set(undefined));
    // Keeps "time on site" current.
    setInterval(() => {
      this.clock.set(new Date().toISOString());
      this.version.update((v) => v + 1);
    }, 30_000);
  }

  login(username: string, password: string): boolean {
    if (username.trim().toLowerCase() !== DEMO_USER.username || password !== DEMO_USER.password) return false;
    this.signedIn.set(true);
    this.setRole('SUPERVISOR');
    return true;
  }
  logout() {
    this.signedIn.set(false);
    this.noticesShown.set(false);
    try {
      sessionStorage.removeItem(SESSION);
      sessionStorage.removeItem(NOTICES);
    } catch {}
  }
  /** The officer has closed the start-of-shift notices. */
  closeNotices() {
    this.noticesShown.set(true);
    try {
      sessionStorage.setItem(NOTICES, '1');
    } catch {}
    this.run((c) => c.noticesShown());
  }
  setRole(role: Role) {
    this.role.set(role);
    try {
      sessionStorage.setItem(SESSION, role);
    } catch {}
  }
  reload() {
    this.core.refresh();
    this.version.update((v) => v + 1);
  }
  resetDemo() {
    this.core.clear();
    this.fill();
    this.say('Dummy data restored');
  }
  /** Runs a change and returns the reason in words if it did not happen. */
  run<T>(work: (core: Gatehouse) => T): { ok: true; value: T } | { ok: false; error: string; code: GatehouseError['code'] } {
    try {
      const value = work(this.core);
      this.version.update((v) => v + 1);
      return { ok: true, value };
    } catch (e) {
      if (!(e instanceof GatehouseError)) throw e;
      if (e.code === 'CONFLICT') this.reload();
      return { ok: false, error: e.message, code: e.code };
    }
  }
  say(message: string) {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 3500);
  }
  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.say('Copied');
    } catch {
      this.say('Copying is blocked in this browser. Select the text instead.');
    }
  }
  /** A load's name for the middle of a sentence. */
  load(code: string) {
    return loadInText(this.goods(code));
  }
  goods(code: string) {
    return this.site.goods.find((g) => g.code === code)?.label ?? code;
  }
  goodsIcon(code: string) {
    return this.site.goods.find((g) => g.code === code)?.icon ?? 'box';
  }

  private fill() {
    try {
      seed(SAMPLE_SITE, browserStorage, new Date());
      this.reload();
    } catch {
      this.storageWorks.set(false);
    }
  }
  private flag(key: string): boolean {
    try {
      return sessionStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  }
  private session(): string | null {
    try {
      return sessionStorage.getItem(SESSION);
    } catch {
      return null;
    }
  }
}
