# Ads Intelligence en Nexo

Ads Intelligence amplía Nexo; no crea otra aplicación ni modifica el contenido de las tiendas, productos, pedidos, usuarios o Google Sheets existentes. Sus tablas se vinculan por `workspace_owner_id`, `store_id`, `product_id` y, cuando se use en una fase posterior, `order_id`.

## Antes de habilitarlo en producción

1. Crea un respaldo de Nexo desde **Configuración > Recuperación automática** y conserva una exportación JSON.
2. Aplica `drizzle/0010_ads_intelligence.sql` a la base D1 de producción. La migración solo crea tablas nuevas; no altera ni elimina datos existentes.
3. Despliega el código y abre **Publicidad**. Sin Meta, el módulo funciona para costeo y cierres manuales.
4. Registra por producto un costo vigente y después los cierres diarios. Un pedido pendiente o un adelanto no debe registrarse como venta cobrada.

Para revertir la interfaz basta volver al despliegue anterior. No elimines las tablas de Ads Intelligence: conservan el historial financiero y no interfieren con el resto de Nexo.

## Meta Marketing API: configuración segura

Guarda estas variables únicamente como secretos del Worker/hosting, nunca en el navegador, código, tickets ni chat:

- `META_MARKETING_ACCESS_TOKEN`: token autorizado para la cuenta publicitaria, con el permiso mínimo `ads_read`.
- `META_MARKETING_GRAPH_VERSION`: opcional; por ejemplo `v24.0`.
- `META_MARKETING_AD_ACCOUNT_IDS`: opcional; lista separada por comas de las cuentas permitidas, sin el prefijo `act_`.

La primera sincronización consulta cuentas, campañas e Insights por campaña y día. Guarda snapshots idempotentes por cuenta, campaña y fecha, por lo que una reconciliación posterior reemplaza el gasto en vez de sumarlo dos veces. Se limita el botón manual a una ejecución por minuto por tienda. La API no incluye ningún endpoint que cambie campañas: no requiere `ads_management` y no puede pausar, activar ni editar anuncios.

Meta deberá autorizar el token contra las cuentas indicadas. Para cuentas de terceros, antes de conectar revisa App Review, Advanced Access y verificación empresarial vigentes. No se presupone acceso permanente: cuando el token expire, la interfaz mostrará el error de conexión y seguirá funcionando en modo manual.

## Fórmulas y límites

- Ingreso neto = monto efectivamente cobrado menos reembolsos aplicables.
- Contribución antes de anuncios = ingreso neto menos costos variables versionados.
- Contribución después de anuncios = contribución antes de anuncios menos gasto Meta.
- CPA y ROAS se muestran como `—` cuando su denominador no existe.
- Si falta un cierre diario, el estado es **Datos insuficientes**, nunca “cero ventas”.
- Si una campaña promociona varios productos, el gasto se mantiene a nivel de campaña hasta que haya una regla explícita de atribución; no se duplica por producto.

Las alertas son únicamente informativas. La automatización de pausa está deliberadamente ausente y desactivada.

## Referencia Casa Mavela

Al seleccionar una tienda llamada Casa Mavela, los formularios sugieren —sin guardar automáticamente— costo de producto S/28, empaque S/2, delivery Lima S/13, precio S/63, presupuesto S/4/día y CPA objetivo S/10. La usuaria puede cambiar cualquier valor antes de guardarlo. Con una venta cobrada de S/63 y S/10 de anuncios, el resultado esperado es contribución S/10, CPA S/10 y ROAS 6.3x.

## Google Sheets

El archivo original sigue siendo solo referencia y no se escribe desde Nexo. El endpoint interno `sheets.preview` obtiene una vista previa de solo lectura de una hoja pública/autorizada; `sheets.commit` exige `confirm: true`, asocia cada fila a un producto de la misma tienda y deduplica por producto, vigencia y clave de origen antes de crear versiones de costo en Nexo. La pantalla no ejecuta esa importación automáticamente.

Las fórmulas observadas en la hoja no son fuente contable certificada: en especial, validar el tratamiento del IGV y la tasa `4x1000` con asesoría contable antes de usarlos como costo.
