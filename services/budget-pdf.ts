import type { Appointment, BudgetLineItem, Client, Project } from '@/types/business';

import type { BusinessProfile } from './business-profile';

type BudgetPdfInput = {
  appointment: Appointment;
  client?: Client;
  project?: Project;
  businessProfile?: BusinessProfile;
  budgetAmountCents: number;
  budgetSubtotalCents?: number;
  budgetItems?: BudgetLineItem[];
  budgetDiscountCents?: number;
  budgetDepositCents?: number;
  budgetInstallmentCount?: number;
  budgetTitle: string;
  budgetValidityDays: number;
  budgetPaymentTerms: string;
  budgetNotes: string;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrencyFromCents(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDateOnly(value: string) {
  const date = new Date(value);
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function addDays(baseIso: string, days: number) {
  const base = new Date(baseIso);
  base.setDate(base.getDate() + days);
  return base.toISOString();
}

function buildProposalNumber(appointment: Appointment) {
  const digits = appointment.id.replace(/\D/g, '').slice(-6) || '000001';
  return `PROP-${digits}`;
}

export function buildBudgetPdfHtml(input: BudgetPdfInput) {
  const clientName = input.client?.fullName ?? input.appointment.contactName;
  const projectName = input.project?.title ?? input.budgetTitle;
  const proposalDate = new Date().toISOString();
  const validityDate = addDays(proposalDate, Math.max(1, input.budgetValidityDays));
  const budgetSubtotalCents = input.budgetSubtotalCents ?? input.budgetAmountCents;
  const budgetDiscountCents = input.budgetDiscountCents ?? 0;
  const budgetDepositCents = input.budgetDepositCents ?? 0;
  const budgetInstallmentCount = Math.max(1, input.budgetInstallmentCount ?? 1);
  const installmentBaseCents = Math.max(input.budgetAmountCents - budgetDepositCents, 0);
  const installmentValueCents =
    budgetInstallmentCount > 1 ? Math.round(installmentBaseCents / budgetInstallmentCount) : installmentBaseCents;
  const companyName = input.businessProfile?.companyName?.trim() || 'Sua marcenaria';
  const companyDescription =
    input.businessProfile?.description?.trim() || 'Proposta comercial para marcenaria sob medida';
  const companyAddress = input.businessProfile?.address?.trim() || 'Endereco da empresa nao informado';
  const companyContact = input.businessProfile?.contact?.trim() || 'Contato da empresa nao informado';
  const companyDocument = input.businessProfile?.document?.trim() || 'Documento nao informado';
  const companyEmail = input.businessProfile?.email?.trim() || '';
  const companyInstagram = input.businessProfile?.instagram?.trim() || '';
  const companyWebsite = input.businessProfile?.website?.trim() || '';
  const companySignature = input.businessProfile?.proposalSignature?.trim() || companyName;
  const companyFooter =
    input.businessProfile?.proposalFooter?.trim() ||
    'Documento gerado pelo app de marcenaria. Recomenda-se validar materiais, ferragens, prazos e condicoes finais antes da aprovacao comercial.';
  const companyLogoUri = input.businessProfile?.logoUri?.trim() || '';
  const projectEnvironment = input.appointment.environment?.trim() || input.project?.environment?.trim() || 'Nao informado';
  const projectNotes = input.budgetNotes.trim() || input.appointment.notes?.trim() || 'Sem observacoes adicionais.';

  return `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: Arial, sans-serif;
            color: #22303C;
            background: #F4F6F8;
            padding: 28px;
          }
          .sheet {
            background: #FFFFFF;
            border: 1px solid #D5DCE4;
            border-radius: 18px;
            overflow: hidden;
          }
          .hero {
            background: linear-gradient(135deg, #F1E1D2 0%, #E9EEF3 100%);
            padding: 28px;
            border-bottom: 1px solid #D5DCE4;
          }
          .hero-top {
            display: flex;
            justify-content: space-between;
            gap: 16px;
            align-items: flex-start;
          }
          .brand {
            max-width: 70%;
            display: flex;
            gap: 14px;
            align-items: flex-start;
            flex-direction: row;
          }
          .brand-copy {
            flex: 1;
          }
          .brand-logo {
            width: 76px;
            height: 76px;
            border-radius: 14px;
            border: 1px solid #D5DCE4;
            background: #FFFFFF;
            object-fit: contain;
            padding: 6px;
          }
          .eyebrow {
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 1.4px;
            color: #6B7280;
            margin-bottom: 8px;
          }
          h1 {
            margin: 0 0 8px 0;
            font-size: 28px;
            color: #22303C;
          }
          .subtitle {
            margin: 0;
            color: #4B5563;
            line-height: 1.5;
          }
          .proposal-box {
            min-width: 190px;
            background: #FFFFFF;
            border: 1px solid #D5DCE4;
            border-radius: 14px;
            padding: 14px 16px;
          }
          .proposal-label {
            color: #6B7280;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 1.2px;
          }
          .proposal-value {
            margin-top: 4px;
            font-size: 16px;
            font-weight: bold;
            color: #22303C;
          }
          .content {
            padding: 24px 28px 28px;
          }
          .summary {
            display: grid;
            grid-template-columns: 1.2fr 0.8fr;
            gap: 16px;
            margin-bottom: 20px;
          }
          .card {
            border: 1px solid #D5DCE4;
            border-radius: 14px;
            padding: 16px;
            background: #FBFCFD;
          }
          .card h2 {
            margin: 0 0 12px 0;
            font-size: 15px;
            color: #22303C;
          }
          .info-row {
            margin-bottom: 8px;
            line-height: 1.45;
          }
          .label {
            font-weight: bold;
            color: #334155;
          }
          .total-box {
            border-radius: 16px;
            padding: 18px;
            background: #22303C;
            color: #FFFFFF;
            min-height: 100%;
          }
          .total-box .label {
            color: #D7E1EB;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 1.3px;
          }
          .total-box .value {
            margin-top: 8px;
            font-size: 30px;
            font-weight: bold;
          }
          .two-col {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            margin-bottom: 16px;
          }
          .note-box {
            white-space: pre-wrap;
            line-height: 1.55;
            color: #334155;
          }
          .footer {
            margin-top: 18px;
            padding-top: 16px;
            border-top: 1px solid #D5DCE4;
            color: #6B7280;
            font-size: 12px;
            line-height: 1.5;
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="hero">
            <div class="hero-top">
              <div class="brand">
                ${companyLogoUri ? `<img src="${escapeHtml(companyLogoUri)}" class="brand-logo" />` : ''}
                <div class="brand-copy">
                  <div class="eyebrow">Proposta comercial</div>
                  <h1>${escapeHtml(input.budgetTitle)}</h1>
                  <p class="subtitle">${escapeHtml(companyDescription)}</p>
                </div>
              </div>
              <div class="proposal-box">
                <div class="proposal-label">Numero</div>
                <div class="proposal-value">${escapeHtml(buildProposalNumber(input.appointment))}</div>
                <div class="proposal-label" style="margin-top:10px;">Emissao</div>
                <div class="proposal-value">${escapeHtml(formatDateOnly(proposalDate))}</div>
              </div>
            </div>
          </div>
          <div class="content">
            <div class="summary">
              <div class="card">
                <h2>Dados da empresa</h2>
                <div class="info-row"><span class="label">Empresa: </span>${escapeHtml(companyName)}</div>
                <div class="info-row"><span class="label">Contato: </span>${escapeHtml(companyContact)}</div>
                <div class="info-row"><span class="label">Documento: </span>${escapeHtml(companyDocument)}</div>
                <div class="info-row"><span class="label">Endereco: </span>${escapeHtml(companyAddress)}</div>
                ${companyEmail ? `<div class="info-row"><span class="label">E-mail: </span>${escapeHtml(companyEmail)}</div>` : ''}
                ${companyInstagram ? `<div class="info-row"><span class="label">Instagram: </span>${escapeHtml(companyInstagram)}</div>` : ''}
                ${companyWebsite ? `<div class="info-row"><span class="label">Site: </span>${escapeHtml(companyWebsite)}</div>` : ''}
              </div>
              <div class="total-box">
                <div class="label">Valor total</div>
                <div class="value">${escapeHtml(formatCurrencyFromCents(input.budgetAmountCents))}</div>
                ${
                  budgetDiscountCents > 0
                    ? `<div style="margin-top:8px; font-size:13px; color:#D7E1EB;">Desconto aplicado: ${escapeHtml(
                        formatCurrencyFromCents(budgetDiscountCents)
                      )}</div>`
                    : ''
                }
                <div style="margin-top:12px; font-size:13px; color:#D7E1EB;">
                  Validade ate ${escapeHtml(formatDateOnly(validityDate))}
                </div>
              </div>
            </div>

            <div class="two-col">
              <div class="card">
                <h2>Cliente e obra</h2>
                <div class="info-row"><span class="label">Cliente: </span>${escapeHtml(clientName)}</div>
                <div class="info-row"><span class="label">Contato: </span>${escapeHtml(input.appointment.contactPhone)}</div>
                <div class="info-row"><span class="label">Projeto: </span>${escapeHtml(projectName)}</div>
                <div class="info-row"><span class="label">Ambiente: </span>${escapeHtml(projectEnvironment)}</div>
                <div class="info-row"><span class="label">Endereco da obra: </span>${escapeHtml(input.appointment.address)}</div>
              </div>
              <div class="card">
                <h2>Referencia da visita</h2>
                <div class="info-row"><span class="label">Visita tecnica: </span>${escapeHtml(formatDateTime(input.appointment.scheduledAt))}</div>
                <div class="info-row"><span class="label">Prazo de resposta: </span>${escapeHtml(String(Math.max(1, input.budgetValidityDays)))} dias</div>
                <div class="info-row"><span class="label">Condicoes de pagamento: </span>${escapeHtml(input.budgetPaymentTerms.trim() || 'A combinar')}</div>
                <div class="info-row"><span class="label">Valor base: </span>${escapeHtml(
                  formatCurrencyFromCents(budgetSubtotalCents)
                )}</div>
                <div class="info-row"><span class="label">Sinal: </span>${escapeHtml(
                  formatCurrencyFromCents(budgetDepositCents)
                )}</div>
                <div class="info-row"><span class="label">Parcelamento: </span>${escapeHtml(
                  budgetInstallmentCount > 1
                    ? `${budgetInstallmentCount}x de ${formatCurrencyFromCents(installmentValueCents)}`
                    : 'Pagamento unico'
                )}</div>
              </div>
            </div>

            <div class="card" style="margin-bottom:16px;">
              <h2>Escopo resumido</h2>
              <div class="note-box">
                Proposta para execucao de marcenaria sob medida referente ao ambiente ${escapeHtml(projectEnvironment)}.
                O valor considera levantamento tecnico, desenvolvimento e execucao conforme alinhamento comercial.
              </div>
            </div>

            ${
              input.budgetItems && input.budgetItems.length > 0
                ? `
            <div class="card" style="margin-bottom:16px;">
              <h2>Composicao do orcamento</h2>
              <table style="width:100%; border-collapse:collapse;">
                <thead>
                  <tr>
                    <th style="text-align:left; padding:8px 0; border-bottom:1px solid #D5DCE4; color:#6B7280;">Item</th>
                    <th style="text-align:right; padding:8px 0; border-bottom:1px solid #D5DCE4; color:#6B7280;">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  ${input.budgetItems
                    .map(
                      (item) => `
                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #EEF2F6;">${escapeHtml(item.description)}</td>
                      <td style="padding:10px 0; border-bottom:1px solid #EEF2F6; text-align:right; font-weight:bold;">${escapeHtml(
                        formatCurrencyFromCents(item.amountCents)
                      )}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
                : ''
            }

            <div class="card">
              <h2>Observacoes</h2>
              <div class="note-box">${escapeHtml(projectNotes)}</div>
            </div>

            <div class="footer">
              <div><strong>Assinatura comercial:</strong> ${escapeHtml(companySignature)}</div>
              <div style="margin-top:8px;">${escapeHtml(companyFooter)}</div>
            </div>
          </div>
        </div>
      </body>
    </html>
  `;
}
