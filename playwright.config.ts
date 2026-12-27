import { defineConfig } from '@playwright/test';

// Tests run against the built site under a sub-path, the way GitHub Pages serves it.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://127.0.0.1:4321/gatehouse-assist/', launchOptions: { executablePath: process.env['CHROMIUM_PATH'] } },
  webServer: { command: 'node e2e/serve.mjs', url: 'http://127.0.0.1:4321/gatehouse-assist/', reuseExistingServer: true },
});
