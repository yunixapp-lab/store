import type { ReactNode } from 'react';
import type { StoreConfig } from '../types';

export type LegalPageKey =
  | 'privacy'
  | 'terms'
  | 'shipping'
  | 'returns'
  | 'warranty';

const LEGAL_PATHS: Record<LegalPageKey, string> = {
  privacy: '/aviso-de-privacidad',
  terms: '/terminos-y-condiciones',
  shipping: '/envios-y-entregas',
  returns: '/cambios-y-devoluciones',
  warranty: '/garantias',
};

const PAGE_META: Record<LegalPageKey, { eyebrow: string; title: string; intro: string }> = {
  privacy: {
    eyebrow: 'PRIVACIDAD Y DATOS PERSONALES',
    title: 'Aviso de privacidad',
    intro: 'Te explicamos qué información puede tratar Tapachula Store, para qué se utiliza y cómo puedes ejercer tus derechos sobre ella.',
  },
  terms: {
    eyebrow: 'INFORMACIÓN PARA COMPRAR',
    title: 'Términos y condiciones',
    intro: 'Las reglas para consultar productos, solicitar servicios, realizar pedidos y recibir atención de Tapachula Store.',
  },
  shipping: {
    eyebrow: 'ENTREGAS LOCALES Y ENVÍOS',
    title: 'Envíos y entregas',
    intro: 'Conoce las modalidades locales configuradas para Tapachula, sus rangos de cobertura y cómo se confirma el costo de entrega.',
  },
  returns: {
    eyebrow: 'ATENCIÓN POSTVENTA',
    title: 'Cambios, devoluciones y cancelaciones',
    intro: 'Cómo solicitar ayuda cuando un pedido necesita corregirse, devolverse o cancelarse, sin limitar los derechos que reconoce la ley.',
  },
  warranty: {
    eyebrow: 'RESPALDO DE COMPRA',
    title: 'Garantías',
    intro: 'Alcance general, duración y pasos para solicitar la revisión de una refacción o un servicio.',
  },
};

export function getLegalPageFromPath(pathname: string): LegalPageKey | null {
  const normalized = '/' + pathname.split('/').filter(Boolean).join('/');
  return (
    (Object.keys(LEGAL_PATHS) as LegalPageKey[]).find(
      (key) => LEGAL_PATHS[key] === normalized
    ) ?? null
  );
}

function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-[#E8E8ED] pt-6">
      <h2 className="text-[18px] font-semibold tracking-[-.025em] text-[#1D1D1F] sm:text-[20px]">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[14px] leading-7 text-[#55555D] sm:text-[15px]">
        {children}
      </div>
    </section>
  );
}

function PendingBusinessIdentity() {
  return (
    <aside
      role="note"
      className="rounded-[18px] border border-[#E8C98E] bg-[#FFF8E8] p-4 sm:p-5"
    >
      <p className="text-[11px] font-bold uppercase tracking-[.12em] text-[#84510D]">
        Datos legales pendientes de confirmar
      </p>
      <p className="mt-2 text-[13px] leading-6 text-[#624923]">
        Antes de aceptar compras reales, el titular debe completar en este sitio
        su nombre o razón social y el domicilio físico completo del proveedor.
        El nombre comercial por sí solo y la referencia general de una zona no
        sustituyen esos datos.
      </p>
    </aside>
  );
}

