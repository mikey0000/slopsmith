import { test, expect } from '@playwright/test';

test('check for console errors', async ({ page }) => {
  const errors: string[] = [];
  const logs: string[] = [];
  
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
    logs.push(`[${msg.type()}] ${msg.text()}`);
  });
  
  page.on('pageerror', error => {
    errors.push(`PAGE ERROR: ${error.message}\n${error.stack}`);
  });
  
  await page.goto('/');
  await page.waitForSelector('.screen.active', { timeout: 10000 });
  
  // Wait for JS to load
  await page.waitForTimeout(3000);
  
  console.log('=== Console Errors ===');
  errors.forEach(e => console.log(e));
  console.log('=== All Logs ===');
  logs.forEach(l => console.log(l));
  
  // Assert no unexpected errors
  const allowedErrors = ['favicon.ico'];  // benign 404s and known noise
  const unexpected = errors.filter(e => !allowedErrors.some(a => e.includes(a)));
  console.log('Unexpected errors:', unexpected);
  expect(unexpected).toEqual([]);
});

test('audio mixer opens with audio-mix command-backed controls', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('#btn-mixer', { state: 'attached', timeout: 10000 });

  await page.evaluate(() => window.slopsmith?.audio?.openMixer?.());
  await expect(page.locator('#mixer-popover')).not.toHaveClass(/hidden/);

  const faderState = await page.evaluate(async () => {
    const api = window.slopsmith?.capabilities;
    if (!api?.command) return { outcome: 'no-owner' };
    const result = await api.command('audio-mix', 'list-faders', { requester: 'browser-smoke' });
    return { outcome: result.outcome, count: result.payload?.faders?.length || 0 };
  });

  expect(faderState.outcome).toBe('handled');
  expect(faderState.count).toBeGreaterThan(0);
  await expect(page.locator('#mixer-popover .mixer-strip').first()).toBeAttached();
});

test('privileged capabilities host loads and inspector panel renders', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('.screen.active', { timeout: 10000 });

  const hostState = await page.evaluate(async () => {
    const api = window.slopsmith?.capabilities;
    const privileged = window.slopsmith?.privilegedCapabilities;
    if (!api || !privileged) return { loaded: false };
    const result = await api.command('privileged-capabilities', 'list-capabilities', { requester: 'browser-smoke' });
    const registry = api.snapshotDiagnostics();
    return {
      loaded: true,
      outcome: result.outcome,
      schema: result.payload?.schema,
      registered: registry.pipelines?.some((pipeline: any) => pipeline.name === 'privileged-capabilities'),
    };
  });

  expect(hostState.loaded).toBe(true);
  expect(hostState.outcome).toBe('handled');
  expect(hostState.schema).toBe('slopsmith.privileged_capabilities.diagnostics.v1');
  expect(hostState.registered).toBe(true);

  await page.evaluate(() => window.showScreen?.('plugin-capability_inspector'));
  await expect(page.locator('[data-privileged-capabilities-support]')).toBeAttached();
});
