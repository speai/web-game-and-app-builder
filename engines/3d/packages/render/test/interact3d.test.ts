import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  NumberKeyframeTrack,
  OrthographicCamera,
  PerspectiveCamera,
  VectorKeyframeTrack,
  AnimationClip,
} from 'three';
import { CharacterAnimator, pickFromScreen, skinStats } from '../src/interact3d.js';
import type { Stage3D } from '../src/stage3d.js';

function fakeStage(): Pick<Stage3D, 'camera' | 'canvas'> {
  const camera = new PerspectiveCamera(45, 390 / 844, 0.1, 100);
  camera.position.set(0, 0, 6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }) };
  return { camera, canvas } as unknown as Pick<Stage3D, 'camera' | 'canvas'>;
}

describe('interact3d · pickFromScreen', () => {
  it('屏幕中心命中正前方的盒子，并把后代归并到根', () => {
    const stage = fakeStage();
    const root = new Group();
    const child = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial());
    root.add(child);
    root.updateMatrixWorld(true);
    const hit = pickFromScreen(stage, 195, 422, [root]);
    expect(hit).not.toBeNull();
    expect(hit!.root).toBe(root);
    expect(hit!.object).toBe(child);
    expect(hit!.distance).toBeCloseTo(5, 1);
    expect(hit!.point[2]).toBeCloseTo(1, 1);
  });

  it('偏移的盒子在角落点不到；空目标返回 null', () => {
    const stage = fakeStage();
    const root = new Group();
    const child = new Mesh(new BoxGeometry(0.5, 0.5, 0.5), new MeshBasicMaterial());
    child.position.set(-0.8, 0, 0);
    root.add(child);
    root.updateMatrixWorld(true);
    expect(pickFromScreen(stage, 195, 422, [root])).toBeNull();
    expect(pickFromScreen(stage, 195, 422, [])).toBeNull();
    const hit = pickFromScreen(stage, 53, 422, [root]);
    expect(hit?.root).toBe(root);
  });

  it('多个候选取最近的那个', () => {
    const stage = fakeStage();
    const near = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    near.position.set(0, 0, 3);
    const far = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    far.position.set(0, 0, -1);
    near.updateMatrixWorld(true);
    far.updateMatrixWorld(true);
    const hit = pickFromScreen(stage, 195, 422, [far, near]);
    expect(hit?.root).toBe(near);
  });

  it('兼容简化 canvas（无 getBoundingClientRect 时按整屏 0..1 归一）', () => {
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.set(0, 0, 5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const mesh = new Mesh(new BoxGeometry(0.4, 0.4, 0.4), new MeshBasicMaterial());
    mesh.updateMatrixWorld(true);
    const hit = pickFromScreen({ camera, canvas: {} } as unknown as Pick<Stage3D, 'camera' | 'canvas'>, 0.5, 0.5, [mesh]);
    expect(hit?.root).toBe(mesh);
  });
});

describe('interact3d · CharacterAnimator', () => {
  function rig(): { root: Group; clip: AnimationClip; clip2: AnimationClip } {
    const root = new Group();
    const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    box.name = 'Box';
    root.add(box);
    const clip = new AnimationClip('idle', 1, [new VectorKeyframeTrack('Box.position', [0, 1], [0, 0, 0, 0, 2, 0])]);
    const clip2 = new AnimationClip('hit', 0.4, [new NumberKeyframeTrack('Box.scale[x]', [0, 0.4], [1, 2])]);
    return { root, clip, clip2 };
  }

  it('按名字播放片段并推进时间；未知片段返回 false', () => {
    const { root, clip, clip2 } = rig();
    const anim = new CharacterAnimator(root, [clip, clip2]);
    expect(anim.names().sort()).toEqual(['hit', 'idle']);
    expect(anim.has('idle')).toBe(true);
    expect(anim.has('nope')).toBe(false);
    expect(anim.play('nope')).toBe(false);
    expect(anim.current).toBe('');
    expect(anim.play('idle')).toBe(true);
    expect(anim.current).toBe('idle');
    anim.play('idle', { reset: false });
    anim.update(500);
    const box = root.getObjectByName('Box')!;
    expect(box.position.y).toBeCloseTo(1, 2);
    anim.update(250);
    expect(box.position.y).toBeCloseTo(1.5, 2);
    // 循环：走到 1.0s 后从头开始
    anim.update(250);
    expect(box.position.y).toBeCloseTo(0, 2);
  });

  it('单次片段播完停在末帧', () => {
    const { root, clip, clip2 } = rig();
    const anim = new CharacterAnimator(root, [clip, clip2]);
    anim.play('hit', { loop: false, clamp: true, fadeMs: 0 });
    anim.update(400);
    anim.update(400);
    const box = root.getObjectByName('Box')!;
    expect(box.scale.x).toBeCloseTo(2, 2);
    expect(anim.finished).toBe(true);
    // 可以重新播放
    anim.play('hit', { loop: false, clamp: true, fadeMs: 0 });
    anim.update(100);
    expect(anim.current).toBe('hit');
  });

  it('切换片段会淡出旧动作，dispose 后不再播放', () => {
    const { root, clip, clip2 } = rig();
    const anim = new CharacterAnimator(root, [clip, clip2]);
    anim.play('idle', { fadeMs: 100 });
    anim.update(100);
    anim.play('hit', { loop: false, fadeMs: 100 });
    expect(anim.current).toBe('hit');
    anim.update(200);
    anim.dispose();
    expect(anim.play('idle')).toBe(false);
    anim.update(100);
  });

  it('skinStats 统计骨骼 / 蒙皮网格 / 片段名', () => {
    const { root, clip } = rig();
    (root as unknown as { animations?: AnimationClip[] }).animations = [clip];
    const stats = skinStats(root);
    expect(stats.skinnedMeshes).toBe(0);
    expect(stats.bones).toBe(0);
    expect(stats.clipNames).toEqual(['idle']);
  });
});