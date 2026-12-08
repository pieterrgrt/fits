import { error, json } from '@sveltejs/kit';
import { publiekeSleutel, abonneer, zegOp, heeftAbonnement, stuur, zetRust, stopRust } from '#lib/server/meldingen.js';

// Meldingen op je telefoon (zie src/lib/server/meldingen.js). Alleen voor ingelogde gebruikers (hooks.server.js).

export const GET = ({ url, locals }) => {
	const endpoint = url.searchParams.get('endpoint');
	return json({ sleutel: publiekeSleutel(), aan: endpoint ? heeftAbonnement(locals.gebruiker.id, endpoint) : false });
};

export async function POST({ request, locals, url }) {
	const id = locals.gebruiker.id;
	const v = await request.json().catch(() => null);
	if (!v || typeof v !== 'object') error(400, 'Ongeldig verzoek');
	const herkomst = url.origin;

	switch (v.doe) {
		case 'aan':
			if (!abonneer(id, v.abonnement)) error(400, 'Ongeldig abonnement');
			return json({ ok: true });
		case 'uit':
			zegOp(id, String(v.endpoint ?? ''));
			return json({ ok: true });
		case 'test': {
			const n = await stuur(id, { titel: 'Fits', tekst: 'Meldingen staan aan.', pad: '/account', tag: 'fits-test' }, herkomst);
			return json({ ok: n > 0 });
		}
		case 'rust': {
			const s = Number(v.seconden);
			if (!(s > 0 && s <= 3600)) error(400, 'Ongeldige tijd');
			const pad = typeof v.pad === 'string' && v.pad.startsWith('/') && !v.pad.startsWith('//') ? v.pad.slice(0, 200) : '/';
			zetRust(id, s, pad, herkomst);
			return json({ ok: true });
		}
		case 'stop':
			stopRust(id);
			return json({ ok: true });
		default:
			error(400, 'Onbekende opdracht');
	}
}
