const path = require('path');

/**
 * PM2 Ecosystem Configuration — Development Mode (Auto-Reload)
 * Runs the ODG Marketing Hub backend (tsx watch) and frontend (Vite dev server) together.
 *
 * Commands:
 *   npm run pm2:start      -> start both backend & frontend in dev mode
 *   npm run pm2:status     -> view process status table
 *   npm run pm2:logs       -> stream combined live logs
 *   npm run pm2:restart    -> restart both apps
 *   npm run pm2:stop       -> stop both apps
 */
module.exports = {
  apps: [
    {
      name: 'odg-backend',
      cwd: path.join(__dirname, 'server'),
      script: './node_modules/tsx/dist/cli.mjs',
      args: 'watch src/server.ts',
      interpreter: 'node',
      windowsHide: true,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '5s',
      error_file: path.join(__dirname, 'logs', 'backend-error.log'),
      out_file: path.join(__dirname, 'logs', 'backend-out.log'),
      merge_logs: true,
      time: true,
    },
    {
      name: 'odg-frontend',
      cwd: path.join(__dirname, 'client'),
      script: './node_modules/vite/bin/vite.js',
      args: '--port 5173',
      interpreter: 'node',
      windowsHide: true,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '5s',
      error_file: path.join(__dirname, 'logs', 'frontend-error.log'),
      out_file: path.join(__dirname, 'logs', 'frontend-out.log'),
      merge_logs: true,
      time: true,
    },
  ],
};
