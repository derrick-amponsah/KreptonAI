// Shared by the server layout (inline <head> script) and the client hooks in theme.ts, so no "use client" here.
export type ThemePref = "light" | "dark" | "system";
export const THEME_KEY = "krepton.theme";
export const THEME_EVENT = "krepton:theme";

/**
 * Runs in <head> before the first paint so the page never flashes the wrong theme.
 * Kept dependency-free and tiny: it is inlined as a string.
 */
export const themeBootScript = `(function(){try{
var k=${JSON.stringify(THEME_KEY)},m=window.matchMedia("(prefers-color-scheme: dark)");
function apply(){var p=localStorage.getItem(k)||"system";var t=p==="system"?(m.matches?"dark":"light"):p;
var d=document.documentElement;d.dataset.theme=t;d.dataset.themePref=p;}
apply();m.addEventListener("change",apply);window.addEventListener("storage",function(e){if(e.key===k)apply();});
window.addEventListener(${JSON.stringify(THEME_EVENT)},apply);
}catch(e){document.documentElement.dataset.theme="light";}})();`;

