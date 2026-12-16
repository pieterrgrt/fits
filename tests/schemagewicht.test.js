import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import Database from 'better-sqlite3';
import { gebouwd, opties, startApp, browser } from './app.js';

// Na het afronden volgt het schemagewicht wat je echt deed, tegen de gebouwde app.
let app, db, ik, dag, zwaar, half;

before(async () => {
	if (!gebouwd) return;
	app = await startApp();
	db = new Database(path.join(app.data, 'fits.db'));
	ik = browser(app.basis);
	await ik.formulier('/registreren', { naam: 'Test', email: 'gewicht@fits.test', wachtwoord: 'een-lang-testwachtwoord-42' });
	const item = een("SELECT i.* FROM items i JOIN dagen d ON d.id = i.dag_id WHERE i.slug = 'leg-press'");
	dag = item.dag_id;
	zwaar = item.id;
	half = een('SELECT id FROM items WHERE dag_id = ? AND id <> ? AND slug IS NOT NULL ORDER BY positie', dag, zwaar).id;
	for (const id of [zwaar, half]) db.prepare("UPDATE items SET gewicht = 120, eenheid = 'kg', per_stuk = 0, sets = 4, reps_min = 8, reps_max = 12, sinds = '2026-01-01' WHERE id = ?").run(id);
});

after(() => {
	db?.close();
	app?.stop();
});

const een = (sql, ...a) => db.prepare(sql).get(...a);
const gewicht = (id) => een('SELECT gewicht FROM items WHERE id = ?', id).gewicht;

async function start() {
	const r = await ik.formulier('/?/start', { dag });
	return Number(r.headers.get('location').match(/\/training\/(\d+)$/)[1]);
}
async function log(t, item, kg, aantal = 4) {
	for (let nr = 1; nr <= aantal; nr++) assert.equal((await ik.actie(`/training/${t}?/set`, { item, nr, gewicht: kg, reps: 12, rir: '' })).type, 'success');
}

test('alle sets zwaarder: schema omhoog na afronden, niet eerder', opties, async () => {
	const t = await start();
	await log(t, zwaar, 130);
	await log(t, half, 130, 3);
	assert.equal(gewicht(zwaar), 120);
	assert.equal((await ik.formulier(`/training/${t}?/afronden`)).status, 303);
	assert.equal(gewicht(zwaar), 130);
	assert.equal(gewicht(half), 120, 'drie van de vier sets is niet genoeg');

	assert.match(await (await ik.get(`/logboek/${t}`)).text(), /Schemagewicht omhoog/);
	const w = een('SELECT count(*) AS n, oud, nieuw FROM wijzigingen WHERE item_id = ?', zwaar);
	assert.deepEqual(w, { n: 1, oud: 120, nieuw: 130 });

	// Heropenen en weer afronden: niet dubbel.
	await ik.formulier(`/logboek/${t}?/heropen`);
	await ik.formulier(`/training/${t}?/afronden`);
	assert.equal(een('SELECT count(*) AS n FROM wijzigingen WHERE item_id = ?', zwaar).n, 1);
});

test('lichtere dag en lichte week veranderen niets', opties, async () => {
	let t = await start();
	await log(t, zwaar, 110);
	await ik.formulier(`/training/${t}?/afronden`);
	assert.equal(gewicht(zwaar), 130);

	t = await start();
	db.prepare('UPDATE trainingen SET licht = 1 WHERE id = ?').run(t);
	await log(t, zwaar, 140);
	await ik.formulier(`/training/${t}?/afronden`);
	assert.equal(gewicht(zwaar), 130);
});

test('vergeten af te ronden: telt ook, behalve als het schema daarna nog is aangepast', opties, async () => {
	let t = await start();
	await log(t, zwaar, 140);
	db.prepare("UPDATE trainingen SET begin = datetime('now', '-5 hours') WHERE id = ?").run(t);
	await ik.get('/');
	assert.ok(een('SELECT eind FROM trainingen WHERE id = ?', t).eind);
	assert.equal(gewicht(zwaar), 140);

	db.prepare("UPDATE items SET gewicht = 120, sinds = '2099-01-01' WHERE id = ?").run(zwaar);
	t = await start();
	await log(t, zwaar, 150);
	await ik.formulier(`/training/${t}?/afronden`);
	assert.equal(gewicht(zwaar), 120);
});
