// PM2 (chi dung neu IT muon dung PM2 thay cho systemd).
// Chay bang user doanhoi:  cd /home/doanhoi/tdc-qr-events/ops && pm2 start ecosystem.config.cjs && pm2 save
// Ung dung khong tu doc .env, nen nap bang --env-file cua Node (Node >= 20.6).
module.exports = {
  apps: [
    {
      name: 'tdc-qr-api',
      cwd: '/home/doanhoi/tdc-qr-events/apps/api',
      script: 'dist/main.js',
      node_args: '--env-file=/home/doanhoi/tdc-qr-events/apps/api/.env',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
    },
  ],
};
