/** a phone or tablet: buttons on the screen, no keys */
export const onTouch = () => { try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch { return false; } };
