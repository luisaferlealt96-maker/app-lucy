-- Datos de salud de la paciente (se editan en Salud → "Datos de salud").
-- Las columnas ya las usa la app; esta migración se asegura de que existan.
-- Es segura de correr varias veces: no borra ni cambia datos existentes.
ALTER TABLE miembros_familia
  ADD COLUMN IF NOT EXISTS tipo_sangre text,
  ADD COLUMN IF NOT EXISTS peso        numeric(5,1),
  ADD COLUMN IF NOT EXISTS altura      numeric(3,2),
  ADD COLUMN IF NOT EXISTS alergias    text,
  ADD COLUMN IF NOT EXISTS condiciones text;
