// What the address asks for (`?theme=neon`); or the page around, where that had to write this one into its frame itself.

export const asked = new URLSearchParams((globalThis as { readonly asks?: string }).asks ?? location.search);
