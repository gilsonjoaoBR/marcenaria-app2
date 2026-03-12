import type { ProjectStageEntry, ProjectStageId, ProjectStatus } from '@/types/business';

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

export type ProjectTimelineStageId = ProjectStageId;

export type ProjectTimelineStage = {
  id: ProjectTimelineStageId;
  label: string;
  plannedAt?: string;
  done: boolean;
  isCurrent: boolean;
  isOverdue: boolean;
};

export const PROJECT_STAGE_PLAN: { id: ProjectTimelineStageId; label: string; offsetDays: number }[] = [
  { id: 'levantamento', label: 'Levantamento', offsetDays: 0 },
  { id: 'orcamento', label: 'Orcamento', offsetDays: 2 },
  { id: 'aprovacao', label: 'Aprovacao', offsetDays: 5 },
  { id: 'producao', label: 'Producao', offsetDays: 8 },
  { id: 'instalacao', label: 'Instalacao', offsetDays: 13 },
  { id: 'entrega', label: 'Entrega', offsetDays: 15 },
];

const STATUS_STAGE_INDEX: Record<ProjectStatus, number> = {
  agendado: 0,
  visitado: 1,
  orcamento_enviado: 2,
  aguardando_aprovacao: 2,
  aprovado: 3,
  em_producao: 3,
  entregue: PROJECT_STAGE_PLAN.length,
  cancelado: -1,
};

function addDaysIso(base: Date, days: number) {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next.toISOString();
}

export function getDefaultProjectStageEntries(input: {
  status: ProjectStatus;
  currentStage?: string;
  currentStageId?: ProjectStageId;
  existingStages?: ProjectStageEntry[];
  referenceDate?: string;
}) {
  const base: ProjectStageEntry[] = input.existingStages?.length
    ? input.existingStages
    : PROJECT_STAGE_PLAN.map((stage) => ({
        id: stage.id,
        label: stage.label,
      }));

  const currentIndex = input.currentStageId
    ? PROJECT_STAGE_PLAN.findIndex((item) => item.id === input.currentStageId)
    : STATUS_STAGE_INDEX[input.status];

  return base.map((stage, index) => {
    const plan = PROJECT_STAGE_PLAN.find((item) => item.id === stage.id);
    const defaultStartedAt =
      index <= Math.max(currentIndex, 0) && input.referenceDate
        ? addDaysIso(new Date(input.referenceDate), plan?.offsetDays ?? index)
        : stage.startedAt;
    const defaultCompletedAt =
      input.status === 'entregue'
        ? stage.completedAt ?? defaultStartedAt
        : index < currentIndex
          ? stage.completedAt ?? defaultStartedAt
          : stage.completedAt;

    return {
      id: stage.id,
      label: plan?.label ?? stage.label,
      startedAt: stage.startedAt ?? defaultStartedAt,
      completedAt: defaultCompletedAt,
      responsible: stage.responsible,
      notes: stage.notes,
    };
  });
}

export function buildProjectTimeline(input: {
  status: ProjectStatus;
  referenceDate?: string;
  estimatedDeliveryDate?: string;
  now?: Date;
}): ProjectTimelineStage[] {
  const now = input.now ?? new Date();
  const baseDate = input.referenceDate ? new Date(input.referenceDate) : new Date();
  const fallbackBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const currentIndex = STATUS_STAGE_INDEX[input.status];
  const isCanceled = input.status === 'cancelado';

  return PROJECT_STAGE_PLAN.map((stage, index) => {
    const plannedAt =
      stage.id === 'entrega' && input.estimatedDeliveryDate
        ? input.estimatedDeliveryDate
        : addDaysIso(fallbackBase, stage.offsetDays);

    const plannedDate = new Date(plannedAt);
    const done = !isCanceled && (input.status === 'entregue' ? true : index < currentIndex);
    const isCurrent = !isCanceled && input.status !== 'entregue' && index === currentIndex;
    const isOverdue = !done && !isCanceled && !Number.isNaN(plannedDate.getTime()) && plannedDate < now;

    return {
      id: stage.id,
      label: stage.label,
      plannedAt,
      done,
      isCurrent,
      isOverdue,
    };
  });
}
