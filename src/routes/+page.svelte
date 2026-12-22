<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Icoon from '#lib/Icoon.svelte';
	import Cijfers from '#lib/Cijfers.svelte';
	import Meter from '#lib/Meter.svelte';
	import { DAGEN, DAGEN_KORT, mooi, weeknummer, weekdag, hoeLang, plusDagen } from '#lib/datum.js';
	import { gewichtTekst, getal } from '#lib/gewicht.js';
	import { MANIEREN } from '#lib/weekplan.js';
	import { optellen, rondMinuten } from '#lib/trainingsduur.js';

	let { data, form } = $props();

	const wd = $derived(weekdag(data.datum));
	const gymDagen = $derived(data.weekschema.filter((d) => d.soort === 'gym').length);
	const eiwitDoel = $derived(data.etenDoelen.eiwit);
	// Eiwit uit het eetdagboek; oude dagen zonder dagboek: wat je toen met de hand invulde.
	const eiwitVandaag = $derived(data.eten.eiwit || data.dagregel.eiwit || 0);
	const cardio = $derived(data.week.activiteiten.length);
	const isBeen = (d) => d?.code?.startsWith('legs');
	const geenCardio = $derived(isBeen(data.gisteren) || isBeen(data.morgen));
	let opgeslagen = $state(false);

	// Weinig tijd: kies bij de start een kortere versie (0 = alles).
	let tijd = $state(0);
	const kort = $derived(data.korter.find((k) => k.minuten === tijd));
	const aantalOef = $derived(data.dag?.items?.filter((it) => setsVan(it) > 0).length ?? 0);
	const aantalSets = $derived(data.dag?.items?.reduce((a, it) => a + setsVan(it), 0) ?? 0);
	const setsVan = (it) => (kort ? (kort.perItem[it.id] ?? 0) : (it.sets_tijdelijk ?? it.sets));

	// Andere training vandaag: welke, en wat er met de rest van de week gebeurt.
	const vanaf = $derived(wd - 1);
	const gymKeuzes = $derived(data.weekschema.filter((d) => d.soort === 'gym' && d.id !== data.dag?.id));
	let keuze = $state(null);
	let manier = $state('combineer');
	let andersOpen = $state(false);
	$effect(() => {
		if (form?.andersFout) andersOpen = true;
	});
	// Gemiste dag (deze week, of vlak ervoor over het weekend heen)? Dan staat die voorop, om te combineren met vandaag.
	const combi = (id) => data.combinaties.find((c) => c.dagId === id);
	const gekozen = $derived(gymKeuzes.find((d) => d.id === keuze) ?? gymKeuzes.find((d) => combi(d.id)) ?? gymKeuzes[0]);
	const planNu = $derived(data.weekplan.map((x) => x.dag?.id ?? null));
	const later = (id) => planNu.findIndex((x, i) => i > vanaf && x === id);
	// Omwisselen kan alleen met een training die later deze week nog komt; combineren alleen met een gemiste.
	const kanWissel = $derived(!!gekozen && later(gekozen.id) >= 0);
	const voorstel = $derived(gekozen && combi(gekozen.id));
	const standaardManier = (id) => (combi(id) ? 'combineer' : later(id) >= 0 ? 'wissel' : 'schuif');
	$effect(() => {
		if ((manier === 'combineer' && !voorstel) || (manier === 'wissel' && !kanWissel)) manier = gekozen ? standaardManier(gekozen.id) : 'schuif';
	});
	const gemistOp = (c) => DAGEN[weekdag(c.datum) - 1];
	// Combinatie zelf aanpassen: per gemiste dag welke oefeningen met hoeveel sets (id → sets, 0 = niet).
	let eigen = $state({});
	const keuzeSets = $derived(voorstel ? (eigen[voorstel.dagId] ?? Object.fromEntries(voorstel.opties.map((o) => [o.id, o.sets]))) : {});
	const zet = (id, sets) => (eigen[voorstel.dagId] = { ...keuzeSets, [id]: sets });
	const inCombi = $derived(voorstel ? voorstel.opties.filter((o) => keuzeSets[o.id] > 0).map((o) => ({ ...o, sets: keuzeSets[o.id] })) : []);
	const erbij = $derived(voorstel ? voorstel.opties.filter((o) => !(keuzeSets[o.id] > 0)) : []);
	const bewerkt = $derived(!!voorstel && voorstel.opties.some((o) => (keuzeSets[o.id] ?? 0) !== o.sets));
	const combiSets = $derived(inCombi.reduce((a, o) => a + o.sets, 0));
	const combiDuur = $derived(optellen(inCombi));
	const metInhaal = $derived(inCombi.some((o) => o.bron === 'inhaal'));
	const minderVandaag = $derived(
		voorstel
			? [
					...voorstel.opties
						.filter((o) => o.bron === 'vandaag' && (keuzeSets[o.id] ?? 0) < o.schema)
						.map((o) => (keuzeSets[o.id] ? `${o.naam} ${o.schema} → ${keuzeSets[o.id]} sets` : `${o.naam} valt weg`)),
					...voorstel.ingeleverd.filter((x) => !x.slug).map((x) => `${x.naam} valt weg`)
				]
			: []
	);
	const nietIngehaald = $derived(
		voorstel
			? [
					...erbij.filter((o) => o.bron === 'inhaal').map((o) => `${o.naam} (${o.sets > 0 ? 'weggehaald' : o.reden})`),
					...voorstel.overgeslagen.filter((x) => !x.kan).map((x) => `${x.naam} (${x.reden})`)
				]
			: []
	);
	const gevolg = $derived.by(() => {
		if (!gekozen || !MANIEREN[manier]) return [];
		const nieuw = MANIEREN[manier](planNu, vanaf, gekozen.id);
		const naam = (id) => data.weekschema.find((d) => d.id === id);
		return nieuw
			.map((id, i) => ({ i, id }))
			.filter(({ i, id }) => i > vanaf && id !== planNu[i])
			.map(({ i, id }) => `${DAGEN_KORT[i]} ${naam(id)?.soort === 'rust' ? 'rust' : (naam(id)?.titel ?? 'vrij')}`);
	});
	const aangepast = $derived(data.weekplan.some((x, i) => i >= vanaf && x.gewisseld));
