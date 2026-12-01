<script>
	// Harde sets per spiergroep: deze week gedaan, met het schema als streepje en 10–20 als band.
	// tekort (optioneel): sets die je misliep door gemiste of ingekorte trainingen, gearceerd achter wat je deed.
	import { SPIERGROEPEN, BEREIK, oordeel } from './volume.js';
	import { getal } from './gewicht.js';

	let { gedaan, gepland, tekort = {} } = $props();
	const MAX = 26;
	const pct = (n) => `${(Math.min(n, MAX) / MAX) * 100}%`;
</script>

<div class="volume">
	<div class="kop klein gedempt"><span></span><span class="schaal"><span style="left: {pct(BEREIK[0])}">{BEREIK[0]}</span><span style="left: {pct(BEREIK[1])}">{BEREIK[1]}</span></span><span>sets</span></div>
	{#each SPIERGROEPEN as g (g.id)}
		{@const n = gedaan[g.id]}
		{@const p = gepland[g.id]}
		{@const t = tekort[g.id] ?? 0}
		<div class="rij-v">
			<span class="naam">{g.naam}</span>
			<span class="baan" role="img" aria-label="{g.naam}: {getal(n)} sets gedaan, {getal(p)} gepland{t ? `, ${getal(t)} gemist` : ''}">
				<span class="band" style="left: {pct(BEREIK[0])}; width: calc({pct(BEREIK[1])} - {pct(BEREIK[0])})"></span>
				{#if t}<span class="gemist" style="left: {pct(n)}; width: calc({pct(n + t)} - {pct(n)})"></span>{/if}
				<span class="vulling {oordeel(n)}" style="width: {pct(n)}"></span>
				{#if p}<span class="plan" style="left: {pct(p)}" title="Gepland: {getal(p)}"></span>{/if}
			</span>
			<span class="getal tnum"><strong>{getal(n)}</strong><span class="gedempt">/{getal(p)}</span></span>
		</div>
	{/each}
	<p class="klein gedempt uitleg">
		<span class="stip" style="color: var(--grafiek)"></span> gedaan deze week · <span class="streep"></span> gepland in je schema{#if Object.values(tekort).some(Boolean)} · <span class="arcering"></span> gemist of ingekort{/if} · band: 10–20 sets, de richting voor groei.
		Een set telt 1 voor de spieren die het werk doen en ½ voor de spieren die meehelpen.
	</p>
</div>

<style>
	.volume { display: grid; gap: var(--r-2); }
	.kop, .rij-v { display: grid; grid-template-columns: 7.5rem 1fr 3.5rem; gap: var(--r-2); align-items: center; }
	.schaal { position: relative; height: 1rem; }
	.schaal span { position: absolute; transform: translateX(-50%); }
	.naam { font-size: var(--maat-s); font-weight: 600; }
	.baan { position: relative; height: 0.75rem; border-radius: var(--hoek-rond); background: var(--vlak-hoog); overflow: visible; }
	.band { position: absolute; top: 0; bottom: 0; background: var(--accent-tint); border-radius: 2px; }
	.vulling { position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--hoek-rond); }
	.vulling.goed { background: var(--grafiek); }
	.vulling.weinig { background: var(--amber); }
	.vulling.veel { background: var(--lila); }
	.gemist { position: absolute; top: 0; bottom: 0; border-radius: 0 var(--hoek-rond) var(--hoek-rond) 0; background: repeating-linear-gradient(-45deg, var(--amber) 0 2px, transparent 2px 5px); opacity: 0.7; }
	.plan { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--tekst); border-radius: 1px; }
	.getal { text-align: right; font-size: var(--maat-s); }
	.uitleg { margin: var(--r-2) 0 0; }
	.arcering { display: inline-block; width: 0.9em; height: 0.7em; vertical-align: -1px; background: repeating-linear-gradient(-45deg, var(--amber) 0 2px, transparent 2px 5px); }
	.streep { display: inline-block; width: 2px; height: 0.8em; background: var(--tekst); vertical-align: -1px; margin-right: 2px; }
</style>
