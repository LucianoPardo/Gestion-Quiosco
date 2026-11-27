-- CreateTable
CREATE TABLE `fotos_usuario` (
    `usuario_id` INTEGER NOT NULL,
    `datos` MEDIUMBLOB NOT NULL,
    `tipo` VARCHAR(20) NOT NULL,
    `actualizada_en` DATETIME(3) NOT NULL,

    PRIMARY KEY (`usuario_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fotos_usuario` ADD CONSTRAINT `fotos_usuario_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