export function LegalPageView({ storeConfig }: { storeConfig: StoreConfig }) {
  const page = getLegalPageFromPath(window.location.pathname) ?? 'terms';
  const meta = PAGE_META[page];
  const phone = storeConfig.sellerPhone || 'Pendiente de confirmar';
  const waNumber = (storeConfig.sellerWhatsappNumber || '').replaceAll('+', '').replaceAll(' ', '').replaceAll('-', '').replaceAll('(', '').replaceAll(')', '');
  const waHref = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent('Hola, necesito atención sobre una compra o una solicitud de privacidad en Tapachula Store.')}`
    : null;

  return (
    <article className="mx-auto w-full max-w-4xl pb-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <a
          href="/"
          className="inline-flex min-h-10 items-center text-[13px] font-semibold text-[#155E9A] transition hover:text-[#0B4676]"
        >
          Volver a Tapachula Store
        </a>
        <span className="text-[11px] font-medium uppercase tracking-[.1em] text-[#707078]">
          Actualizado: 12 de diciembre de 2026
        </span>
      </div>

      <aside role="note" className="mb-4 rounded-xl border border-[#E8C98E] bg-[#FFF8E8] px-4 py-3 text-[12px] leading-5 text-[#704B17]">
        Documento en desarrollo: contenido preliminar para revisión. Se completará y validará antes de publicar la tienda y aceptar pedidos reales.
      </aside>
      <header className="rounded-[28px] bg-[#17212B] px-6 py-8 text-white sm:px-9 sm:py-10">
        <p className="text-[10px] font-bold tracking-[.2em] text-[#F0C98D]">
          {meta.eyebrow}
        </p>
        <h1 className="mt-3 max-w-3xl text-[34px] font-semibold leading-[1.04] tracking-[-.05em] sm:text-[46px]">
          {meta.title}
        </h1>
        <p className="mt-4 max-w-2xl text-[14px] leading-7 text-white/80 sm:text-[16px]">
          {meta.intro}
        </p>
      </header>

      <div className="mt-5 rounded-[24px] bg-white p-5 shadow-[0_7px_28px_rgba(20,28,38,.045)] sm:p-8">
        {(page === 'privacy' || page === 'terms') && <PendingBusinessIdentity />}

        {page === 'privacy' && (
          <div className="mt-6 space-y-7">
            <LegalSection title="1. Identidad del responsable">
              <p>
                <strong className="text-[#24242A]">Nombre comercial:</strong>{' '}
                Tapachula Store.
              </p>
              <p>
                <strong className="text-[#24242A]">Responsable legal:</strong>{' '}
                dato pendiente de completar con el nombre completo de la persona
                física o la razón social que opera el negocio.
              </p>
              <p>
                <strong className="text-[#24242A]">Domicilio:</strong>{' '}
                debe publicarse el domicilio físico completo del responsable.
                La configuración actual solo identifica la zona de operación
                como {storeConfig.storeOriginAddress}; esta referencia no es
                un domicilio legal completo.
              </p>
              <p>
                <strong className="text-[#24242A]">Teléfono de atención
                configurado:</strong> {phone}.
              </p>
            </LegalSection>

            <LegalSection title="2. Datos personales que pueden tratarse">
              <p>
                Según la función que utilices, el sitio puede tratar datos de
                identificación y contacto (nombre, correo electrónico y
                teléfono), datos de entrega (calle, colonia, ciudad y código
                postal), información de cuenta, productos consultados,
                contenido del carrito, pedidos y datos necesarios para atender
                garantías o aclaraciones.
              </p>
              <p>
                El sitio también puede registrar datos técnicos de navegación,
                como la ruta visitada, la zona horaria y el idioma o
                configuración regional del navegador, junto con un identificador
                técnico generado para estadísticas de uso.
              </p>
              <p>
                Al crear una cuenta, la contraseña se procesa para generar un
                hash con salt y no se conserva como texto legible. No se solicitan
                intencionalmente datos personales sensibles para comprar las
                refacciones ofrecidas. El formulario de tarjeta
                de esta versión solo es una simulación de desarrollo: no se debe
                ingresar información bancaria real. Antes de integrar un
                procesador, se informarán sus datos, condiciones y tratamiento.
              </p>
            </LegalSection>

            <LegalSection title="3. Finalidades del tratamiento">
              <p>Los datos se utilizan para finalidades relacionadas con:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>Crear y administrar cuentas cuando la función esté activa.</li>
                <li>Preparar, identificar y dar seguimiento a solicitudes y pedidos.</li>
                <li>Coordinar la entrega local o el envío solicitado.</li>
                <li>Atender consultas, aclaraciones, cambios y garantías.</li>
                <li>Proteger la operación, mantener registros y cumplir obligaciones legales.</li>
                <li>Comprender el uso general del sitio mediante estadísticas técnicas.</li>
              </ul>
              <p>
                Las comunicaciones promocionales, cuando lleguen a habilitarse,
                deberán tratarse como una finalidad secundaria y podrás solicitar
                que tus datos no se utilicen para ese propósito.
              </p>
            </LegalSection>

            <LegalSection title="4. Almacenamiento, analítica y tecnologías">
              <p>
                En esta versión de desarrollo, el carrito, el perfil local y
                los pedidos de demostración se guardan en el almacenamiento
                local del navegador. El servicio de cuenta mantiene de forma
                temporal en memoria los registros de prueba y los hashes de
                contraseña; no existe en esta versión una base de datos
                persistente de clientes.
              </p>
              <p>
                El servicio de estadísticas recibe la ruta visitada, un
                identificador aleatorio de navegador, la zona horaria y el
                idioma. Puede estimar ciudad y país a partir de señales
                geográficas proporcionadas por la infraestructura de red.
                La aplicación conserva conteos agregados en memoria y no
                guarda una dirección IP como campo de analítica. El proveedor
                de alojamiento o proxy puede tratar datos técnicos de conexión
                conforme a sus propias políticas.
              </p>
            </LegalSection>

            <LegalSection title="5. Transferencias y encargados">
              <p>
                La vista previa de desarrollo se aloja en Vercel. Ese proveedor
                de infraestructura puede tratar datos técnicos necesarios para
                servir y proteger el sitio, conforme a sus condiciones y
                políticas. El responsable deberá identificar los proveedores
                y encargados que intervengan en la operación final y describir
                sus finalidades y las transferencias que legalmente deban
                informarse.
              </p>
              <p>
                Esta versión no acredita una conexión operativa con una empresa
                de mensajería ni con una pasarela bancaria de tarjeta o SPEI.
                Antes de activar esas integraciones se deberán documentar los
                proveedores reales y actualizar este aviso.
              </p>
            </LegalSection>

            <LegalSection title="6. Derechos ARCO y revocación">
              <p>
                Puedes solicitar acceso, rectificación, cancelación u oposición
                al tratamiento de tus datos, así como revocar el consentimiento
                cuando legalmente proceda. La solicitud deberá incluir tu
                nombre, un medio para recibir respuesta, una forma de acreditar
                tu identidad, la descripción de los datos y el derecho que
                deseas ejercer. El trámite es gratuito, salvo los costos de
                reproducción o envío que legalmente puedan proceder.
              </p>
              <p>
                Presenta tu solicitud al teléfono {phone}
                {waHref ? (
                  <>
                    {' '}o mediante{' '}
                    <a className="font-semibold text-[#155E9A] underline underline-offset-2" href={waHref} target="_blank" rel="noreferrer">
                      WhatsApp de atención
                    </a>
                  </>
                ) : null}
                . El responsable deberá completar y publicar un medio de
                contacto permanente para estas solicitudes. Conforme a la ley
                vigente, la respuesta deberá comunicarse en un máximo de veinte
                días; si la solicitud procede, el derecho deberá hacerse
                efectivo dentro de los quince días siguientes a la respuesta.
                Los plazos pueden ampliarse una sola vez por un periodo igual,
                siempre que las circunstancias del caso lo justifiquen.
              </p>
            </LegalSection>

            <LegalSection title="7. Opciones para limitar el uso o divulgación">
              <p>
                Actualmente no se realizan campañas promocionales desde esta
                versión. Cuando se habiliten comunicaciones comerciales, podrás
                solicitar que tu información no se utilice para esos fines
                secundarios mediante el teléfono de atención o el canal de
                WhatsApp que se muestran en esta página. La solicitud se
                registrará para evitar nuevos envíos promocionales.
              </p>
              <p>
                También podrás solicitar orientación sobre las opciones para
                limitar el uso o divulgación de tus datos. El responsable debe
                establecer y mantener un procedimiento de atención permanente,
                identificar a la persona encargada de privacidad y confirmar
                los canales oficiales antes de abrir la tienda al público.
              </p>
            </LegalSection>

            <LegalSection title="8. Conservación y seguridad">
              <p>
                Los datos deben conservarse únicamente durante el tiempo
                necesario para cumplir las finalidades informadas y las
                obligaciones legales aplicables. El responsable deberá
                establecer medidas administrativas, técnicas y físicas
                proporcionales para protegerlos y atender cualquier incidente
                de seguridad conforme a la ley.
              </p>
            </LegalSection>

            <LegalSection title="9. Cambios al aviso">
              <p>
                Cualquier modificación sustancial se publicará en esta misma
                página, indicando la fecha de actualización. Si el cambio
                afecta las finalidades o condiciones del tratamiento, se
                pondrá a disposición de las personas titulares por los medios
                que correspondan.
              </p>
            </LegalSection>
          </div>
        )}

        {page === 'terms' && (
          <div className="mt-6 space-y-7">
            <LegalSection title="1. Datos del proveedor">
              <p>
                Tapachula Store es el nombre comercial mostrado en este sitio
                para la venta de refacciones y accesorios de tecnología con
                atención local en Tapachula, Chiapas. El nombre legal del
                proveedor y su domicilio físico completo deben incorporarse
                antes de aceptar operaciones comerciales reales.
              </p>
              <p>
                Contacto configurado en la tienda: {phone}. Zona de operación
                declarada en el sistema: {storeConfig.storeOriginAddress}.
              </p>
            </LegalSection>

            <LegalSection title="2. Productos y compatibilidad">
              <p>
                Las fichas describen el tipo de pieza, modelo compatible,
                características e inventario informado. Revisa cuidadosamente
                el modelo exacto y los identificadores de compatibilidad antes
                de comprar. Cuando tengas dudas, solicita confirmación al
                negocio antes de instalar una pieza.
              </p>
              <p>
                Las referencias a Apple y iPhone se utilizan únicamente para
                identificar compatibilidad. Tapachula Store es un negocio y servicio técnico independiente. No somos Apple Inc., una Apple Store ni un Proveedor de Servicios Autorizado por Apple. Las referencias a Apple e iPhone se utilizan únicamente para identificar compatibilidad.
              </p>
            </LegalSection>

            <LegalSection title="3. Precios, impuestos y cargos">
              <p>
                Los precios se muestran en pesos mexicanos (MXN). Antes de
                confirmar una compra, el resumen debe mostrar el importe de
                los productos, los servicios adicionales solicitados y el
                costo de entrega aplicable, así como el total a pagar.
              </p>
              <p>
                El proveedor debe respetar el precio, las características,
                las promociones y las condiciones que se hayan confirmado
                para la operación, salvo los supuestos permitidos por la ley.
              </p>
            </LegalSection>

            <LegalSection title="4. Pedidos e inventario">
              <p>
                La disponibilidad mostrada es informativa y debe validarse
                antes de aceptar el pedido. Si una pieza deja de estar
                disponible o existe un error material en la información,
                el negocio deberá contactar al comprador para ofrecer una
                solución conforme a sus derechos como consumidor.
              </p>
              <p>
                Conserva la confirmación y el número de pedido como referencia
                para consultas, entregas, cambios o garantías.
              </p>
            </LegalSection>

            <LegalSection title="5. Entrega y servicios de instalación">
              <p>
                Las modalidades locales, áreas de cobertura, tiempos estimados
                y cargos se describen en la página de{' '}
                <a className="font-semibold text-[#155E9A] underline underline-offset-2" href={LEGAL_PATHS.shipping}>Envíos y entregas</a>.
                La instalación es un servicio adicional y su precio debe
                mostrarse antes de confirmar la contratación. Cuando se
                solicite una reparación, deberá explicarse el trabajo,
                las refacciones, la mano de obra y el costo.
              </p>
            </LegalSection>

            <LegalSection title="6. Métodos de pago: aviso para esta versión">
              <p>
                <strong className="text-[#8A3F11]">
                  Los pagos en línea todavía no están habilitados.
                </strong>{' '}
                Tapachula Store ha elegido Conekta para una futura integración,
                pero no se debe interpretar como un medio de pago activo hasta
                que el propio checkout muestre una opción habilitada por el
                servidor. Esta versión no acepta pagos con tarjeta ni
                transferencias SPEI desde el checkout, y no genera fichas
                bancarias válidas. No envíes transferencias ni datos de tarjeta
                por chat.
              </p>
              <p>
                Cuando Conekta esté activado, el sitio mostrará únicamente
                los métodos habilitados en la cuenta y confirmará el pedido
                después de recibir la notificación válida del proveedor. Nunca
                se solicitarán números completos de tarjeta, CVV ni códigos de
                seguridad en el chat.
              </p>
            </LegalSection>

            <LegalSection title="7. Derechos de las personas consumidoras">
              <p>
                Estos términos no eliminan ni reducen los derechos que reconoce
                la Ley Federal de Protección al Consumidor, incluidas las
                garantías, reclamaciones, devoluciones y demás remedios que
                resulten aplicables. En caso de contradicción prevalecerán las
                disposiciones legales obligatorias.
              </p>
            </LegalSection>

            <LegalSection title="8. Atención y aclaraciones">
              <p>
                Para aclaraciones sobre un pedido, compatibilidad o servicio,
                utiliza el teléfono {phone}. El proveedor deberá completar y
                publicar su identidad legal y domicilio físico antes de iniciar
                operaciones reales.
              </p>
            </LegalSection>
          </div>
        )}

        {page === 'shipping' && (
          <div className="mt-6 space-y-7">
            <LegalSection title="1. Entrega local en Tapachula">
              <p>
                La tienda tiene configurada una modalidad de entrega local
                estimada en una hora para direcciones elegibles dentro de
                Tapachula. La cobertura automática está limitada a un radio
                operativo de hasta {storeConfig.tapachulaMaxAutoKm} km desde
                el punto de referencia configurado ({storeConfig.storeOriginAddress}).
                La distancia y disponibilidad deben confirmarse al ingresar
                la dirección.
              </p>
              <p>
                Las tarifas locales actualmente configuradas son: $50 MXN
                hasta 3 km, $60 MXN de 3.1 a 5 km y $100 MXN de 6 a 10 km.
                Para distancias mayores, la entrega requiere cotización
                directa y aceptación del costo antes de confirmar.
              </p>
            </LegalSection>

            <LegalSection title="2. Envío en 24 horas">
              <p>
                El sistema tiene configurada la modalidad denominada
                “Envío en 24 horas” por $150 MXN, sin costo cuando el subtotal
                elegible alcanza {new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(storeConfig.express24hFreeThresholdMxn)}.
                La cobertura, el momento de salida y el plazo real deben
                confirmarse para cada pedido; el tiempo mostrado es una
                estimación y no debe interpretarse como garantía de entrega
                hasta que el vendedor la confirme.
              </p>
            </LegalSection>

            <LegalSection title="3. Confirmación, costos y recepción">
              <p>
                Antes de pagar, revisa la dirección, el método de entrega y
                el importe total que aparezca en el resumen. Cualquier cargo
                adicional debe informarse y aceptarse previamente.
              </p>
              <p>
                Al recibir tu paquete, revisa el exterior y conserva el
                comprobante. Si detectas daño, faltantes o un producto
                distinto, comunícate de inmediato para documentar el caso.
                Esto no limita los plazos ni derechos que establezca la ley.
              </p>
            </LegalSection>

            <LegalSection title="4. Pedidos fuera de la cobertura local">
              <p>
                Las entregas fuera del radio local o en otras localidades
                requieren confirmación individual de cobertura, transportista,
                tarifa y fecha estimada. No se debe asumir un plazo nacional
                hasta que el negocio lo confirme por escrito.
              </p>
            </LegalSection>

            <LegalSection title="5. Contacto sobre una entrega">
              <p>
                Para consultar una ruta o cotización, comunícate al {phone}.
                La dirección de operación que aparece en el sistema es una
                referencia general y no sustituye el domicilio físico
                completo del proveedor.
              </p>
            </LegalSection>
          </div>
        )}

        {page === 'returns' && (
          <div className="mt-6 space-y-7">
            <LegalSection title="1. Antes de solicitar un cambio o devolución">
              <p>
                Ten a la mano tu número de pedido o comprobante, el nombre de
                la pieza y una descripción del problema. Para agilizar la
                revisión puedes aportar fotografías o un video del estado
                del artículo y su empaque.
              </p>
              <p>
                Contacta al negocio al {phone} antes de enviar o entregar
                una pieza. Se te indicará el medio para documentar el caso
                y la dirección de recepción, que debe ser confirmada por
                el proveedor.
              </p>
            </LegalSection>

            <LegalSection title="2. Producto incorrecto, defectuoso o distinto a lo ofrecido">
              <p>
                Si recibes una pieza distinta, incompleta o con un defecto,
                comunícalo para que se revise y se aplique la solución que
                corresponda: reparación, reposición, devolución del importe
                u otro remedio previsto por la legislación y la garantía.
              </p>
              <p>
                No se aplicará una exclusión automática por el solo hecho de
                que el producto haya sido abierto o instalado. La revisión
                debe distinguir entre defectos de fabricación y daños
                atribuibles a golpes, líquidos, cortocircuitos, montaje
                inadecuado, uso contrario a las instrucciones o intervención
                ajena, sin restringir derechos irrenunciables.
              </p>
            </LegalSection>

            <LegalSection title="3. Revocación en ventas a distancia">
              <p>
                En las operaciones a las que resulte aplicable el artículo 56
                de la Ley Federal de Protección al Consumidor, la persona
                consumidora puede revocar su consentimiento dentro de los
                cinco días hábiles contados desde la entrega del bien o la
                firma del contrato, lo último que suceda. La revocación debe
                notificarse por un medio fehaciente. La ley establece el
                tratamiento de los gastos de flete y seguro para estos casos.
              </p>
              <p>
                Este derecho se aplica conforme a los supuestos y condiciones
                legales; esta política no pretende sustituirlos ni limitar
                otros derechos que resulten aplicables.
              </p>
            </LegalSection>

            <LegalSection title="4. Cancelación de pedidos">
              <p>
                Si deseas cancelar, contacta al negocio cuanto antes e
                identifica tu pedido. La posibilidad de detener la preparación
                o el envío depende del estado de la operación, pero no se
                negarán los derechos de cancelación o revocación que la ley
                reconozca.
              </p>
            </LegalSection>

            <LegalSection title="5. Reembolsos">
              <p>
                Cuando proceda una devolución de dinero, el proveedor deberá
                informar el importe, el medio y el plazo aplicable y conservar
                evidencia de la operación. La solución no podrá reducir los
                derechos establecidos en la Ley Federal de Protección al
                Consumidor.
              </p>
            </LegalSection>
          </div>
        )}

        {page === 'warranty' && (
          <div className="mt-6 space-y-7">
            <LegalSection title="1. Duración y alcance general">
              <p>
                La configuración actual de la tienda anuncia una garantía
                técnica de 90 días por defectos de fabricación para piezas
                sin instalar. Cuando se ofrezca una garantía, su duración,
                alcance, condiciones y forma de hacerla efectiva deberán
                constar por escrito y entregarse al consumidor.
              </p>
              <p>
                La garantía no será inferior al mínimo legal de 90 días
                previsto en la Ley Federal de Protección al Consumidor.
                Ninguna condición de esta página limita derechos que la ley
                otorgue a la persona consumidora.
              </p>
            </LegalSection>

            <LegalSection title="2. Revisión de una pieza">
              <p>
                Para iniciar una revisión, presenta tu comprobante o número
                de pedido e indica la falla observada. El proveedor podrá
                solicitar información razonable para identificar el artículo
                y evaluar el origen del problema.
              </p>
              <p>
                Se analizará si la falla corresponde a un defecto de
                fabricación o si deriva de golpes, humedad, descarga
                eléctrica, conexión incorrecta, almacenamiento inadecuado,
                montaje contrario a las instrucciones o intervención ajena.
                La evaluación debe ser individual y documentada.
              </p>
            </LegalSection>

            <LegalSection title="3. Piezas instaladas y servicios">
              <p>
                La instalación de una pieza no elimina por sí sola los
                derechos legales de garantía. Si la instalación fue realizada
                por Tapachula Store, el alcance de la garantía del servicio
                y de las piezas debe indicarse en el presupuesto y en el
                comprobante entregado al cliente.
              </p>
              <p>
                Antes de instalar una refacción se recomienda comprobar
                compatibilidad, imagen, respuesta táctil y conectores siguiendo
                las instrucciones correspondientes. La prueba previa no
                sustituye los derechos por defectos cubiertos.
              </p>
            </LegalSection>

            <LegalSection title="4. Cómo solicitarla">
              <p>
                Comunícate al {phone} con tu número de pedido, fecha de compra,
                modelo del dispositivo y descripción de la falla. El proveedor
                debe indicar el domicilio o taller donde se atenderá la
                reclamación y entregar por escrito la resolución.
              </p>
            </LegalSection>
          </div>
        )}

        <div className="mt-8 rounded-[18px] bg-[#F5F5F7] p-4 sm:p-5">
          <p className="text-[13px] font-semibold text-[#25252B]">
            Atención de Tapachula Store
          </p>
          <p className="mt-1 text-[13px] leading-6 text-[#626269]">
            Tapachula, Chiapas · Teléfono configurado: {phone}
          </p>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex min-h-10 items-center text-[13px] font-semibold text-[#155E9A] underline underline-offset-2"
            >
              Contactar por WhatsApp
            </a>
          )}
        </div>
      </div>

      <nav aria-label="Más información legal" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {(Object.keys(LEGAL_PATHS) as LegalPageKey[]).map((key) => (
          <a
            key={key}
            href={LEGAL_PATHS[key]}
            aria-current={key === page ? 'page' : undefined}
            className={`rounded-xl border px-3 py-3 text-[12px] font-semibold transition ${key === page ? 'border-[#17212B] bg-[#17212B] text-white' : 'border-[#D9D9DF] bg-white text-[#44444C] hover:border-[#9A9AA2]'}`}
          >
            {PAGE_META[key].title}
          </a>
        ))}
      </nav>
    </article>
  );
}
