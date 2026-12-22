import './env.js';
import { spawn } from 'node:child_process';

function spawnProc(name: string, cmd: string, args: string[]) {
  const proc = spawn(cmd, args, {
    stdio: 'inherit',
    env: process.env,
  });
  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return proc;
}

const web = spawnProc('web', process.execPath, [
  'node_modules/next/dist/bin/next',
  'dev',
  '-p',
  process.env.WEB_PORT || '3100',
]);
const server = spawnProc('game-server', process.execPath, [
  'node_modules/tsx/dist/cli.mjs',
  'watch',
  'server/index.ts',
]);

function shutdown() {
  web.kill('SIGTERM');
  server.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
