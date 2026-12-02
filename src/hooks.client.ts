import { isHttpError } from '@sveltejs/kit';
import type { HandleClientError } from '@sveltejs/kit/hooks';
import { logService } from '#lib/services/logService.svelte.ts';
import { chunkMissing, reloadOnce } from '#lib/utils/staleBuild.ts';

/**
 * Client error handler for navigation, module loading, and rendering (ERROR-HANDLING-v10 § 2.2).
 */
export const handleError: HandleClientError = async ({ error, event }) => {
	const message = isHttpError(error)
		? error.body.message
		: error instanceof Error
			? error.message
			: String(error);
	const status = isHttpError(error) ? error.status : 500;
	if (message.includes('ResizeObserver loop')) return;

	const route = event.route.id ?? 'unknown';
	logService.error('app', 'Unhandled client error', { message, status, route });

	if (chunkMissing(error) && reloadOnce(event.url.href)) {
		logService.warn('app', 'stale build — reloading', { to: event.url.pathname });
		return;
	}
};
