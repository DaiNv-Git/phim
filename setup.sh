#!/bin/bash
# Setup script - Run on server after uploading files
set -e

APP_DIR="/root/ophim-cache"
mkdir -p "$APP_DIR/logs"

cd "$APP_DIR"

echo "📦 Installing dependencies..."
npm install --production

echo "🗄️ Running database migration..."
node src/migrate.js

echo "🔄 Installing PM2 globally (if not installed)..."
npm list -g pm2 >/dev/null 2>&1 || npm install -g pm2

echo "🚀 Starting/Restarting server with PM2..."
pm2 delete ophim-cache 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save

echo "✅ Deployment complete!"
echo "   Server: http://$(hostname -I | awk '{print $1}'):3456"
echo "   Stats:  http://$(hostname -I | awk '{print $1}'):3456/v1/api/cache/stats"
echo ""
echo "📋 Useful commands:"
echo "   pm2 logs ophim-cache    - View logs"
echo "   pm2 restart ophim-cache - Restart server"
echo "   node src/sync.js 5      - Sync first 5 pages of data"
pm2 status
