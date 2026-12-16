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
const RUTA_VERIFICADA = '/verificado-prod13';

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.status(403).send('Acceso Denegado');
});

app.get(RUTA_VERIFICADA, (req, res) => {
  console.log('REFERER REAL:', req.get('Referer') || '(vacío)');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/obtener-key', async (req, res) => {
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

    res.json({ key: keyEntregada });
  } catch (err) {
    console.error('Error en GitHub:', err.message);
    res.status(500).json({ error: 'Error al obtener la key.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor entrega-keys-13 corriendo en puerto ${PORT}`);
});
