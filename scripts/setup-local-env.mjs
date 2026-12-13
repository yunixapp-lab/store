import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const envPath = '.env.local';

let content;
try {
  content = await readFile(envPath, 'utf8');
} catch (error) {
  if (error?.code !== 'ENOENT') throw error;
  console.error('No existe .env.local. Primero ejecuta: neon env pull --file .env.local');
  process.exit(1);
}

function ensureValue(key, value) {
  const expression = new RegExp('^' + key + '=(.*)$', 'm');
  const match = content.match(expression);
  if (match && match[1].trim()) return;
  if (match) {
    content = content.replace(expression, key + '=' + value);
  } else {
    content += (content.endsWith('\n') ? '' : '\n') + key + '=' + value + '\n';
  }
}

if (!/^DATABASE_URL=.+/m.test(content)) {
  console.error('DATABASE_URL está vacío. Ejecuta neon checkout local-development y neon env pull.');
  process.exit(1);
}

ensureValue('SESSION_SECRET', randomBytes(32).toString('hex'));
ensureValue('OWNER_BOOTSTRAP_TOKEN', randomBytes(32).toString('hex'));
ensureValue('APP_URL', 'http://localhost:3000');
ensureValue('PORT', '3000');
ensureValue('NODE_ENV', 'development');
ensureValue('CONEKTA_CHECKOUT_ENABLED', 'false');
ensureValue('CONEKTA_MODE', 'disabled');

await writeFile(envPath, content, { encoding: 'utf8', mode: 0o600 });
console.log('.env.local preparado. No se imprimieron credenciales.');
console.log('Para activar el propietario por primera vez, consulta OWNER_BOOTSTRAP_TOKEN en .env.local y pégalo en “Configurar acceso inicial del propietario”.');
