# Nexo: de proyecto a funcionando

Guía para dejar Nexo atendiendo clientes reales por WhatsApp. Los comandos no se han ejecutado contra tu cuenta: verifica cada paso la primera vez.

## 0. Antes de todo
- Cambia el PIN de acceso (`NEXO_ADMIN_PASSWORD`): el actual se compartió en un chat.
- Nunca pegues tokens ni claves en chats, issues ni archivos del repositorio.

## 1. Cloudflare (el worker `nexo` ya existe)
```powershell
npx wrangler login
pnpm install
pnpm build
npx wrangler d1 migrations apply nexo-db --remote --config wrangler.production.jsonc
npx wrangler deploy --config wrangler.production.jsonc
```
Secretos (cada comando te pide el valor; no queda en el historial):
```powershell
npx wrangler secret put NEXO_ADMIN_PASSWORD   # tu PIN de 6 dígitos
npx wrangler secret put WHATSAPP_ACCESS_TOKEN
npx wrangler secret put WHATSAPP_APP_SECRET
npx wrangler secret put WHATSAPP_VERIFY_TOKEN # una frase que inventas tú
npx wrangler secret put GEMINI_API_KEY        # o ANTHROPIC_API_KEY / NEXO_OPENAI_API_KEY
```
Sin clave de IA el chat sigue funcionando pero deriva toda conversación a una persona.

## 2. Meta (WhatsApp Cloud API)
1. En developers.facebook.com crea una app tipo Business y añade el producto WhatsApp.
2. Con el número de prueba que da Meta puedes probar gratis con hasta 5 destinatarios. Para tu número real, regístralo en WhatsApp Business Platform.
3. En Business Manager crea un usuario del sistema y genera un token permanente con `whatsapp_business_messaging` y `whatsapp_business_management`. Ese es `WHATSAPP_ACCESS_TOKEN`.
4. En Configuración de la app → Básica copia la clave secreta: es `WHATSAPP_APP_SECRET`.
5. En WhatsApp → Configuración, webhook:
   - URL: `https://TU-WORKER.workers.dev/api/whatsapp/webhook`
   - Token de verificación: el mismo de `WHATSAPP_VERIFY_TOKEN`
   - Suscríbete al campo `messages`.
6. En Nexo → Canales, pega el Phone Number ID y el WABA ID de esa tienda y actívala.

Costos: responder dentro de la ventana de 24 h tras un mensaje del cliente es texto libre. Las plantillas fuera de esa ventana pueden cobrarse: revisa la tarifa vigente de Meta antes de usarlas.

## 3. Prueba de extremo a extremo
- [ ] El webhook se verifica en Meta (aparece como verificado).
- [ ] Escribes al número desde tu celular y la conversación aparece en la bandeja.
- [ ] Respondes desde la bandeja y el mensaje llega a tu celular.
- [ ] Activas la IA en esa conversación y responde con el catálogo correcto.
- [ ] Creas un pedido con pago adelantado y otro con contraentrega en Lima; el riesgo se muestra donde corresponde.
- [ ] En un pedido pendiente de Lima con contraentrega pulsas "Pedir confirmación por WhatsApp" y el mensaje llega al cliente (solo funciona si el cliente te escribió en las últimas 24 h).
- [ ] Adjuntas un comprobante y puedes abrirlo.
- [ ] Haces un respaldo y lo restauras en una tienda de prueba.

## 4. Antes de usarlo a escala
Cola de procesamiento para los webhooks, límites por origen y política de retención de datos (ver `docs/CODEX_HANDOFF.md`).
