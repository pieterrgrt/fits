<script>
	import { enhance } from '$app/forms';
	import { onMount, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { wachtrij } from '#lib/training/wachtrij.svelte.js';
	import Icoon from '#lib/Icoon.svelte';
	import Figuur from '#lib/figuur/Figuur.svelte';
	import Rekenaar from '#lib/training/Rekenaar.svelte';
	import Cijfers from '#lib/Cijfers.svelte';
	import Rusttimer from '#lib/training/Rusttimer.svelte';
	import VervangKeuze from '#lib/VervangKeuze.svelte';
	import { oefening } from '#lib/oefeningen.js';
	import { gewichtTekst, repsTekst, perGewicht, getal } from '#lib/gewicht.js';
	import { mooi } from '#lib/datum.js';
	import { schijvenPerKant, gebruiktStang, e1rm } from '#lib/groei.js';

	let { data, form } = $props();
	let timer;
	let open = $state(null); // id van het uitgeklapte item
	let uitleg = $state({}); // item-id → animatie tonen
	let vervang = $state(null); // item dat je aan het vervangen bent
	let afrondFout = $state('');
	let verstreken = $state('0:00');

	const items = $derived(data.items.map((it) => ({ ...it, oef: it.slug ? oefening(it.slug) : null })));
	const volgende = $derived(items.find((it) => it.gedaan.length < (it.sets_tijdelijk ?? it.sets)));
	const klaarAantal = $derived(items.filter((it) => it.gedaan.length >= (it.sets_tijdelijk ?? it.sets)).length);
	const totaalSets = $derived(items.reduce((a, it) => a + it.gedaan.length, 0));
	$effect(() => {
		if (open == null && volgende) open = volgende.id;
	});

	// Sets die zonder bereik op de telefoon zijn bewaard, gaan vanzelf naar de server.
	const wachtend = $derived(wachtrij.aantal(data.training.id));
	onMount(() => wachtrij.start(() => invalidateAll()));

	// Scherm aan houden tijdens de training (waar de telefoon dat toestaat).
	onMount(() => {
		let slot = null;
		const vraag = async () => {
			try {
				if (document.visibilityState === 'visible') slot = await navigator.wakeLock?.request('screen');
			} catch {}
		};
		vraag();
		document.addEventListener('visibilitychange', vraag);
		return () => {
			document.removeEventListener('visibilitychange', vraag);
			slot?.release().catch(() => {});
		};
	});

	onMount(() => {
		const begin = new Date(data.training.begin.replace(' ', 'T') + 'Z').getTime();
		const tik = () => {
			const s = Math.max(0, Math.floor((Date.now() - begin) / 1000));
			verstreken = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
		};
		tik();
		const i = setInterval(tik, 1000);
		return () => clearInterval(i);
	});

	function rustNa(it, nr) {
		const [a, b] = it.oef?.rust ?? [60, 60];
		const laatste = nr >= (it.sets_tijdelijk ?? it.sets);
		timer?.start(b, a === b ? `${a} sec` : `${a}–${b} sec`);
		if (laatste) {
			const i = items.findIndex((x) => x.id === it.id);
			const nieuw = items.slice(i + 1).find((x) => x.gedaan.length < (x.sets_tijdelijk ?? x.sets));
			if (nieuw) {
				open = nieuw.id;
				// De volgende oefening bovenaan in beeld, onder de rusttimer.
				tick().then(() => document.getElementById(`oef-${nieuw.id}`)?.scrollIntoView({ block: 'start' }));
			}
		}
	}
	// Welke set staat op de rekenmachine: de set die je op de bon aantikt, anders de eerste die nog niet gedaan is.
	// Een set die nog op de telefoon wacht, telt als gedaan.
	let gekozen = $state({}); // item-id → setnummer
	const setLijst = (it, sets) =>
		Array.from({ length: Math.max(sets, it.gedaan.length) }, (_, i) => {
			const nr = i + 1;
			const s = it.gedaan.find((x) => x.nr === nr);
			const w = wachtrij.voor(data.training.id, it.id, nr);
			// Hoger geschat maximum dan ooit op deze oefening: een record.
			const record = !!s && it.oef?.meet !== 'sec' && it.beste > 0 && e1rm(s.gewicht, s.reps) > it.beste + 0.01;
			return { nr, s, w, regel: w ? { gewicht: w.gewicht, reps: w.reps, rir: w.rir } : s, record };
		});
	const schijven = (it) => {
		if (!it.slug || !gebruiktStang(it.slug) || it.eenheid !== 'kg' || !(it.gewicht > data.stang)) return null;
		return schijvenPerKant(it.gewicht, data.stang);
	};
	const standaard = (it) => (it.gewicht === 0 && it.oef?.stap !== 'machine' ? '' : it.gewicht);
</script>

<header class="kop">
	<a href="/" class="knop stil vierkant" aria-label="Terug naar vandaag"><Icoon naam="terug" /></a>
	<div class="stapel krap midden">
		<h1>{data.training.titel}</h1>
		<span class="label">{klaarAantal} van {items.length} oefeningen, {totaalSets} sets</span>
	</div>
	<span class="klok lcd"><Cijfers tekst={verstreken} hoogte={26} label="Verstreken tijd: {verstreken}" /></span>
</header>

<main class="app stapel">
	{#if form?.fout}<p class="melding fout">{form.fout}</p>{/if}
	{#if wachtend}
		<p class="melding geel">{wachtend} {wachtend === 1 ? 'set staat' : 'sets staan'} op je telefoon en {wachtend === 1 ? 'gaat' : 'gaan'} naar de server zodra je bereik hebt.{#if wachtrij.bezig} Bezig…{/if}</p>
	{/if}
	{#if wachtrij.fout}<p class="melding fout">{wachtrij.fout}</p>{/if}

	{#if data.training.licht}
		<p class="melding blauw"><span><strong>Lichte week.</strong> Zelfde gewichten, de helft van de sets, en hou in elke set 3 reps over. Zo herstellen je gewrichten en zenuwstelsel; volgende week ga je sterker verder.</span></p>
	{/if}

	{#if data.dag?.warmup}
		<details class="kaart warmup">
			<summary class="rij uiteen"><span class="rij"><Icoon naam="vlam" /> <strong>Warming-up</strong></span><span class="klein gedempt">5 min</span></summary>
			<p class="rustig" style="margin-top: var(--r-3)">{data.dag.warmup.tekst}</p>
			<div class="raster twee">
				{#each data.dag.warmup.items as w}
					{@const o = oefening(w.slug)}
					<a href="/oefeningen/{w.slug}" class="kaart hoog" style="padding: var(--r-2)">
						<Figuur anim={o.anim} klein label={o.naam} />
						<span class="klein"><strong>{o.kort}</strong> · {w.tekst}</span>
					</a>
				{/each}
			</div>
		</details>
	{/if}

	{#each items as it, n (it.id + (it.slug ?? ""))}
		{@const sets = it.sets_tijdelijk ?? it.sets}
		{@const af = it.gedaan.length >= sets}
		{@const sec = it.oef?.meet === 'sec'}
		<section class="kaart oefening" id="oef-{it.id}" class:af class:open={open === it.id}>
			<button class="koptekst" onclick={() => (open = open === it.id ? null : it.id)} aria-expanded={open === it.id}>
				<span class="nummer" class:oranje={af}>{#if af}<Icoon naam="vink" grootte={18} />{:else}{n + 1}{/if}</span>
				<span class="stapel krap" style="gap: 2px; text-align: left">
					<span class="naam">{it.wissel ? 'Wisselslot' : ''}{it.wissel && it.oef ? ' · ' : ''}{it.oef?.naam ?? ''}{#if it.uit}<span class="chip omlijnd uit">uit {it.uit}</span>{/if}</span>
					<span class="klein gedempt">
						{sets} × {it.reps_min}{it.reps_max !== it.reps_min ? '–' + it.reps_max : ''}{sec ? ' sec' : ''} ·
						{it.gewicht ? gewichtTekst(it) : it.gewicht === 0 ? 'lichaamsgewicht' : 'zoek gewicht'}
						{#if it.gedaan.length}· {repsTekst(it.gedaan)}{/if}
					</span>
				</span>
				<span class="gedempt"><Icoon naam={open === it.id ? 'min' : 'plus'} grootte={18} /></span>
			</button>

			{#if open === it.id}
				<div class="stapel inhoud">
					{#if it.wissel && !it.slug}
						<p class="rustig" style="margin:0">Probeer een nieuw apparaat. Kies er één voor deze week:</p>
						<div class="raster twee">
							{#each it.opties as optie}
								{@const o = oefening(optie.slug)}
								<form method="POST" action="?/kies" use:enhance>
									<input type="hidden" name="item" value={it.id} />
									<input type="hidden" name="slug" value={optie.slug} />
									<button class="kaart hoog keuze">
										<Figuur anim={o.anim} klein speelt={false} label={o.naam} />
										<span class="klein"><strong>{o.naam}</strong>{optie.hint ? ` · ${optie.hint}` : ''}</span>
									</button>
								</form>
							{/each}
						</div>
					{:else}
						{#if it.gewicht == null}
							<p class="melding">Zoek je gewicht: begin licht en bouw per set op tot je in de eerste set ongeveer {it.reps_min} haalt. Zondag zet je dat gewicht vast.</p>
						{:else if it.advies?.soort === 'zwaarder'}
							<p class="melding"><span><strong>Klaar voor zwaarder.</strong> Zondag pas je het gewicht aan, niet nu in de gym.</span></p>
						{/if}
						{#if it.vervangt}
							<form method="POST" action="?/terug" class="melding geel rij uiteen" use:enhance>
								<span>Vandaag in plaats van <strong>{oefening(it.vervangt)?.naam}</strong>. Je schema blijft zoals het was.</span>
								<input type="hidden" name="id" value={it.id} />
								<button class="knop klein stil">Terugzetten</button>
							</form>
						{/if}
						{#if it.notitie}<p class="klein gedempt" style="margin:0">{it.notitie}</p>{/if}

						{#if schijven(it)}
							{@const p = schijven(it)}
							<p class="klein schijven" style="margin:0">
								<span class="gedempt">Per kant op de stang van {getal(data.stang)} kg:</span>
								{#each p as kg}<span class="schijf" style="--d: {0.9 + Math.sqrt(kg) * 0.18}rem">{getal(kg)}</span>{/each}
							</p>
						{/if}
						{@const lijst = setLijst(it, sets)}
						{@const klare = lijst.filter((x) => x.regel)}
						{@const nr = gekozen[it.id] ?? lijst.find((x) => !x.regel)?.nr}
						{#if nr}
							{#key nr + '-' + (lijst[nr - 1]?.s?.id ?? 'x')}
								<Rekenaar
									training={data.training.id}
									item={it}
									{nr}
									{sec}
									totaal={lijst.length}
									aantalGedaan={klare.length}
									gedaan={lijst[nr - 1]?.s}
									doelReps={it.doel[nr - 1]}
									vorige={it.vorige?.sets[nr - 1]}
									standaardGewicht={lijst[nr - 2]?.regel?.gewicht ?? standaard(it)}
									onopgeslagen={(n) => {
										delete gekozen[it.id];
										rustNa(it, n);
									}}
								/>
							{/key}
						{/if}
						{#if klare.length}
							<ol class="bon" aria-label="Gedane sets">
								{#each klare as x (x.nr)}
									<li>
										<button type="button" aria-pressed={nr === x.nr} onclick={() => (gekozen[it.id] = gekozen[it.id] === x.nr ? undefined : x.nr)}>
											<span><span class="verborgen">Set </span>{x.nr}</span>
											<strong>{x.regel.gewicht != null && x.regel.gewicht !== '' && Number(x.regel.gewicht) !== 0 ? `${typeof x.regel.gewicht === 'string' ? x.regel.gewicht : getal(x.regel.gewicht)} ${it.eenheid} × ` : ''}{x.regel.reps}{sec ? ' sec' : ''}</strong>
											<span class="kant">{x.record ? 'record' : x.w ? 'op telefoon' : x.regel.rir != null && x.regel.rir !== '' ? `nog ${Number(x.regel.rir) >= 2 ? '2+' : x.regel.rir} over` : ''}<span class="verborgen">, aanpassen</span></span>
										</button>
									</li>
								{/each}
							</ol>
						{/if}
						<div class="rij uiteen info">
							<div class="stapel krap" style="gap: 2px">
								{#if it.vorige}
									<span class="klein"><span class="gedempt">Vorige keer ({mooi(it.vorige.datum)}):</span> {#each perGewicht(it.vorige.sets) as groep, i}{i ? ' · ' : ''}<strong class="tnum">{groep.reps}</strong>{groep.gewicht != null ? ` op ${getal(groep.gewicht)}` : ''}{/each}</span>
								{:else}
									<span class="klein gedempt">Eerste keer op dit schema.</span>
								{/if}
								<span class="klein"><span class="gedempt">Doel vandaag:</span> <strong class="accent tnum">{it.doel.join('/')}</strong></span>
							</div>
							<div class="rij" style="gap: var(--r-1); justify-content: flex-end">
								<button class="knop klein omlijnd" onclick={() => (uitleg[it.id] = !uitleg[it.id])}><Icoon naam="uitleg" grootte={16} /> Hoe?</button>
								{#if !it.wissel}<button class="knop klein omlijnd" onclick={() => (vervang = it)}><Icoon naam="wissel" grootte={16} /> Vervang</button>{/if}
							</div>
						</div>

						{#if uitleg[it.id]}
							<div class="uitleg kaart hoog">
								<Figuur anim={it.oef.anim} label={it.oef.naam} />
								<ol class="klein stappen">{#each it.oef.uitvoering as s}<li>{s}</li>{/each}</ol>
								<a class="klein" href="/oefeningen/{it.slug}">Alles over {it.oef.kort} →</a>
							</div>
						{/if}
						<p class="klein gedempt" style="margin:0">
							Rust {it.oef.rust[0]}{it.oef.rust[0] !== it.oef.rust[1] ? '–' + it.oef.rust[1] : ''} sec ·
							{it.oef.soort === 'compound' ? 'altijd 1–2 reps over, ook in de laatste set' : 'laatste set mag tot 0 over'}
						</p>
					{/if}
				</div>
			{/if}
		</section>
	{/each}

	<section class="kaart stapel">
		<h2>Afronden</h2>
		<form method="POST" action="?/afronden" class="stapel" onsubmit={(e) => {
			if (wachtend || !navigator.onLine) {
				e.preventDefault();
				afrondFout = 'Wacht tot je bereik hebt: eerst moeten je sets naar de server. Daarna kun je afronden.';
				wachtrij.verstuur();
			}
		}}>
			{#if afrondFout}<p class="melding geel" style="margin:0">{afrondFout}</p>{/if}
			<label class="veld"><span>Gedaan op</span><input type="date" name="datum" value={data.training.datum} min={data.vroegst} max={data.vandaag} required /><small>Voer je een training van een andere dag in? Kies die dag.</small></label>
			<label class="veld"><span>Notitie</span><textarea name="notitie" placeholder="Bv. bench bovenkant gehaald → zondag naar 52,5"></textarea></label>
			<fieldset class="stapel krap tweeuur">
				<legend class="label">Twee-uursoptie (na de gym)</legend>
				<label class="vinkje"><input type="radio" name="extra" value="" checked /> Geen</label>
				<label class="vinkje"><input type="radio" name="extra" value="A" /> <span><strong>A</strong> · +30 min volume: 2 extra oefeningen uit het wisselslot, 3 sets (max 2× per week)</span></label>
				<label class="vinkje"><input type="radio" name="extra" value="B" /> <span><strong>B</strong> · +30–40 min cardio: zwemmen of zone 2 (niet de dag voor of na legs)</span></label>
				<label class="vinkje"><input type="radio" name="extra" value="C" /> <span><strong>C</strong> · +20 min core en mobility</span></label>
			</fieldset>
			<button class="knop primair groot vol-breed">Training afronden <Icoon naam="vink" /></button>
		</form>
		{#if totaalSets === 0}
			<form method="POST" action="?/stoppen"><button class="knop stil vol-breed">Toch niet trainen</button></form>
		{/if}
	</section>
</main>

<Rusttimer bind:this={timer} />

{#if vervang}
	<VervangKeuze slug={vervang.slug} actie="?/vervang" velden={{ id: vervang.id }} vandaag sluit={() => (vervang = null)} />
{/if}

<style>
	.uit { margin-left: var(--r-2); vertical-align: middle; font-size: var(--maat-xs); }
	.kop {
		position: sticky;
		top: 0;
		z-index: 10;
		display: grid;
		grid-template-columns: 2.75rem 1fr auto;
		align-items: center;
		gap: var(--r-2);
		padding: calc(var(--r-2) + env(safe-area-inset-top)) var(--r-4) var(--r-2) var(--r-2);
		background: var(--achtergrond);
		border-bottom: 2px solid var(--lijn-sterk);
	}
	.kop .midden { gap: 1px; }
	.kop h1 { font-size: var(--maat-l); }
	.klok { padding: 9px 10px 7px; }
	/* Bon uit de printer: wat je al gedaan hebt. Tik op een regel om hem te verbeteren. */
	.bon {
		list-style: none; margin: calc(-1 * var(--r-4) - 2px) var(--r-5) 0; padding: var(--r-3) 0 10px;
		background: var(--papier); color: var(--papier-inkt);
		--focus: var(--papier-inkt);
		clip-path: polygon(0 0, 100% 0, 100% calc(100% - 6px), 96% 100%, 92% calc(100% - 6px), 88% 100%, 84% calc(100% - 6px), 80% 100%, 76% calc(100% - 6px), 72% 100%, 68% calc(100% - 6px), 64% 100%, 60% calc(100% - 6px), 56% 100%, 52% calc(100% - 6px), 48% 100%, 44% calc(100% - 6px), 40% 100%, 36% calc(100% - 6px), 32% 100%, 28% calc(100% - 6px), 24% 100%, 20% calc(100% - 6px), 16% 100%, 12% calc(100% - 6px), 8% 100%, 4% calc(100% - 6px), 0 100%);
	}
	.bon button {
		appearance: none; border: 0; background: none; color: inherit; font: inherit; font-size: var(--maat-s); font-variant-numeric: tabular-nums;
		display: grid; grid-template-columns: 1.25rem 1fr auto; gap: var(--r-2); align-items: center; width: 100%; min-height: 2.75rem; padding: 0 var(--r-3); text-align: left; cursor: pointer;
	}
	.bon li + li { border-top: 1px dashed #a5a8a2; }
	.bon button:focus-visible { outline-offset: -4px; }
	.bon button[aria-pressed='true'] { background: var(--papier-inkt); color: var(--papier); }
	.bon strong { font-size: var(--maat-m); }
	.app { padding-top: var(--r-4); padding-bottom: 8rem; }
	.oefening { padding: 0; overflow: hidden; scroll-margin-top: calc(4.75rem + env(safe-area-inset-top)); }
	.oefening.af:not(.open) { background: transparent; }
	.koptekst {
		all: unset;
		box-sizing: border-box;
		width: 100%;
		display: grid;
		grid-template-columns: 2.25rem 1fr auto;
		gap: var(--r-3);
		align-items: center;
		padding: var(--r-3) var(--r-4);
		cursor: pointer;
	}
	.koptekst:focus-visible { outline: 3px solid var(--focus); outline-offset: -2px; }
	.nummer {
		width: 2.25rem; height: 2.25rem; border-radius: var(--hoek-s);
		display: grid; place-items: center;
		background: var(--vlak-hoog);
		font-family: var(--letter-display); font-stretch: var(--breed); font-weight: 700;
	}
	.nummer.oranje { background: var(--accent); color: var(--op-accent); }
	.naam { font-weight: 700; }
	.inhoud { padding: 0 var(--r-2) var(--r-3); }
	.inhoud > :global(:not(.kast, .bon, .uitleg)) { margin-inline: var(--r-2) !important; }
	.info { align-items: flex-start; }
	.uitleg { display: grid; gap: var(--r-3); }
	.stappen { margin: 0; padding-left: 1.2rem; display: grid; gap: var(--r-1); color: var(--tekst-rustig); }
	.keuze { all: unset; box-sizing: border-box; display: flex; flex-direction: column; gap: var(--r-2); padding: var(--r-2); border-radius: var(--hoek-m); background: var(--vlak-hoog); border: 1px solid var(--lijn); cursor: pointer; width: 100%; }
	.keuze:hover { border-color: var(--accent); }
	.warmup summary { list-style: none; }
	.schijven { display: flex; flex-wrap: wrap; align-items: center; gap: var(--r-1); }
	.schijf {
		display: inline-grid; place-items: center; min-width: var(--d); height: var(--d); padding: 0 0.3rem;
		border-radius: 999px; background: var(--vlak-hoog); border: 2px solid var(--lijn-sterk);
		font-family: var(--letter-display); font-weight: 700; font-size: var(--maat-xs);
	}
	.tweeuur { border: 0; padding: 0; margin: 0; }
	.tweeuur .vinkje { align-items: flex-start; }
</style>
