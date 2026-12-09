-- Código al azar (12 letras y números) también para los usuarios: la API lo
-- muestra en lugar del id (perfil, quién vendió o cobró, URL de la foto) y
-- el token de sesión lo guarda en lugar del id, que es un contador y deja
-- calcular cuántas cuentas hay en toda la app.
-- Igual que en 20261208120000_codigos_publicos_etapa_2: escrita a mano,
-- porque hay que darle un código a lo que ya existe antes de volverlo
-- obligatorio y único.

ALTER TABLE `usuarios` ADD COLUMN `id_publico` VARCHAR(16) NULL;

-- RANDOM_BYTES: bytes al azar de calidad criptográfica, uno distinto por fila.
UPDATE `usuarios` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

ALTER TABLE `usuarios` MODIFY `id_publico` VARCHAR(16) NOT NULL;

CREATE UNIQUE INDEX `usuarios_id_publico_key` ON `usuarios`(`id_publico`);
