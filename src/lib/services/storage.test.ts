import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrateLegacyDevPrefix, sessionStore, storage } from './storage';
import { getStoragePrefix, STORAGE_ENV, STORAGE_PREFIX } from './storagePrefix';

const { runtime } = vi.hoisted(() => ({ runtime: { browser: false } }));

vi.mock('$app/env', () => ({
	get browser() {
		return runtime.browser;
	}
}));

class MemoryStorage implements Storage {
	private values = new Map<string, string>();

	get length(): number {
		return this.values.size;
	}

	clear(): void {
		this.values.clear();
	}

	getItem(key: string): string | null {
		return this.values.get(key) ?? null;
	}

	key(index: number): string | null {
		return [...this.values.keys()][index] ?? null;
	}

	removeItem(key: string): void {
		this.values.delete(key);
	}

	setItem(key: string, value: string): void {
		this.values.set(key, value);
	}
}

describe('Alik Family Tree storage facade', () => {
	let local: MemoryStorage;
	let session: MemoryStorage;

	beforeEach(() => {
		runtime.browser = true;
		local = new MemoryStorage();
		session = new MemoryStorage();
		vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
	});

	afterEach(() => {
		runtime.browser = false;
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('uses non-overlapping prefixes for each environment', () => {
		const production = getStoragePrefix('prod');
		const development = getStoragePrefix('dev');

		expect(production).toBe('alik_tree_');
		expect(development).toBe('alik_tree-dev_');
		expect(development.startsWith(production)).toBe(false);
		expect(STORAGE_PREFIX).toBe(getStoragePrefix(STORAGE_ENV));
	});

	it('does not access Web Storage during SSR', () => {
		runtime.browser = false;
		expect(storage.get('theme')).toBeNull();
		expect(storage.set('theme', 'dark')).toBe(false);
		expect(storage.remove('theme')).toBe(false);
		expect(storage.clear()).toBe(0);
	});

	it('scopes local and session keys and reports write success', () => {
		expect(storage.set('theme', 'sepia')).toBe(true);
		expect(sessionStore.set('family_unlocked', 'true')).toBe(true);
		expect(local.getItem(`${STORAGE_PREFIX}theme`)).toBe('sepia');
		expect(session.getItem(`${STORAGE_PREFIX}family_unlocked`)).toBe('true');
	});

	it('validates JSON values and rejects malformed or unexpected shapes', () => {
		const isThemePreference = (value: unknown): value is { mode: string } =>
			typeof value === 'object' &&
			value !== null &&
			'mode' in value &&
			typeof value.mode === 'string';

		expect(storage.setJSON('theme', { mode: 'dark' })).toBe(true);
		expect(storage.getJSON('theme', isThemePreference)).toEqual({ mode: 'dark' });
		local.setItem(`${STORAGE_PREFIX}theme`, '{"mode":2}');
		expect(storage.getJSON('theme', isThemePreference)).toBeNull();
		local.setItem(`${STORAGE_PREFIX}theme`, '{');
		expect(storage.getJSON('theme', isThemePreference)).toBeNull();
	});

	it('clears only keys belonging to this environment', () => {
		local.setItem(`${STORAGE_PREFIX}theme`, 'dark');
		local.setItem(`${STORAGE_PREFIX}scrollbar_mode`, 'hidden');
		local.setItem(`${getStoragePrefix(STORAGE_ENV === 'prod' ? 'dev' : 'prod')}theme`, 'light');
		local.setItem('neighbor_theme', 'sepia');

		expect(storage.clear()).toBe(2);
		expect(local.getItem(`${STORAGE_PREFIX}theme`)).toBeNull();
		expect(local.getItem('neighbor_theme')).toBe('sepia');
	});

	it('copies only known legacy dev keys without deleting or overwriting values', () => {
		if (STORAGE_ENV !== 'dev') return;
		local.setItem('alik_tree_dev_theme', 'dark');
		local.setItem('alik_tree_dev_scrollbar_mode', 'hidden');
		local.setItem(`${STORAGE_PREFIX}theme`, 'sepia');
		session.setItem('alik_tree_dev_family_unlocked', 'true');

		expect(migrateLegacyDevPrefix()).toBe(2);
		expect(local.getItem(`${STORAGE_PREFIX}theme`)).toBe('sepia');
		expect(local.getItem(`${STORAGE_PREFIX}scrollbar_mode`)).toBe('hidden');
		expect(session.getItem(`${STORAGE_PREFIX}family_unlocked`)).toBe('true');
		expect(local.getItem('alik_tree_dev_theme')).toBe('dark');
		expect(migrateLegacyDevPrefix()).toBe(0);
	});

	it('logs storage failures and returns a safe failure result', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		local.setItem = () => {
			throw new DOMException('quota exceeded', 'QuotaExceededError');
		};

		expect(storage.set('theme', 'dark')).toBe(false);
	});
});
