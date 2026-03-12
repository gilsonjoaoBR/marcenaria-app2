import type { Appointment, Client, Project, ProjectStatus } from '@/types/business';

type BuildProjectFromVisitInput = {
  appointment: Appointment;
  client: Client;
  projectName?: string;
  initialStatus?: ProjectStatus;
  currentStage?: string;
};

type BuildProjectFromVisitResult = {
  project: Project;
  nextAppointmentProjectId: string;
};

function addDaysIso(baseIso: string, days: number) {
  const base = new Date(baseIso);
  if (Number.isNaN(base.getTime())) return undefined;
  const next = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
  return next.toISOString();
}

export function buildDefaultProjectName(appointment: Appointment, client: Client) {
  const environment = appointment.environment?.trim();
  if (environment) return `${environment} - ${client.fullName}`;
  return `Projeto - ${client.fullName}`;
}

export function buildProjectFromVisit(input: BuildProjectFromVisitInput): BuildProjectFromVisitResult {
  const now = new Date().toISOString();
  const title = (input.projectName?.trim() || buildDefaultProjectName(input.appointment, input.client)).trim();
  const initialStatus = input.initialStatus ?? 'visitado';
  const currentStage = input.currentStage?.trim() || 'Visita/Medicao';
  const projectId = `pro-${Date.now()}`;

  const project: Project = {
    id: projectId,
    clientId: input.appointment.clientId,
    appointmentId: input.appointment.id,
    title,
    status: initialStatus,
    budgetStatus: 'rascunho',
    currentStage,
    siteAddress: input.appointment.address,
    referenceDate: input.appointment.scheduledAt,
    environment: input.appointment.environment,
    notes: input.appointment.notes,
    estimatedDeliveryDate: addDaysIso(input.appointment.scheduledAt, 15),
    createdAt: now,
    updatedAt: now,
  };

  return {
    project,
    nextAppointmentProjectId: projectId,
  };
}
