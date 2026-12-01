import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { opties, startApp } from './app.js';

// Start de gebouwde app (npm run build) met een lege database en vraagt de belangrijkste routes op.
let app, basis;

before(async () => {
	if (!opties.skip) ({ basis } = app = await startApp());
});

after(() => app?.stop());

test('/health en /gezond: 200 als app en database werken', opties, async () => {
	for (const pad of ['/health', '/gezond']) {
		const r = await fetch(basis + pad);
		assert.equal(r.status, 200, pad);
		assert.equal(await r.text(), 'ok');
		assert.equal(r.headers.get('cache-control'), 'no-store');
	}
});

test('zonder inloggen: doorsturen naar /inloggen', opties, async () => {
	const r = await fetch(`${basis}/`, { redirect: 'manual' });
	assert.equal(r.status, 303);
	assert.equal(r.headers.get('location'), '/inloggen');
	const sub = await fetch(`${basis}/eten`, { redirect: 'manual' });
	assert.equal(sub.headers.get('location'), '/inloggen?naar=%2Feten');
});

test('inlogpagina laadt', opties, async () => {
	const r = await fetch(`${basis}/inloggen`);
	assert.equal(r.status, 200);
	assert.match(await r.text(), /<html/i);
});
