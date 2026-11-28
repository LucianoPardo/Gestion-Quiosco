-- Numeración propia de cada comercio para ventas y pagos: la primera venta
-- de cada comercio es la #1 (antes se mostraba el id, que es uno solo para
-- todos los comercios). Escrita a mano: hay que numerar lo que ya existe
-- antes de volver obligatorio el número y de crear los índices únicos.

-- 1. Los contadores de cada comercio y las columnas nuevas (todavía vacías).
ALTER TABLE `comercios` ADD COLUMN `ultima_venta_numero` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `ultimo_pago_numero` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `ventas` ADD COLUMN `numero` INTEGER NULL;

ALTER TABLE `pagos` ADD COLUMN `numero` INTEGER NULL;

-- 2. Lo que ya existe se numera en el orden en que se hizo, dentro de cada
--    comercio. El saldo inicial (deuda de la libreta) no lleva número.
UPDATE `ventas` v
JOIN (
    SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `comercio_id` ORDER BY `creado_en`, `id`) AS `n`
    FROM `ventas`
    WHERE `es_saldo_inicial` = false
) x ON x.`id` = v.`id`
SET v.`numero` = x.`n`;

UPDATE `pagos` p
JOIN (
    SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `comercio_id` ORDER BY `creado_en`, `id`) AS `n`
    FROM `pagos`
) x ON x.`id` = p.`id`
SET p.`numero` = x.`n`;

-- 3. Cada contador queda en el último número que usó su comercio.
UPDATE `comercios` c
SET c.`ultima_venta_numero` = (SELECT COALESCE(MAX(v.`numero`), 0) FROM `ventas` v WHERE v.`comercio_id` = c.`id`),
    c.`ultimo_pago_numero` = (SELECT COALESCE(MAX(p.`numero`), 0) FROM `pagos` p WHERE p.`comercio_id` = c.`id`);

-- 4. Todo pago tiene número, y ningún número se repite dentro de un comercio.
ALTER TABLE `pagos` MODIFY `numero` INTEGER NOT NULL;

CREATE UNIQUE INDEX `pagos_comercio_id_numero_key` ON `pagos`(`comercio_id`, `numero`);

CREATE UNIQUE INDEX `ventas_comercio_id_numero_key` ON `ventas`(`comercio_id`, `numero`);
