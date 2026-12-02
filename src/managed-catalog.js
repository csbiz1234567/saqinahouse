import {menuCatalog} from './menu-catalog.js';

// Keep public product links, wishlist keys and menu ordering stable after an owner edit.
export function managedCatalog(products) {
  const byKey = new Map(products.map(product => [product.catalog_key || product.id, product]));
  const menu = menuCatalog.map(original => {
    const saved = byKey.get(original.id);
    if (!saved) return original;
    byKey.delete(original.id);
    return {...original, ...saved, id: original.id, catalogOnly: saved.price == null};
  });
  return [...byKey.values(), ...menu];
}
