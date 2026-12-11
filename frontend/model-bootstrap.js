// Resolve the case storage namespace before restoring browser state.
(async () => {
  try {
    const response = await fetch('/health', {cache:'no-store', signal:AbortSignal.timeout(10000)});
    if (response.ok) window.modelHealth = await response.json();
  } catch { /* Offline chart review remains available. */ }
  const script = document.createElement('script');
  script.src = 'app.js';
  document.head.append(script);
})();
