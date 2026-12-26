// A player's number (server/numbers.mjs): small, after the name others see. Nobody picks it, so a copied name shows.

/** @param {unknown} no */
export const noTag = (no) => (typeof no === 'number' && no > 0 ? ` <span class="pno">#${Math.floor(no)}</span>` : '');
