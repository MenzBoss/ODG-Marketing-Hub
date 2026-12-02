const path = require('path');

/**
 * PM2 Ecosystem Configuration — Production / Built Mode
 * Runs the compiled backend (server/dist/server.js) and built frontend (vite preview) together.
 *
 * Usage:
 *   npm run pm2:start:prod   (builds both server & client, then launches PM2)
 */
module.exports = {
  apps: [
    {
      name: 'odg-backend',
      cwd: path.join(__dirname, 'server'),
      script: './dist/server.js',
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
      args: 'preview --port 5173',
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
