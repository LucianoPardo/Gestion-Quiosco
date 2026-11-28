-- AlterTable
ALTER TABLE `usuarios` ADD COLUMN `codigo_personal` VARCHAR(20) NULL,
    ADD COLUMN `codigo_personal_vence_en` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `usuarios_codigo_personal_key` ON `usuarios`(`codigo_personal`);
