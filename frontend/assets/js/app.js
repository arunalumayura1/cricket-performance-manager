(async function checkApi() {
  const baseUrl = window.APP_CONFIG?.API_BASE_URL;
  if (!baseUrl) return;
  try {
    const response = await fetch(`${baseUrl}/health`);
    if (!response.ok) throw new Error('API is not responding');
    const data = await response.json();
    document.title = `Cricket Performance Manager · ${data.status}`;
  } catch {
    // The dashboard remains usable as a static preview while the API is offline.
  }
})();
