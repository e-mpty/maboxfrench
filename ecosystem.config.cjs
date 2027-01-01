const path = require('node:path')

const releaseRoot = process.env.MABOX_RELEASE_PATH || '/var/www/maboxfrench/current'
const sharedRoot = '/var/www/maboxfrench/shared'

module.exports = {
  apps: [{
    name: 'maboxfrench-api',
    script: 'src/server.js',
    cwd: releaseRoot,
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    restart_delay: 3000,
    max_restarts: 10,
    min_uptime: '10s',
    max_memory_restart: '512M',
    time: true,
    out_file: path.join(sharedRoot, 'logs/api-out.log'),
    error_file: path.join(sharedRoot, 'logs/api-error.log'),
    merge_logs: true,
    env_production: {
      NODE_ENV: 'production',
      PORT: '3000',
      FILE_STORAGE_DIR: path.join(sharedRoot, 'private-uploads'),
    },
  }],
}

const api = module.exports.apps[0]
module.exports.apps.push({ ...api, name: 'maboxfrench-teaching', script: 'src/teaching-worker.js', out_file: path.join(sharedRoot,'logs/teaching-out.log'), error_file: path.join(sharedRoot,'logs/teaching-error.log') })
