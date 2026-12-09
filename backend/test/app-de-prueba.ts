import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configurarApp } from '../src/configurar-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { COMERCIO, exigirBaseDePrueba } from './base-de-prueba.js';

export type Agente = ReturnType<typeof request.agent>;

export const PASSWORD_DEMO = 'Demo1234!';
export const DUENO = 'dueno@quiosco.test';
export const EMPLEADO = 'empleado@quiosco.test';

/**
 * Levanta la API completa (la misma que usa el front, sin abrir un
 * puerto) contra la base de prueba. Dos cambios para las pruebas:
 * - sin límite de pedidos por minuto (las pruebas hacen muchos seguidos);
 * - contraseñas con un hash más liviano (más rápido, igual de válido).
 */
export async function crearApp(): Promise<NestExpressApplication> {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ThrottlerGuard)
    .useValue({ canActivate: () => true })
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .compile();
  const app = modulo.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configurarApp(app);
  await app.init();

  // Por las dudas: la app tiene que estar conectada a la base de prueba.
  const [{ base }] = await app.get(PrismaService).$queryRaw<
    { base: string }[]
  >`SELECT DATABASE() AS base`;
  exigirBaseDePrueba(base);
  return app;
}

/** Inicia sesión y devuelve un "navegador" que guarda la cookie. */
export async function iniciarSesion(
  app: NestExpressApplication,
  email: string,
  password = PASSWORD_DEMO,
): Promise<Agente> {
  const agente = request.agent(app.getHttpServer());
  await agente.post('/api/auth/login').send({ email, password }).expect(200);
  return agente;
}

/** Código de un cliente del comercio de ejemplo buscándolo por nombre. */
export async function idDeCliente(
  agente: Agente,
  nombre: string,
): Promise<string> {
  const { body } = await agente
    .get(`/api/comercios/${COMERCIO}/clientes`)
    .query({ buscar: nombre, incluirInactivos: true })
    .expect(200);
  const cliente = (body as Array<{ id: string; nombre: string }>).find(
    (c) => c.nombre === nombre,
  );
  if (!cliente) throw new Error(`No se encontró el cliente ${nombre}`);
  return cliente.id;
}

/** Código de un producto del comercio de ejemplo buscándolo por nombre. */
export async function idDeProducto(
  agente: Agente,
  nombre: string,
): Promise<string> {
  const { body } = await agente
    .get(`/api/comercios/${COMERCIO}/productos`)
    .query({ buscar: nombre })
    .expect(200);
  const producto = (body as Array<{ id: string; nombre: string }>).find(
    (p) => p.nombre === nombre,
  );
  if (!producto) throw new Error(`No se encontró el producto ${nombre}`);
  return producto.id;
}

/**
 * Id interno (el de la base) de un cliente, a partir de su código. Solo
 * para las pruebas que llaman a un servicio directamente, sin pasar por la
 * API: la API nunca muestra este número.
 */
export async function idInternoDeCliente(
  app: NestExpressApplication,
  codigo: string,
): Promise<number> {
  const cliente = await app
    .get(PrismaService)
    .cliente.findUniqueOrThrow({ where: { idPublico: codigo } });
  return cliente.id;
}

/** Saldo actual de un cliente, como texto ("12400.00"). */
export async function saldoDe(agente: Agente, clienteId: string) {
  const { body } = await agente
    .get(`/api/comercios/${COMERCIO}/clientes/${clienteId}`)
    .expect(200);
  return (body as { saldo: string }).saldo;
}
