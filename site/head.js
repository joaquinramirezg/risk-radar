// Runs before the first paint (an external file: the site's CSP allows no inline script).
// Starts the hero entrance and marks that scripted motion may run.
document.documentElement.classList.add("m-enter", "mo-js");
setTimeout(() => document.documentElement.classList.add("m-enter-done"), 700);
setTimeout(() => document.documentElement.classList.add("mo-safe"), 2500);
