import { ComercioPolicy } from './comercio.policy.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';

const usuario: UsuarioAutenticado = {
  id: 7,
  nombre: 'Tomás',
  email: 'tomas@quiosco.test',
  debeCambiarPassword: false,
};

const SIN_PERMISOS = {
  puedeVender: false,
  puedeCobrar: false,
  puedeAnular: false,
  puedeGestionarProductos: false,
  puedeGestionarClientes: false,
};

/**
 * La política con una base simulada: findFirst devuelve la membresía que
 * le pasamos (o null si el usuario no es miembro activo del comercio).
 */
function crearPolitica(membresia: object | null) {
  const findFirst = vi.fn().mockResolvedValue(membresia);
  const prisma = { miembroComercio: { findFirst } } as unknown as PrismaService;
  return { politica: new ComercioPolicy(prisma), findFirst };
}

describe('ComercioPolicy', () => {
  it('el dueño puede todo', async () => {
    const { politica } = crearPolitica({ rol: 'DUENO', ...SIN_PERMISOS });

    expect(await politica.ver(usuario, 1)).toBe(true);
    expect(await politica.administrar(usuario, 1)).toBe(true);
    expect(await politica.vender(usuario, 1)).toBe(true);
    expect(await politica.cobrar(usuario, 1)).toBe(true);
    expect(await politica.anular(usuario, 1)).toBe(true);
    expect(await politica.gestionarProductos(usuario, 1)).toBe(true);
    expect(await politica.gestionarClientes(usuario, 1)).toBe(true);
  });

  it('un empleado solo puede lo que el dueño le habilitó', async () => {
    const { politica } = crearPolitica({
      rol: 'EMPLEADO',
      ...SIN_PERMISOS,
      puedeVender: true,
      puedeCobrar: true,
    });

    expect(await politica.ver(usuario, 1)).toBe(true);
    expect(await politica.vender(usuario, 1)).toBe(true);
    expect(await politica.cobrar(usuario, 1)).toBe(true);
    expect(await politica.anular(usuario, 1)).toBe(false);
    expect(await politica.gestionarProductos(usuario, 1)).toBe(false);
    expect(await politica.gestionarClientes(usuario, 1)).toBe(false);
  });

  it('un empleado nunca puede administrar, aunque tenga todos los permisos', async () => {
    const { politica } = crearPolitica({
      rol: 'EMPLEADO',
      puedeVender: true,
      puedeCobrar: true,
      puedeAnular: true,
      puedeGestionarProductos: true,
      puedeGestionarClientes: true,
    });

    expect(await politica.administrar(usuario, 1)).toBe(false);
  });

  it('sin membresía activa (comercio ajeno o empleado dado de baja) no puede nada', async () => {
    const { politica } = crearPolitica(null);

    expect(await politica.ver(usuario, 2)).toBe(false);
    expect(await politica.administrar(usuario, 2)).toBe(false);
    expect(await politica.vender(usuario, 2)).toBe(false);
    expect(await politica.gestionarClientes(usuario, 2)).toBe(false);
  });

  it('busca solo membresías activas de comercios activos', async () => {
    const { politica, findFirst } = crearPolitica(null);

    await politica.ver(usuario, 3);

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          usuarioId: 7,
          comercioId: 3,
          activo: true,
          comercio: { activo: true },
        },
      }),
    );
  });

  it('sin sesión no puede nada y ni siquiera consulta la base', async () => {
    const { politica, findFirst } = crearPolitica({
      rol: 'DUENO',
      ...SIN_PERMISOS,
    });

    expect(await politica.ver(null, 1)).toBe(false);
    expect(await politica.administrar(null, 1)).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
