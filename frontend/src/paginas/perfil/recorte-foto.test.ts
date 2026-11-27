import {
  conZoom,
  encuadreInicial,
  limitar,
  mover,
  recorte,
  ZOOM_MAXIMO,
} from './recorte-foto';

// Con un visor de 100 px las cuentas se siguen a mano.
const LADO = 100;
const APAISADA = { ancho: 400, alto: 200 };
const PARADA = { ancho: 300, alto: 600 };

describe('encuadre de la foto de perfil', () => {
  it('empieza centrada y cubriendo el visor por el lado más corto', () => {
    // 200 px de alto → 100 px: la mitad. Queda de 200 x 100, centrada.
    expect(encuadreInicial(APAISADA, LADO)).toEqual({ zoom: 1, x: -50, y: 0 });
    expect(encuadreInicial(PARADA, LADO)).toEqual({ zoom: 1, x: 0, y: -50 });
  });

  it('sin acercar, guarda el cuadrado del centro', () => {
    const inicial = encuadreInicial(APAISADA, LADO);
    expect(recorte(inicial, APAISADA, LADO)).toEqual({
      x: 100,
      y: 0,
      lado: 200,
    });
  });

  it('al moverla no deja bordes vacíos', () => {
    const inicial = encuadreInicial(APAISADA, LADO);
    // Hasta el borde izquierdo de la imagen y no más.
    expect(mover(inicial, 500, 30, APAISADA, LADO)).toEqual({
      zoom: 1,
      x: 0,
      y: 0,
    });
    // Hasta el borde derecho: la imagen mide 200, el visor 100.
    expect(mover(inicial, -500, 0, APAISADA, LADO).x).toBe(-100);
  });

  it('al acercar deja en el centro lo que estaba en el centro', () => {
    const inicial = encuadreInicial(APAISADA, LADO);
    const cerca = conZoom(inicial, 2, APAISADA, LADO);
    // Al doble, la imagen mide 400 x 200; el centro (200, 100 de la
    // original) sigue en el medio del visor.
    expect(cerca).toEqual({ zoom: 2, x: -150, y: -50 });
    expect(recorte(cerca, APAISADA, LADO)).toEqual({
      x: 150,
      y: 50,
      lado: 100,
    });
  });

  it('al alejar corrige la posición para seguir cubriendo el visor', () => {
    const enUnaPunta = mover(
      conZoom(encuadreInicial(APAISADA, LADO), 3, APAISADA, LADO),
      -1000,
      -1000,
      APAISADA,
      LADO,
    );
    expect(conZoom(enUnaPunta, 1, APAISADA, LADO)).toEqual({
      zoom: 1,
      x: -100,
      y: 0,
    });
  });

  it('el zoom queda entre 1 y el máximo', () => {
    const inicial = encuadreInicial(PARADA, LADO);
    expect(conZoom(inicial, 10, PARADA, LADO).zoom).toBe(ZOOM_MAXIMO);
    expect(conZoom(inicial, 0.2, PARADA, LADO).zoom).toBe(1);
    expect(limitar({ x: 5, y: 5, zoom: -1 }, PARADA, LADO)).toEqual({
      zoom: 1,
      x: 0,
      y: 0,
    });
  });
});
