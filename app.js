'use strict';

const CLAVE = 'pwa-camara-aviso-aceptado';
const VIDEO = 'visor-camara';

let stream = null;
let modo = 'environment';
let ocupado = false;
let consultando = false;
let deferred = null;

/* ===== Utilidades pequeñas ===== */

// Atajo para buscar un elemento por id.
function $(id) { return document.getElementById(id); }

// Devuelve "trasera" o "frontal" a partir del modo.
function lente(m) { return m === 'environment' ? 'trasera' : 'frontal'; }

// Devuelve el lente contrario.
function otroLente(m) { return m === 'environment' ? 'user' : 'environment'; }

/* ===== Estado en pantalla ===== */

// Traduce el tipo de estado a su clase CSS.
function claseDe(tipo) {
  if (tipo === 'activa') return 'dot online';
  if (tipo === 'error') return 'dot offline';
  return 'dot';
}

// Pinta el puntito del encabezado.
function pintarBadge(clase, msg) {
  const b = $('badge-camara');
  if (!b) return;
  b.className = clase;
  b.title = msg;
}

// Pinta el puntito de la barra de estado.
function pintarPunto(clase) {
  const p = $('punto-estado');
  if (p) p.className = clase;
}

// Pinta el texto de estado.
function pintarMensaje(msg) {
  const t = $('mensaje-estado');
  if (t) t.textContent = msg;
}

// Pinta los tres indicadores a la vez.
function estado(msg, tipo) {
  const clase = claseDe(tipo);
  pintarBadge(clase, msg);
  pintarPunto(clase);
  pintarMensaje(msg);
}

/* ===== Botones ===== */

// ¿Hay una cámara encendida?
function hayCamara() { return !!stream; }

// Habilita/deshabilita el botón de encender.
function actualizarBotonEncender() {
  $('btn-preparar-camara').disabled = hayCamara() || ocupado || consultando;
  $('texto-preparar').textContent = 'Encender cámara ' + lente(modo);
}

// Habilita/deshabilita el botón de girar.
function actualizarBotonGirar() {
  $('btn-alternar-camara').disabled = !hayCamara() || ocupado;
}

// Habilita/deshabilita el botón de apagar.
function actualizarBotonApagar() {
  $('btn-apagar-camara').disabled = !hayCamara();
}

// Refresca los tres botones.
function botones() {
  actualizarBotonEncender();
  actualizarBotonGirar();
  actualizarBotonApagar();
}

/* ===== Aviso ya aceptado (localStorage) ===== */

// ¿El usuario ya aceptó la tarjeta de pre-permiso?
function avisoYaAceptado() {
  try { return localStorage.getItem(CLAVE) === '1'; }
  catch (e) { return false; }
}

// Recuerda que el usuario ya aceptó la tarjeta.
function marcarAvisoAceptado() {
  try { localStorage.setItem(CLAVE, '1'); return true; }
  catch (e) { return false; }
}

/* ===== Encender / apagar cámara ===== */

// Detiene todas las pistas del stream (libera el sensor).
function liberarPistas() {
  if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
}

// Limpia el video y el recuadro.
function limpiarVideo() {
  const v = $(VIDEO);
  if (v) v.srcObject = null;
  $('visor-wrap').classList.remove('activa');
}

// Apaga la cámara por completo (sin tocar el texto de estado).
function detener() {
  liberarPistas();
  stream = null;
  limpiarVideo();
  botones();
}

// Traduce el error de la cámara a un mensaje legible.
function mensajeDeError(e) {
  const n = e && e.name;
  const m = {
    NotAllowedError: 'Permiso denegado. Habilita la cámara en los ajustes del navegador.',
    SecurityError: 'Permiso denegado. Habilita la cámara en los ajustes del navegador.',
    NotFoundError: 'No se detectó ninguna cámara en este dispositivo.',
    NotReadableError: 'La cámara está ocupada por otra aplicación.',
    OverconstrainedError: 'Este dispositivo no tiene el lente solicitado.'
  };
  return m[n] || 'Error al acceder al hardware: ' + (e && e.message ? e.message : 'desconocido');
}

// Muestra el error de cámara.
function errorCamara(e) {
  estado(mensajeDeError(e), 'error');
}

// ¿El navegador soporta getUserMedia?
function soportaCamara() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

// Pide el stream de video con el lente indicado.
function pedirStream(m) {
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: m } }, audio: false });
}

// Pone el stream en el <video> y lo reproduce.
function mostrarStream(s) {
  stream = s;
  const v = $(VIDEO);
  v.srcObject = s;
  $('visor-wrap').classList.add('activa');
  const p = v.play();
  if (p && p.catch) p.catch(function () {});
}

// Enciende la cámara del lente indicado.
function iniciar(m) {
  if (ocupado) return Promise.resolve(false);
  ocupado = true;
  botones();
  estado('Solicitando permiso y encendiendo cámara ' + lente(m) + '...', 'proceso');
  if (!soportaCamara()) {
    ocupado = false;
    botones();
    estado('Este navegador no soporta acceso a cámara.', 'error');
    return Promise.resolve(false);
  }
  detener();
  return pedirStream(m)
    .then(function (s) {
      mostrarStream(s);
      estado('Cámara activa (' + lente(m) + '). Vista previa local.', 'activa');
      return true;
    })
    .catch(function (e) { errorCamara(e); return false; })
    .finally(function () { ocupado = false; botones(); });
}

