-- Pedidos de lo que se vende por peso: "medio kilo" o "5 bollitos".
-- No se pierde nada: se agregan columnas y dos pasan a admitir NULL. Los
-- renglones que ya estaban quedan "por unidad", con su cantidad y su
-- subtotal como estaban.

-- AlterTable
ALTER TABLE `pedido_items` ADD COLUMN `medida` ENUM('UNIDAD', 'KILO', 'CIEN_GRAMOS') NOT NULL DEFAULT 'UNIDAD',
    ADD COLUMN `piezas` INTEGER NULL,
    ADD COLUMN `gramos_pesados` INTEGER NULL,
    MODIFY `cantidad` INTEGER NULL,
    MODIFY `subtotal` DECIMAL(12, 2) NULL;
