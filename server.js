const express = require('express');
const session = require('express-session');

const app = express();
app.use(express.json());
app.use(express.static('public'));

app.use(session({
    secret: 'clave-secreta-producto-trece-2026',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

const GITHUB_OWNER = 'marcosfree230-ops';
const GITHUB_REPO = 'entrega-keys-13';
const KEYS_FILE = 'keys.json';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

let bloqueado = false;

async function consumirKeyDeGitHub() {
    while (bloqueado) {
        await new Promise(r => setTimeout(r, 150));
    }
    bloqueado = true;

    try {
        const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${KEYS_FILE}`;
        const headers = {
            'Authorization': `Bearer ${GITHUB_TOKEN}`,
            'Accept': 'application/vnd.github+json',
            'User-Agent': 'entrega-keys-13-app'
        };

        const resGet = await fetch(url, { headers });
        if (!resGet.ok) throw new Error('No se pudo leer keys.json');
        const data = await resGet.json();

        const contenidoTexto = Buffer.from(data.content, 'base64').toString('utf8');
        let listaKeys = JSON.parse(contenidoTexto);

        if (!Array.isArray(listaKeys) || listaKeys.length === 0) {
            return null;
        }

        const keyEntregada = listaKeys.shift();
        const nuevoContenidoBase64 = Buffer.from(JSON.stringify(listaKeys, null, 2)).toString('base64');

        const resPut = await fetch(url, {
            method: 'PUT',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: `Key entregada: ${keyEntregada}`,
                content: nuevoContenidoBase64,
                sha: data.sha
            })
        });

        if (!resPut.ok) throw new Error('No se pudo actualizar keys.json');
        return keyEntregada;
    } finally {
        bloqueado = false;
    }
}

app.get('/k13-acceso-seguro', (req, res) => {
    req.session.autorizado = true;
    res.redirect('/');
});

app.post('/api/get-key', async (req, res) => {
    if (req.session.assignedKey) {
        return res.json({ key: req.session.assignedKey });
    }

    if (!req.session.autorizado) {
        return res.status(403).json({
            key: null,
            error: '⚠️ Acceso directo denegado. Debes completar los anuncios primero.'
        });
    }

    try {
        const nuevaKey = await consumirKeyDeGitHub();
        if (!nuevaKey) {
            return res.json({ key: null, error: 'Sin stock disponible por ahora.' });
        }
        req.session.assignedKey = nuevaKey;
        res.json({ key: nuevaKey });
    } catch (err) {
        console.error(err);
        res.status(500).json({ key: null, error: 'Error al obtener la key, recarga la página.' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor activo en puerto ${PORT}`));
