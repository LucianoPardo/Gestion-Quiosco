-- CreateTable
CREATE TABLE `usuarios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `nombre` VARCHAR(100) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `comercios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(120) NOT NULL,
    `direccion` VARCHAR(200) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `actualizado_en` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `miembros_comercio` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NOT NULL,
    `comercio_id` INTEGER NOT NULL,
    `rol` ENUM('DUENO', 'EMPLEADO') NOT NULL,
    `puede_vender` BOOLEAN NOT NULL DEFAULT false,
    `puede_cobrar` BOOLEAN NOT NULL DEFAULT false,
    `puede_anular` BOOLEAN NOT NULL DEFAULT false,
    `puede_gestionar_productos` BOOLEAN NOT NULL DEFAULT false,
    `puede_gestionar_clientes` BOOLEAN NOT NULL DEFAULT false,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `actualizado_en` DATETIME(3) NOT NULL,

    INDEX `miembros_comercio_comercio_id_idx`(`comercio_id`),
    UNIQUE INDEX `miembros_comercio_usuario_id_comercio_id_key`(`usuario_id`, `comercio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clientes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `telefono` VARCHAR(30) NULL,
    `notas` VARCHAR(500) NULL,
    `usuario_id` INTEGER NULL,
    `codigo_vinculacion` VARCHAR(20) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `clientes_codigo_vinculacion_key`(`codigo_vinculacion`),
    INDEX `clientes_comercio_id_nombre_idx`(`comercio_id`, `nombre`),
    UNIQUE INDEX `clientes_comercio_id_usuario_id_key`(`comercio_id`, `usuario_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `condiciones_credito` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cliente_id` INTEGER NOT NULL,
    `habilitado` BOOLEAN NOT NULL,
    `limite_monto` DECIMAL(12, 2) NULL,
    `plazo_fecha` DATE NULL,
    `plazo_monto` DECIMAL(12, 2) NULL,
    `plazo_desde` DATETIME(3) NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,

    INDEX `condiciones_credito_cliente_id_id_idx`(`cliente_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `productos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `precio` DECIMAL(12, 2) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `actualizado_en` DATETIME(3) NOT NULL,

    INDEX `productos_comercio_id_nombre_idx`(`comercio_id`, `nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ventas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `cliente_id` INTEGER NULL,
    `tipo` ENUM('CONTADO', 'CREDITO') NOT NULL,
    `es_saldo_inicial` BOOLEAN NOT NULL DEFAULT false,
    `total` DECIMAL(12, 2) NOT NULL,
    `estado` ENUM('ACTIVA', 'ANULADA') NOT NULL DEFAULT 'ACTIVA',
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `anulada_en` DATETIME(3) NULL,
    `anulada_por_id` INTEGER NULL,
    `motivo_anulacion` VARCHAR(255) NULL,
    `reemplaza_a_venta_id` INTEGER NULL,

    UNIQUE INDEX `ventas_reemplaza_a_venta_id_key`(`reemplaza_a_venta_id`),
    INDEX `ventas_comercio_id_creado_en_idx`(`comercio_id`, `creado_en`),
    INDEX `ventas_cliente_id_estado_idx`(`cliente_id`, `estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `venta_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `venta_id` INTEGER NOT NULL,
    `producto_id` INTEGER NULL,
    `descripcion` VARCHAR(120) NOT NULL,
    `precio_unitario` DECIMAL(12, 2) NOT NULL,
    `cantidad` INTEGER NOT NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,

    INDEX `venta_items_venta_id_idx`(`venta_id`),
    INDEX `venta_items_producto_id_idx`(`producto_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pagos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `cliente_id` INTEGER NOT NULL,
    `monto` DECIMAL(12, 2) NOT NULL,
    `medio` ENUM('EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'OTRO') NOT NULL DEFAULT 'EFECTIVO',
    `nota` VARCHAR(255) NULL,
    `estado` ENUM('ACTIVA', 'ANULADA') NOT NULL DEFAULT 'ACTIVA',
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creado_por_id` INTEGER NOT NULL,
    `anulado_en` DATETIME(3) NULL,
    `anulado_por_id` INTEGER NULL,
    `motivo_anulacion` VARCHAR(255) NULL,

    INDEX `pagos_comercio_id_creado_en_idx`(`comercio_id`, `creado_en`),
    INDEX `pagos_cliente_id_estado_idx`(`cliente_id`, `estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auditoria` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NULL,
    `usuario_id` INTEGER NOT NULL,
    `accion` VARCHAR(60) NOT NULL,
    `entidad` VARCHAR(40) NOT NULL,
    `entidad_id` INTEGER NULL,
    `datos_antes` JSON NULL,
    `datos_despues` JSON NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditoria_comercio_id_creado_en_idx`(`comercio_id`, `creado_en`),
    INDEX `auditoria_entidad_entidad_id_idx`(`entidad`, `entidad_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `comercios` ADD CONSTRAINT `comercios_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `miembros_comercio` ADD CONSTRAINT `miembros_comercio_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `miembros_comercio` ADD CONSTRAINT `miembros_comercio_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `miembros_comercio` ADD CONSTRAINT `miembros_comercio_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clientes` ADD CONSTRAINT `clientes_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clientes` ADD CONSTRAINT `clientes_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clientes` ADD CONSTRAINT `clientes_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `condiciones_credito` ADD CONSTRAINT `condiciones_credito_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `condiciones_credito` ADD CONSTRAINT `condiciones_credito_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `productos` ADD CONSTRAINT `productos_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `productos` ADD CONSTRAINT `productos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_anulada_por_id_fkey` FOREIGN KEY (`anulada_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_reemplaza_a_venta_id_fkey` FOREIGN KEY (`reemplaza_a_venta_id`) REFERENCES `ventas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `venta_items` ADD CONSTRAINT `venta_items_venta_id_fkey` FOREIGN KEY (`venta_id`) REFERENCES `ventas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `venta_items` ADD CONSTRAINT `venta_items_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_anulado_por_id_fkey` FOREIGN KEY (`anulado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auditoria` ADD CONSTRAINT `auditoria_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auditoria` ADD CONSTRAINT `auditoria_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
