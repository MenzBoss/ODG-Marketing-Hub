const path = require('path');

/**
 * PM2 Ecosystem Configuration for cPanel / HostGator Dedicated Server
 * Runs the single Express server (serves both /api/v1 and built React frontend in client/dist).
 */
module.exports = {
  apps: [
    {
      name: 'odg-marketing-hub',
      cwd: __dirname,
      script: './dist/server.js',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '5s',
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
      error_file: path.join(__dirname, 'logs', 'error.log'),
      out_file: path.join(__dirname, 'logs', 'out.log'),
      merge_logs: true,
      time: true,
    },
  ],
};
