import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePeruPhone } from '../lib/peru.ts';
import { codRisk } from '../lib/risk.ts';

const contact = (phone = '987 654 321') => ({ id: 'c1', name: 'Ana', phone, email: '', stage: 'Nuevo', notes: '' });
const order = (over: any = {}) => ({
  id: 'o1', contactId: 'c1', total: 100, paymentPlan: 'lima-cod' as const,
  items: [{ productId: 'p', name: 'x', quantity: 1, price: 100 }], status: 'Pendiente', ...over,
});
const past = (status: string, n = 1) => Array.from({ length: n }, (_, i) => ({ ...order({ id: `old${status}${i}`, status }) }));

test('Normaliza celulares peruanos y rechaza lo que no lo es', () => {
  assert.equal(normalizePeruPhone('987 654 321'), '51987654321');
  assert.equal(normalizePeruPhone('+51 987-654-321'), '51987654321');
  assert.equal(normalizePeruPhone('0051987654321'), '51987654321');
  assert.equal(normalizePeruPhone('12345'), undefined);
  assert.equal(normalizePeruPhone('887654321'), undefined);
});

test('Un pedido con adelanto no tiene riesgo de cobro', () => {
  const r = codRisk(order({ paymentPlan: 'province-advance', total: 900 }), { orders: [], contacts: [contact()] } as any);
  assert.deepEqual([r.score, r.level], [0, 'bajo']);
});

test('Cliente nuevo con monto bajo queda en riesgo bajo y explica por qué', () => {
  const r = codRisk(order(), { orders: [], contacts: [contact()] } as any);
  assert.equal(r.level, 'bajo');
  assert.ok(r.reasons.some((x) => x.includes('Cliente nuevo')));
});

test('Monto alto, muchas unidades y teléfono inválido suben el riesgo a alto', () => {
  const o = order({ total: 300, items: [{ productId: 'p', name: 'x', quantity: 4, price: 75 }] });
  const r = codRisk(o, { orders: [], contacts: [contact('123')] } as any);
  assert.equal(r.level, 'alto');
  assert.ok(r.score >= 55);
});

test('Cancelaciones previas pesan más y un cliente que siempre recibió baja el riesgo', () => {
  const bad = codRisk(order({ total: 150 }), { orders: past('Cancelado', 2), contacts: [contact()] } as any);
  assert.equal(bad.level, 'alto');
  const good = codRisk(order({ total: 150 }), { orders: past('Entregado', 3), contacts: [contact()] } as any);
  assert.ok(good.score < bad.score);
  assert.ok(good.reasons.some((x) => x.includes('siempre recibió')));
});
