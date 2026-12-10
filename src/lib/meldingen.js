// Meldingen op je telefoon (webpush), aan de kant van de browser. De server: src/lib/server/meldingen.js.
// Op de iPhone werkt dit alleen als Fits op je beginscherm staat (iOS 16.4 of nieuwer).
const SLEUTEL = 'fits-meldingen';

export const ondersteund = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const staatAan = () => {
	try {
		return localStorage.getItem(SLEUTEL) === 'aan' && Notification.permission === 'granted';
	} catch {
		return false;
	}
};

const verstuur = (body) =>
	fetch('/meldingen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => {
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		return r.json();
	});

const naarBytes = (b64) => {
	const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
	return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** 'niet' (kan hier niet), 'aan', 'uit' of 'geweigerd'. */
export async function status() {
	if (!ondersteund()) return 'niet';
	if (Notification.permission === 'denied') return 'geweigerd';
	const reg = await navigator.serviceWorker.getRegistration();
	const sub = await reg?.pushManager.getSubscription();
	if (!sub || Notification.permission !== 'granted') return 'uit';
	const r = await fetch(`/meldingen?endpoint=${encodeURIComponent(sub.endpoint)}`).then((r) => r.json()).catch(() => null);
	const aan = r ? r.aan : true; // offline: ga uit van wat de telefoon weet
	if (aan) localStorage.setItem(SLEUTEL, 'aan');
	return aan ? 'aan' : 'uit';
}

/** Moet vanuit een tik op een knop (iOS vraagt anders geen toestemming). */
export async function zetAan() {
	if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'geweigerd' : 'uit';
	const reg = await navigator.serviceWorker.ready;
	const { sleutel } = await fetch('/meldingen').then((r) => r.json());
	let sub = await reg.pushManager.getSubscription();
	if (sub && sub.options?.applicationServerKey) {
		// Ander sleutelpaar op de server? Dan opnieuw abonneren.
		const huidig = btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
		if (huidig !== sleutel) {
			await sub.unsubscribe();
			sub = null;
		}
	}
	sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: naarBytes(sleutel) });
	await verstuur({ doe: 'aan', abonnement: sub.toJSON() });
	localStorage.setItem(SLEUTEL, 'aan');
	return 'aan';
}

export async function zetUit() {
	localStorage.removeItem(SLEUTEL);
	const reg = await navigator.serviceWorker.getRegistration();
	const sub = await reg?.pushManager.getSubscription();
	if (sub) {
		await verstuur({ doe: 'uit', endpoint: sub.endpoint }).catch(() => {});
		await sub.unsubscribe().catch(() => {});
	}
	return 'uit';
}

export const testMelding = () => verstuur({ doe: 'test' }).then((r) => r.ok);

// Rusttimer: de server stuurt de melding als de tijd om is. Zonder bereik lukt dat niet; dan blijft het bij het piepje.
export function rustMelding(seconden) {
	if (staatAan()) verstuur({ doe: 'rust', seconden, pad: location.pathname }).catch(() => {});
}
export function stopRustMelding() {
	if (staatAan()) verstuur({ doe: 'stop' }).catch(() => {});
}
