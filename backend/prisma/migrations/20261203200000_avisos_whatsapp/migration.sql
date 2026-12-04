-- Avisos por WhatsApp (v2): el cliente tiene que aceptar recibirlos, y
-- cada mensaje que la app intenta mandar queda registrado con su resultado.
-- AlterTable
ALTER TABLE `clientes` ADD COLUMN `acepta_whatsapp` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `mensajes_whatsapp` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `comercio_id` INTEGER NOT NULL,
    `cliente_id` INTEGER NOT NULL,
    `tipo` ENUM('AVISO_DEUDA', 'COMPROBANTE_COMPRA', 'COMPROBANTE_PAGO', 'RECORDATORIO_PLAZO') NOT NULL,
    `telefono` VARCHAR(20) NOT NULL,
    `estado` ENUM('ENVIADO', 'FALLIDO') NOT NULL,
    `referencia` VARCHAR(40) NULL,
    `id_externo` VARCHAR(128) NULL,
    `error` VARCHAR(300) NULL,
    `enviado_por_id` INTEGER NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `mensajes_whatsapp_comercio_id_cliente_id_creado_en_idx`(`comercio_id`, `cliente_id`, `creado_en`),
    INDEX `mensajes_whatsapp_cliente_id_tipo_referencia_idx`(`cliente_id`, `tipo`, `referencia`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `mensajes_whatsapp` ADD CONSTRAINT `mensajes_whatsapp_comercio_id_fkey` FOREIGN KEY (`comercio_id`) REFERENCES `comercios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mensajes_whatsapp` ADD CONSTRAINT `mensajes_whatsapp_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mensajes_whatsapp` ADD CONSTRAINT `mensajes_whatsapp_enviado_por_id_fkey` FOREIGN KEY (`enviado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

