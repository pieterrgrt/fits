// Hulp voor tests die de gebouwde app (npm run build) starten met een lege database.
// Geen *.test.js: npm test draait dit bestand niet los.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export const gebouwd = fs.existsSync('build/index.js');
export const opties = { skip: !gebouwd && 'eerst npm run build' };

/** Een poort die nu vrij is (testbestanden draaien naast elkaar). */
const vrijePoort = () =>
	new Promise((klaar, mis) => {
		const s = net.createServer().once('error', mis);
		s.listen(0, '127.0.0.1', () => {
			const { port } = s.address();
			s.close(() => klaar(port));
		});
	});

/** Start de app; geeft { basis, data, stop }. */
export async function startApp() {
	const data = fs.mkdtempSync(path.join(os.tmpdir(), 'fits-test-'));
	const poort = await vrijePoort();
	const basis = `http://127.0.0.1:${poort}`;
	const app = spawn(process.execPath, ['build'], {
		// Zoals in productie (docker-compose.yml): het protocol komt van nginx via x-forwarded-proto.
		env: { ...process.env, PORT: String(poort), HOST: '127.0.0.1', PROTOCOL_HEADER: 'x-forwarded-proto', FITS_DATA: data },
		stdio: 'inherit'
	});
	const stop = () => {
		app.kill();
		fs.rmSync(data, { recursive: true, force: true });
	};
	for (let i = 0; i < 100; i++) {
		try {
			if ((await fetch(`${basis}/health`)).ok) return { basis, data, stop };
		} catch {}
		await new Promise((r) => setTimeout(r, 100));
	}
	stop();
	throw new Error('app start niet');
}

/**
 * Een browser met één gebruiker: onthoudt het sessiecookie en stuurt formulieren zoals de app ze stuurt.
 * - formulier(): gewoon formulier (zonder JavaScript), antwoord met redirect: 'manual'.
 * - actie(): zoals use:enhance en de set-wachtrij (x-sveltekit-action); geeft { status, type, data, location }.
 */
export function browser(basis) {
	let cookie = '';
	const onthoud = (r) => {
		for (const c of r.headers.getSetCookie()) {
			const [paar, ...rest] = c.split(';');
			// Verwijderd cookie (uitloggen): Max-Age=0 of een datum in het verleden.
			cookie = /max-age=0|expires=thu, 01 jan 1970/i.test(rest.join(';')) ? '' : paar;
		}
		return r;
	};
	// Zoals achter nginx: https, en het adres van de app zelf als Origin (anders weigert SvelteKit het formulier).
	const kop = (extra = {}) => ({ 'x-forwarded-proto': 'https', origin: basis.replace('http:', 'https:'), ...(cookie ? { cookie } : {}), ...extra });
	const lichaam = (velden) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(velden)) f.set(k, String(v));
		return f;
	};
	return {
		get ingelogd() {
			return !!cookie;
		},
		get: async (pad) => onthoud(await fetch(basis + pad, { headers: kop({ accept: 'text/html' }), redirect: 'manual' })),
		formulier: async (pad, velden = {}) =>
			onthoud(await fetch(basis + pad, { method: 'POST', body: lichaam(velden), headers: kop({ accept: 'text/html' }), redirect: 'manual' })),
		actie: async (pad, velden = {}) => {
			const r = onthoud(
				await fetch(basis + pad, {
					method: 'POST',
					body: lichaam(velden),
					headers: kop({ 'x-sveltekit-action': 'true', accept: 'application/json' }),
					redirect: 'manual'
				})
			);
			const tekst = await r.text();
			let json = {};
			try {
				json = JSON.parse(tekst);
			} catch {}
			return { status: r.status, type: json.type, data: json.data ?? '', location: json.location ?? r.headers.get('location'), tekst };
		}
	};
}
