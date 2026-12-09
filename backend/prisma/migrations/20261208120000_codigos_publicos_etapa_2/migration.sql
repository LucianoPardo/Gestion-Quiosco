-- Códigos al azar (12 letras y números) también para productos, ventas,
-- pagos y empleados (la membresía en el comercio): la API los usa en lugar
-- del id, que es un contador y deja calcular cuántos hay en toda la app.
-- Igual que en 20261129000000_id_publico: escrita a mano, porque hay que
-- darle un código a lo que ya existe antes de volverlo obligatorio y único.

ALTER TABLE `productos` ADD COLUMN `id_publico` VARCHAR(16) NULL;

ALTER TABLE `ventas` ADD COLUMN `id_publico` VARCHAR(16) NULL;

ALTER TABLE `pagos` ADD COLUMN `id_publico` VARCHAR(16) NULL;

ALTER TABLE `miembros_comercio` ADD COLUMN `id_publico` VARCHAR(16) NULL;

-- RANDOM_BYTES: bytes al azar de calidad criptográfica, uno distinto por fila.
UPDATE `productos` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

UPDATE `ventas` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

UPDATE `pagos` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

UPDATE `miembros_comercio` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

ALTER TABLE `productos` MODIFY `id_publico` VARCHAR(16) NOT NULL;

ALTER TABLE `ventas` MODIFY `id_publico` VARCHAR(16) NOT NULL;

ALTER TABLE `pagos` MODIFY `id_publico` VARCHAR(16) NOT NULL;

ALTER TABLE `miembros_comercio` MODIFY `id_publico` VARCHAR(16) NOT NULL;

CREATE UNIQUE INDEX `productos_id_publico_key` ON `productos`(`id_publico`);

CREATE UNIQUE INDEX `ventas_id_publico_key` ON `ventas`(`id_publico`);

CREATE UNIQUE INDEX `pagos_id_publico_key` ON `pagos`(`id_publico`);

CREATE UNIQUE INDEX `miembros_comercio_id_publico_key` ON `miembros_comercio`(`id_publico`);
