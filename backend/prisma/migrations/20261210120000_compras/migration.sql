-- v3, fase 2: compras, proveedores y tandas de mercadería.
-- Todo se agrega: no se borra ni se cambia nada de lo que ya hay.
-- (A movimientos_stock solo se le suman dos tipos nuevos.)

-- AlterTable
ALTER TABLE `comercios` ADD COLUMN `metodo_costo` ENUM('PEPS', 'PROMEDIO') NOT NULL DEFAULT 'PEPS',
    ADD COLUMN `ultima_compra_numero` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `movimientos_stock` ADD COLUMN `compra_id` INTEGER NULL,
    MODIFY `tipo` ENUM('VENTA', 'ANULACION_VENTA', 'PRIMER_CONTEO', 'CONTEO', 'ROTURA', 'VENCIDO', 'FALTANTE', 'COMPRA', 'ANULACION_COMPRA') NOT NULL;

-- AlterTable
ALTER TABLE `productos` ADD COLUMN `costo_promedio` DECIMAL(14, 4) NULL,
    ADD COLUMN `unidades_por_caja` INTEGER NULL;

-- CreateTable
CREATE TABLE `proveedores` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_publico` VARCHAR(16) NOT NULL,
    `comercio_id` INTEGER NOT NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `telefono` VARCHAR(30) NULL,
    `nota` VARCHAR(200) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `proveedores_id_publico_key`(`id_publico`),
    INDEX `proveedores_comercio_id_nombre_idx`(`comercio_id`, `nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `compras` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_publico` VARCHAR(16) NOT NULL,
    `comercio_id` INTEGER NOT NULL,
    `numero` INTEGER NOT NULL,
    `proveedor_id` INTEGER NULL,
    `fecha` DATE NOT NULL,
    `numero_factura` VARCHAR(40) NULL,
    `nota` VARCHAR(200) NULL,
    `total` DECIMAL(12, 2) NOT NULL,
    `estado` ENUM('ACTIVA', 'ANULADA') NOT NULL DEFAULT 'ACTIVA',
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `anulada_en` DATETIME(3) NULL,
    `anulada_por_id` INTEGER NULL,
    `motivo_anulacion` VARCHAR(255) NULL,

    UNIQUE INDEX `compras_id_publico_key`(`id_publico`),
    INDEX `compras_comercio_id_fecha_idx`(`comercio_id`, `fecha`),
    INDEX `compras_proveedor_id_idx`(`proveedor_id`),
    UNIQUE INDEX `compras_comercio_id_numero_key`(`comercio_id`, `numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `compra_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `compra_id` INTEGER NOT NULL,
    `producto_id` INTEGER NOT NULL,
    `presentacion` ENUM('UNIDAD', 'CAJA') NOT NULL,
    `cantidad` INTEGER NOT NULL,
    `unidades_por_caja` INTEGER NULL,
    `costo` DECIMAL(12, 2) NOT NULL,
    `unidades` INTEGER NOT NULL,
    `costo_unitario` DECIMAL(14, 4) NOT NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,
    `costo_anterior` DECIMAL(12, 2) NULL,
    `precio_anterior` DECIMAL(12, 2) NULL,
    `precio_nuevo` DECIMAL(12, 2) NULL,

    INDEX `compra_items_compra_id_idx`(`compra_id`),
    INDEX `compra_items_producto_id_idx`(`producto_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tandas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `producto_id` INTEGER NOT NULL,
    `origen` ENUM('INICIAL', 'COMPRA', 'CONTEO', 'AJUSTE') NOT NULL,
    `compra_item_id` INTEGER NULL,
    `cantidad` INTEGER NOT NULL,
    `restante` INTEGER NOT NULL,
    `costo_unitario` DECIMAL(14, 4) NULL,
    `anulada` BOOLEAN NOT NULL DEFAULT false,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tandas_compra_item_id_key`(`compra_item_id`),
    INDEX `tandas_producto_id_creado_en_idx`(`producto_id`, `creado_en`),
    INDEX `tandas_comercio_id_idx`(`comercio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consumos_tanda` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tanda_id` INTEGER NOT NULL,
    `movimiento_id` INTEGER NOT NULL,
    `cantidad` INTEGER NOT NULL,

    INDEX `consumos_tanda_tanda_id_idx`(`tanda_id`),
    INDEX `consumos_tanda_movimiento_id_idx`(`movimiento_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `movimientos_stock_compra_id_idx` ON `movimientos_stock`(`compra_id`);

-- AddForeignKey
ALTER TABLE `movimientos_stock` ADD CONSTRAINT `movimientos_stock_compra_id_fkey` FOREIGN KEY (`compra_id`) REFERENCES `compras`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `proveedores` ADD CONSTRAINT `proveedores_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `proveedores` ADD CONSTRAINT `proveedores_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compras` ADD CONSTRAINT `compras_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compras` ADD CONSTRAINT `compras_proveedor_id_fkey` FOREIGN KEY (`proveedor_id`) REFERENCES `proveedores`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compras` ADD CONSTRAINT `compras_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compras` ADD CONSTRAINT `compras_anulada_por_id_fkey` FOREIGN KEY (`anulada_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compra_items` ADD CONSTRAINT `compra_items_compra_id_fkey` FOREIGN KEY (`compra_id`) REFERENCES `compras`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compra_items` ADD CONSTRAINT `compra_items_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tandas` ADD CONSTRAINT `tandas_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tandas` ADD CONSTRAINT `tandas_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tandas` ADD CONSTRAINT `tandas_compra_item_id_fkey` FOREIGN KEY (`compra_item_id`) REFERENCES `compra_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consumos_tanda` ADD CONSTRAINT `consumos_tanda_tanda_id_fkey` FOREIGN KEY (`tanda_id`) REFERENCES `tandas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consumos_tanda` ADD CONSTRAINT `consumos_tanda_movimiento_id_fkey` FOREIGN KEY (`movimiento_id`) REFERENCES `movimientos_stock`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Datos: el stock que ya estaba contado pasa a ser una tanda "inicial",
-- al costo que tiene hoy el producto, y el promedio arranca en ese costo.
INSERT INTO `tandas` (`comercio_id`, `producto_id`, `origen`, `cantidad`, `restante`, `costo_unitario`, `creado_en`)
SELECT `comercio_id`, `id`, 'INICIAL', `stock`, `stock`, `costo`, CURRENT_TIMESTAMP(3)
FROM `productos` WHERE `stock` > 0;

UPDATE `productos` SET `costo_promedio` = `costo` WHERE `costo` IS NOT NULL;
