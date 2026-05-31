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

test('ui navigation host loads opens plugin screen restores and contributes diagnostics', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('.screen.active', { timeout: 10000 });
  await page.waitForFunction(() => !!window.slopsmith?.uiNavigation, null, { timeout: 10000 });

  const hostState = await page.evaluate(async () => {
    const api = window.slopsmith?.capabilities;
    const host = window.slopsmith?.uiNavigation;
    if (!api || !host) return { loaded: false };
    const entries = await api.command('ui.navigation', 'list-entries', { requester: 'browser-smoke' });
    const screens = await api.command('ui.plugin-screens', 'list-screens', { requester: 'browser-smoke' });
    const navigate = await host.navigate({ targetScreenId: 'plugin-capability_inspector', requesterId: 'browser-smoke' });
    const restore = await host.restore({ fromScreenId: 'plugin-capability_inspector', requesterId: 'browser-smoke' });
    const contributions = window.slopsmith?.diagnostics?.snapshotContributions?.() || {};
    return {
      loaded: true,
      entriesOutcome: entries.outcome,
      screensOutcome: screens.outcome,
      screenCount: screens.payload?.screens?.length || 0,
      navigateOk: navigate.ok,
      restoreOk: restore.ok,
      diagnosticsSchema: contributions['ui-navigation']?.schema,
      diagnosticsText: JSON.stringify(contributions['ui-navigation'] || {}),
    };
  });

  expect(hostState.loaded).toBe(true);
  expect(hostState.entriesOutcome).toBe('handled');
  expect(hostState.screensOutcome).toBe('handled');
  expect(hostState.screenCount).toBeGreaterThan(0);
  expect(hostState.navigateOk).toBe(true);
  expect(hostState.restoreOk).toBe(true);
  expect(hostState.diagnosticsSchema).toBe('slopsmith.ui_navigation.diagnostics.v1');
  expect(hostState.diagnosticsText).not.toMatch(/\/Users\/|https?:\/\/|callback|nodeType/);

  await page.evaluate(() => window.showScreen?.('plugin-capability_inspector'));
  await expect(page.locator('[data-ui-navigation-support]')).toBeAttached();
});

test('candidate domain host runs smoke scenario and renders inspector panel', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('.screen.active', { timeout: 10000 });
  await page.waitForFunction(() => !!window.slopsmith?.candidateDomains, null, { timeout: 10000 });

  const hostState = await page.evaluate(async () => {
    const api = window.slopsmith?.capabilities;
    const host = window.slopsmith?.candidateDomains;
    if (!api || !host) return { loaded: false };
    host.registerParticipant({ domain: 'practice-session', pluginId: 'browser-smoke-practice', participantId: 'practice-provider', role: 'provider', sourceMode: 'native' });
    host.registerParticipant({ domain: 'audio-effects', pluginId: 'browser-smoke-effects', participantId: 'effects-provider', role: 'provider', sourceMode: 'native', routeKey: 'main', logicalKey: 'main-route' });
    host.registerParticipant({ domain: 'recording', pluginId: 'browser-smoke-recording', participantId: 'recording-provider', role: 'provider', sourceMode: 'native' });
    host.registerParticipant({ domain: 'collaboration', pluginId: 'browser-smoke-collab', participantId: 'collab-provider', role: 'provider', sourceMode: 'native' });

    const practiceStart = await api.command('practice-session', 'start', { requester: 'browser-smoke', payload: { authorization: 'user-action', playbackSessionId: 'browser-playback', requesterId: 'user' } });
    const practiceEnd = await api.command('practice-session', 'end', { requester: 'browser-smoke', payload: { sessionId: practiceStart.payload?.session?.sessionId } });
    const effectsInspect = await api.command('audio-effects', 'inspect-route', { requester: 'browser-smoke', payload: { routeKey: 'main' } });
    const recordingBlocked = await api.command('recording', 'start', { requester: 'browser-smoke', payload: { requesterId: 'background' } });
    const collaborationInspect = await api.command('collaboration', 'inspect', { requester: 'browser-smoke' });
    const contributions = window.slopsmith?.diagnostics?.snapshotContributions?.() || {};
    const diagnostics = host.snapshotDiagnostics();
    return {
      loaded: true,
      practiceStart: practiceStart.outcome,
      practiceEnd: practiceEnd.outcome,
      effectsInspect: effectsInspect.outcome,
      recordingBlocked: recordingBlocked.outcome,
      collaborationInspect: collaborationInspect.outcome,
      schema: diagnostics.schema,
      contributedSchema: contributions['candidate-domains']?.schema,
      diagnosticsText: JSON.stringify(diagnostics),
      registered: api.snapshotDiagnostics().pipelines?.some((pipeline: any) => pipeline.name === 'practice-session'),
    };
  });

  expect(hostState.loaded).toBe(true);
  expect(hostState.practiceStart).toBe('handled');
  expect(hostState.practiceEnd).toBe('handled');
  expect(hostState.effectsInspect).toBe('handled');
  expect(hostState.recordingBlocked).toBe('user-action-required');
  expect(hostState.collaborationInspect).toBe('handled');
  expect(hostState.schema).toBe('slopsmith.candidate_domains.diagnostics.v1');
  expect(hostState.contributedSchema).toBe('slopsmith.candidate_domains.diagnostics.v1');
  expect(hostState.registered).toBe(true);
  expect(hostState.diagnosticsText).not.toMatch(/rawAudio|recordingBuffer|deviceLabel|token=|\/Users\//);

  await page.evaluate(() => window.showScreen?.('plugin-capability_inspector'));
  await expect(page.locator('[data-candidate-domains-support]')).toBeAttached();
});
