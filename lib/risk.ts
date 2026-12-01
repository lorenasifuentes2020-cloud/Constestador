import type { Order, Store } from './domain.ts';
import { normalizePeruPhone } from './peru.ts';

export type RiskLevel = 'bajo' | 'medio' | 'alto';
export type CodRisk = { score: number; level: RiskLevel; reasons: string[] };

/**
 * Riesgo de una contraentrega en Lima (0 a 100), por reglas auditables: cada punto tiene su razón. No es un modelo.
 * Sirve para decidir si conviene confirmar con el cliente antes de enviar. Los pedidos con adelanto no tienen riesgo de cobro.
 */
export function codRisk(
  order: Pick<Order, 'id' | 'contactId' | 'total' | 'paymentPlan' | 'items'>,
  store: Pick<Store, 'orders' | 'contacts'>,
): CodRisk {
  if (order.paymentPlan !== 'lima-cod') {
    return { score: 0, level: 'bajo', reasons: ['Pago adelantado: no hay cobro en riesgo.'] };
  }
  let score = 10;
  const reasons = ['Contraentrega: el cobro depende de que el cliente reciba.'];
  const before = store.orders.filter((o) => o.contactId === order.contactId && o.id !== order.id);
  const delivered = before.filter((o) => o.status === 'Entregado').length;
  const bad = before.filter((o) => o.status === 'Cancelado').length;
  if (before.length === 0) {
    score += 15;
    reasons.push('Cliente nuevo, sin historial.');
  } else {
    if (bad > 0) {
      score += Math.min(40, 25 * bad);
      reasons.push(`${bad} ${bad === 1 ? 'pedido cancelado antes' : 'pedidos cancelados antes'}.`);
    }
    if (delivered >= 2 && bad === 0) {
      score -= 10;
      reasons.push('Cliente recurrente que siempre recibió.');
    }
  }
  if (order.total >= 230) {
    score += 25;
    reasons.push('Valor alto a cobrar (desde S/ 230).');
  } else if (order.total >= 140) {
    score += 12;
    reasons.push('Valor medio-alto a cobrar (desde S/ 140).');
  }
  if (order.items.reduce((sum, item) => sum + item.quantity, 0) >= 4) {
    score += 8;
    reasons.push('Muchas unidades en un solo pedido.');
  }
  const contact = store.contacts.find((c) => c.id === order.contactId);
  if (!contact || !normalizePeruPhone(contact.phone)) {
    score += 20;
    reasons.push('El teléfono del cliente no es un celular peruano válido.');
  }
  score = Math.max(0, Math.min(100, score));
  return { score, level: score >= 55 ? 'alto' : score >= 30 ? 'medio' : 'bajo', reasons };
}
