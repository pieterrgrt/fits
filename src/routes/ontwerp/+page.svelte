<script>
	import Beeldmerk from '#lib/Beeldmerk.svelte';
	import Woordmerk from '#lib/Woordmerk.svelte';
	import Icoon from '#lib/Icoon.svelte';
	import Cijfers from '#lib/Cijfers.svelte';
	import Meter from '#lib/Meter.svelte';
	import Bandje from '#lib/training/Bandje.svelte';
	import Figuur from '#lib/figuur/Figuur.svelte';
	import Spierkaart from '#lib/Spierkaart.svelte';
	import { OEFENINGEN, oefening } from '#lib/oefeningen.js';

	let thema = $state('auto');
	$effect(() => {
		if (thema === 'auto') document.documentElement.removeAttribute('data-thema');
		else document.documentElement.dataset.thema = thema;
		return () => document.documentElement.removeAttribute('data-thema');
	});

	const BASIS = [
		['--achtergrond', 'Achtergrond', 'pagina'],
		['--vlak', 'Vlak', 'kaarten'],
		['--vlak-hoog', 'Vlak hoog', 'invoer, verhoogd'],
		['--lijn', 'Lijn', 'randen'],
		['--lijn-sterk', 'Lijn sterk', 'apparatuur in figuren'],
		['--tekst', 'Tekst', ''],
		['--tekst-rustig', 'Tekst rustig', ''],
		['--tekst-gedempt', 'Tekst gedempt', 'labels']
	];
	const PIJLERS = [
		['--oranje', 'Oranje', 'Gym, voortgang, hoofdtoets'],
		['--groen', 'Groen', 'Eten'],
		['--blauw', 'Blauw', 'Slaap en herstel'],
		['--rood', 'Rood', 'Cardio en Strava'],
		['--geel', 'Geel', 'Waarschuwing'],
		['--lcd', 'Lcd', 'Alles wat je meet'],
		['--kast', 'Kast', 'Rond het lcd, tabbalk'],
		['--papier', 'Papier', 'Bon met gedane sets']
	];
	const ICONEN = ['vandaag', 'schema', 'logboek', 'oefeningen', 'meer', 'zondag', 'doel', 'cardio', 'eten', 'slaap', 'timer', 'vlam', 'wissel', 'omhoog', 'vink', 'plus', 'bewerk', 'sync', 'account', 'slot', 'download', 'uit', 'uitleg', 'info'];
	let reps = $state(10);
	let band = $state(1);
</script>

<svelte:head><title>Designsysteem · Fits</title></svelte:head>

