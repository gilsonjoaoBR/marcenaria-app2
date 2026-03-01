export type Id = string;

export type ContactChannel = 'whatsapp' | 'phone' | 'instagram' | 'email';

export type ProjectStatus =
  | 'agendado'
  | 'visitado'
  | 'orcamento_enviado'
  | 'aguardando_aprovacao'
  | 'aprovado'
  | 'em_producao'
  | 'entregue'
  | 'cancelado';

export type AppointmentStatus = 'agendado' | 'realizado' | 'cancelado';

export type BudgetStatus = 'rascunho' | 'enviado' | 'aprovado' | 'reprovado' | 'expirado';

export type StockMovementType = 'entrada' | 'saida' | 'ajuste';

export interface Client {
  id: Id;
  fullName: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  instagram?: string;
  address: string;
  neighborhood?: string;
  city: string;
  state: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: Id;
  clientId: Id;
  projectId?: Id;
  status: AppointmentStatus;
  scheduledAt: string;
  durationMinutes: number;
  address: string;
  contactName: string;
  contactPhone: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: Id;
  clientId: Id;
  title: string;
  description?: string;
  environment?: string;
  status: ProjectStatus;
  budgetStatus: BudgetStatus;
  budgetAmountCents?: number;
  budgetSentAt?: string;
  budgetApprovedAt?: string;
  estimatedDeliveryDate?: string;
  actualDeliveryDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockItem {
  id: Id;
  sku?: string;
  name: string;
  unit: 'un' | 'm' | 'm2' | 'kit' | 'par';
  currentQuantity: number;
  minimumQuantity: number;
  averageCostCents?: number;
  location?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: Id;
  itemId: Id;
  type: StockMovementType;
  quantity: number;
  unitCostCents?: number;
  projectId?: Id;
  clientId?: Id;
  supplier?: string;
  occurredAt: string;
  notes?: string;
  createdAt: string;
}

export interface DashboardMetrics {
  pendingBudgets: number;
  approvedBudgets: number;
  deliveriesThisWeek: number;
  lowStockItems: number;
}