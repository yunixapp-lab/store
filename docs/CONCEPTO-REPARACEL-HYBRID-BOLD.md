# ReparaCel — Concepto visual Hybrid + Bold
## Diseño de tienda: encabezado estilo Apple Store y productos inmediatamente debajo

**Estado:** propuesta de diseño, pendiente de aprobación.  
**Rama de documentación:** `concept/reparacel-hybrid-bold`.  
**Alcance:** este documento define concepto y estructura. No modifica `main` ni cambia componentes, rutas, cuentas, carrito o checkout.

---

## 1. La decisión central del creador

La tienda debe abrir con un encabezado al estilo de Apple Store y presentar los productos justo debajo.

No queremos un hero gigante, un relato de marca largo, un scroll de storytelling ni cuatro pantallas de contenido decorativo antes de llegar al catálogo.

El recorrido inicial debe ser:

1. El usuario reconoce ReparaCel.
2. Entiende qué vende la tienda.
3. Encuentra rápidamente la familia de refacción.
4. Ve productos reales, precios y compatibilidad en la misma pantalla.
5. Puede abrir el detalle o añadir la pieza a su bolsa.

La inspiración es la organización de Apple Store: navegación superior, título de tienda con personalidad, acceso visual a categorías y una sección de productos destacada inmediatamente después. Referencia: https://www.apple.com/mx/store

---

## 2. Idea de marca

### REPARACEL — Componentes para volver a conectar.

**Personalidad:** tecnología premium, vibrante, accesible y segura.

ReparaCel debe sentirse como una tienda tecnológica especializada, no como:
- una tienda de ropa o lifestyle;
- un marketplace de ofertas sin identidad;
- una página corporativa fría;
- un dashboard de inventario.

La mezcla **Hybrid + Bold** reúne:
- Apple Store: jerarquía clara, espacio, categorías visuales y producto protagonista.
- iFixit: búsqueda orientada a la reparación y precisión técnica.
- MobileSentrix / Injured Gadgets: densidad comercial útil, compatibilidad, stock, precio y acción de compra.
- Nothing: energía gráfica, acentos de color, contraste y una identidad tecnológica reconocible.

No se debe copiar literalmente el diseño ni los activos de ninguna marca.

### Regla visual obligatoria para IA y colaboradores

**Prohibido crear o incorporar emojis, emoticonos, stickers, mascotas, personajes, avatares caricaturizados o ilustraciones/pictogramas decorativos que imiten ese lenguaje.** La tienda se construye con fotografía real de refacciones, renders técnicamente fieles, color, tipografía, geometría y composición. No inventar una mascota ni sustituir fotos de producto por dibujos.

Los símbolos de interfaz ya existentes (por ejemplo, búsqueda, cerrar o flechas de navegación) solo pueden conservarse cuando sean funcionales y necesarios para entender un control. No se deben usar como decoración, como identidad de marca ni como sustituto de fotografía de producto.

Esta regla prevalece sobre cualquier sugerencia automática de la IA y aplica a nuevas pantallas, campañas, banners, tarjetas y componentes.

---

## 3. Estructura exacta del primer pantallazo

### A. Barra de navegación superior

Una barra clara, limpia y pegada arriba al hacer scroll. Altura aproximada 58–66 px en escritorio.

**Distribución sugerida:**
- Logotipo tipográfico REPARACEL, sin mascota, emoji ni símbolo ilustrado decorativo.
- Enlaces: Tienda, Pantallas, Baterías, Cámaras, Flex y conectores, Herramientas.
- Acciones a la derecha: búsqueda, cuenta y bolsa con contador.

La navegación no debe competir con el catálogo. Tipografía sans-serif, controles funcionales sobrios, estados activos visibles y botón de bolsa contrastante. No añadir pictogramas decorativos.

En móvil, la barra conserva logotipo y bolsa; las categorías se desplazan horizontalmente.

### B. Encabezado de tienda estilo Apple Store

Un bloque editorial corto, sobre fondo gris frío muy claro o blanco roto.

**Título principal propuesto:**

# ReparaCel. Todo para reparar tu iPhone.

Subtítulo:  
Pantallas, baterías y componentes seleccionados para que encuentres la pieza correcta para tu equipo.

