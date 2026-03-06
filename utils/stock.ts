import type { StockItem, StockItemCategory, StockMovement } from '@/types/business';

export function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isAssetCategory(category?: StockItemCategory) {
  return category === 'ferramenta' || category === 'equipamento';
}

export function getReservedByItemId(stockMovements: StockMovement[]) {
  return stockMovements.reduce<Record<string, number>>((acc, movement) => {
    if (movement.type === 'reserva') {
      acc[movement.itemId] = (acc[movement.itemId] ?? 0) + movement.quantity;
    }
    return acc;
  }, {});
}

export function isMaintenanceDue(item: StockItem, nowMs = Date.now()) {
  if (!isAssetCategory(item.category)) return false;
  if (item.assetStatus === 'em_manutencao') return true;
  if (!item.nextMaintenanceAt) return false;
  const dueDate = new Date(item.nextMaintenanceAt).getTime();
  return !Number.isNaN(dueDate) && dueDate <= nowMs;
}

export function getStockSummary(items: StockItem[], stockMovements: StockMovement[], nowMs = Date.now()) {
  const reservedByItemId = getReservedByItemId(stockMovements);
  const totalItems = items.length;

  let lowStock = 0;
  let outOfStock = 0;
  let maintenance = 0;

  items.forEach((item) => {
    if (isAssetCategory(item.category)) {
      if (isMaintenanceDue(item, nowMs)) maintenance += 1;
      return;
    }

    if (item.currentQuantity <= 0) {
      outOfStock += 1;
      return;
    }
    if (item.currentQuantity <= item.minimumQuantity) {
      lowStock += 1;
      return;
    }
    if ((reservedByItemId[item.id] ?? 0) > 0) {
      // reservado existe, mas nao conta como alerta de baixo/falta
      return;
    }
  });

  return { totalItems, lowStock, outOfStock, maintenance, reservedByItemId };
}