<main class="app breed stapel ruim">
	<header class="ds-kop">
		<Woordmerk grootte={44} />
		<div class="rij">
			<span class="klein gedempt">Thema</span>
			{#each [['auto', 'Systeem'], ['donker', 'Donker'], ['licht', 'Licht']] as [w, n]}
				<button class="chip" aria-pressed={thema === w} onclick={() => (thema = w)}>{n}</button>
			{/each}
		</div>
	</header>

	<section class="intro">
		<span class="label accent">Designsysteem · IJzer</span>
		<h1>Designsysteem: Recorder</h1>
		<p class="rustig">Fits als apparaat uit de jaren tachtig: een kunststof kast, toetsen die je indrukt en een lcd voor alles wat je meet. De stijl heet <a href="https://cari.institute/aesthetics/cassette-futurism">Cassette Futurism</a>. Alle waarden staan als tokens in <code>src/lib/design/tokens.css</code> en <code>design/tokens.json</code>.</p>
	</section>

	<!-- Merk -->
	<section class="stapel">
		<h2>Merk</h2>
		<div class="raster">
			<div class="kaart merkvlak donker"><Beeldmerk grootte={120} /><span class="label">Beeldmerk</span></div>
			<div class="kaart merkvlak oranje"><Beeldmerk grootte={120} mono /><span class="label">Mono, op oranje</span></div>
			<div class="kaart merkvlak licht"><Woordmerk grootte={56} /><span class="label">Woordmerk</span></div>
		</div>
		<div class="raster">
			<div class="kaart stapel krap">
				<h3>Het idee</h3>
				<p class="rustig" style="margin:0">Een kleine <em>f</em> waarvan de dwarsbalk een geladen halterstang is: twee schijven per kant. De tegel heeft één grote hoek, rechtsonder, net als de kasten in de app. Het woordmerk is Saira, breed en vet.</p>
			</div>
			<div class="kaart stapel krap">
				<h3>Zo gebruik je het</h3>
				<ul class="klein rustig punten">
					<li>Vrije ruimte rondom: minstens een kwart van de breedte van het beeldmerk.</li>
					<li>Kleinste maat: 16 px (favicon). Daaronder vallen de kleine schijven weg.</li>
					<li>Niet draaien, niet uitrekken, niet in een andere kleur dan oranje, inkt of wit.</li>
					<li>Bestanden: <code>static/merk/</code> (SVG, PNG 192/512, maskable voor Android).</li>
				</ul>
			</div>
		</div>
		<div class="rij">
			{#each [16, 24, 32, 48, 64] as g}<div class="stapel krap" style="align-items: center"><Beeldmerk grootte={g} /><span class="klein gedempt">{g}</span></div>{/each}
		</div>
	</section>

	<!-- Kleur -->
	<section class="stapel">
		<h2>Kleur</h2>
		<p class="rustig">Vier pijlers, elk een eigen kleur. Zo zie je in één oogopslag waar iets over gaat. Componenten gebruiken alleen rollen (<code>--vlak</code>, <code>--accent</code>), nooit losse hexwaarden.</p>
		<div class="raster vier">
			{#each PIJLERS as [token, naam, rol]}
				<div class="staal groot" style="--k: var({token})">
					<span class="vlakje"></span>
					<strong>{naam}</strong>
					<span class="klein gedempt">{rol}</span>
					<code class="klein">{token}</code>
				</div>
			{/each}
		</div>
		<div class="raster vier">
			{#each BASIS as [token, naam, rol]}
				<div class="staal" style="--k: var({token})">
					<span class="vlakje"></span>
					<span class="klein"><strong>{naam}</strong>{rol ? ` · ${rol}` : ''}</span>
					<code class="klein gedempt">{token}</code>
				</div>
			{/each}
		</div>
		<p class="klein gedempt">Licht en donker volgen je telefoon. In het lcd is er maar één inkt: <code>.lcd</code> zet alle kleurrollen om, dus wat je erin zet klopt vanzelf.</p>
	</section>

	<!-- Letter -->
	<section class="stapel">
		<h2>Letter</h2>
		<div class="raster">
			<div class="kaart stapel">
				<span class="label">Koppen: Saira, breedte 112%, 700</span>
				<span class="display" style="font-size: var(--maat-2xl)">Push A</span>
				<span class="label">Tekst: Saira, 400 tot 650</span>
				<p style="margin: 0">Laat de stang gecontroleerd zakken naar je onderste borst, ellebogen ca. 45° van je lichaam.</p>
			</div>
			<div class="kast"><div class="lcd stapel krap">
				<span class="label">Metingen: zevensegmentcijfers, <code>&lt;Cijfers&gt;</code></span>
				<Cijfers tekst="62,5" hoogte={80} plaatsen={4} label="62,5" />
			</div></div>
		</div>
		<div class="kaart schaal">
			{#each [['3xl', '3.25rem', 'Groot cijfer'], ['2xl', '2.125rem', 'Paginakop'], ['xl', '1.5rem', 'Kop'], ['l', '1.25rem', 'Tussenkop'], ['m', '1.0625rem', 'Tekst'], ['s', '0.9375rem', 'Hulp'], ['xs', '0.8125rem', 'Label']] as [n, m, w]}
				<div class="rij uiteen"><span style="font-size: {m}; font-family: var(--letter-display); font-stretch: var(--breed); font-weight: 700; line-height: 1">{w}</span><code class="klein gedempt">--maat-{n} · {m}</code></div>
			{/each}
		</div>
	</section>

	<!-- Ruimte -->
	<section class="stapel">
		<h2>Ruimte en vorm</h2>
		<div class="raster">
			<div class="kaart stapel krap">
				{#each [1, 2, 3, 4, 5, 6, 7, 8] as r}
					<div class="rij"><span class="ruimte" style="width: var(--r-{r})"></span><code class="klein gedempt">--r-{r}</code></div>
				{/each}
			</div>
			<div class="kaart rij" style="align-items: flex-end">
				{#each ['s', 'm', 'l', 'kast'] as n}
					<div class="stapel krap" style="align-items: center"><span class="hoek" style="border-radius: var(--hoek-{n})"></span><code class="klein gedempt">--hoek-{n}</code></div>
				{/each}
			</div>
		</div>
		<p class="klein gedempt">Stappen van 4 px. Aanraakvlakken minstens 44 px. Een kast en de hoofdtoets hebben één grote hoek, rechtsonder. Een toets zakt 3 px als je hem indrukt; het bandje loopt door na elke set. Uit bij "liever geen beweging".</p>
	</section>

	<!-- Iconen -->
	<section class="stapel">
		<h2>Iconen</h2>
		<div class="iconen kaart">
			{#each ICONEN as i}<div class="stapel krap" style="align-items: center"><Icoon naam={i} /><code class="klein gedempt">{i}</code></div>{/each}
		</div>
		<p class="klein gedempt">Eigen set: 24 × 24, lijn 2, rechte uiteinden en hoeken. <code>&lt;Icoon naam="…" /&gt;</code></p>
	</section>

	<!-- Onderdelen -->
	<section class="stapel">
		<h2>Onderdelen</h2>
		<div class="raster">
			<div class="kaart stapel">
				<span class="label">Knoppen</span>
				<div class="rij"><button class="knop primair">Primair</button><button class="knop">Standaard</button><button class="knop omlijnd">Omlijnd</button><button class="knop stil">Stil</button></div>
				<div class="rij"><button class="knop gevaar">Gevaar</button><button class="knop klein omlijnd">Klein</button><button class="knop vierkant primair" aria-label="Opslaan"><Icoon naam="vink" /></button></div>
				<button class="knop primair groot vol-breed">Start Push A</button>
			</div>
			<div class="kaart stapel">
				<span class="label">Chips</span>
				<div class="rij">
					<span class="chip">Neutraal</span><span class="chip oranje"><Icoon naam="omhoog" grootte={14} /> zwaarder</span><span class="chip geel">vervangen?</span><span class="chip blauw">8,2 u</span><span class="chip rood">Strava</span><span class="chip omlijnd">zoek</span>
				</div>
				<span class="label">Velden</span>
				<label class="veld"><span>Gewicht (kg)</span><input value="52,5" /></label>
				<span class="label">Reps-stepper</span>
				<div class="stepper" style="max-width: 12rem"><button onclick={() => reps--}>−</button><input type="number" bind:value={reps} aria-label="Reps" /><button onclick={() => reps++}>+</button></div>
			</div>
			<div class="kaart stapel">
				<span class="label">Pijlers en voortgang</span>
				<div class="kast stapel krap">
					<div class="lcd rij"><span class="klein">Eiwit</span><Meter waarde={0.66} /><span class="klein tnum">92 / 140 g</span></div>
					<Bandje gedaan={band} totaal={4} />
					<button class="knop" onclick={() => (band = (band + 1) % 5)}>Volgende set</button>
				</div>
				<div class="balk"><span style="--waarde: 72%"></span></div>
				<div class="raster drie">
					<div class="stat"><span class="label">Sets</span><span class="waarde">18</span></div>
					<div class="stat"><span class="label">Volume</span><span class="waarde">8,4<small>ton</small></span></div>
					<div class="stat"><span class="label">Tijd</span><span class="waarde">58<small>min</small></span></div>
				</div>
			</div>
			<div class="kaart stapel">
				<span class="label">Meldingen</span>
				<p class="melding"><span><strong>Klaar voor zwaarder.</strong> Zondag pas je het gewicht aan, niet nu in de gym.</span></p>
				<p class="melding geel">Al 5 weken op 60 kg en er komen geen reps bij.</p>
				<p class="melding blauw">Slaap gemiddeld 6,4 u deze week.</p>
				<p class="melding fout">Dat e-mailadres en wachtwoord horen niet bij elkaar.</p>
				<div class="kaart vol stapel krap"><span class="label">Kaart, vol</span><span class="display" style="font-size: var(--maat-xl)">Progressiecheck</span></div>
			</div>
		</div>
	</section>

	<!-- Figuren -->
	<section class="stapel">
		<h2>Bewegende figuren</h2>
		<p class="rustig">Elke oefening wordt voorgedaan door een pictogram-figuur. Geen video's of foto's: één stijl, licht, en in donker en licht even goed. Een figuur is twee houdingen (begin en eind) plus apparatuur; de app beweegt ertussen in het tempo van de oefening. Ze staan op een lcd: de spieren die werken zijn vol aan, de rest van het lichaam half. Het balkje eronder toont de fase.</p>
		<div class="raster">
			{#each ['bench-press', 'lat-pulldown', 'leg-press', 'lateral-raise', 'romanian-deadlift', 'face-pull'] as s}
				{@const o = oefening(s)}
				<div class="kaart stapel krap"><Figuur anim={o.anim} label={o.naam} /><strong class="klein">{o.naam}</strong></div>
			{/each}
		</div>
		<div class="raster">
			<div class="kaart stapel krap">
				<h3>Bouwstenen</h3>
				<ul class="klein rustig punten">
					<li>Lichaam: romp 15, dij 11, bovenarm 8,5 px dik; ronde uiteinden. Halve lcd-inkt.</li>
					<li>Achterste arm en been: een kwart inkt, zodat diepte leesbaar blijft.</li>
					<li>Apparatuur: een kwart inkt. Gewichten en grepen: halve inkt.</li>
					<li>Handen en voeten kunnen aan een punt vastzitten (handvat, plateau); de engine rekent de gewrichten uit.</li>
				</ul>
			</div>
			<div class="kaart stapel krap">
				<h3>Spierkaart</h3>
				<Spierkaart primair={['borst', 'triceps']} secundair={['schouder-voor']} />
			</div>
		</div>
		<p class="klein gedempt">{OEFENINGEN.length} oefeningen, elk met eigen animatie. Code: <code>src/lib/figuur/</code> en <code>src/lib/oefeningen.js</code>.</p>
	</section>

	<!-- Toon -->
	<section class="stapel">
		<h2>Toon</h2>
		<div class="raster">
			<div class="kaart stapel krap">
				<h3 class="accent">Zo</h3>
				<ul class="punten rustig">
					<li>Kort en direct, je-vorm. Zoals een goede trainer praat.</li>
					<li>Concreet: "Volgende keer 52,5 kg" in plaats van "Overweeg progressie".</li>
					<li>Zeg ook wat normaal is: "Reps zakken terug naar 8. Dat is de bedoeling."</li>
				</ul>
			</div>
			<div class="kaart stapel krap">
				<h3 style="color: var(--fout)">Niet zo</h3>
				<ul class="punten rustig">
					<li>Uitroeptekens, "Let's go!", badges en confetti.</li>
					<li>Schuldgevoel bij een gemiste dag.</li>
					<li>Engelse vakjargon waar Nederlands kan; oefeningnamen blijven zoals ze in de gym heten.</li>
				</ul>
			</div>
		</div>
	</section>

	<footer class="klein gedempt" style="padding-bottom: var(--r-6)">Fits · een project van <a href="https://alduslab.eu">Aldus</a></footer>
</main>

<style>
	.ds-kop { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--r-3); }
	.intro { display: grid; gap: var(--r-4); padding: var(--r-6) 0 var(--r-4); }
	h2 { font-size: var(--maat-xl); border-top: 1px solid var(--lijn); padding-top: var(--r-4); }
	.merkvlak { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--r-4); min-height: 14rem; }
	.merkvlak.donker { background: #212427; --tekst-gedempt: #bfc4bf; }
	.merkvlak.oranje { background: var(--oranje); color: var(--op-oranje); }
	.merkvlak.oranje .label { color: inherit; }
	.merkvlak.licht { background: #c9cbc5; --tekst: #1d2023; --tekst-gedempt: #464a4b; }
	.punten { margin: 0; padding-left: 1.1rem; display: grid; gap: var(--r-1); }
	.staal { display: flex; flex-direction: column; gap: 2px; }
	.vlakje { height: 3.5rem; border-radius: var(--hoek-m); background: var(--k); box-shadow: inset 0 0 0 1px var(--lijn); margin-bottom: var(--r-2); }
	.staal.groot .vlakje { height: 6rem; }
	.schaal { display: grid; gap: var(--r-3); }
	.ruimte { height: 0.75rem; background: var(--accent); border-radius: 2px; }
	.hoek { width: 4rem; height: 4rem; background: var(--vlak-hoog); border: 2px solid var(--tekst); }
	.iconen { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: var(--r-4); }
	code { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 0.85em; }
</style>
