<script>
	// Rusttimer bovenin beeld, over de kop van de training heen; zo blijven de toetsen vrij. Start na elke gelogde set; trilt en piept als de rust erop zit.
	// De tijd telt vanaf de klok, niet per tik: zet je de app even weg of gaat je scherm uit, dan klopt hij
	// als je terugkomt. Hij overleeft ook herladen (bewaard op de telefoon).
	// Staan meldingen aan, dan krijg je ook een melding als de app op de achtergrond is.
	// Staan ze nog uit, dan kun je ze hier aanzetten (of op Account); "Niet nu" onthoudt de telefoon.
	import { onMount } from 'svelte';
	import Cijfers from '#lib/Cijfers.svelte';
	import Meter from '#lib/Meter.svelte';
	import { rustMelding, stopRustMelding, ondersteund, staatAan, zetAan } from '#lib/meldingen.js';

	let { seconden = $bindable(0), totaal = 90, bereik = '', onklaar } = $props();
	let einde = $state(0);
	let over = $state(0);
	let interval;
	const SLEUTEL = 'fits-rust';
	const NIET_NU = 'fits-meldingen-niet-nu';

	// Aanbod om meldingen aan te zetten: alleen waar het kan (iPhone: vanaf het beginscherm).
	let aanbod = $state(false);
	let aanbodTekst = $state('');
	onMount(() => {
		try {
			aanbod = ondersteund() && Notification.permission !== 'denied' && !staatAan() && !localStorage.getItem(NIET_NU);
		} catch {}
	});
	async function meldingenAan() {
		aanbodTekst = '';
		try {
			const r = await zetAan();
			if (r === 'aan') {
				aanbod = false;
				if (einde) rustMelding((einde - Date.now()) / 1000);
			} else aanbodTekst = r === 'geweigerd' ? 'Geweigerd. Aanzetten kan in Instellingen → Meldingen → Fits.' : 'Geen toestemming gekregen.';
		} catch {
			aanbodTekst = 'Dat lukte niet. Heb je verbinding?';
		}
	}
	function nietNu() {
		aanbod = false;
		try {
			localStorage.setItem(NIET_NU, '1');
		} catch {}
	}

	export function start(s, label) {
		totaal = s;
		bereik = label;
		einde = Date.now() + s * 1000;
		bewaar();
		loop();
		rustMelding(s);
	}
	function loop() {
		tik();
		clearInterval(interval);
		interval = setInterval(tik, 250);
	}
	function bewaar() {
		try {
			if (einde) localStorage.setItem(SLEUTEL, JSON.stringify({ einde, totaal, bereik }));
			else localStorage.removeItem(SLEUTEL);
		} catch {}
	}
	onMount(() => {
		try {
			const r = JSON.parse(localStorage.getItem(SLEUTEL) ?? 'null');
			if (r && r.einde > Date.now()) {
				({ einde, totaal, bereik } = r);
				loop();
			}
		} catch {}
		const terug = () => document.visibilityState === 'visible' && einde && tik();
		document.addEventListener('visibilitychange', terug);
		return () => {
			document.removeEventListener('visibilitychange', terug);
			clearInterval(interval);
		};
	});
	function tik() {
		over = Math.max(0, Math.ceil((einde - Date.now()) / 1000));
		seconden = over;
		if (over === 0 && interval) {
			clearInterval(interval);
			interval = null;
			einde = 0;
			bewaar();
			signaal();
			onklaar?.();
		}
	}
	function signaal() {
		try {
			navigator.vibrate?.([180, 80, 180]);
			const ctx = new AudioContext();
			const o = ctx.createOscillator();
			const g = ctx.createGain();
			o.frequency.value = 880;
			g.gain.setValueAtTime(0.12, ctx.currentTime);
			g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
			o.connect(g).connect(ctx.destination);
			o.start();
			o.stop(ctx.currentTime + 0.4);
		} catch {}
	}
	const stop = () => {
		clearInterval(interval);
		interval = null;
		einde = 0;
		bewaar();
		over = 0;
		seconden = 0;
		stopRustMelding();
	};
	const erbij = (s) => {
		einde += s * 1000;
		totaal += s;
		bewaar();
		tik();
		rustMelding((einde - Date.now()) / 1000);
	};
	const mm = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>

{#if einde && over > 0}
	<div class="timer kast" role="timer" aria-live="off">
		<div class="inhoud">
			<div class="lcd scherm">
				<Cijfers tekst={mm(over)} hoogte={34} label="Nog {mm(over)} rust" />
				<span class="zij"><span class="klein">Rust {bereik}</span><Meter waarde={over / totaal} blokjes={16} /></span>
			</div>
			<button class="knop" onclick={() => erbij(15)} aria-label="15 seconden erbij">+15</button>
			<button class="knop primair" onclick={stop}>Door</button>
		</div>
		{#if aanbod}
			<div class="aanbod">
				<span class="klein">{aanbodTekst || 'Melding als je rust erop zit, ook met je scherm uit?'}</span>
				<span class="rij">
					<button class="knop klein stil" onclick={nietNu}>Niet nu</button>
					<button class="knop klein omlijnd" onclick={meldingenAan}>Aanzetten</button>
				</span>
			</div>
		{/if}
	</div>
{/if}

<style>
	.timer {
		position: fixed;
		inset: 0 0 auto;
		z-index: 30;
		border-radius: 0 0 var(--hoek-kast) 0;
		padding: calc(var(--r-2) + env(safe-area-inset-top)) var(--r-2) var(--r-2);
		animation: in var(--gewoon) var(--veer);
	}
	.inhoud { display: grid; grid-template-columns: minmax(0, 1fr) 3.25rem 4.25rem; gap: var(--r-2); align-items: center; max-width: var(--breedte-app); margin-inline: auto; }
	.inhoud .knop { padding: 0; }
	.scherm { display: flex; gap: var(--r-3); align-items: center; padding: 10px 10px 8px; }
	.zij { flex: 1; min-width: 0; display: grid; gap: 4px; line-height: 1.1; font-weight: 600; white-space: nowrap; overflow: hidden; }
	.aanbod { display: flex; justify-content: space-between; align-items: center; gap: var(--r-3); padding-top: var(--r-2); max-width: var(--breedte-app); margin-inline: auto; }
	.aanbod .rij { flex-wrap: nowrap; gap: var(--r-2); }
	@keyframes in { from { transform: translateY(-100%); } }
</style>
