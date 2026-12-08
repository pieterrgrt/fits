import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { opties, startApp } from './app.js';

// /meldingen hoort bij je account: zonder inloggen geen sleutel en geen timers.
let app, basis;
before(async () => {
	if (!opties.skip) ({ basis } = app = await startApp());
});
after(() => app?.stop());

test('/meldingen: zonder inloggen doorsturen', opties, async () => {
	const r = await fetch(`${basis}/meldingen`, { redirect: 'manual' });
	assert.equal(r.status, 303);
	const p = await fetch(`${basis}/meldingen`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: '{"doe":"stop"}' });
	assert.notEqual(p.status, 200);
});
