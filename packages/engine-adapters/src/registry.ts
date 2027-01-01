/**
 * SpecForge 引擎适配器注册表（开放扩展面）。
 * 内置 2D / 3D 两个核心引擎，但不把 EngineId 写死为联合类型：
 * 新增产线（如 image / music / video / app 生成器）只需实现 EngineAdapter 并 register(adapter, catalogEngineMeta)，
 * 统一工作台与目录即可按 id 寻址，无需改动已有引擎代码。
 */
import type { EngineAdapter, EngineId } from './types';

export interface EngineRegistration {
  adapter: EngineAdapter;
  /** catalog.engines[id] 的元数据（label / version / assetPolicy 等，由目录构建脚本写入）。 */
  meta?: Record<string, unknown>;
}

export class AdapterRegistry {
  private readonly items = new Map<EngineId, EngineRegistration>();

  constructor(initial: EngineRegistration[] = []) {
    for (const reg of initial) this.register(reg.adapter, reg.meta);
  }

  /** 注册（或覆盖）一个引擎适配器；id 必须非空且与 adapter.id 一致。 */
  register(adapter: EngineAdapter, meta?: Record<string, unknown>): this {
    const id = String(adapter.id ?? '').trim();
    if (!id) throw new Error('AdapterRegistry.register: adapter.id 不能为空');
    if (id !== adapter.id) throw new Error(`AdapterRegistry.register: id 不一致（${id} ≠ ${adapter.id}）`);
    this.items.set(id, { adapter, meta });
    return this;
  }

  has(id: EngineId): boolean {
    return this.items.has(id);
  }

  get(id: EngineId): EngineAdapter | undefined {
    return this.items.get(id)?.adapter;
  }

  /** 取不到时抛出带可用列表的错误，避免调用方静默拿到 undefined。 */
  require(id: EngineId): EngineAdapter {
    const found = this.get(id);
    if (!found) throw new Error(`SpecForge: 未注册的引擎「${id}」（已注册：${this.ids().join(', ') || '无'}）`);
    return found;
  }

  ids(): EngineId[] {
    return [...this.items.keys()];
  }

  list(): EngineAdapter[] {
    return [...this.items.values()].map((r) => r.adapter);
  }

  entries(): Array<[EngineId, EngineRegistration]> {
    return [...this.items.entries()];
  }
}

export function createAdapterRegistry(initial: EngineRegistration[] = []): AdapterRegistry {
  return new AdapterRegistry(initial);
}
