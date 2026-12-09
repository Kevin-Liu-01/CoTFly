// CoTFly: the battle runtime runs only inside the console's iframe. Report early chunk or renderer failures to the
// console, which owns retry; a direct visit goes to the console. A classic external script, so the CSP needs no hash.
// Once the fly runtime is installed (window.__flyRuntimeReady) it reports its own start failures, and a later error in
// the running game is not a failed load, so the guard goes quiet.
(() => {
  const trialId = new URLSearchParams(location.search).get('trial') ?? '';
  const report = () => {
    if (window.parent !== window && !window.__flyRuntimeReady) window.parent.postMessage({ source: 'fly-arena', trialId, type: 'error', message: 'Battle runtime could not load. Please retry the trial.' }, location.origin);
  };
  window.addEventListener('error', report);
  window.addEventListener('unhandledrejection', report);
  if (window.parent === window) location.replace('/');
})();
