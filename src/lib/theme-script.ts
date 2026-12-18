// Light/dark bootstrap, shared by the root layout (a server component) and src/lib/theme.ts. No client-only imports here.
export type Theme = "dark" | "light";
export const THEME_KEY = "meetgraph:theme";

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t}catch(e){}})()`;

