const PROJECT_PREFIX = 'alik_tree_';
export const STORAGE_ENV = import.meta.env.VITE_ENV ?? (import.meta.env.DEV ? 'dev' : 'prod');

export function getStoragePrefix(env: string): string {
	return env === 'prod' ? PROJECT_PREFIX : `${PROJECT_PREFIX.slice(0, -1)}-${env}_`;
}

export const STORAGE_PREFIX = getStoragePrefix(STORAGE_ENV);

export const scopedKey = (key: string): string => `${STORAGE_PREFIX}${key}`;
