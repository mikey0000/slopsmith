const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains } = require('./candidate_domains_test_harness');

test('capability diagnostics include active promoted candidate-domain review metadata', () => {
    const { capabilities } = loadCandidateDomains();
    const pipelines = capabilities.snapshotDiagnostics().pipelines;
    for (const domain of ['practice-session', 'audio-effects', 'recording', 'collaboration']) {
        const pipeline = pipelines.find(entry => entry.name === domain);
        assert.ok(pipeline, `${domain} should be registered`);
        assert.equal(pipeline.review.lifecycle, 'active');
        assert.equal(pipeline.review.tone, 'clean');
    }
});
