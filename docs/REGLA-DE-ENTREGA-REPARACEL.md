# Regla de entrega — ReparaCel

## Veredicto de la versión actual

**NO APROBADA todavía.** La dirección editorial boutique es un avance respecto a la interfaz anterior, pero aún no demuestra por sí sola el impacto visual, la calidad fotográfica ni el nivel de acabado que pidió el creador.

Esta regla funciona como criterio obligatorio para cualquier entrega visual de ReparaCel. No se considera terminada una tarea solo porque el código compila o porque se cambiaron los colores.

## La visión que debe respetarse

ReparaCel debe sentirse como una boutique tecnológica cuidada: sofisticada, luminosa, colorida con buen gusto, elegante, cercana y memorable. La inspiración es editorial y de lujo contemporáneo; no debe convertirse en una plantilla tecnológica azul, una tienda fría ni una interfaz infantil o recargada.

La metáfora de elegancia británica se traduce en dirección de arte, no en representar literalmente a una persona: confianza, belleza, delicadeza, carácter, proporción y una presencia visual que se recuerde.

## Requisitos obligatorios de aprobación

### 1. Impacto visual
- La primera pantalla debe provocar una impresión clara y memorable en los primeros segundos.
- Debe existir una composición hero con jerarquía, fotografía o arte de producto de alta calidad y un foco visual inequívoco.
- La paleta debe tener vida y matices: tonos base cálidos, verdes y azules refinados, acentos florales o rosados y detalles dorados usados con moderación.
- La tipografía debe combinar una serif editorial expresiva con una sans-serif limpia y legible.
- El diseño debe tener ritmo visual: cambios de escala, espacios, bloques editoriales y composiciones variadas. No basta con repetir tarjetas uniformes.

### 2. Movimiento y microinteracciones
- Las animaciones deben sentirse fluidas, deliberadas y elegantes: entradas, desplazamientos, revelados, hover y transiciones.
- El movimiento debe apoyar la exploración y no distraer de la compra.
- Debe respetarse `prefers-reduced-motion`.
- No se aceptan animaciones pesadas, parpadeos, saltos de layout ni efectos que perjudiquen el rendimiento o la accesibilidad.

### 3. Fotografía y producto
- Las imágenes deben ser nítidas, consistentes, relevantes para cada pieza y con fondos/composición acordes a la dirección de arte.
- No se aceptan imágenes genéricas, repetidas, vacías o que muestren una refacción distinta a la anunciada.
- El producto, la compatibilidad, el precio y la disponibilidad deben seguir siendo fáciles de identificar.

### 4. Experiencia de compra
- Buscar, filtrar por modelo y categoría, abrir detalles y añadir productos a la bolsa debe funcionar.
- Las páginas de detalle, carrito, checkout y confirmaciones deben conservar coherencia visual con la nueva marca.
- La navegación debe ser clara y usable en móvil, tablet y escritorio.
- Debe mantenerse la accesibilidad básica: contraste suficiente, foco visible, controles etiquetados y áreas táctiles cómodas.

### 5. Funciones que no se pueden romper
- Acceso, registro y sesión de clientes.
- Cuenta del cliente y sus pedidos.
- Acceso y funciones administrativas.
- Catálogo, detalle de producto, filtros, bolsa y flujo de compra.
- Integraciones y rutas actuales que no formen parte explícita del cambio.

No se pueden borrar, simular ni sustituir funciones existentes para lograr una apariencia visual.

### 6. Calidad técnica
- La instalación limpia de dependencias debe finalizar sin conflictos de peer dependencies.
- El comando de build debe terminar correctamente.
- No debe haber errores nuevos de TypeScript, consola o navegación.
- No debe haber desbordamientos horizontales, contenido cortado ni elementos superpuestos en tamaños habituales.
- La preview de Vercel debe aparecer como **Ready** y poder recorrerse antes de integrar a `main`.

## Puerta final de entrega

La entrega solo se aprueba cuando se cumplen **todos** estos puntos:

- [ ] El creador revisó la preview visual y aprobó expresamente la dirección de arte.
- [ ] La portada tiene el nivel de belleza, personalidad y detalle esperado.
- [ ] La tienda se percibe colorida y elegante sin perder sofisticación.
- [ ] Las fotografías y tarjetas de producto son coherentes y de calidad.
- [ ] Las animaciones funcionan y respetan la preferencia de movimiento reducido.
- [ ] Se validaron escritorio y móvil.
- [ ] Se probaron acceso, cuenta, catálogo, detalle, bolsa y checkout.
- [ ] La instalación y el build pasan sin errores.
- [ ] No se han perdido datos, funciones ni rutas existentes.

**Regla de decisión:** si falta un solo requisito obligatorio, la entrega sigue en revisión. No se fusiona a `main` ni se anuncia como terminada.

## Cómo evaluar la propuesta actual

| Área | Estado |
|---|---|
| Dirección cromática editorial | Avance inicial |
| Tipografía y personalidad | Avance inicial |
| Composición y variedad visual | En desarrollo |
| Fotografía de producto de nivel boutique | Pendiente de validar |
| Animación y microinteracciones | Parcial |
| Coherencia de todas las pantallas | Pendiente |
| Funciones y regresiones | Pendiente de probar |
| Build y preview | Pendiente de validar |
| Aprobación del creador | Pendiente |

**Conclusión:** la rama de rediseño actual es un prototipo de dirección visual, no una entrega aprobada.
