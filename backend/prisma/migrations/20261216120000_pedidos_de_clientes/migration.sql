-- Pedidos de los clientes desde su panel.
-- Todo se agrega: no se borra ni se cambia nada de lo que ya hay. Cada
-- comercio arranca con los pedidos apagados (recibe_pedidos = false).

-- AlterTable
ALTER TABLE `comercios` ADD COLUMN `recibe_pedidos` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `ultimo_pedido_numero` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `pedidos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_publico` VARCHAR(16) NOT NULL,
    `comercio_id` INTEGER NOT NULL,
    `numero` INTEGER NOT NULL,
    `cliente_id` INTEGER NOT NULL,
    `tipo` ENUM('CONTADO', 'CREDITO') NOT NULL,
    `nota` VARCHAR(200) NULL,
    `total` DECIMAL(12, 2) NOT NULL,
    `estado` ENUM('PENDIENTE', 'LISTO', 'ENTREGADO', 'CANCELADO', 'RECHAZADO') NOT NULL DEFAULT 'PENDIENTE',
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `listo_en` DATETIME(3) NULL,
    `cerrado_en` DATETIME(3) NULL,
    `cerrado_por_id` INTEGER NULL,
    `motivo` VARCHAR(255) NULL,
    `venta_id` INTEGER NULL,

    UNIQUE INDEX `pedidos_id_publico_key`(`id_publico`),
    UNIQUE INDEX `pedidos_venta_id_key`(`venta_id`),
    INDEX `pedidos_comercio_id_estado_idx`(`comercio_id`, `estado`),
    INDEX `pedidos_cliente_id_estado_idx`(`cliente_id`, `estado`),
    UNIQUE INDEX `pedidos_comercio_id_numero_key`(`comercio_id`, `numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedido_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `producto_id` INTEGER NOT NULL,
    `descripcion` VARCHAR(120) NOT NULL,
    `precio_unitario` DECIMAL(12, 2) NOT NULL,
    `cantidad` INTEGER NOT NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,

    INDEX `pedido_items_pedido_id_idx`(`pedido_id`),
    INDEX `pedido_items_producto_id_idx`(`producto_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_cerrado_por_id_fkey` FOREIGN KEY (`cerrado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_venta_id_fkey` FOREIGN KEY (`venta_id`) REFERENCES `ventas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_items` ADD CONSTRAINT `pedido_items_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_items` ADD CONSTRAINT `pedido_items_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

