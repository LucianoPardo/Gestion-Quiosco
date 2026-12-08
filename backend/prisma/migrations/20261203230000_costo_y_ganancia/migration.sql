-- Costo de los productos (opcional) y el costo del momento en cada renglón
-- de venta, para calcular la ganancia.
-- AlterTable
ALTER TABLE `productos` ADD COLUMN `costo` DECIMAL(12, 2) NULL;

-- AlterTable
ALTER TABLE `venta_items` ADD COLUMN `costo_unitario` DECIMAL(12, 2) NULL;

