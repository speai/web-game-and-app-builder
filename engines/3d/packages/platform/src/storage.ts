// 安全存储：包装 localStorage / sessionStorage，配额满或隐私模式禁用时静默降级（返回 fallback，不抛错）。

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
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

export class SafeStorage {
  private readonly driver: StorageLike;
  private readonly prefix: string;
  private available: boolean;

  constructor(driver: StorageLike | null | undefined, prefix = 'g3d:') {
    this.prefix = prefix;
    this.available = false;
    if (driver) {
      this.driver = driver;
      // 探测一次可写性（隐私模式下 setItem 会抛异常）
      try {
        const probe = `${this.prefix}__probe__`;
        driver.setItem(probe, '1');
        driver.removeItem(probe);
        this.available = true;
      } catch {
        this.available = false;
      }
    } else {
      this.driver = createMemoryStorage();
      this.available = true;
    }
  }

  get isPersistent(): boolean {
    return this.available && this.driver !== null;
  }

  private fullKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  getString(key: string): string | null {
    try {
      return this.driver.getItem(this.fullKey(key));
    } catch {
      return null;
    }
  }

  setString(key: string, value: string): boolean {
    try {
      this.driver.setItem(this.fullKey(key), value);
      return true;
    } catch {
      return false;
    }
  }

  remove(key: string): void {
    try {
      this.driver.removeItem(this.fullKey(key));
    } catch {
      // 忽略
    }
  }

  getJson<T>(key: string, fallback: T): T {
    const raw = this.getString(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  setJson(key: string, value: unknown): boolean {
    try {
      return this.setString(key, JSON.stringify(value));
    } catch {
      return false;
    }
  }
}