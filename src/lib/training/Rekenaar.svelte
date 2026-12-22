<script>
	// Rekenmachine voor één set: gewicht en reps op het lcd, cijfertoetsen, hoeveel je nog had gekund, en opslaan.
	// Tik op Gewicht of Keer in het lcd; de toetsen werken op wat gekozen is. Een toetsenbord werkt ook.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { wachtrij } from './wachtrij.svelte.js';
	import Cijfers from '#lib/Cijfers.svelte';
	import Bandje from './Bandje.svelte';

	let { training, item, nr, gedaan = null, doelReps, vorige = null, standaardGewicht, totaal = 1, aantalGedaan = 0, sec = false, onopgeslagen } = $props();

	// Beginwaarden; daarna houdt de rij zijn eigen invoer bij (de rij wordt opnieuw gemaakt als de set verandert).
	// Een set die nog op de telefoon wacht, telt als gedaan.
	const wacht = $derived(wachtrij.voor(training, item.id, nr));
	const b = untrack(() => {
		const w = wachtrij.voor(training, item.id, nr);
		const g = w ? { gewicht: w.gewicht, reps: Number(w.reps), rir: w.rir === '' ? '' : Number(w.rir) } : gedaan;
		// Gewicht met een komma tonen (52,5); de server leest komma en punt.
		const gw = g?.gewicht ?? standaardGewicht ?? '';
		return { g: gw === '' || gw == null ? '' : String(gw).replace('.', ','), r: g?.reps ?? doelReps ?? item.reps_min, i: g?.rir ?? '' };
	});
	let gewicht = $state(b.g);
	let reps = $state(b.r);
	let rir = $state(b.i);
	let bezig = $state(false);
	let fout = $state('');
	const klaar = $derived(!!gedaan || !!wacht);
	// Na het opslaan schuift de pagina door naar de volgende set; onthoud welke dit was.
	const deze = untrack(() => nr);

	let veld = $state('reps');
	let vers = $state(true); // het eerste cijfer vervangt wat er stond
	const kiesVeld = (v) => {
		veld = v;
		vers = true;
	};
	const naarGetal = (s) => Number(String(s).replace(',', '.')) || 0;
	const stap = $derived(veld === 'reps' ? (sec ? 5 : 1) : item.eenheid === 'lbs' ? 5 : 2.5);
	function typ(c) {
		const nu = vers ? '' : String(veld === 'reps' ? reps : gewicht);
		const nieuw = c === ',' && !nu ? '0,' : nu === '0' && c !== ',' ? c : nu + c;
		if (veld === 'reps' ? !/^\d{1,3}$/.test(nieuw) : !/^[-–]?\d{1,3}(,\d{0,2})?$/.test(nieuw)) return;
		if (veld === 'reps') reps = nieuw;
		else gewicht = nieuw;
		vers = false;
	}
	function wis() {
		const nu = String(veld === 'reps' ? reps : gewicht).slice(0, -1);
		if (veld === 'reps') reps = nu;
		else gewicht = nu === '-' || nu === '–' ? '' : nu;
		vers = false;
	}
	function bijstellen(n) {
		if (veld === 'reps') reps = Math.max(0, naarGetal(reps) + n);
		else {
			// Onder nul alleen bij oefeningen met lichaamsgewicht: dat is hulp (–20 kg).
			const g = naarGetal(String(gewicht).replace('–', '-')) + n;
			gewicht = String(item.oef?.stap === 'lichaam' ? g : Math.max(0, g)).replace('.', ',');
		}
		vers = true;
	}
	function toetsenbord(e) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (/^\d$/.test(e.key)) typ(e.key);
		else if (e.key === ',' || e.key === '.') typ(',');
		else if (e.key === 'Backspace') wis();
		else if (e.key === '+') bijstellen(stap);
		else if (e.key === '-') bijstellen(-stap);
		else return;
		e.preventDefault();
	}
	const eenheid = $derived(sec ? 'Seconden' : 'Keer');
	const nl = (n) => String(n).replace('.', ',');
	const opTelefoon = (cancel) => {
		wachtrij.bewaar({ training, item: item.id, nr, gewicht: String(gewicht ?? ''), reps: String(reps), rir: String(rir ?? '') });
		cancel?.();
		bezig = false;
		onopgeslagen?.(deze);
	};
</script>

<form
	method="POST"
	action="?/set"
	class="kast rekenaar"
	onkeydown={toetsenbord}
	use:enhance={({ cancel }) => {
		fout = '';
		// Geen bereik: meteen op de telefoon bewaren, dan kun je door.
		if (!navigator.onLine) return opTelefoon(cancel);
		bezig = true;
		return async ({ result, update }) => {
			bezig = false;
			if (result.type === 'error') opTelefoon();
			else if (result.type === 'failure') fout = result.data?.fout ?? 'Niet opgeslagen';
			else {
				await update({ reset: false });
				onopgeslagen?.(deze);
			}
		};
	}}
