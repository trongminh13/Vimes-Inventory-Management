export type CatalogKind = 'products' | 'warehouses' | 'units';

export function catalogPayload(kind: CatalogKind, form: Record<string, unknown>) {
  if (kind === 'products') {
    return {
      sku: form.sku,
      name: form.name,
      brand: form.brand ?? '',
      specification: form.specification ?? '',
      unit_id: form.unit_id,
    };
  }
  if (kind === 'warehouses') {
    return { code: form.code, name: form.name, address: form.address ?? '' };
  }
  return { code: form.code, name: form.name };
}
