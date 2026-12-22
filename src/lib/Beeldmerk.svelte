<script>
	// Het Fits-beeldmerk: een kleine f waarvan de dwarsbalk een geladen halterstang is.
	let { grootte = 40, mono = false } = $props();
</script>

<svg width={grootte} height={grootte} viewBox="0 0 64 64" role="img" aria-label="Fits">
	{#if !mono}<path d="M7 0H57Q64 0 64 7V44Q64 64 44 64H7Q0 64 0 57V7Q0 0 7 0Z" fill="#f58a07" />{/if}
	<g fill={mono ? 'currentColor' : '#1f1408'} transform="skewX(-8) translate(4.5 0)">
		<path d="M26.5 54V22.5C26.5 13.5 31.5 9 40 9H46.5V17.5H41.5C37.8 17.5 36.5 19 36.5 23V54Z" />
		<rect x="13" y="27" width="38" height="4.5" rx="1" />
		<rect x="8.5" y="20" width="5.5" height="18.5" rx="1.6" />
		<rect x="15" y="23" width="3.6" height="12.5" rx="1.2" />
		<rect x="50" y="20" width="5.5" height="18.5" rx="1.6" />
		<rect x="45.4" y="23" width="3.6" height="12.5" rx="1.2" />
	</g>
</svg>
