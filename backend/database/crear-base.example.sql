-- =============================================================
-- Gestión Quiosco - Creación de la base de datos y su usuario
-- =============================================================
-- Ejecutar UNA sola vez con un usuario administrador (root),
-- por ejemplo desde MySQL Workbench.
--
-- Reemplazar CAMBIAR_CONTRASENA por la misma contraseña que figura
-- en DATABASE_URL dentro del archivo backend/.env
-- =============================================================

-- Base principal del sistema.
-- utf8mb4 admite cualquier carácter (acentos, ñ, emojis).
-- La intercalación *_ai_ci hace que las búsquedas ignoren
-- mayúsculas y acentos ("martin" encuentra a "Martín").
CREATE DATABASE IF NOT EXISTS gestion_quiosco
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- Base auxiliar ("shadow") que Prisma usa para calcular las migraciones.
-- Nunca contiene datos reales.
CREATE DATABASE IF NOT EXISTS gestion_quiosco_shadow
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- Usuario exclusivo de la aplicación: solo puede conectarse desde
-- esta computadora y solo tiene permisos sobre estas dos bases.
CREATE USER IF NOT EXISTS 'quiosco_app'@'localhost' IDENTIFIED BY 'CAMBIAR_CONTRASENA';

GRANT ALL PRIVILEGES ON gestion_quiosco.*        TO 'quiosco_app'@'localhost';
GRANT ALL PRIVILEGES ON gestion_quiosco_shadow.* TO 'quiosco_app'@'localhost';

FLUSH PRIVILEGES;
