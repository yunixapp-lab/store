# MVP local de reparaciones · Tapachula Store

Este MVP se enfoca en solicitudes, cotizaciones, reservas de visita y reparación de iPhone dentro de Tapachula. No vende refacciones como productos independientes.

## Experiencia de cliente

- La página pública muestra los servicios: cambio de pantalla, cambio de tapa trasera, cambio de batería y diagnóstico.
- La bolsa/carrito sigue visible, pero contiene servicios de reparación, no productos físicos.
- El cliente puede agregar varios servicios para el mismo iPhone, quitar servicios y después indicar modelo, falla, teléfono y día/hora en que desea acudir.
- La fecha solicitada no queda confirmada automáticamente. El administrador primero verifica el anticipo y comprueba disponibilidad; entonces confirma el horario.
- La cuota de reserva se configura desde el panel de administrador. Está deshabilitada por defecto y permanece en $0 hasta que el dueño establezca un importe mayor que cero.
- El anticipo de reserva se paga por transferencia bancaria y se acredita al precio final de la reparación. No se simula ningún cobro ni se muestra una CLABE no configurada.
- Después de la cotización, el cliente acepta el trabajo y elige transferencia (verificación manual) o pago contra entrega para el saldo.
- El panel de cliente permite consultar la fecha solicitada/confirmada, anticipo, cotización y avance.

## Flujo de anticipo y agenda

1. El administrador configura el importe de reserva, anticipación mínima y horizonte máximo de agenda.
2. El cliente elige uno o varios servicios, describe la falla, ingresa su modelo y solicita fecha/hora.
3. El sistema crea una solicitud pendiente de cotización y un anticipo pendiente de verificación.
4. El cliente recibe las instrucciones bancarias oficiales por el canal acordado; no debe transferir a una cuenta que no haya sido confirmada por Tapachula Store.
5. El administrador comprueba el depósito real, registra la referencia y marca el anticipo como verificado.
6. El administrador revisa disponibilidad y confirma la fecha/hora solicitada.
7. El administrador prepara la cotización. El anticipo verificado se descuenta del total; el cliente acepta y paga el saldo por transferencia o contra entrega.
8. El técnico se puede asignar cuando la visita está confirmada, el anticipo está verificado y se cumple el estado de pago elegido.

El anticipo se trata como abono a la reparación, no como un segundo cargo. La regla de cancelación, reprogramación, inasistencia y devolución debe quedar publicada y aprobada antes de aceptar reservas públicas. No se debe anunciar que el anticipo es no reembolsable sin revisar esa política y la legislación aplicable.

## Incluido

- Cuenta de cliente: crear solicitud, recibir/aceptar cotización, consultar el estado y confirmar la entrega.
- Administrador: crear y suspender técnicos, configurar cuota de reserva/agenda, verificar anticipos y saldos, confirmar visitas, preparar cotizaciones y asignar trabajos.
- Técnico: consultar únicamente órdenes asignadas, validar el código A de entrega y marcar la reparación como lista.
- Neon PostgreSQL como fuente de verdad. El desarrollo local utiliza la rama Neon `local-development`.
- Punto de atención presencial visible: Quinceava Avenida Sur, Los Naranjos, colonia 16 de Septiembre, C.P. 30705, Tapachula de Córdova y Ordóñez, Chiapas, México.
- Coordenadas: `14.893683342531526, -92.25968225100445`.

El C.P. `30705` se conserva porque el propietario verificó esa clave en la señalización física del gobierno en la calle; prevalece sobre el dato cartográfico alternativo.

## Métodos de pago permitidos

1. **Transferencia bancaria identificada como STP**: el anticipo y el saldo se verifican manualmente por separado. El administrador comprueba el abono real y registra cada referencia. No hay API ni webhook de STP configurado.
2. **Pago contra entrega**: aplica al saldo restante después de descontar el anticipo de reserva. El saldo continúa pendiente durante la reparación y se marca pagado al confirmar el cliente la recepción.

No hay cobros simulados, tarjetas ni Conekta habilitada. No se han configurado CLABE ni datos bancarios en la aplicación.

## Fuera del MVP y oculto

- Venta de pantallas, tapas, baterías y otras refacciones como productos individuales.
- Catálogo de venta, inventario comercial, carrito de productos y checkout de tienda.
- Entregas a domicilio de productos y recogida de compras en tienda en dos horas.
- Paneles y cuentas de proveedores.
- Inventario/ofertas de proveedores y códigos B.
- Integraciones externas de proveedores.
- Mandaditos y cadena de custodia externa.

Los componentes, tablas, migraciones y flujos anteriores se conservan en el repositorio/base de datos, aislados mediante guardas o rutas pausadas. La bolsa visible del MVP es únicamente una bolsa de servicios de reparación.

## Flujo de prueba local

1. Configura `.env.local` apuntando solo a Neon `local-development` y ejecuta `npm run dev`.
2. Abre `/cuenta` y activa el primer administrador con `OWNER_BOOTSTRAP_TOKEN` y contraseña de al menos 12 caracteres.
3. En el panel, activa TOTP y crea al menos un técnico.
4. En el panel de administrador, establece la cuota de reserva, ventana mínima y días máximos; la función pública no se habilita mientras la cuota sea $0 o el interruptor permanezca desactivado.
5. Crea una cuenta de cliente y agrega los servicios necesarios a la bolsa.
6. Indica modelo, falla, contacto y fecha/hora solicitada. Confirma la solicitud.
7. El administrador verifica manualmente el depósito de reserva y confirma disponibilidad/horario.
8. Prepara la cotización. El anticipo verificado se descuenta del total.
9. El cliente acepta. Para saldo STP, el administrador registra referencia e importe exacto; para contra entrega, el pago queda pendiente hasta que el cliente confirme recepción.
10. Asigna al técnico, comparte el código A, valida la recepción y finaliza la reparación.

## Precauciones

- No uses la rama Neon `production` para pruebas.
- No publiques `DATABASE_URL`, `SESSION_SECRET` ni `OWNER_BOOTSTRAP_TOKEN`.
- La migración `037_repair_booking_reservation_fee` agrega los datos de agenda/anticipo. Se ha aplicado únicamente a `local-development` durante el prototipo.
- Antes de captar reservas públicas, completa identidad legal, aviso de privacidad, términos, política de cancelación/reprogramación/inasistencia y garantías; configura datos bancarios oficiales; realiza pruebas de extremo a extremo.
