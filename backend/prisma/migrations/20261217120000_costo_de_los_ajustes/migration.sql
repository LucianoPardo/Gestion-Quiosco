-- El costo del producto en cada ajuste de stock hecho a mano.
-- Los ajustes de antes quedan sin ese dato (NULL): para esos se sigue
-- usando el costo de hoy, que es lo que se hacía con todos.

-- AlterTable
ALTER TABLE `movimientos_stock` ADD COLUMN `costo_unitario` DECIMAL(12, 2) NULL;
