import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { NavigationError, provideRouter, withComponentInputBinding, withHashLocation, withInMemoryScrolling, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';

const RETRIED = 'gatehouse-assist-retried';
/**
 * A screen that will not load usually means a newer version was published while this one was open.
 * Loading the page again picks it up. It tries once in ten seconds, so a lost connection cannot make it loop.
 */
function reopen(e: NavigationError) {
  if (!/dynamically imported module|module script|chunk/i.test(String(e.error?.message ?? e.error))) return;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RETRIED)) < 10_000) return;
    sessionStorage.setItem(RETRIED, String(Date.now()));
  } catch {
    return;
  }
  location.hash = e.url;
  location.reload();
}

export const appConfig: ApplicationConfig = {
  // Hash addresses let a static host serve every page without rewrite rules.
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withHashLocation(), withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' }), withNavigationErrorHandler(reopen)),
  ],
};