// Cambia de lente y vuelve a encender.
function alternar() {
  if (!hayCamara()) return;
  modo = otroLente(modo);
  iniciar(modo);
}

// Apaga la cámara y avisa que el sensor quedó libre.
function apagar() {
  detener();
  estado('Cámara apagada. El sensor quedó libre.', 'apagada');
}

/* ===== Pre-permiso (tarjeta explicativa) ===== */

// Muestra la tarjeta de pre-permiso.
function mostrarAviso() {
  $('aviso-permiso').hidden = false;
  $('btn-confirmar-permiso').focus();
}

// Oculta la tarjeta de pre-permiso.
function ocultarAviso() {
  $('aviso-permiso').hidden = true;
}

// Consulta el estado del permiso sin abrir el diálogo nativo.
function consultarPermiso() {
  if (!('permissions' in navigator) || !navigator.permissions.query) return Promise.resolve('prompt');
  return navigator.permissions.query({ name: 'camera' })
    .then(function (r) { return r.state; })
    .catch(function () { return 'prompt'; });
}

// Decide qué hacer según el estado del permiso.
function decidirPorPermiso(p) {
  if (p === 'denied') { estado('La cámara está bloqueada. Habilítala desde el candado del navegador.', 'error'); return; }
  if (p === 'granted' || avisoYaAceptado()) { iniciar(modo); return; }
  mostrarAviso();
}

// Salvavidas cuando no se pudo consultar el permiso.
function decidirSinPermiso() {
  if (avisoYaAceptado()) iniciar(modo);
  else mostrarAviso();
}

// Botón "Encender cámara": primero consulta el permiso.
function alPulsar() {
  if (ocupado || consultando) return;
  consultando = true;
  botones();
  estado('Consultando el estado del permiso...', 'proceso');
  consultarPermiso()
    .then(decidirPorPermiso)
    .catch(decidirSinPermiso)
    .finally(function () { consultando = false; botones(); });
}

// El usuario aceptó la tarjeta: enciende la cámara.
function confirmar() {
  marcarAvisoAceptado();
  ocultarAviso();
  iniciar(modo);
}

// El usuario dijo "Ahora no".
function cancelar() {
  ocultarAviso();
  estado('Cámara no encendida.', 'apagada');
}

/* ===== Instalación (Android / Chrome) ===== */

// Guarda el evento de instalación para usarlo con el botón.
function alBeforeInstallPrompt(e) {
  e.preventDefault();
  deferred = e;
  $('btn-instalar').hidden = false;
}

// Olvida el evento y oculta el botón de instalar.
function limpiarDeferred() {
  deferred = null;
  $('btn-instalar').hidden = true;
}

// Abre el diálogo nativo de instalación.
function alClicInstalar() {
  if (!deferred) return;
  deferred.prompt();
  if (!deferred.userChoice) { limpiarDeferred(); return; }
  deferred.userChoice.then(limpiarDeferred).catch(function () {});
}

// La app se instaló.
function alAppInstalada() {
  limpiarDeferred();
}

// Conecta los eventos de instalación.
function prepararInstalacion() {
  window.addEventListener('beforeinstallprompt', alBeforeInstallPrompt);
  $('btn-instalar').addEventListener('click', alClicInstalar);
  window.addEventListener('appinstalled', alAppInstalada);
}

/* ===== Instalación (iOS / Safari) ===== */

// ¿Es un iPhone / iPad?
function esIOS() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// ¿Ya está abierta como app instalada?
function yaInstaladaIOS() {
  return !!window.navigator.standalone;
}

// Muestra las instrucciones manuales de iOS.
function mostrarAvisoIOS() {
  $('aviso-ios').hidden = false;
  $('btn-instalar').hidden = true;
}

// Detecta iOS y muestra los pasos si aún no está instalada.
function detectarIOS() {
  if (esIOS() && !yaInstaladaIOS()) mostrarAvisoIOS();
}

/* ===== Ciclo de vida / arranque ===== */

// Al pasar la app a segundo plano, apaga la cámara.
function alOcultarPestana() {
  if (document.hidden && stream) apagar();
}

// Al salir de la página, libera la cámara.
function alSalirPagina() {
  if (stream) detener();
}

// Registra el Service Worker.
function registrarSW() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(function () {});
}

// Punto de entrada: conecta todo.
function iniciarApp() {
  estado('Lista para comenzar.', 'apagada');
  botones();
  $('btn-preparar-camara').addEventListener('click', alPulsar);
  $('btn-confirmar-permiso').addEventListener('click', confirmar);
  $('btn-cancelar-permiso').addEventListener('click', cancelar);
  $('btn-alternar-camara').addEventListener('click', alternar);
  $('btn-apagar-camara').addEventListener('click', apagar);
  document.addEventListener('visibilitychange', alOcultarPestana);
  window.addEventListener('pagehide', alSalirPagina);
  prepararInstalacion();
  detectarIOS();
  registrarSW();
}

document.addEventListener('DOMContentLoaded', iniciarApp);