A un lado, una ayuda discreta y útil:
**¿No encuentras tu pieza?** Habla con un especialista.

El encabezado debe ocupar menos de una tercera parte del alto inicial de pantalla en escritorio. Nada de banners a pantalla completa.

### C. Navegación visual por categorías

Una fila horizontal con fotografías reales o recortes de producto, no iconos decorativos ni tarjetas gigantes.

Categorías iniciales:
- Pantallas OLED
- Baterías
- Cámaras
- Tapas traseras
- Flex y conectores
- Herramientas (solo si existe catálogo real)

Cada categoría muestra:
- imagen diferenciada;
- nombre breve;
- estado hover/focus claro;
- clic que filtra o conduce a la colección.

Esta fila puede desplazarse horizontalmente en móvil y debe mantener controles accesibles.

### D. Productos justo debajo

La primera sección de productos comienza sin una gran pausa después de las categorías.

**Título sugerido:** “Lo más buscado” o “Piezas destacadas”.

En escritorio, mostrar 3 o 4 tarjetas por fila según el ancho disponible. En móvil, 2 columnas si el tamaño conserva legibilidad; en pantallas pequeñas, 1 columna cuando sea necesario.

El primer pantallazo debe enseñar al menos el encabezado, la fila de categorías y el inicio visible de los productos. La prioridad es que los productos aparezcan pronto.

---

## 4. Dirección de arte: tecnología viva y premium

### Paleta

La base debe ser limpia y tecnológica; el color debe aportar carácter sin reducir contraste ni legibilidad.

| Uso | Color | Código |
|---|---|---|
| Fondo principal | Blanco frío | `#F7F9FC` |
| Superficie de tarjeta | Blanco | `#FFFFFF` |
| Texto principal | Azul tinta | `#101828` |
| Azul eléctrico | Acción principal | `#315CF5` |
| Cian brillante | Acento tecnológico | `#29C9E2` |
| Violeta digital | Acento de campaña | `#7957F6` |
| Verde lima | Stock / novedad | `#B7EA54` |
| Gris técnico | Texto secundario | `#667085` |

**Proporción orientativa:** 70% superficies neutras, 20% azul/cian, 10% acentos violeta/lima. No convertir cada tarjeta en un arcoíris; usar el color para organizar y destacar.

### Tipografía
- Sans-serif contemporánea y muy legible para navegación, ficha, precios y botones: Manrope, Inter o equivalente disponible.
- Display sans de peso fuerte para encabezados: titulares compactos, directos y con personalidad.
- Evitar una serif de moda o caligrafía: la marca necesita una voz tecnológica.

### Fotografía y renders
- Usar fotografías reales de cada refacción, tomadas de forma consistente, con recorte limpio y fondo controlado.
- Para campañas, se pueden usar renders macro o composiciones 3D de componentes, siempre que sean fieles a la pieza vendida.
- No usar fotografías de personas como recurso decorativo.
- No usar imágenes genéricas, duplicadas o de un componente que no coincida con el producto.
- Si se desconoce la pieza exacta, mostrar un placeholder de marca explícito antes que inducir a error con una imagen falsa.

### Tratamiento de tarjetas
Tarjetas amplias, con radios moderados (16–22 px), borde casi imperceptible y sombra ligera. La imagen ocupa la mayor parte de la zona superior. El color de fondo de cada zona puede variar entre blanco, azul hielo, cian muy pálido y gris lavanda, siempre con moderación.

---

## 5. Anatomía de cada tarjeta de producto

1. Fotografía nítida del componente.
2. Etiqueta breve de categoría o calidad, solo si es un dato real.
3. Nombre específico de la refacción.
4. Compatibilidad por modelo de iPhone.
5. Precio MXN visible.
6. Disponibilidad real: Disponible / Pocas piezas / Agotado, solo si el inventario lo respalda.
7. Botón principal: Añadir a la bolsa.
8. Acción secundaria: Ver detalles.

La compatibilidad es un dato prioritario: no debe quedar escondida en una descripción larga.

---

## 6. Movimiento: Bold, pero con propósito

