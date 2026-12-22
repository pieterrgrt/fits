<script>
	// Cassettebandje: per set loopt een stuk band van de linker- naar de rechterspoel.
	let { gedaan = 0, totaal = 1 } = $props();
	const f = $derived(totaal ? Math.min(1, gedaan / totaal) : 0);
	const links = $derived(21 - 9 * f);
	const rechts = $derived(12 + 9 * f);
</script>

<svg viewBox="0 0 330 48" role="img" aria-label="{gedaan} van {totaal} sets gedaan">
	<rect width="330" height="48" rx="5" class="venster" />
	<path d="M60 {24 + links}L270 {24 + rechts}" class="draad" />
	{#each [[60, links], [270, rechts]] as [x, r]}
		<circle cx={x} cy="24" r="21" class="spoel" style="transform: scale({r / 21}); transform-origin: {x}px 24px" />
		<circle cx={x} cy="24" r="9" class="as" />
		<g class="tand" style="transform: rotate({gedaan * 120}deg); transform-origin: {x}px 24px">
			<path d="M{x - 5.5} 24h11M{x - 2.75} 19.2l5.5 9.6M{x + 2.75} 19.2l-5.5 9.6" />
		</g>
	{/each}
	{#each { length: totaal } as _, i}
		<rect x={165 - (totaal * 16) / 2 + i * 16 + 2} y="16" width="12" height="16" rx="1" class="set" class:aan={i < gedaan} />
	{/each}
</svg>

<style>
	svg { width: 100%; height: auto; }
	.venster { fill: #1a1c1f; }
	.draad { stroke: #8a5a35; stroke-width: 2.5; }
	.spoel { fill: #8a5a35; transition: transform var(--traag) var(--veer); }
	.as { fill: #e9ebe5; }
	.tand { stroke: #1a1c1f; stroke-width: 2.4; transition: transform var(--traag) var(--veer); }
	.set { fill: #4b5157; }
	.set.aan { fill: var(--oranje); }
</style>
