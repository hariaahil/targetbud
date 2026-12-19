export function chooseStore(stores, routeStoreId, activeStoreId) {
  if (!Array.isArray(stores) || stores.length === 0) return null;
  if (routeStoreId) return stores.find((store) => store.id === routeStoreId) || null;
  return stores.find((store) => store.id === activeStoreId) || stores[0];
}
