export const NEAR_DUE_DAYS = 7;

export function isProjectNearDue(estimatedDeliveryDate?: string, referenceDate = new Date()) {
  if (!estimatedDeliveryDate) return false;
  const todayStart = new Date(referenceDate);
  todayStart.setHours(0, 0, 0, 0);

  const due = new Date(estimatedDeliveryDate);
  const nearDueLimit = new Date(todayStart);
  nearDueLimit.setDate(nearDueLimit.getDate() + NEAR_DUE_DAYS);

  return due >= todayStart && due <= nearDueLimit;
}

export function isProjectOverdue(estimatedDeliveryDate?: string, referenceDate = new Date()) {
  if (!estimatedDeliveryDate) return false;
  const todayStart = new Date(referenceDate);
  todayStart.setHours(0, 0, 0, 0);

  const due = new Date(estimatedDeliveryDate);
  return due < todayStart;
}
