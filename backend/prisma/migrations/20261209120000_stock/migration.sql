-- v3, fase 1: stock de cada producto y su libro de movimientos.
-- Los productos que ya existen quedan con stock NULL ("sin contar") hasta
-- que se cargue cuántos hay: no se inventa un número.

-- AlterTable
ALTER TABLE `productos` ADD COLUMN `stock` INTEGER NULL,
    ADD COLUMN `stock_minimo` INTEGER NULL;

-- CreateTable
CREATE TABLE `movimientos_stock` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `producto_id` INTEGER NOT NULL,
    `tipo` ENUM('VENTA', 'ANULACION_VENTA', 'PRIMER_CONTEO', 'CONTEO', 'ROTURA', 'VENCIDO', 'FALTANTE') NOT NULL,
    `cantidad` INTEGER NOT NULL,
    `stock_resultante` INTEGER NULL,
    `venta_id` INTEGER NULL,
    `nota` VARCHAR(200) NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,

    INDEX `movimientos_stock_producto_id_creado_en_idx`(`producto_id`, `creado_en`),
    INDEX `movimientos_stock_comercio_id_creado_en_idx`(`comercio_id`, `creado_en`),
    INDEX `movimientos_stock_venta_id_idx`(`venta_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `movimientos_stock` ADD CONSTRAINT `movimientos_stock_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientos_stock` ADD CONSTRAINT `movimientos_stock_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientos_stock` ADD CONSTRAINT `movimientos_stock_venta_id_fkey` FOREIGN KEY (`venta_id`) REFERENCES `ventas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientos_stock` ADD CONSTRAINT `movimientos_stock_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