</script>

<main class="app stapel ruim">
	<header class="paginakop">
		<span class="label">{DAGEN[wd - 1]} {mooi(data.datum)}, week {weeknummer(data.datum)}</span>
		{#if page.url.searchParams.has('welkom')}
			<h1>Welkom, {page.data.gebruiker.naam.split(' ')[0]}</h1>
			<p class="rustig">Je schema staat klaar met je startgewichten. Vul hieronder je lichaamsgewicht in, dan rekent Fits je eiwit uit.</p>
		{:else if data.dag?.soort === 'rust'}
			<h1>Rustdag</h1>
		{:else}
			<h1>{data.dag?.titel ?? 'Vrij'}</h1>
			{#if data.dag?.focus}<p class="focus">{data.dag.focus}</p>{/if}
		{/if}
	</header>

	<!-- Hoofdkaart: wat je vandaag doet -->
	{#if data.open}
		<a class="kaart vol held" href="/training/{data.open.id}">
			<span class="label">Bezig</span>
			<span class="display groot">{data.open.titel}</span>
			<span class="rij">Ga verder met je training <Icoon naam="pijl" /></span>
		</a>
	{:else if data.dag?.soort === 'rust'}
		<a class="kaart vol held" href="/zondag">
			<span class="label">10 minuten</span>
			<span class="display groot">Progressiecheck</span>
			<span class="rij">Gewichten bijstellen, wisselslot kiezen, weekregel <Icoon naam="pijl" /></span>
		</a>
	{:else if data.dag}
		<section class="kast held-gym" aria-label="Training van vandaag">
			<div class="lcd scherm">
				<div><span>Oefeningen</span><Cijfers tekst={aantalOef} hoogte={46} plaatsen={2} label={String(aantalOef)} /></div>
				<div><span>Sets</span><Cijfers tekst={aantalSets} hoogte={46} plaatsen={2} label={String(aantalSets)} /></div>
				<div><span>Minuten</span><Cijfers tekst={kort?.minuten ?? data.minuten ?? '-'} hoogte={46} plaatsen={3} label={String(kort?.minuten ?? data.minuten ?? 'onbekend')} /></div>
				{#if data.gedaanVandaag}<p>Vandaag al gedaan</p>{/if}
			</div>
			<form method="POST" action="?/start" class="stapel krap">
				<input type="hidden" name="dag" value={data.dag.id} />
				{#if data.korter.length}
					<div class="tijden" role="radiogroup" aria-label="Hoeveel tijd heb je?">
						<label class="chip" class:gekozen={tijd === 0}><input type="radio" name="minuten" value={0} bind:group={tijd} class="verborgen" />Alles</label>
						{#each data.korter as k}
							<label class="chip" class:gekozen={tijd === k.minuten}><input type="radio" name="minuten" value={k.minuten} bind:group={tijd} class="verborgen" />{k.minuten} min</label>
						{/each}
					</div>
				{/if}
				{#if form?.fout}<p class="melding geel" style="margin:0">{form.fout}</p>{/if}
				<button class="knop primair groot vol-breed">Start {data.dag.titel}</button>
			</form>
		</section>
		<section class="kaart held-gym">
			{#if kort}<p class="klein rustig" style="margin:0">Fits schrapt de sets die het minst opleveren. De eerste oefeningen van je schema blijven het langst; het wisselslot gaat als eerste.</p>{/if}
			{#if data.licht}<p class="melding blauw" style="margin:0"><span><strong>Lichte week:</strong> de helft van de sets, 3 reps over.</span></p>{/if}
			{#if data.herstel.length}
				<p class="melding geel" style="margin:0">
					<span><strong>{data.herstel.map((h) => `${h.naam} (${h.sets} sets)`).join(', ')}</strong> heb je {data.herstel[0].uren} uur geleden al zwaar getraind. Spieren groeien tijdens het herstel: doe vandaag liever een andere dag, of houd 1–2 reps meer over.</span>
				</p>
			{/if}
			<ol class="lijst oefenlijst">
				{#each data.dag.items as it, n}
					{@const sets = setsVan(it)}
					<li class:valt-weg={!sets}>
						<span class="nr">{n + 1}</span>
						<span class="stapel krap" style="gap: 2px">
							<span class="naam">{it.wissel ? `Wisselslot${it.slug ? ' · ' + it.naam : ''}` : it.naam}</span>
							{#if !sets}<span class="klein gedempt">valt weg</span>{:else}<span class="klein gedempt">
								{sets}{sets < (it.sets_tijdelijk ?? it.sets) ? ` (i.p.v. ${it.sets_tijdelijk ?? it.sets})` : ''} × {it.reps_min}{it.reps_max !== it.reps_min ? '–' + it.reps_max : ''}{it.slug === 'plank' ? ' sec' : ''}
								{#if it.gewicht != null && it.gewicht !== 0}· {gewichtTekst(it)}{:else if it.gewicht == null && it.slug}· zoek gewicht{/if}
								{#if it.sinds}· sinds {mooi(it.sinds)}{/if}
							</span>{/if}
						</span>
						{#if it.advies.soort === 'zwaarder'}<span class="chip oranje"><Icoon naam="omhoog" grootte={14} /> zwaarder</span>
						{:else if it.advies.soort === 'vervang'}<span class="chip geel">vervangen?</span>
						{:else if it.advies.soort === 'zoek'}<span class="chip omlijnd">zoek</span>{/if}
					</li>
				{/each}
			</ol>
			{#if data.dag.alternatief}<p class="klein gedempt" style="margin:0">{data.dag.alternatief}</p>{/if}
		</section>
	{/if}

	{#if !data.open && data.gedaanVandaag}
		<p class="klein gedempt" style="margin:0">Was die training eigenlijk van een andere dag? <a href="/logboek/{data.gedaanVandaag}?datum">Pas de datum aan</a>, dan kun je vandaag weer kiezen.</p>
	{/if}
	{#if !data.open && !data.gedaanVandaag && gymKeuzes.length}
		<details class="kaart anders" bind:open={andersOpen}>
			<summary class="rij uiteen">
				{#if data.combinaties.length}
					<span class="stapel krap" style="gap: 2px"><strong>Andere training of inhalen</strong><span class="klein rustig">{data.combinaties[0].titel} gemist op {gemistOp(data.combinaties[0])}: haal het belangrijkste vandaag in</span></span>
				{:else}
					<strong>Andere training vandaag</strong>
				{/if}
				<Icoon naam="pijl" grootte={18} />
			</summary>
			<form method="POST" action="?/anders" class="stapel">
				<input type="hidden" name="starten" value="1" />
				<label class="veld"><span>Training</span>
					<select
						name="dag"
						value={gekozen?.id}
						onchange={(e) => {
							keuze = Number(e.currentTarget.value);
							manier = standaardManier(keuze);
						}}
					>
						{#each gymKeuzes as d}
							{@const k = later(d.id)}
							{@const c = combi(d.id)}
							<option value={d.id}>{d.titel}{c ? ` · gemist op ${gemistOp(c)}` : k >= 0 ? ` · stond op ${DAGEN[k]}` : ''}</option>
						{/each}
					</select>
				</label>
				<fieldset class="manieren">
					<legend class="label">En {data.dag?.soort === 'gym' ? data.dag.titel : 'de rest van de week'}?</legend>
					{#if voorstel}
						<label><input type="radio" name="manier" value="combineer" bind:group={manier} /> <span><strong>Combineren</strong> · {data.dag.titel} + het belangrijkste van {gekozen.titel}, ±{rondMinuten(combiDuur)} min</span></label>
					{/if}
					<label class:uit={!kanWissel}><input type="radio" name="manier" value="wissel" bind:group={manier} disabled={!kanWissel} /> <span><strong>Omwisselen</strong> · {kanWissel ? `${data.dag?.soort === 'gym' ? data.dag.titel : 'vandaag'} naar ${DAGEN[later(gekozen.id)]}` : 'kan niet, deze training was al eerder deze week'}</span></label>
					<label><input type="radio" name="manier" value="schuif" bind:group={manier} /> <span><strong>Doorschuiven</strong> · alles één dag later</span></label>
					<label><input type="radio" name="manier" value="alleen" bind:group={manier} /> <span><strong>Laten vallen</strong> · rest van de week blijft</span></label>
				</fieldset>
				{#if manier === 'combineer' && voorstel}
					<div class="stapel krap combi">
						<input type="hidden" name="aangepast" value="1" />
						<div class="rij uiteen">
							<span class="label">{inCombi.length} oefeningen · {combiSets} werksets · ±{rondMinuten(combiDuur)} min{data.minuten ? ` (normaal ±${data.minuten})` : ''}</span>
							{#if bewerkt}<button type="button" class="knop klein stil" onclick={() => delete eigen[voorstel.dagId]}>Voorstel terug</button>{/if}
						</div>
						<ol class="lijst">
							{#each inCombi as it (it.id)}
								<li class="rij uiteen">
									<span>{it.naam} <span class="gedempt">· {it.sets} sets{it.sets < it.schema ? ` (i.p.v. ${it.schema})` : ''}</span></span>
									<span class="rij" style="gap: var(--r-1)">
										{#if it.uit}<span class="chip omlijnd">uit {it.uit}</span>{/if}
										<button type="button" class="knop stil vierkant klein" aria-label="{it.naam} weghalen" onclick={() => zet(it.id, 0)}><Icoon naam="kruis" grootte={16} /></button>
									</span>
									<input type="hidden" name="item" value="{it.id}:{it.sets}" />
								</li>
							{:else}
								<li class="klein rustig">Nog geen oefeningen: zet er hieronder een bij.</li>
							{/each}
						</ol>
						{#if erbij.length}
							<div class="erbij">
								{#each erbij as o (o.id)}
									<button type="button" class="knop klein omlijnd" onclick={() => zet(o.id, o.max)}><Icoon naam="plus" grootte={14} /> {o.naam}</button>
								{/each}
							</div>
						{/if}
						{#if combiDuur > voorstel.max.minuten || combiSets > voorstel.max.sets}
							<p class="melding geel" style="margin:0">Meer dan {voorstel.max.minuten} minuten of {voorstel.max.sets} werksets: de laatste sets doe je meestal niet meer op je best.</p>
						{/if}
						{#if minderVandaag.length}
							<p class="klein rustig" style="margin:0"><strong>Minder van {data.dag.titel}:</strong> {minderVandaag.join(' · ')}</p>
						{/if}
						{#if nietIngehaald.length}
							<p class="klein rustig" style="margin:0"><strong>Niet ingehaald:</strong> {nietIngehaald.join(' · ')}</p>
						{/if}
						<p class="klein gedempt" style="margin:0">Je haalt vooral in wat vandaag niet aan bod komt, met een set minder. Per spiergroep hooguit 10 sets en in totaal hooguit 90 minuten: daarna levert een set weinig meer op. Klik een oefening weg of zet er een bij. De rest van de week blijft zoals hij is.</p>
					</div>
				{:else}
					<p class="klein rustig" style="margin:0">{gevolg.length ? `Deze week: ${gevolg.join(' · ')}` : 'De rest van de week blijft zoals hij is.'}</p>
				{/if}
				{#if form?.andersFout}<p class="melding geel" style="margin:0">{form.andersFout}</p>{/if}
				<button class="knop primair vol-breed" disabled={manier === 'combineer' && voorstel && !inCombi.length}>
					Start {manier === 'combineer' && voorstel ? (metInhaal ? `${data.dag.titel} + ${gekozen.titel}` : data.dag.titel) : gekozen?.titel} <Icoon naam="pijl" />
				</button>
			</form>
		</details>
	{/if}

	<!-- Groei = gym + eten + slaap (+ cardio) -->
	<section class="stapel">
		<div class="rij uiteen"><h2>Deze week</h2><span class="klein gedempt">Groei = gym + eten + slaap</span></div>
		<div class="kast">
			<div class="lcd pijlers">
				{#snippet pijler(href, naam, deel, waarde, doel)}
					<a {href}><span>{naam}</span><Meter waarde={deel} /><span class="tnum"><strong>{waarde}</strong> / {doel}</span></a>
				{/snippet}
				{@render pijler('/logboek', 'Gym', data.week.trainingen.length / gymDagen, data.week.trainingen.length, gymDagen)}
				{@render pijler('/eten', 'Eiwit vandaag', eiwitVandaag / eiwitDoel[0], Math.round(eiwitVandaag), `${eiwitDoel[0]} g`)}
				{@render pijler('/voeding', 'Slaap vannacht', (data.dagregel.slaap ?? 0) / 8, getal(data.dagregel.slaap ?? null) || '–', '8 u')}
				{@render pijler('/cardio', 'Cardio', cardio / 3, cardio, '2–3')}
			</div>
		</div>
		{#if cardio >= 3}<p class="melding geel">Je zit op 3 keer cardio deze week. Zolang groei het doel is: niet meer.</p>{/if}
		{#if geenCardio && data.dag?.soort !== 'rust'}<p class="klein gedempt" style="margin:0"><Icoon naam="info" grootte={14} /> Geen extra cardio vandaag: het is de dag voor of na legs.</p>{/if}
	</section>

	<!-- Week -->
	<section class="weekstrook" aria-label="Weekschema">
		{#each data.weekplan.filter((x) => x.dag) as { datum, dag: d, gewisseld }}
			{@const gedaan = data.week.trainingen.some((t) => t.datum === datum)}
			{@const run = data.week.activiteiten.some((a) => a.datum === datum)}
			{@const inhaal = !gedaan && data.ingehaald[datum]}
			<a
				href="/schema/{d.weekdag}"
				class="dagje"
				class:vandaag={datum === data.datum}
				class:gedaan
				class:ingehaald={!!inhaal}
				class:gewisseld
				title={inhaal ? `${d.titel} ingehaald op ${DAGEN[weekdag(inhaal) - 1]}` : gewisseld ? 'Deze week verschoven' : undefined}
			>
				<span class="label">{DAGEN_KORT[weekdag(datum) - 1]}</span>
				<span class="bol">{#if gedaan}<Icoon naam="vink" grootte={16} />{:else if inhaal}{:else}{d.soort === 'rust' ? '·' : d.titel.split(' ')[1] ?? d.titel[0]}{/if}</span>
				<span class="soort">{inhaal ? 'ingehaald' : d.soort === 'rust' ? 'rust' : d.titel.split(' ')[0].toLowerCase()}</span>
				{#if run}<span class="stip" style="color: var(--rood)"></span>{/if}
			</a>
		{/each}
	</section>
	{#if aangepast}
		<form method="POST" action="?/herstelWeek" class="rij uiteen" style="margin-top: calc(-1 * var(--r-3))" use:enhance>
			<span class="klein gedempt">Je schema is deze week aangepast.</span>
			<button class="knop stil klein">Terug naar normaal</button>
		</form>
	{/if}

	<!-- Eten vandaag -->
	<a class="kaart eten-kaart" href="/eten">
		<div class="stapel krap" style="gap: 2px">
			<span class="label" style="color: var(--groen)">Eten vandaag</span>
			<span class="tnum"><strong class="groot">{Math.round(data.eten.kcal)}</strong><span class="gedempt"> / {data.etenDoelen.kcal} kcal</span></span>
			<span class="klein rustig tnum">{Math.round(data.eten.eiwit)} g eiwit · {Math.round(data.eten.koolh)} g koolh. · {Math.round(data.eten.vet)} g vet</span>
		</div>
		<span class="knop primair vierkant" aria-hidden="true"><Icoon naam="plus" /></span>
	</a>

	<!-- Dagregel -->
	<section class="kaart stapel">
		<div class="rij uiteen"><h2>Dagregel</h2><span class="klein gedempt">{mooi(data.datum, { dag: true })}</span></div>
		<form
			method="POST"
			action="?/dagregel"
			class="raster twee"
			use:enhance={() => async ({ update, result }) => {
				await update({ reset: false });
				opgeslagen = result.type === 'success';
				setTimeout(() => (opgeslagen = false), 2000);
			}}
		>
			<input type="hidden" name="datum" value={data.datum} />
			<label class="veld">
				<span>Slaap vannacht (uur)</span>
				<input name="slaap" inputmode="decimal" placeholder="8" value={data.dagregel.slaap != null ? getal(data.dagregel.slaap) : ''} />
				{#if data.dagregel.slaap_bron === 'gezondheid'}<small style="color: var(--blauw)">uit Apple Gezondheid</small>{:else}<small><a href="/gezondheid">Automatisch uit Gezondheid?</a></small>{/if}
			</label>
			<label class="veld"><span>Gewicht (kg)</span><input name="gewicht" inputmode="decimal" placeholder={data.gewicht ? getal(data.gewicht) : '75'} value={data.dagregel.gewicht != null ? getal(data.dagregel.gewicht) : ''} /><small>Af en toe, nuchter</small></label>
			<button class="knop omlijnd" style="grid-column: 1 / -1">{#if opgeslagen}<Icoon naam="vink" /> Opgeslagen{:else}Opslaan{/if}</button>
			{#if form?.dagFout}<p class="melding fout" style="grid-column: 1 / -1">{form.dagFout}</p>{/if}
		</form>
	</section>
</main>

<style>
	.held { display: flex; flex-direction: column; gap: var(--r-2); padding: var(--r-5); }
	.held .display.groot, .display.groot { font-size: var(--maat-2xl); }
	.held-gym { display: flex; flex-direction: column; gap: var(--r-3); }
	.oefenlijst li { display: grid; grid-template-columns: 1.75rem 1fr auto; gap: var(--r-3); align-items: center; }
	.nr { font-family: var(--letter-display); font-stretch: var(--breed); font-weight: 700; color: var(--tekst-gedempt); font-size: var(--maat-l); }
	.naam { font-weight: 650; }
	.valt-weg { opacity: 0.45; }
	.valt-weg .naam { text-decoration: line-through; }
	.tijden { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 7px; }
	.tijden .chip { justify-content: center; font-size: var(--maat-m); --toets: #dfe1db; --tekst: #1d2023; --toets-rand: #767a75; }
	.focus { font-size: var(--maat-l); font-weight: 600; margin: 0; }
	.scherm { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; gap: var(--r-2); padding: var(--r-3) var(--r-4); }
	.scherm > div { display: grid; gap: 6px; justify-items: start; font-size: var(--maat-xs); font-weight: 600; }
	.scherm p { grid-column: 1 / -1; margin: 0; font-size: var(--maat-s); font-weight: 600; }
	.pijlers { padding: var(--r-2) var(--r-3); }
	.pijlers a { display: grid; grid-template-columns: 7.25rem 1fr 5.25rem; gap: var(--r-2); align-items: center; min-height: 2.75rem; text-decoration: none; font-size: var(--maat-s); font-weight: 600; }
	.pijlers a > :last-child { text-align: right; }
	.pijlers strong { font-size: var(--maat-m); }
	.weekstrook { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--r-1); }
	.dagje { display: flex; flex-direction: column; align-items: center; gap: var(--r-1); text-decoration: none; padding: var(--r-2) 0; border-radius: var(--hoek-m); }
	.dagje.vandaag { background: var(--vlak); box-shadow: inset 0 0 0 2px var(--tekst); }
	.dagje.vandaag .label { color: var(--accent-tekst); }
	.bol {
		width: 2.4rem; height: 2.4rem; border-radius: var(--hoek-s); display: grid; place-items: center;
		background: var(--vlak-hoog); font-weight: 700; font-size: var(--maat-xs); color: var(--tekst-rustig);
	}
	.eten-kaart { display: flex; justify-content: space-between; align-items: center; gap: var(--r-3); text-decoration: none; }
	.eten-kaart .groot { font-family: var(--letter-display); font-stretch: var(--breed); font-weight: 700; font-size: var(--maat-xl); }
	.soort { font-size: 0.75rem; color: var(--tekst-gedempt); font-weight: 600; }
	.gedaan .bol { background: var(--accent); color: var(--op-accent); }
	.gewisseld .bol { box-shadow: inset 0 0 0 2px var(--accent); }
	/* Gemist, maar later deze week ingehaald: half gevuld. */
	.ingehaald .bol { background: linear-gradient(to top, var(--accent) 50%, var(--vlak-hoog) 50%); box-shadow: inset 0 0 0 2px var(--accent); }
	.ingehaald .soort { color: var(--accent-tekst); }
	.anders summary { cursor: pointer; list-style: none; }
	.anders summary::-webkit-details-marker { display: none; }
	.anders[open] summary { margin-bottom: var(--r-3); }
	.manieren { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--r-2); }
	.manieren label { display: flex; gap: var(--r-2); align-items: center; }
	.manieren .uit { opacity: 0.5; }
	.combi { padding: var(--r-3); border-radius: var(--hoek-m); background: var(--vlak-hoog); }
	.combi .lijst li { padding: var(--r-1) 0; gap: var(--r-2); }
	.combi .erbij { display: flex; flex-wrap: wrap; gap: var(--r-2); }
	.manieren input { accent-color: var(--accent); width: 1.1rem; height: 1.1rem; }
</style>
