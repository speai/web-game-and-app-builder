// 存档：带版本信封的 KeyValue 读写 + 迁移链 + 坏档回退。SaveStore 不直接碰 localStorage，由调用方注入 storage。

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

export interface SaveEnvelope {
  v: number;
  savedAt: number;
  data: unknown;
}

export type SaveRecoveryReason = 'missing' | 'corrupt' | 'future-version' | 'migration-failed';

export interface SaveReadResult<T> {
  data: T;
  recovered: boolean;
  reason?: SaveRecoveryReason;
  fromVersion?: number;
}

export type MigrationFn = (data: unknown) => unknown;

export interface SaveStoreOptions {
  storage: KeyValueStorage;
  /** 当前版本号（正整数） */
  version: number;
  prefix?: string;
  /** migrations[n] 把版本 n 的数据升到 n + 1 */
  migrations?: Readonly<Record<number, MigrationFn>>;
  /** 当前时间（epoch ms）；必须注入，保证 core 内不直接读时钟 */
  now: () => number;
}

export class SaveStore {
  private readonly storage: KeyValueStorage;
  private readonly version: number;
  private readonly prefix: string;
  private readonly migrations: Readonly<Record<number, MigrationFn>>;
  private readonly now: () => number;

  constructor(options: SaveStoreOptions) {
    if (!Number.isInteger(options.version) || options.version < 1) {
      throw new RangeError('version must be a positive integer');
    }
    if (typeof options.now !== 'function') {
      throw new TypeError('now must be a function returning epoch milliseconds');
    }
    this.storage = options.storage;
    this.version = options.version;
    this.prefix = options.prefix ?? '';
    this.migrations = options.migrations ?? {};
    this.now = options.now;
  }

  key(name: string): string {
    return `${this.prefix}${name}`;
  }

  read<T>(name: string, fallback: T): SaveReadResult<T> {
    const corrupt: SaveReadResult<T> = { data: fallback, recovered: true, reason: 'corrupt' };
    let raw: string | null;
    try {
      raw = this.storage.getItem(this.key(name));
    } catch {
      return corrupt;
    }
    if (raw === null) {
      return { data: fallback, recovered: true, reason: 'missing' };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return corrupt;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return corrupt;
    const env = parsed as Partial<SaveEnvelope>;
    if (typeof env.v !== 'number' || !Number.isInteger(env.v) || env.v < 1 || !('data' in env)) {
      return corrupt;
    }
    const fromVersion = env.v;
    if (fromVersion > this.version) {
      return { data: fallback, recovered: true, reason: 'future-version', fromVersion };
    }
    let data: unknown = env.data;
    let v = fromVersion;
    while (v < this.version) {
      const migrate = this.migrations[v];
      if (!migrate) {
        return { data: fallback, recovered: true, reason: 'migration-failed', fromVersion };
      }
      try {
        data = migrate(data);
      } catch {
        return { data: fallback, recovered: true, reason: 'migration-failed', fromVersion };
      }
      v += 1;
    }
    return { data: data as T, recovered: false, fromVersion };
  }

  write<T>(name: string, data: T): void {
    const envelope: SaveEnvelope = { v: this.version, savedAt: this.now(), data };
    this.storage.setItem(this.key(name), JSON.stringify(envelope));
  }

  remove(name: string): void {
    this.storage.removeItem(this.key(name));
  }
}