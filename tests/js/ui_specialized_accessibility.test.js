const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized } = require('./ui_specialized_test_harness');

test('interactive surfaces need explicit accessible names', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'nameless', contributionId: 'control', surface: 'player-control' });
    const inspected = specialized.inspect({ pluginId: 'nameless', contributionId: 'control' });
    assert.equal(inspected.status, 'degraded');
    assert.ok(inspected.accessibilityViolations.some(item => item.code === 'missing-accessible-name'));
});

test('focus restore and escape close policies are retained in safe metadata', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'panel', contributionId: 'editor', surface: 'player-panel', label: 'Editor', metadata: { focusPolicy: 'restore', closePolicy: 'escape' } });
    const inspected = specialized.inspect({ pluginId: 'panel', contributionId: 'editor' });
    assert.equal(inspected.metadata.focusPolicy, 'restore');
    assert.equal(inspected.metadata.closePolicy, 'escape');
    assert.equal(inspected.accessibilityViolations.length, 0);
});