import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { normalizeWorkspace, type Workspace } from '../../../lib/domain';
import { codConfirmationText, confirmationMarker } from '../../../lib/confirmation';
import { normalizePeruPhone } from '../../../lib/peru';
import { recordWorkspaceActivity } from '../../../lib/workspace-audit';
import { resolveWorkspaceAccess, selectedWorkspaceOwner } from '../../../lib/workspace-access';
import { getChatGPTUser } from '../../chatgpt-auth';
import { sendWhatsAppText, whatsappRecipient } from '../../../lib/whatsapp';

export const dynamic = 'force-dynamic';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
});
const fail = (message: string, status: number) => Object.assign(new Error(message), { status });

/**
 * Envía por WhatsApp la confirmación de una contraentrega de Lima, por la conversación que el cliente ya abrió.
 * WhatsApp solo permite texto libre dentro de las 24 h desde el último mensaje del cliente; fuera de esa ventana Meta lo rechaza.
 */
export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) throw fail('Origen no permitido.', 403);
    const user = await getChatGPTUser();
    if (!user) throw fail('Inicia sesión para continuar.', 401);
    if (!env.DB) throw fail('El almacenamiento no está disponible.', 503);
    const db = env.DB;
    const input = z.object({ storeId: z.string().min(1).max(100), orderId: z.string().min(1).max(100) })
      .parse(JSON.parse((await request.text()).slice(0, 2000)));

    const access = await resolveWorkspaceAccess(db, user, selectedWorkspaceOwner(request));
    const row = await db.prepare('SELECT payload FROM workspaces WHERE owner_id = ?').bind(access.ownerId).first<{ payload: string }>();
    const workspace = normalizeWorkspace(row ? JSON.parse(row.payload) as Workspace : { stores: [] });
    const store = workspace.stores.find((s) => s.id === input.storeId);
    const order = store?.orders.find((o) => o.id === input.orderId);
    if (!store || !order) throw fail('No encuentro ese pedido en tu espacio.', 404);
    if (order.paymentPlan !== 'lima-cod' || order.status !== 'Pendiente') {
      throw fail('Solo se confirman pedidos pendientes de Lima con contraentrega.', 409);
    }
    const wa = normalizePeruPhone(store.contacts.find((c) => c.id === order.contactId)?.phone || '');
    if (!wa) throw fail('El cliente no tiene un celular peruano válido.', 409);

    const conversation = await db.prepare(
      `SELECT id, external_id FROM conversations
        WHERE workspace_owner_id = ? AND store_id = ? AND channel = 'WhatsApp' AND external_id LIKE ?
        ORDER BY updated_at DESC LIMIT 1`,
    ).bind(access.ownerId, store.id, `%:${wa}`).first<{ id: string; external_id: string }>();
    if (!conversation) {
      throw fail('Este cliente no ha escrito por WhatsApp. Sin un mensaje suyo en las últimas 24 h solo se pueden enviar plantillas aprobadas por Meta.', 404);
    }
    const already = await db.prepare(
      `SELECT 1 AS found FROM conversation_messages WHERE conversation_id = ? AND sender = 'team' AND body LIKE ? LIMIT 1`,
    ).bind(conversation.id, `%${confirmationMarker(order.number)}%`).first();
    if (already) throw fail('Ya enviaste la confirmación de este pedido.', 409);

    const recipient = whatsappRecipient(conversation.external_id);
    const phoneNumberId = conversation.external_id.split(':')[0];
    if (!recipient || !/^\d{5,30}$/.test(phoneNumberId)) throw fail('La conversación no tiene un destinatario de WhatsApp válido.', 409);

    const text = codConfirmationText(order, store);
    await sendWhatsAppText({ env, phoneNumberId, recipient, text });
    const now = new Date().toISOString();
    await db.batch([
      db.prepare(
        `INSERT INTO conversation_messages (id, conversation_id, workspace_owner_id, sender, actor_user_id, body, created_at)
         VALUES (?, ?, ?, 'team', ?, ?, ?)`,
      ).bind(crypto.randomUUID(), conversation.id, access.ownerId, user.userId, text, now),
      db.prepare(
        `UPDATE conversations SET status = 'waiting', last_message_preview = ?, last_message_at = ?, updated_at = ?
          WHERE id = ? AND workspace_owner_id = ?`,
      ).bind(text.slice(0, 180), now, now, conversation.id, access.ownerId),
    ]);
    await recordWorkspaceActivity(db, { access, user, action: 'order.confirmation', summary: 'Envió la confirmación de contraentrega por WhatsApp' });
    return json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) return json({ error: 'Revisa los datos.' }, 400);
    const known = error as { message?: string; status?: number };
    return json({ error: known.status ? known.message : 'No se pudo enviar la confirmación.' }, known.status || 500);
  }
}
