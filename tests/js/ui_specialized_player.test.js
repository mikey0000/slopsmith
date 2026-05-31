const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized } = require('./ui_specialized_test_harness');

test('player controls panels and overlays track conflict and context lifecycle state', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'alpha', contributionId: 'loop', surface: 'player-control', label: 'Loop', priority: 20, metadata: { slot: 'transport-right' } });
    specialized.registerContribution({ pluginId: 'beta', contributionId: 'loop', surface: 'player-control', label: 'Loop Beta', priority: 10, metadata: { slot: 'transport-right' } });
    specialized.registerContribution({ pluginId: 'panel', contributionId: 'practice', surface: 'player-panel', label: 'Practice', metadata: { panelId: 'practice-panel', focusPolicy: 'restore', closePolicy: 'escape' } });
    specialized.registerContribution({ pluginId: 'overlay', contributionId: 'feedback', surface: 'player-overlay', label: 'Feedback', metadata: { layer: 'feedback', requiresReducedMotion: true, supportsReducedMotion: true } });

    assert.equal(specialized.inspect({ pluginId: 'beta', contributionId: 'loop' }).status, 'degraded');
    specialized.recordAppContext({ activeScreenId: 'player', previousScreenId: 'home' });
    assert.equal(specialized.inspect({ pluginId: 'panel', contributionId: 'practice' }).lifecycleState, 'visible');
    specialized.recordAppContext({ activeScreenId: 'settings', previousScreenId: 'player' });
    assert.equal(specialized.inspect({ pluginId: 'overlay', contributionId: 'feedback' }).lifecycleState, 'hidden');
});

test('player overlay accessibility validates focus close and reduced-motion metadata', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'bad_overlay', contributionId: 'overlay', surface: 'player-overlay', label: 'Animated Overlay', metadata: { focusPolicy: 'trap', requiresReducedMotion: true } });
    const inspected = specialized.inspect({ pluginId: 'bad_overlay', contributionId: 'overlay' });
    assert.equal(inspected.status, 'registered');
    assert.deepEqual(new Set(inspected.accessibilityViolations.map(item => item.code)), new Set(['missing-close-policy', 'missing-reduced-motion-policy']));
});