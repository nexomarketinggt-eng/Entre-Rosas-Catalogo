# Entre Rosas · Boutique floral

Sitio estático (HTML, CSS y JavaScript) listo para GitHub Pages: catálogo, búsqueda, favoritos, pedido con fecha y hora, y envío por WhatsApp.

## Publicar en GitHub Pages
1. Crea un repositorio y sube **el contenido de esta carpeta** a la raíz (incluye `.nojekyll`).
2. En el repositorio: **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
3. La web queda en `https://TU_USUARIO.github.io/TU_REPOSITORIO/`.

## Personalizar (sin base de datos)
Edita `shared/published-site.js`:
- `whatsapp`: necesario para recibir pedidos. Sin número, se ocultan el botón flotante y los de contacto, y el pedido no se puede enviar.
- `instagram`, `facebook`, `email`, `location`.
- `products`: nombres, precios, fotos y descripciones. Los actuales son **ejemplos**. Opcionales: `variantes: 'Rosado, Blanco'`, `etiqueta`, `precioAnterior`.
- Fotos propias: guárdalas en `assets/` y usa `imagen: '../assets/mi-foto.jpg'` (e `imagenes: ['../assets/mi-foto.jpg']`).

Las fotos de ejemplo se cargan desde Unsplash. Textos de portada y secciones: preset `floreria` en `shared/site-builder.js`.

## Panel administrativo (opcional, requiere Supabase)
`admin/admin.html` funciona con un proyecto Supabase propio. Los scripts SQL y los pasos están en la carpeta `entre-rosas-supabase`, que se entrega aparte y no se publica. Al conectar Supabase, productos, marca y diseño se leen de la base.

El módulo de ventas (POS) sigue deshabilitado en la versión con Supabase.

## Pruebas
```bash
node --test tests/*.test.js
```
