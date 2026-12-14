import { spawn } from 'node:child_process';

const mode = process.argv[2];
if (mode !== 'development' && mode !== 'production') {
  console.error('Uso: node scripts/run-server.mjs development|production');
  process.exit(2);
}

const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: mode },
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}

child.on('error', (error) => {
  console.error('No fue posible iniciar el servidor:', error);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exitCode = code ?? 1;
});
