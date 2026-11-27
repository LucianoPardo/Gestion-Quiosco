/**
 * Las cuentas del encuadre de la foto de perfil, sin nada de pantalla:
 * dónde queda la imagen al moverla o acercarla, y qué parte se guarda.
 *
 * La imagen se dibuja dentro de un visor cuadrado. `x` e `y` son la
 * posición de su esquina de arriba a la izquierda respecto del visor
 * (siempre ≤ 0: la imagen cubre todo el visor, sin bordes vacíos).
 */

/** Lado del visor donde se encuadra la foto, en píxeles de pantalla. */
export const LADO_VISOR = 260;
/** Lado de la foto que se guarda (256x256). */
export const LADO_FOTO = 256;
/** Lo más que se puede acercar: el triple. */
export const ZOOM_MAXIMO = 3;

export interface Tamano {
  ancho: number;
  alto: number;
}

export interface Encuadre {
  x: number;
  y: number;
  /** 1 = la imagen justo cubre el visor; 3 = el triple de cerca. */
  zoom: number;
}

const entre = (valor: number, minimo: number, maximo: number) =>
  Math.min(Math.max(valor, minimo), maximo);

/** Cuántos píxeles del visor ocupa cada píxel de la imagen. */
export function escala(imagen: Tamano, zoom: number, lado = LADO_VISOR) {
  return (lado / Math.min(imagen.ancho, imagen.alto)) * zoom;
}

/** Corrige el encuadre para que la imagen siempre cubra todo el visor. */
export function limitar(
  encuadre: Encuadre,
  imagen: Tamano,
  lado = LADO_VISOR,
): Encuadre {
  const zoom = entre(encuadre.zoom, 1, ZOOM_MAXIMO);
  const k = escala(imagen, zoom, lado);
  return {
    zoom,
    x: entre(encuadre.x, lado - imagen.ancho * k, 0),
    y: entre(encuadre.y, lado - imagen.alto * k, 0),
  };
}

/** La imagen centrada, sin acercar. */
export function encuadreInicial(imagen: Tamano, lado = LADO_VISOR): Encuadre {
  const k = escala(imagen, 1, lado);
  return {
    zoom: 1,
    x: (lado - imagen.ancho * k) / 2,
    y: (lado - imagen.alto * k) / 2,
  };
}

/** Mueve la imagen (al arrastrarla o con las flechas). */
export function mover(
  encuadre: Encuadre,
  dx: number,
  dy: number,
  imagen: Tamano,
  lado = LADO_VISOR,
): Encuadre {
  return limitar(
    { ...encuadre, x: encuadre.x + dx, y: encuadre.y + dy },
    imagen,
    lado,
  );
}

/** Cambia el zoom dejando en el centro lo que estaba en el centro. */
export function conZoom(
  encuadre: Encuadre,
  zoom: number,
  imagen: Tamano,
  lado = LADO_VISOR,
): Encuadre {
  const antes = escala(imagen, encuadre.zoom, lado);
  // El punto de la imagen (en sus píxeles) que está en el centro del visor.
  const centroX = (lado / 2 - encuadre.x) / antes;
  const centroY = (lado / 2 - encuadre.y) / antes;
  const nuevoZoom = entre(zoom, 1, ZOOM_MAXIMO);
  const despues = escala(imagen, nuevoZoom, lado);
  return limitar(
    {
      zoom: nuevoZoom,
      x: lado / 2 - centroX * despues,
      y: lado / 2 - centroY * despues,
    },
    imagen,
    lado,
  );
}

/** El cuadrado de la imagen original (en sus píxeles) que se ve en el visor. */
export function recorte(
  encuadre: Encuadre,
  imagen: Tamano,
  lado = LADO_VISOR,
): { x: number; y: number; lado: number } {
  const k = escala(imagen, encuadre.zoom, lado);
  // (0 - x) y no -x: si x es 0, -x daría "-0".
  return { x: (0 - encuadre.x) / k, y: (0 - encuadre.y) / k, lado: lado / k };
}
