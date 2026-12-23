// Temporary storefront exclusions. Keep inventory, translations and order snapshots intact.
const hidden = new Set(['youxi-5-26', 'youxi-8-10', 'youxi-8-17']);
export function listedInStore(product) {
  return !hidden.has(product.catalog_key || product.id);
}
