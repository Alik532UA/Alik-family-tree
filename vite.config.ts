import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
	version: string;
};

// DEPLOY-ENVIRONMENTS § 3.1: база з BASE_PATH; `??`, а не `||`: порожній рядок (власний домен) — законне значення.
const basePath = (process.env.BASE_PATH ?? '/Alik-family-tree') as '' | `/${string}`;

// DEPLOY-ENVIRONMENTS § 3.3: Pages віддає лише кореневий 404.html
const fallback = process.env.VITE_ENV === 'dev' ? undefined : '404.html';

/** Коротке sha коміту: однакове для того самого коду, нове для кожного деплою. */
function commit(): string {
	if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
	try {
		return execSync('git rev-parse --short HEAD', {
			encoding: 'utf8',
			stdio: ['pipe', 'pipe', 'ignore']
		}).trim();
	} catch {
		return 'local';
	}
}

const VERSION_NAME = `${pkg.version}+${commit()}`;

// SECURITY § 6.1, § 6.3.1: хеші інлайн-скриптів app.html — над текстом, яким його бачить браузер.
const asBrowserSees = (text: string): string => text.replace(/\r\n?/g, '\n');

/**
 * Хеші інлайн-скриптів app.html — з файлу, під час збірки, а не рядком у конфігу.
 */
const inlineScriptHashes = (): Array<`sha256-${string}`> => {
	try {
		return [
			...readFileSync(new URL('./src/app.html', import.meta.url), 'utf8').matchAll(
				/<script\b(?![^>]*\ssrc\s*=)[^>]*>([\s\S]*?)<\/script\s*>/gi
			)
		].map(
			(m) =>
				`sha256-${createHash('sha256')
					.update(asBrowserSees(m[1] ?? ''))
					.digest('base64')}` as `sha256-${string}`
		);
	} catch {
		return [];
	}
};

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// CODE-QUALITY § 1.1.1: руни для коду проєкту; бібліотеки з node_modules — у власному режимі.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ pages: 'build', assets: 'build', fallback }),
			paths: { base: basePath, relative: false },
			version: { name: VERSION_NAME, pollInterval: 60_000 },
			prerender: { entries: ['*'] },
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', ...inlineScriptHashes()],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'connect-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			}
		})
	],
	define: { __APP_VERSION__: JSON.stringify(pkg.version) },
	build: {
		sourcemap: process.env.SOURCEMAPS === 'hidden' ? 'hidden' : false
	}
});
