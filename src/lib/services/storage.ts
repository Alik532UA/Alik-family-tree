import { browser } from '$app/env';
import { STORAGE_ENV, STORAGE_PREFIX } from './storagePrefix';

export type StorageKey = 'theme' | 'scrollbar_mode' | 'family_unlocked' | 'staleReload';

type StorageArea = 'localStorage' | 'sessionStorage';

function report(area: StorageArea, operation: string, key: string, error: unknown): void {
	console.warn(`[storage] ${area} ${operation} failed for "${key}"`, error);
}

function createStore(area: StorageArea) {
	let available = true;

	function open(): Storage | null {
		if (!browser || !available) return null;
		try {
			return window[area];
		} catch (error) {
			available = false;
			report(area, 'access', '*', error);
			return null;
		}
	}

	const store = {
		get(key: StorageKey): string | null {
			const storage = open();
			if (!storage) return null;
			try {
				return storage.getItem(STORAGE_PREFIX + key);
			} catch (error) {
				report(area, 'read', key, error);
				return null;
			}
		},

		set(key: StorageKey, value: string): boolean {
			const storage = open();
			if (!storage) return false;
			try {
				storage.setItem(STORAGE_PREFIX + key, value);
				return true;
			} catch (error) {
				report(area, 'write', key, error);
				return false;
			}
		},

		remove(key: StorageKey): boolean {
			const storage = open();
			if (!storage) return false;
			try {
				storage.removeItem(STORAGE_PREFIX + key);
				return true;
			} catch (error) {
				report(area, 'remove', key, error);
				return false;
			}
		},

		clear(): number {
			const storage = open();
			if (!storage) return 0;
			try {
				const ownedKeys: string[] = [];
				for (let index = 0; index < storage.length; index++) {
					const key = storage.key(index);
					if (key?.startsWith(STORAGE_PREFIX)) ownedKeys.push(key);
				}
				for (const key of ownedKeys) storage.removeItem(key);
				return ownedKeys.length;
			} catch (error) {
				report(area, 'clear', STORAGE_PREFIX, error);
				return 0;
			}
		},

		getJSON<T>(key: StorageKey, isValid: (value: unknown) => value is T): T | null {
			const raw = store.get(key);
			if (raw === null) return null;
			try {
				const value: unknown = JSON.parse(raw);
				return isValid(value) ? value : null;
			} catch (error) {
				report(area, 'JSON read', key, error);
				return null;
			}
		},

		setJSON(key: StorageKey, value: unknown): boolean {
			try {
				const raw = JSON.stringify(value);
				if (typeof raw !== 'string') {
					report(area, 'JSON write', key, new TypeError('Value is not JSON-serializable'));
					return false;
				}
				return store.set(key, raw);
			} catch (error) {
				report(area, 'JSON write', key, error);
				return false;
			}
		}
	};

	return store;
}

export const storage = createStore('localStorage');
export const sessionStore = createStore('sessionStorage');

const LEGACY_DEV_PREFIX = 'alik_tree_dev_';
const MIGRATION_MARK = '__migrated_dev_prefix_v1';

export function migrateLegacyDevPrefix(): number {
	if (!browser || STORAGE_ENV !== 'dev') return 0;
	try {
		const local = window.localStorage;
		const marker = STORAGE_PREFIX + MIGRATION_MARK;
		if (local.getItem(marker) !== null) return 0;

		let copied = 0;
		const copyKeys = (area: Storage, keys: readonly string[]) => {
			for (const key of keys) {
				const legacyKey = LEGACY_DEV_PREFIX + key;
				const nextKey = STORAGE_PREFIX + key;
				const value = area.getItem(legacyKey);
				if (value !== null && area.getItem(nextKey) === null) {
					area.setItem(nextKey, value);
					copied++;
				}
			}
		};

		copyKeys(local, ['theme', 'scrollbar_mode']);
		copyKeys(window.sessionStorage, ['family_unlocked']);
		local.setItem(marker, '1');
		return copied;
	} catch (error) {
		report('localStorage', 'legacy migration', LEGACY_DEV_PREFIX, error);
		return 0;
	}
}

migrateLegacyDevPrefix();
