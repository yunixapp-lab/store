# Tapachula Store — modelo operativo de la plataforma

**Estado:** definición funcional inicial  
**Rama:** `concept/tapachula-store-local`  
**Proveedor de pagos:** pendiente de selección entre Stripe y Conekta

Este documento fija las reglas funcionales del servicio. No significa que los cobros, las órdenes o los pagos a terceros ya estén habilitados en producción.

## 1. Modelo comercial

Tapachula Store es el proveedor principal frente al cliente. El cliente compra una reparación completa a Tapachula Store; no contrata ni paga directamente al técnico o al distribuidor.

Tapachula Store:
- publica el servicio y el precio completo;
- recibe el pago del cliente;
- coordina la asignación del técnico;
- compra o reserva la refacción con el distribuidor;
- controla la atención, la entrega, la garantía, las cancelaciones y los reembolsos;
- liquida por separado las obligaciones con el proveedor de refacciones y con el técnico.

## 2. Regla de asignación y privacidad del técnico

La identidad del técnico no se muestra antes de confirmar el pago.

1. Antes del pago, el cliente consulta el servicio, el precio total, las condiciones, la zona y el tiempo estimado. No ve nombre, fotografía, teléfono ni perfil del técnico.
2. La pasarela confirma el pago mediante una notificación validada por el servidor. Una redirección del navegador o una captura de pantalla no acreditan el pago.
3. La orden pasa a `paid_pending_assignment`.
4. Operaciones asigna un técnico que cumpla especialidad, compatibilidad, disponibilidad, capacidad y zona.
5. Cuando la asignación está confirmada, el cliente recibe la identidad profesional y el punto de atención correspondiente.
6. El técnico ve únicamente los datos del pedido que necesita para realizar el trabajo.

El QR o código del ticket identifica la orden, pero no contiene datos personales ni permite consultar órdenes ajenas. La recepción y la entrega deben utilizar verificaciones de un solo uso, separadas y con vencimiento.

## 3. Ciclo de la reparación

Estados iniciales de la orden:

`draft → awaiting_payment → paid_pending_assignment → assigned → received_at_workshop → diagnosis → awaiting_customer_approval → repairing → quality_check → ready_for_handoff → delivered → completed`

Las órdenes pueden pasar a cancelación o excepción conforme a las transiciones controladas del módulo de dominio.

Los estados de orden, pago, asignación y reembolso se conservan por separado. Por ejemplo, una orden puede estar en diagnóstico mientras el pago está confirmado y la asignación ya fue aceptada.

Si el diagnóstico detecta una falla o refacción distinta a la cotizada, el trabajo se pausa. Tapachula Store entrega un presupuesto revisado y solicita autorización expresa antes de cobrar una diferencia o continuar.

## 4. Política de pagos independiente del proveedor

El modelo no depende de Stripe o Conekta. La aplicación se comunica con un adaptador común de pagos que deberá implementar:
- creación de una sesión de pago;
- validación de firma de webhook en el servidor;
- actualización idempotente del pago;
- solicitud de reembolso total o parcial;
- consulta y conciliación de transacciones.

Métodos previstos para el piloto:
- SPEI a una cuenta de Tapachula Store, confirmado mediante conciliación bancaria;
- tarjeta, a través de la pasarela elegida.

No se almacenan número de tarjeta, CVV ni credenciales de pago. No se considera pagada una orden por una respuesta del navegador, una captura o una acción manual sin evidencia bancaria.

Hasta que se elija y configure el proveedor, el checkout con tarjeta debe permanecer deshabilitado para operaciones reales. No se deben presentar autorizaciones simuladas como pagos exitosos.

## 5. Cancelaciones y costos

No se programa una penalización automática del 10%.

Para cada cancelación se registran, con evidencia por orden:
- comisión original de procesamiento;
- parte de la comisión que la pasarela devolvió;
- importe de la refacción pagado o comprometido con el distribuidor;
- importe recuperado del distribuidor;
- compensación del técnico ya devengada o contractualmente debida;
- otros gastos directos documentados;
- motivo, autor, momento y etapa de la cancelación.

El módulo calcula la exposición económica real de Tapachula Store. Ese cálculo **no determina por sí solo cuánto puede retenerse del reembolso del cliente**. El reembolso se decide conforme a la causa, la etapa, los términos previamente mostrados, los derechos del consumidor y la revisión legal necesaria. No se cobra dos veces el mismo concepto ni se traslada al cliente una comisión por elegir tarjeta.

## 6. Liquidaciones

El cliente paga a Tapachula Store. Luego la empresa liquida por separado:
- al distribuidor, contra pedido, entrega y comprobante de refacción;
- al técnico, conforme al acuerdo aplicable, el servicio realizado y su comprobación.

No se crea una billetera ni un saldo de dinero del cliente o del técnico dentro de la plataforma. Las liquidaciones deben tener folio, importe, beneficiario, referencia bancaria, fecha y estado.

## 7. Roles y acceso

- **Cliente:** ve sus propias órdenes, pagos, estados, comprobantes y garantías.
- **Operaciones:** asigna técnicos, revisa diagnósticos, gestiona incidencias y autoriza acciones operativas.
- **Técnico:** ve las órdenes asignadas y registra recepción, diagnóstico, trabajo, pruebas y entrega.
- **Distribuidor:** recibe solicitudes de suministro y reporta reserva, disponibilidad, entrega y devolución.
- **Administrador financiero:** concilia pagos y administra reembolsos y liquidaciones.

Los permisos se validan en el servidor. Ocultar datos en la interfaz no sustituye un control de acceso.

## 8. Supuestos de piloto aún por confirmar

Son recomendaciones de diseño, no decisiones definitivas del propietario:
- precio fijo para reparaciones conocidas y diagnóstico de pago para casos inciertos;
- atención inicial en talleres registrados de técnicos asociados;
- asignación manual por operaciones antes de automatizar el despacho;
- Tapachula Store compra o controla la reserva de cada refacción asociada a una orden;
- piloto limitado a una zona, pocos técnicos y un conjunto pequeño de reparaciones compatibles.

El modelo laboral de los técnicos, su contratación y las reglas de asignación requieren validación especializada antes de operar.

## 9. Qué está implementado y qué no

Implementado en código como base de dominio:
- estados de la orden;
- regla de ocultar la identidad del técnico hasta confirmar pago y asignación;
- página inicial de catálogo local de reparaciones con selección de modelo y cálculo de precio estimado (refacción publicada + mano de obra configurada);
- comprobación de transiciones;
- cálculo de costos de cancelación documentados;
- contrato abstracto para adaptar Stripe, Conekta o SPEI.

Pendiente antes de aceptar órdenes reales:
- base de datos persistente y migraciones;
- autenticación y permisos por rol de cliente, técnico, operaciones y proveedor;
- matriz completa de compatibilidad y cotización persistida, con disponibilidad confirmada del distribuidor;
- checkout específico para servicios, con zona de atención y seguimiento de la orden;
- panel de despacho y portales de técnico y distribuidor;
- tickets y códigos de un solo uso;
- integración real de pagos, webhooks, reembolsos y conciliación;
- ledger de liquidaciones;
- evidencias, garantía, contratos y aviso de privacidad definitivos;
- pruebas de seguridad, operación y recuperación.

**Regla de lanzamiento:** no habilitar cobros reales hasta que el backend persistente, la confirmación de pago, las autorizaciones, la conciliación y el flujo de reembolso estén probados de extremo a extremo.
