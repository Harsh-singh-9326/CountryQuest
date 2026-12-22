import './env.js';
import { spawn } from 'node:child_process';

function spawnProc(name: string, cmd: string, args: string[]) {
  const proc = spawn(cmd, args, {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  proc.on('exit', (code) => {
    console.error(`[${name}] exited with code ${code}`);
    process.exit(code ?? 1);
  });
  return proc;
}

const web = spawnProc('web', process.execPath, [
  'node_modules/next/dist/bin/next',
  'start',
  '-p',
  process.env.WEB_PORT || '3100',
]);
const server = spawnProc('game-server', 'node', ['dist-server/server/index.js']);

function shutdown() {
  web.kill('SIGTERM');
  server.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
