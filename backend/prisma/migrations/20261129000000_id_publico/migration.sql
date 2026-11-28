-- Lo que se ve en las direcciones de clientes y comercios: un código al
-- azar (12 letras y números) en lugar del id, para que no se pueda contar
-- cuántos clientes o comercios hay. Escrita a mano: hay que darle un
-- código a lo que ya existe antes de volverlo obligatorio y único.

ALTER TABLE `clientes` ADD COLUMN `id_publico` VARCHAR(16) NULL;

ALTER TABLE `comercios` ADD COLUMN `id_publico` VARCHAR(16) NULL;

-- RANDOM_BYTES: bytes al azar de calidad criptográfica, uno distinto por fila.
UPDATE `clientes` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

UPDATE `comercios` SET `id_publico` = LOWER(HEX(RANDOM_BYTES(6)));

ALTER TABLE `clientes` MODIFY `id_publico` VARCHAR(16) NOT NULL;

ALTER TABLE `comercios` MODIFY `id_publico` VARCHAR(16) NOT NULL;

CREATE UNIQUE INDEX `clientes_id_publico_key` ON `clientes`(`id_publico`);

CREATE UNIQUE INDEX `comercios_id_publico_key` ON `comercios`(`id_publico`);