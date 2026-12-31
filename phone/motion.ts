// Whether somebody asked for less motion on this device.
export const isStill = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
