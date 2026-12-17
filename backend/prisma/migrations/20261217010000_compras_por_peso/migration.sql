-- Compras de lo que se vende por peso.
-- Solo se agrega una columna: todas las compras ya cargadas quedan "por
-- unidad", que es como se cargaron.

-- AlterTable
ALTER TABLE `compra_items` ADD COLUMN `medida` ENUM('UNIDAD', 'KILO', 'CIEN_GRAMOS') NOT NULL DEFAULT 'UNIDAD';