>
	<input type="hidden" name="item" value={item.id} />
	<input type="hidden" name="nr" value={nr} />
	<input type="hidden" name="rir" value={rir} />
	<input type="hidden" name="gewicht" value={gewicht} />
	<input type="hidden" name="reps" value={reps} />

	<div class="scherm lcd">
		<button type="button" class="veldknop" aria-pressed={veld === 'gewicht'} onclick={() => kiesVeld('gewicht')} aria-label="Gewicht: {gewicht === '' ? 'niet ingevuld' : `${gewicht} ${item.eenheid}`}">
			<span class="kop">Gewicht in {item.per_stuk ? '2 × ' : ''}{item.eenheid}</span>
			<Cijfers tekst={gewicht === '' ? '-' : gewicht} hoogte={48} plaatsen={3} />
		</button>
		<button type="button" class="veldknop rechts" aria-pressed={veld === 'reps'} onclick={() => kiesVeld('reps')} aria-label="{eenheid}: {reps}">
			<span class="kop">{eenheid}</span>
			<Cijfers tekst={reps} hoogte={48} plaatsen={2} />
		</button>
		<span class="regel"><span>Set {nr} van {totaal}</span>{#if vorige}<span>Vorige {vorige.gewicht ? `${nl(vorige.gewicht)} × ` : ''}{vorige.reps}</span>{/if}{#if doelReps}<span>Doel {doelReps}{sec ? ' s' : ''}</span>{/if}</span>
	</div>
	<span class="verborgen" aria-live="polite">{veld === 'reps' ? `${reps} ${eenheid.toLowerCase()}` : `${gewicht} ${item.eenheid}`}</span>

	<Bandje gedaan={aantalGedaan} {totaal} />

	<div class="over" role="group" aria-label="Hoeveel reps had je nog gekund?">
		<span>Nog over</span>
		{#each [0, 1, 2] as r}
			<button type="button" class="knop" class:gekozen={rir === r} aria-pressed={rir === r} onclick={() => (rir = rir === r ? '' : r)}>{r === 2 ? '2+' : r}</button>
		{/each}
	</div>

	<div class="toetsen">
		{#each ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', 'wis', ',', '0', 'veld'] as k}
			{#if k === '+' || k === '-'}
				<button type="button" class="knop donker" onclick={() => bijstellen(k === '+' ? stap : -stap)} aria-label="{nl(stap)} {k === '+' ? 'meer' : 'minder'}">{k === '+' ? '+' : '−'}{nl(stap)}</button>
			{:else if k === 'wis'}
				<button type="button" class="knop donker" onclick={wis} aria-label="Laatste cijfer wissen">Wis</button>
			{:else if k === 'veld'}
				<button type="button" class="knop donker breed" onclick={() => kiesVeld(veld === 'reps' ? 'gewicht' : 'reps')}>Naar {veld === 'reps' ? 'gewicht' : eenheid.toLowerCase()}</button>
			{:else}
				<button type="button" class="knop cijfer" onclick={() => typ(k)} disabled={k === ',' && veld === 'reps'} aria-label={k === ',' ? 'Komma' : undefined}>{k}</button>
			{/if}
		{/each}
	</div>

	{#if wacht}<p class="wacht">Deze set staat op je telefoon en wordt verstuurd zodra er bereik is.</p>{/if}
	{#if fout}<p class="melding fout" role="alert">{fout}</p>{/if}
	<button class="knop primair groot vol-breed" disabled={bezig || reps === ''}>Set {nr} {klaar ? 'bijwerken' : 'klaar'}</button>
</form>

<style>
	.rekenaar { display: grid; gap: 8px; }
	.rekenaar .knop { min-height: 2.75rem; }
	.rekenaar .groot { min-height: 3.5rem; }
	.scherm { display: grid; grid-template-columns: 1fr auto; gap: 0 var(--r-2); padding: 7px 8px 8px; }
	.veldknop {
		appearance: none; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
		display: grid; justify-items: end; gap: 5px; padding: 4px 8px 6px; border-radius: 2px; min-width: 0; touch-action: manipulation;
	}
	.kop { font-size: var(--maat-xs); font-weight: 600; justify-self: start; white-space: nowrap; }
	.rechts { min-width: 6.75rem; }
	/* Gekozen veld: kader in lcd-inkt, met de aanduiding omgekeerd. */
	.veldknop[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--lcd-inkt); }
	.veldknop[aria-pressed='true'] .kop { background: var(--lcd-inkt); color: var(--lcd); padding: 0 5px; margin-left: -3px; }
	.regel { grid-column: 1 / -1; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0 var(--r-2); padding: 4px 8px 0; white-space: nowrap; font-size: var(--maat-s); font-weight: 600; }
	.over { display: grid; grid-template-columns: auto repeat(3, 1fr); gap: 7px; align-items: center; font-size: var(--maat-s); font-weight: 600; }
	.over > span { padding-right: var(--r-1); }
	.toetsen { display: grid; grid-template-columns: repeat(3, 1fr) 1.15fr; gap: 5px 7px; }
	.toetsen .knop { padding: 0; }
	.cijfer { font-size: 1.375rem; font-weight: 700; }
	.breed { grid-column: span 2; }
	.toetsen .donker { --knop-vlak: #5a6168; --knop-tekst: #fff; --knop-rand: #1f2225; }
	.over .gekozen { --knop-vlak: var(--oranje); --knop-tekst: var(--op-oranje); --knop-rand: var(--oranje-rand); transform: translateY(3px); box-shadow: 0 1px 0 var(--knop-rand); }
	.wacht { margin: 0; font-size: var(--maat-s); }
	.melding { margin: 0; background: #f6d4da; color: #6d0a24; }
</style>
