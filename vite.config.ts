import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * 开发服务器专用：以 /data/panel.bin 返回未压缩的 gzip 字节。
 * 原因：Vite 会给 .gz 自动加 Content-Encoding: gzip，浏览器先透明解压一次，
 * 应用再解压就会失败；部分下载管理器也会拦截 .gz 请求，导致 fetch 拿到空 body。
 * 开发时改用无 .gz 后缀的路径，生产构建仍使用 /data/panel.bin.gz。
 */
function panelDevPlugin(): Plugin {
  return {
    name: 'finlab-panel-dev',
    configureServer(server) {
      server.middlewares.use('/data/panel', (_req, res) => {
        try {
          const buf = readFileSync(resolve(process.cwd(), 'public/data/panel.bin.gz'));
          // 以 base64 JSON 返回，彻底避开下载管理器对 .gz/.bin/octet-stream 的拦截
          const body = JSON.stringify({ gzip: buf.toString('base64') });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Length', String(Buffer.byteLength(body)));
          res.end(body);
        } catch {
          res.statusCode = 500;
          res.end('[]');
        }
      });
    },
  };
}

// GitHub Pages 项目页需要把 base 设为 /<repo>/，由 CI 注入 VITE_BASE。
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), panelDevPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    watch: {
      ignored: [
        '**/.git/**',
        '**/node_modules/**',
        '**/.*.tmpdir/**',
        '**/*.tmp',
        '**/__pycache__/**',
      ],
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
});
