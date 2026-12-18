-- Productos que se venden por peso (pan, fiambre, queso).
-- Todo se agrega: lo que ya está cargado queda "por unidad", como hasta
-- ahora, y ninguna venta cambia.

-- AlterTable
ALTER TABLE `productos` ADD COLUMN `medida` ENUM('UNIDAD', 'KILO', 'CIEN_GRAMOS') NOT NULL DEFAULT 'UNIDAD';

-- AlterTable
ALTER TABLE `venta_items` ADD COLUMN `medida` ENUM('UNIDAD', 'KILO', 'CIEN_GRAMOS') NOT NULL DEFAULT 'UNIDAD';

-- AlterTable
ALTER TABLE `movimientos_stock` ADD COLUMN `medida` ENUM('UNIDAD', 'KILO', 'CIEN_GRAMOS') NOT NULL DEFAULT 'UNIDAD',
    MODIFY `tipo` ENUM('VENTA', 'ANULACION_VENTA', 'PRIMER_CONTEO', 'CONTEO', 'ROTURA', 'VENCIDO', 'FALTANTE', 'COMPRA', 'ANULACION_COMPRA', 'CAMBIO_DE_MEDIDA') NOT NULL;
