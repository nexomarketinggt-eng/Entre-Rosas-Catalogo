/* CONTENIDO PÚBLICO DE ENTRE ROSAS (se usa mientras Supabase no esté configurado).
   Edita este archivo para cambiar WhatsApp, redes y productos. Nunca pongas contraseñas ni datos privados.
   Los productos, precios y fotos son EJEMPLOS: reemplázalos por los reales. */
(() => {
const foto = id => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=700&h=760&q=75`;
const producto = (id, nombre, categoria, precio, imagen, descripcion, extra = {}) =>
  ({id, nombre, categoria, precio, imagen: foto(imagen), imagenes: [foto(imagen)], descripcion, ...extra});

window.PublishedSite = {
  global: {
    whatsapp: '',   // con código de país, solo números. Ej.: 502XXXXXXXX
    instagram: '',  // URL completa
    facebook: '',
    email: '',
    location: 'Guatemala'
  },
  products: [
    producto('er-01', 'Ramo Rosa Empolvado', 'Ramos', 250, '1680563094046-5d846e2c59d1', 'Rosas en tonos suaves con envoltura rosa.', {etiqueta: 'Nuevo'}),
    producto('er-02', 'Ramo Marfil', 'Ramos', 295, '1557925923-6885735abfb1', 'Flores blancas y crema en envoltura natural.'),
    producto('er-03', 'Girasoles al Sol', 'Girasoles', 185, '1601884928885-92a922f7962f', 'Girasoles con follaje fresco para alegrar el día.', {etiqueta: 'Oferta', precioAnterior: 220}),
    producto('er-04', 'Tulipanes Nube', 'Tulipanes', 275, '1589994160839-163cd867cfe8', 'Tulipanes blancos de líneas limpias.'),
    producto('er-05', 'Caja Carta de Amor', 'Cajas florales', 320, '1759420319818-1a2c8684a584', 'Flores y caja para acompañar tu mensaje.'),
    producto('er-06', 'Recuerdo Eterno', 'Flores secas', 210, '1567696153798-9111f9cd3d0d', 'Ramo de tonos naturales con flores secas.'),
    producto('er-07', 'Olivo en cerámica', 'Plantas', 240, '1757681745764-135e27f90ea5', 'Pequeño olivo en maceta clara.'),
    producto('er-08', 'Detalle Salvia', 'Regalos', 95, '1707944145479-12755f0434d8', 'Caja de regalo atada con cordel natural.'),
    producto('er-09', 'Jardín Durazno', 'Floreros', 375, '1572454591674-2739f30d8c40', 'Arreglo en florero con rosas en tonos durazno.'),
    producto('er-10', 'Rosas Crema', 'Floreros', 290, '1758906732463-19d187d67463', 'Rosas color crema en florero estriado.')
  ]
};
})();
