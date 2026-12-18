-- Las funciones que cada comercio elige usar (Configuración → "Qué usás en
-- tu comercio"). Apagar una solo la oculta: no se borra ningún dato.
-- Los comercios que ya existían quedan con todas prendidas, así que para
-- ellos no cambia nada.

-- AlterTable
ALTER TABLE `comercios` ADD COLUMN `usa_fiado` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `usa_stock` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `usa_costo` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `usa_whatsapp` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `vende_por_peso` BOOLEAN NOT NULL DEFAULT true;
