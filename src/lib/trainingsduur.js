/*
  Geschatte duur van een training. Los van de oefeningenbibliotheek, zodat de pagina Vandaag de duur
  kan bijwerken terwijl je een combinatie aanpast (minuten per set rekent de server uit).
*/
export const WARMUP = 5; // minuten
export const OMSTELLEN = 2; // minuten per oefening: apparaat, gewicht, eerste set inkomen

/** Minuten voor [{ sets, setMin }], warming-up inbegrepen. */
export const optellen = (items) => WARMUP + items.filter((it) => it.sets > 0).reduce((a, it) => a + OMSTELLEN + it.sets * it.setMin, 0);

/** Afgerond op 5 minuten, voor op het scherm. */
export const rondMinuten = (m) => Math.round(m / 5) * 5;