La energía debe notarse desde el primer vistazo:
- entrada suave del encabezado;
- aparición escalonada de tarjetas al entrar en viewport;
- hover de producto con ligero acercamiento de imagen, elevación mínima y borde acentuado;
- categoría activa con transición corta de color;
- feedback animado al añadir a la bolsa;
- desplazamiento horizontal fluido de categorías en móvil.

Evitar:
- scroll hijacking;
- animaciones automáticas que distraigan;
- carruseles que oculten productos;
- parallax pesado;
- rebotes excesivos;
- animaciones que desplacen el contenido o causen saltos.

Respetar siempre `prefers-reduced-motion`.

---

## 7. Resto de la página

Debajo del primer bloque comercial:
1. Catálogo completo con búsqueda y filtros por modelo/categoría.
2. Ayuda para elegir compatibilidad y contacto.
3. Beneficios de compra: garantía, entrega y soporte, solo cuando existan datos configurados.
4. Pie de página con información legal, contacto, políticas y accesos.

No añadir secciones largas de storytelling antes de los productos. El contenido institucional queda después del catálogo.

---

## 8. Requisitos funcionales que permanecen intactos

Este rediseño visual no autoriza a alterar:
- registro, inicio de sesión y sesión del cliente;
- área de cuenta, pedidos e historial;
- acceso y panel administrativo;
- catálogo, ficha de producto y URL de detalle;
- búsqueda, filtros y compatibilidad;
- carrito, checkout y rutas de pago;
- estado e inventario de productos;
- integraciones y configuraciones vigentes.

Las funcionalidades existentes deben conservarse y validarse por separado. No simular pagos, inventarios o garantías que no estén integrados y configurados.

---

## 9. Criterio de aprobación

No se aprueba por cambiar colores o por pasar el build. Debe cumplir todas estas condiciones:

- [ ] El encabezado se siente como una tienda tecnológica premium y reconocible.
- [ ] Las categorías se entienden visualmente en un vistazo.
- [ ] Los productos aparecen inmediatamente debajo del encabezado y categorías.
- [ ] La primera pantalla no está dominada por un banner enorme.
- [ ] El catálogo comunica nombre, compatibilidad, precio y disponibilidad.
- [ ] El color es vibrante y atrevido, pero no caótico.
- [ ] Las imágenes corresponden al producto real.
- [ ] La experiencia funciona en móvil y escritorio.
- [ ] Las animaciones son suaves y respetan movimiento reducido.
- [ ] Cuentas, administración, detalle, bolsa y checkout siguen funcionando.
- [ ] Instalación limpia, TypeScript y build terminan sin errores.
- [ ] El creador revisa y aprueba expresamente la preview antes de integrar a `main`.

**Regla:** si un requisito obligatorio falla o el creador no ha aprobado la vista previa, no se fusiona a `main` ni se declara terminada la entrega.

---

## 10. Wireframe de referencia

```text
┌──────────────────────────────────────────────────────────────────────┐
│ REPARACEL   Tienda  Pantallas  Baterías  Cámaras  Flex  Herramientas │
│                                                   Buscar  Cuenta  Bolsa│
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ReparaCel. Todo para reparar tu iPhone.        ¿Necesitas ayuda?    │
│  Componentes para encontrar la pieza correcta.  Habla con un experto│
│                                                                      │
│  [ Pantallas ] [ Baterías ] [ Cámaras ] [ Tapas ] [ Flex ] [ Más → ]│
│                                                                      │
│  Lo más buscado                                      Ver todo →      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│  │    FOTO      │ │    FOTO      │ │    FOTO      │ │    FOTO      │ │
│  │  Pantalla    │ │  Batería     │ │  Cámara     │ │  Flex        │ │
│  │  OLED...     │ │  ...         │ │  ...        │ │  ...         │ │
│  │  iPhone...   │ │  iPhone...   │ │  iPhone...  │ │  iPhone...   │ │
│  │  $ precio    │ │  $ precio    │ │  $ precio   │ │  $ precio    │ │
│  │ [Añadir]     │ │ [Añadir]     │ │ [Añadir]    │ │ [Añadir]     │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 11. Decisión pendiente antes de implementar

El creador debe aprobar primero este esquema: encabezado de tienda + fila horizontal de categorías + productos inmediatamente debajo. Después se hará un prototipo visual separado y una preview revisable. Solo tras la aprobación se integrará a la rama principal.
