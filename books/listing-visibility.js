// Honour the same catalogue when a visitor opens a comparison page directly.
(async () => {
  const panel = document.getElementById('published-list');
  const status = document.getElementById('list-status');
  try {
    const response = await fetch('https://checkout.ekguru.shop/catalog', {
      cache: 'no-store', signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error();
    const { products, sampleVisible } = await response.json();
    const ids = new Set(products.map(p => p.id));
    const shown = panel.dataset.kind === 'bundle' ? ids.has('bundle')
      : products.some(p => p.collection === 'ages-3-6');
    if (!shown) {
      status.prepend('This collection is currently unavailable. ');
      return;
    }
    panel.querySelectorAll('[data-id]').forEach(el => { el.hidden = !ids.has(el.dataset.id); });
    panel.querySelectorAll('[data-sample]').forEach(el => { el.hidden = !sampleVisible; });
    panel.querySelectorAll('[data-bundle]').forEach(el => { el.hidden = !ids.has('bundle'); });
    panel.hidden = false;
    status.hidden = true;
  } catch {
    status.prepend('The live catalogue could not be loaded. ');
  }
})();
