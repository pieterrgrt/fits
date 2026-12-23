import { een, doe } from './db.js';
import { VERSIE } from '#lib/toestemming.js';

// Elk antwoord is een nieuwe rij; de laatste geldt. Zo blijft te zien wanneer je wat koos, en voor welke tekst.
export const legVast = (gebruikerId, antwoord) => doe('INSERT INTO toestemmingen (gebruiker_id, antwoord, versie) VALUES (?, ?, ?)', gebruikerId, antwoord, VERSIE);

/** Het laatste antwoord: { antwoord, versie, moment }, of undefined als het nog nooit gevraagd is. */
export const toestemmingVan = (gebruikerId) => een('SELECT antwoord, versie, moment FROM toestemmingen WHERE gebruiker_id = ? ORDER BY id DESC LIMIT 1', gebruikerId);

export const moetVragen = (gebruikerId) => toestemmingVan(gebruikerId)?.versie !== VERSIE;

/** Mag Fits nieuwe gezondheidsgegevens bewaren? Een account dat de vraag nog niet kreeg, werkt door zoals het was. */
export const magGezondheid = (gebruikerId) => toestemmingVan(gebruikerId)?.antwoord !== 'nee';

/**
 * Zonder toestemming mag je waarden leegmaken of laten staan, maar niets nieuws invullen.
 * Voor formulieren waar allebei kan (dagregel, weekregel, doelen eten).
 */
export const magWaarden = (gebruikerId, nieuw, oud) => magGezondheid(gebruikerId) || Object.entries(nieuw).every(([k, v]) => v == null || v === oud?.[k]);
export const GEEN_TOESTEMMING = 'Niet bewaard: je gaf geen toestemming voor gezondheidsgegevens. Leegmaken kan wel; toestemming geven doe je onder Account.';

// Formulieren die alleen nieuwe gezondheidsgegevens bewaren. Weghalen mag altijd, ook zonder toestemming.
const ACTIES = {
	'/voeding': ['kcal'],
	'/fotos': ['nieuw']
};
const WEGHALEN = ['weg', 'verwijder'];
// Deze regelen het zelf: daar kun je ook iets mee weghalen of stoppen.
const ZELF = { '/eten': ['water', 'vasten'], '/eten/doelen': ['default'] };

export function slaatGezondheidOp({ request, route, url }) {
	if (request.method !== 'POST' || !route.id) return false;
	const actie = [...url.searchParams.keys()].find((k) => k.startsWith('/'))?.slice(1) ?? 'default';
	if (route.id === '/eten' || route.id.startsWith('/eten/')) return !WEGHALEN.includes(actie) && !ZELF[route.id]?.includes(actie);
	return ACTIES[route.id]?.includes(actie) ?? false;
}
