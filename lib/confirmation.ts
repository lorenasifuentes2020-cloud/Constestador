import type { Order, Store } from './domain.ts';

const soles = (n: number) => `S/ ${n % 1 === 0 ? n : n.toFixed(2)}`;

/**
 * Mensaje para confirmar una contraentrega en Lima antes de enviar. Solo usa datos del pedido:
 * no ofrece descuentos ni cuentas de pago, porque la tienda no los tiene registrados.
 */
export function codConfirmationText(order: Pick<Order, 'number' | 'customer' | 'items' | 'total'>, store: Pick<Store, 'name'>): string {
  const first = order.customer.trim().split(/\s+/)[0] || 'cliente';
  const shown = order.items.slice(0, 5).map((i) => `${i.quantity} × ${i.name}`);
  const more = order.items.length > 5 ? ` y ${order.items.length - 5} más` : '';
  return [
    `Hola ${first}, recibimos tu pedido ${order.number} en ${store.name}:`,
    `${shown.join(', ')}${more}.`,
    `Pagas ${soles(order.total)} al recibirlo.`,
    '¿Confirmas tu dirección de entrega y que estarás para recibirlo? Responde SÍ para confirmar o dinos qué cambiar.',
  ].join('\n');
}

/** Parte fija del texto que identifica la confirmación de un pedido, para no enviarla dos veces. */
export const confirmationMarker = (number: string) => `recibimos tu pedido ${number} en`;
