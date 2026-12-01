import test from 'node:test';
import assert from 'node:assert/strict';
import { codConfirmationText, confirmationMarker } from '../lib/confirmation.ts';

const order = { number: 'P-0007', customer: 'Ana María Pérez', total: 126.5, items: [{ productId: 'p', name: 'Café 340 g', quantity: 2, price: 63.25 }] };

test('La confirmación nombra al cliente, el pedido, el monto y pide confirmar', () => {
  const t = codConfirmationText(order, { name: 'Mi tienda' });
  assert.match(t, /^Hola Ana, recibimos tu pedido P-0007 en Mi tienda:/);
  assert.ok(t.includes('2 × Café 340 g'));
  assert.ok(t.includes('Pagas S/ 126.50 al recibirlo.'));
  assert.ok(t.includes('Responde SÍ'));
  assert.ok(t.includes(confirmationMarker('P-0007')));
});

test('Montos enteros sin decimales, lista corta de productos y sin inventar descuentos', () => {
  const many = { ...order, total: 300, items: Array.from({ length: 7 }, (_, i) => ({ productId: `p${i}`, name: `Prod ${i}`, quantity: 1, price: 1 })) };
  const t = codConfirmationText(many, { name: 'T' });
  assert.ok(t.includes('S/ 300 al recibirlo'));
  assert.ok(t.includes('y 2 más'));
  assert.ok(!/descuento|yape|plin|cuenta/i.test(t));
});
