# MVP local de reparaciones · Tapachula Store

Este MVP limita el producto a operaciones dentro de Tapachula y al flujo de reparación de iPhone.

## Incluido

- Cuenta de cliente: crear solicitud, elegir método de pago, recibir/aceptar cotización, consultar el estado y confirmar la entrega.
- Administrador: crear y suspender técnicos, preparar cotizaciones, verificar pagos STP y asignar trabajos.
- Técnico: consultar únicamente órdenes asignadas, validar el código A de entrega y marcar la reparación como lista.
- Neon PostgreSQL como fuente de verdad. El desarrollo local utiliza la rama Neon `local-development`.
- Punto de atención presencial visible en la página pública: Quinceava Avenida Sur, Los Naranjos, colonia 16 de Septiembre, C.P. 30705, Tapachula de Córdova y Ordóñez, Chiapas, México.
- Coordenadas del establecimiento: `14.893683342531526, -92.25968225100445`.

El C.P. `30705` se conserva porque el propietario verificó esa clave en la señalización física del gobierno en la calle. Aunque un proveedor cartográfico puede mostrar `30707`, para la dirección operativa prevalece la señalización local.

## Métodos de pago permitidos

1. **Transferencia SPEI identificada como STP**: el cliente acepta la cotización y coordina los datos vigentes de transferencia con Tapachula Store. La orden permanece `unpaid` hasta que el administrador revisa el depósito e introduce la referencia de pago. Solo entonces queda pagada y puede asignarse al técnico.
2. **Pago contra entrega**: el cliente acepta la cotización. El administrador puede asignar al técnico sin marcar el pago como recibido. El estado continúa `unpaid` durante el trabajo y cambia a `paid` cuando el cliente confirma la recepción del equipo reparado.

No hay cobros simulados, tarjetas, Conekta, ni confirmación automática de depósitos. Este código no configura una cuenta bancaria, CLABE, webhook o credenciales STP; deben añadirse y validarse por separado antes de prometer una experiencia STP automatizada.

## Fuera del MVP

- Paneles y cuentas de proveedores.
- Inventario/ofertas de proveedores y códigos B.
- Venta por catálogo, checkout de productos, entregas a domicilio y recogida de compras en tienda. Para una futura versión, la recogida se habilitará aproximadamente 2 horas después de confirmar pedido y existencias; estas funciones se mantienen ocultas y desactivadas en el MVP de reparaciones.
- Integraciones externas de proveedores.
- Mandaditos, adelantos logísticos y cadena de custodia externa.

Los componentes, tablas y migraciones anteriores se conservan en el repositorio/base de datos, pero las rutas principales del MVP no crean, consultan ni asignan proveedores. Las rutas de proveedor se responden como función pausada.

## Flujo de prueba

1. En tu equipo, configura `.env.local` apuntando solamente a Neon `local-development` y ejecuta `npm run dev`.
2. Abre `/cuenta` y activa el primer administrador con `OWNER_BOOTSTRAP_TOKEN` y contraseña de al menos 12 caracteres.
3. En el panel, activa TOTP con una aplicación autenticadora y verifica el código de seis dígitos. Las escrituras administrativas requieren esta autorización.
4. Registra una cuenta de técnico desde el panel del administrador.
5. Crea una cuenta de cliente desde `/cuenta`. Desde el inicio, solicita una reparación y elige STP o pago contra entrega.
6. Como administrador, crea la cotización. El cliente la acepta desde su cuenta.
7. Para STP, registra la referencia después de revisar el depósito. Para contra entrega, asigna el técnico manteniendo el pago pendiente.
8. Comparte el código A con el cliente. El técnico lo valida desde su panel, realiza el trabajo y lo marca listo.
9. El cliente confirma la recepción. En contra entrega, esa confirmación marca el pago como recibido; en STP ya debía estar confirmado.
10. El cliente puede calificar la reparación.

## Precauciones

- No uses la rama Neon `production` para pruebas.
- No publiques el valor de `DATABASE_URL`, `SESSION_SECRET` ni `OWNER_BOOTSTRAP_TOKEN`.
- Los códigos A se muestran al administrador al asignar/reemitir y deben compartirse directamente con el cliente. El código anterior se invalida al reemitir.
- Antes de captar clientes públicos, completa la identidad legal, domicilio, políticas de garantía/cancelación y los datos reales de cobro/atención.
