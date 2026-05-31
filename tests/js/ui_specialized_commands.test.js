const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized, shortcutFixture } = require('./ui_specialized_test_harness');

test('keyboard shortcut scope conflicts are deterministic and inspectable', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution(shortcutFixture({ pluginId: 'alpha', contributionId: 'toggle', priority: 10 }));
    specialized.registerContribution(shortcutFixture({ pluginId: 'beta', contributionId: 'toggle', priority: 2 }));
    assert.equal(specialized.inspect({ pluginId: 'alpha', contributionId: 'toggle' }).status, 'registered');
    assert.equal(specialized.inspect({ pluginId: 'beta', contributionId: 'toggle' }).status, 'degraded');
    assert.match(specialized.inspect({ pluginId: 'beta', contributionId: 'toggle' }).diagnosticReason, /higher-priority/);
});

test('commands require user action and delegate long-running work to jobs', async () => {
    const { specialized, capabilities } = loadUiSpecialized();
    capabilities.registerOwner('jobs', {
        pluginId: 'core.jobs.test',
        kind: 'provider-coordinator',
        commands: ['enqueue'],
        handlers: { enqueue: () => ({ outcome: 'queued', payload: { jobId: 'job-safe' } }) },
    });
    specialized.registerContribution({
        pluginId: 'converter',
        contributionId: 'convert',
        surface: 'command',
        label: 'Convert',
        metadata: { commandId: 'convert', scope: 'library', delegated: { capability: 'jobs', command: 'enqueue', requiresUserAction: true } },
    });
    let result = await specialized.dispatchContribution({ pluginId: 'converter', contributionId: 'convert' });
    assert.equal(result.outcome, 'user-action-required');
    result = await specialized.dispatchContribution({ pluginId: 'converter', contributionId: 'convert', authorization: 'user-action', payload: { filePath: '/Users/me/song.psarc' } });
    assert.equal(result.outcome, 'queued');
    const inspected = specialized.inspect({ pluginId: 'converter', contributionId: 'convert' });
    assert.equal(inspected.lastDelegatedOutcome.capability, 'jobs');
    assert.equal(inspected.lastDelegatedOutcome.outcome, 'queued');
});

test('privileged command delegation stores only safe outcome summaries', async () => {
    const { specialized, capabilities } = loadUiSpecialized();
    capabilities.registerOwner('privileged-capabilities', {
        pluginId: 'core.privileged.test',
        kind: 'privileged',
        commands: ['check-approval-boundary'],
        handlers: { 'check-approval-boundary': () => ({ outcome: 'approved', payload: { secret: 'private' } }) },
    });
    specialized.registerContribution({ pluginId: 'plugin_manager', contributionId: 'enable', surface: 'command', label: 'Enable Plugin', metadata: { delegated: { capability: 'privileged-capabilities', command: 'check-approval-boundary' } } });
    const result = await specialized.dispatchContribution({ pluginId: 'plugin_manager', contributionId: 'enable', authorization: 'user-action' });
    assert.equal(result.outcome, 'approved');
    assert.doesNotMatch(JSON.stringify(specialized.snapshotDiagnostics()), /private/);
});