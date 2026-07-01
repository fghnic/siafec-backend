const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Conexión con Supabase
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// ===== FAMILIAS =====

// Obtener todas las familias
app.get('/api/familias', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM familias ORDER BY consecutivo_familia');
    res.json(resultado.rows);
  } catch (error) {
    console.error("Error en GET /api/familias:", error);
    res.status(500).json({ error: 'Error al consultar las familias' });
  }
});

// Crear una familia nueva
app.post('/api/familias', async (req, res) => {
  const { consecutivo_familia, calle, numero, colonia, alcaldia, codigo_postal, telefono } = req.body;

  if (!consecutivo_familia) {
    return res.status(400).json({ error: 'El consecutivo de familia es obligatorio' });
  }

  try {
    const query = `INSERT INTO familias (consecutivo_familia, calle, numero, colonia, alcaldia, codigo_postal, telefono)
                   VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`;
    const valores = [consecutivo_familia, calle, numero, colonia, alcaldia, codigo_postal, telefono];
    const nuevoRegistro = await pool.query(query, valores);
    res.status(201).json(nuevoRegistro.rows[0]);
  } catch (error) {
    console.error("Error en POST /api/familias:", error);
    res.status(500).json({ error: 'Error al insertar la familia' });
  }
});

// ===== PACIENTES =====

// Obtener todos los pacientes (con su familia incluida)
app.get('/api/pacientes', async (req, res) => {
  try {
    const query = `
      SELECT p.*, f.consecutivo_familia
      FROM pacientes p
      JOIN familias f ON p.familia_id = f.id
      ORDER BY p.creado_en DESC`;
    const resultado = await pool.query(query);
    res.json(resultado.rows);
  } catch (error) {
    console.error("Error en GET /api/pacientes:", error);
    res.status(500).json({ error: 'Error al consultar los pacientes' });
  }
});

// Crear un paciente nuevo
app.post('/api/pacientes', async (req, res) => {
  const {
    familia_id, expediente, paterno, materno, nombre,
    fecha_nacimiento, genero, curp, modulo, turno, tipo_afiliacion
  } = req.body;

  if (!familia_id || !expediente || !paterno || !nombre || !fecha_nacimiento || !genero || !curp) {
    return res.status(400).json({ error: 'Faltan campos obligatorios del paciente' });
  }

  try {
    const query = `
      INSERT INTO pacientes
        (familia_id, expediente, paterno, materno, nombre, fecha_nacimiento, genero, curp, modulo, turno, tipo_afiliacion)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *`;
    const valores = [familia_id, expediente, paterno, materno, nombre, fecha_nacimiento, genero, curp, modulo, turno, tipo_afiliacion];
    const nuevoRegistro = await pool.query(query, valores);
    res.status(201).json(nuevoRegistro.rows[0]);
  } catch (error) {
    console.error("Error en POST /api/pacientes:", error);
    // Error 23505 = violación de "unique" (CURP o expediente duplicado)
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un paciente con ese expediente o CURP' });
    }
    res.status(500).json({ error: 'Error al insertar el paciente' });
  }
});
// ===== ACTUALIZAR Y ELIMINAR FAMILIAS =====

app.put('/api/familias/:id', async (req, res) => {
  const { id } = req.params;
  const { consecutivo_familia, calle, numero, colonia, alcaldia, codigo_postal, telefono } = req.body;

  try {
    const query = `
      UPDATE familias
      SET consecutivo_familia = $1, calle = $2, numero = $3, colonia = $4, alcaldia = $5, codigo_postal = $6, telefono = $7
      WHERE id = $8
      RETURNING *`;
    const valores = [consecutivo_familia, calle, numero, colonia, alcaldia, codigo_postal, telefono, id];
    const resultado = await pool.query(query, valores);

    if (resultado.rows.length === 0) {
      return res.status(404).json({ error: 'Familia no encontrada' });
    }
    res.json(resultado.rows[0]);
  } catch (error) {
    console.error("Error en PUT /api/familias:", error);
    res.status(500).json({ error: 'Error al actualizar la familia' });
  }
});

app.delete('/api/familias/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const resultado = await pool.query('DELETE FROM familias WHERE id = $1 RETURNING *', [id]);
    if (resultado.rows.length === 0) {
      return res.status(404).json({ error: 'Familia no encontrada' });
    }
    res.json({ mensaje: 'Familia eliminada', familiaEliminada: resultado.rows[0] });
  } catch (error) {
    console.error("Error en DELETE /api/familias:", error);
    // Error 23503 = violación de llave foránea (tiene pacientes ligados)
    if (error.code === '23503') {
      return res.status(409).json({ error: 'No se puede borrar: esta familia todavía tiene pacientes registrados' });
    }
    res.status(500).json({ error: 'Error al eliminar la familia' });
  }
});

// ===== ACTUALIZAR Y ELIMINAR PACIENTES =====

app.put('/api/pacientes/:id', async (req, res) => {
  const { id } = req.params;
  const {
    familia_id, expediente, paterno, materno, nombre,
    fecha_nacimiento, genero, curp, modulo, turno, tipo_afiliacion
  } = req.body;

  try {
    const query = `
      UPDATE pacientes
      SET familia_id = $1, expediente = $2, paterno = $3, materno = $4, nombre = $5,
          fecha_nacimiento = $6, genero = $7, curp = $8, modulo = $9, turno = $10,
          tipo_afiliacion = $11, fecha_ultimo_registro = CURRENT_DATE
      WHERE id = $12
      RETURNING *`;
    const valores = [familia_id, expediente, paterno, materno, nombre, fecha_nacimiento, genero, curp, modulo, turno, tipo_afiliacion, id];
    const resultado = await pool.query(query, valores);

    if (resultado.rows.length === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }
    res.json(resultado.rows[0]);
  } catch (error) {
    console.error("Error en PUT /api/pacientes:", error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Ya existe otro paciente con ese expediente o CURP' });
    }
    res.status(500).json({ error: 'Error al actualizar el paciente' });
  }
});

app.delete('/api/pacientes/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const resultado = await pool.query('DELETE FROM pacientes WHERE id = $1 RETURNING *', [id]);
    if (resultado.rows.length === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }
    res.json({ mensaje: 'Paciente eliminado', pacienteEliminado: resultado.rows[0] });
  } catch (error) {
    console.error("Error en DELETE /api/pacientes:", error);
    res.status(500).json({ error: 'Error al eliminar el paciente' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo exitosamente en el puerto ${PORT}`);
});