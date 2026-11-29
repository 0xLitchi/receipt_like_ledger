import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const WIDGET_PUBLIC_PATH = 'scriptable-widget/ledger_widget.js';
const WIDGET_SOURCE_FILE = resolve(process.cwd(), WIDGET_PUBLIC_PATH);

/**
 * 将仓库根目录的 scriptable-widget/ledger_widget.js 暴露到 dev server 与构建产物 dist/，
 * 保持单一源文件，Cloudflare Pages 部署后即可通过 /scriptable-widget/ledger_widget.js 拉取最新版本。
 */
export function scriptableWidgetHosting(): Plugin {
  return {
    name: 'scriptable-widget-hosting',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname !== `/${WIDGET_PUBLIC_PATH}`) {
          return next();
        }
        try {
          const source = readFileSync(WIDGET_SOURCE_FILE, 'utf-8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.end(source);
        } catch (err) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(`Widget file not found: ${err instanceof Error ? err.message : String(err)}`);
        }
      });
    },
    generateBundle() {
      const source = readFileSync(WIDGET_SOURCE_FILE, 'utf-8');
      this.emitFile({
        type: 'asset',
        fileName: WIDGET_PUBLIC_PATH,
        source,
      });
    },
  };
}
