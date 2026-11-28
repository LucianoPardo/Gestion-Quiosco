-- Cuando el dueño elige la contraseña de un empleado (al crearlo o al
-- restablecérsela), el empleado tiene que cambiarla en su primer ingreso.
ALTER TABLE `usuarios` ADD COLUMN `debe_cambiar_password` BOOLEAN NOT NULL DEFAULT false;
