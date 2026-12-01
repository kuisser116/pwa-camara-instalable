'use strict';

const CACHE_STATIC_NAME = 'camara-static-v2';
const STATIC_FILES = ['./', './index.html', './styles.css', './app.js', './manifest.json', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

/* ===== Instalación ===== */

// Abre la caché y guarda todos los archivos del App Shell.
function cachearAppShell() {
  return caches.open(CACHE_STATIC_NAME).then(function (cache) { return cache.addAll(STATIC_FILES); });
}

self.addEventListener('install', function (e) {
  e.waitUntil(cachearAppShell().then(function () { return self.skipWaiting(); }));
});

/* ===== Activación ===== */

// Borra una caché si no es la actual.
function borrarCacheVieja(nombre) {
  if (nombre === CACHE_STATIC_NAME) return Promise.resolve(false);
  return caches.delete(nombre);
}

// Borra todas las cachés de versiones viejas.
function limpiarCachesViejas() {
  return caches.keys().then(function (nombres) {
    return Promise.all(nombres.map(borrarCacheVieja));
  });
}

self.addEventListener('activate', function (e) {
  e.waitUntil(limpiarCachesViejas().then(function () { return self.clients.claim(); }));
});

/* ===== Caché de peticiones (Cache First) ===== */

// ¿Es una petición GET?
function esGet(peticion) { return peticion.method === 'GET'; }

// ¿La respuesta se puede guardar en caché?
function esCacheable(respuesta) {
  return respuesta && respuesta.status === 200 && respuesta.type === 'basic';
}

// Guarda una copia en caché y devuelve la respuesta original.
function guardarEnCache(peticion, respuesta) {
  const copia = respuesta.clone();
  caches.open(CACHE_STATIC_NAME).then(function (cache) { cache.put(peticion, copia); });
  return respuesta;
}

// Va a la red y guarda copia si es cacheable.
function irARedYGuardar(peticion) {
  return fetch(peticion).then(function (respuesta) {
    if (esCacheable(respuesta)) return guardarEnCache(peticion, respuesta);
    return respuesta;
  });
}

// Respuesta de respaldo cuando no hay red.
function respuestaSinConexion(peticion) {
  if (peticion.mode === 'navigate') return caches.match('./index.html');
  return new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

// Intenta caché primero, luego red; si falla, respaldo.
function responderPeticion(peticion) {
  return caches.match(peticion).then(function (enCache) {
    if (enCache) return enCache;
    return irARedYGuardar(peticion).catch(function () { return respuestaSinConexion(peticion); });
  });
}

self.addEventListener('fetch', function (e) {
  if (!esGet(e.request)) return;
  e.respondWith(responderPeticion(e.request));
});
