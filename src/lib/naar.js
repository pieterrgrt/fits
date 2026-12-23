/** Waarheen na het inloggen: alleen een pad binnen Fits, nooit een ander adres. */
export const veiligNaar = (n) => (typeof n === 'string' && /^\/(?![/\\])/.test(n) ? n : '/');
