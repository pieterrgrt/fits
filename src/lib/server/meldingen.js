import webpush from 'web-push';
import { een, alle, doe } from './db.js';

/*
  Meldingen op je telefoon (webpush) als de rusttimer klaar is.
  Een webpagina kan op de iPhone zelf geen melding op een tijdstip plannen; daarom onthoudt de server
  wanneer je rust erop zit en stuurt hij dan de melding. Werkt alleen als Fits op je beginscherm staat.
  De eindtijd staat in de database, zodat een herstart (deploy) de lopende timer niet kwijtraakt.
*/

function sleutels() {
	let s = een('SELECT publiek, prive FROM pushsleutels WHERE id = 1');
	if (!s) {
		const n = webpush.generateVAPIDKeys();
		doe('INSERT OR IGNORE INTO pushsleutels (id, publiek, prive) VALUES (1, ?, ?)', n.publicKey, n.privateKey);
		s = een('SELECT publiek, prive FROM pushsleutels WHERE id = 1');
	}
	return s;
}

export const publiekeSleutel = () => sleutels().publiek;

export function abonneer(gebruikerId, abonnement) {
	const { endpoint, keys } = abonnement ?? {};
	if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || !keys?.p256dh || !keys?.auth) return false;
	doe(
		`INSERT INTO pushabonnementen (endpoint, gebruiker_id, p256dh, auth) VALUES (?, ?, ?, ?)
		 ON CONFLICT (endpoint) DO UPDATE SET gebruiker_id = excluded.gebruiker_id, p256dh = excluded.p256dh, auth = excluded.auth`,
		endpoint, gebruikerId, String(keys.p256dh), String(keys.auth)
	);
	return true;
}

export const zegOp = (gebruikerId, endpoint) => doe('DELETE FROM pushabonnementen WHERE gebruiker_id = ? AND endpoint = ?', gebruikerId, endpoint);
export const heeftAbonnement = (gebruikerId, endpoint) => !!een('SELECT 1 FROM pushabonnementen WHERE gebruiker_id = ? AND endpoint = ?', gebruikerId, endpoint);

/** Stuur een melding naar alle telefoons van deze gebruiker. Verlopen abonnementen gaan weg. */
export async function stuur(gebruikerId, bericht, onderwerp) {
	const s = sleutels();
	const lijst = alle('SELECT endpoint, p256dh, auth FROM pushabonnementen WHERE gebruiker_id = ?', gebruikerId);
	let gelukt = 0;
	await Promise.all(
		lijst.map(async (a) => {
			try {
				await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(bericht), {
					vapidDetails: { subject: onderwerp, publicKey: s.publiek, privateKey: s.prive },
					TTL: 60,
					urgency: 'high'
				});
				gelukt++;
			} catch (e) {
				if (e?.statusCode === 404 || e?.statusCode === 410) doe('DELETE FROM pushabonnementen WHERE endpoint = ?', a.endpoint);
				else console.error('Melding niet verstuurd:', e?.statusCode ?? '', e?.body ?? e?.message ?? e);
			}
		})
	);
	return gelukt;
}

// Afzender voor de pushdienst (Apple/Google willen een contactadres of website): het adres van Fits zelf.
let onderwerp = 'https://fits.alduslab.eu';
const wekkers = new Map();

function plan(gebruikerId, einde, pad) {
	clearTimeout(wekkers.get(gebruikerId));
	const wacht = Math.max(0, einde - Date.now());
	wekkers.set(
		gebruikerId,
		setTimeout(async () => {
			wekkers.delete(gebruikerId);
			// Alleen versturen als deze eindtijd nog geldt (niet intussen gestopt of verlengd).
			if (!een('SELECT 1 FROM rustmeldingen WHERE gebruiker_id = ? AND einde = ?', gebruikerId, einde)) return;
			doe('DELETE FROM rustmeldingen WHERE gebruiker_id = ? AND einde = ?', gebruikerId, einde);
			await stuur(gebruikerId, { titel: 'Rust voorbij', tekst: 'Tijd voor je volgende set.', pad, tag: 'fits-rust' }, onderwerp);
		}, wacht)
	);
}

/** Rust start of verlengd: over `seconden` een melding. `herkomst` = https-adres van Fits. */
export function zetRust(gebruikerId, seconden, pad, herkomst) {
	if (herkomst?.startsWith('https://')) onderwerp = herkomst;
	const einde = Date.now() + Math.round(seconden * 1000);
	doe(
		`INSERT INTO rustmeldingen (gebruiker_id, einde, pad) VALUES (?, ?, ?)
		 ON CONFLICT (gebruiker_id) DO UPDATE SET einde = excluded.einde, pad = excluded.pad`,
		gebruikerId, einde, pad
	);
	plan(gebruikerId, einde, pad);
	return einde;
}

export function stopRust(gebruikerId) {
	clearTimeout(wekkers.get(gebruikerId));
	wekkers.delete(gebruikerId);
	doe('DELETE FROM rustmeldingen WHERE gebruiker_id = ?', gebruikerId);
}

/** Bij het starten van de server: lopende timers weer oppakken; wat al lang voorbij is, vervalt. */
export function hervat() {
	doe('DELETE FROM rustmeldingen WHERE einde < ?', Date.now() - 60_000);
	for (const r of alle('SELECT gebruiker_id, einde, pad FROM rustmeldingen')) plan(r.gebruiker_id, r.einde, r.pad);
}
