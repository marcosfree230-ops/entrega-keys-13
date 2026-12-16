const express = require('express');
const path = require('path');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', true);

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const REPO_OWNER = 'marcosfree230-ops';
const REPO_NAME = 'entrega-keys-13';
const FILE_PATH = 'keys.json';

// Nueva ruta y clave secreta para bloquear el enlace viejo
const RUTA_VERIFICADA = '/k13-acceso-seguro';
const CLAVE_ACORTADOR = 's8bp2026';

const TIEMPO_ESPERA_MS = 24 * 60 * 60 * 1000; // 24 horas
const registroUsuarios = new Map();

function paginaDenegada() {
  return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Acceso Denegado</title>
      <style>
        body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#0d1117; color:#fff; font-family:Arial,sans-serif; padding:20px; text-align:center; }
        .caja { max-width:380px; background:#161b22; border:1px solid #30363d; border-radius:14px; padding:26px 20px; }
        h2 { color:#f85149; margin-top:0; }
        p { color:#8b949e; line-height:1.4; }
      </style>
    </head>
    <body>
      <div class="caja">
        <h2>Acceso Denegado</h2>
        <p>Debes completar los anuncios del acortador para obtener tu key.</p>
      </div>
    </body>
    </html>
  `;
}

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.status(403).send(paginaDenegada());
});

app.get(RUTA_VERIFICADA, (req, res) => {
  // Verifica la clave secreta en la URL (?acceso=s8bp2026) en lugar del Referer
  if (req.query.acceso !== CLAVE_ACORTADOR) {
    return res.status(403).send(paginaDenegada());
  }

  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/obtener-key', async (req, res) => {
  const ipUsuario = req.ip;
  const ahora = Date.now();

  for (const [ip, datos] of registroUsuarios.entries()) {
    if (datos.expiraEn <= ahora) registroUsuarios.delete(ip);
  }

  if (registroUsuarios.has(ipUsuario)) {
    const registro = registroUsuarios.get(ipUsuario);
    if (registro.expiraEn > ahora) {
      return res.json({
        key: registro.key,
        expiraEn: registro.expiraEn,
        yaGenerada: true
      });
    }
  }

  try {
    const url = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${FILE_PATH}`;
    const headers = {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github.v3+json'
    };

    const respuesta = await axios.get(url, { headers });
    const sha = respuesta.data.sha;
    const contenido = Buffer.from(respuesta.data.content, 'base64').toString('utf8');
    const keys = JSON.parse(contenido);

    if (!Array.isArray(keys) || keys.length === 0) {
      return res.json({ sinKeys: true });
    }

    const keyEntregada = keys.shift();

    await axios.put(
      url,
      {
        message: 'Key entregada y eliminada',
        content: Buffer.from(JSON.stringify(keys, null, 2)).toString('base64'),
        sha
      },
      { headers }
    );

    const expiraEn = ahora + TIEMPO_ESPERA_MS;
    registroUsuarios.set(ipUsuario, { key: keyEntregada, expiraEn });

    res.json({
      key: keyEntregada,
      expiraEn,
      yaGenerada: false
    });
  } catch (err) {
    console.error('Error en GitHub:', err.message);
    res.status(500).json({ error: 'Error al obtener la key.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor entrega-keys-13 corriendo en puerto ${PORT}`);
});
