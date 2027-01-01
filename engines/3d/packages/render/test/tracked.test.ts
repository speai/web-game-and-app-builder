import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture } from 'three';
import { TrackedResources } from '@games3d/render';

describe('TrackedResources', () => {
  it('counts tracked geometries / materials / textures / render targets', () => {
    const tracked = new TrackedResources();
    expect(tracked.counts()).toEqual({ geometry: 0, material: 0, texture: 0, renderTarget: 0, total: 0 });
    const geometry = tracked.trackGeometry(new BoxGeometry());
    const material = tracked.trackMaterial(new MeshBasicMaterial());
    const texture = tracked.trackTexture(new Texture());
    expect(tracked.counts()).toEqual({ geometry: 1, material: 1, texture: 1, renderTarget: 0, total: 3 });
    expect(geometry).toBeInstanceOf(BoxGeometry);
    expect(material).toBeInstanceOf(MeshBasicMaterial);
    expect(texture).toBeInstanceOf(Texture);
  });

  it('drops the count when a resource is disposed manually', () => {
    const tracked = new TrackedResources();
    const geometry = tracked.trackGeometry(new BoxGeometry());
    tracked.trackMaterial(new MeshBasicMaterial());
    geometry.dispose();
    expect(tracked.counts()).toEqual({ geometry: 0, material: 1, texture: 0, renderTarget: 0, total: 1 });
  });

  it('is idempotent when the same resource is tracked twice', () => {
    const tracked = new TrackedResources();
    const geometry = new BoxGeometry();
    tracked.trackGeometry(geometry);
    tracked.trackGeometry(geometry);
    expect(tracked.counts().geometry).toBe(1);
  });

  it('traverses an Object3D tree and tracks meshes + shared material arrays', () => {
    const tracked = new TrackedResources();
    const sharedMaterial = new MeshBasicMaterial();
    const root = new Group();
    const a = new Mesh(new BoxGeometry(), sharedMaterial);
    const b = new Mesh(new BoxGeometry(), [sharedMaterial, new MeshBasicMaterial()]);
    root.add(a, b);
    tracked.trackObject3D(root);
    expect(tracked.counts()).toMatchObject({ geometry: 2, material: 2 });
    a.geometry.dispose();
    expect(tracked.counts()).toMatchObject({ geometry: 1, material: 2 });
  });

  it('disposeAll disposes every live resource and returns zeroed counts', () => {
    const tracked = new TrackedResources();
    const geometry = new BoxGeometry();
    const material = new MeshBasicMaterial();
    tracked.trackGeometry(geometry);
    tracked.trackMaterial(material);
    let disposed = 0;
    geometry.addEventListener('dispose', () => {
      disposed += 1;
    });
    const after = tracked.disposeAll();
    expect(after.total).toBe(0);
    expect(tracked.counts().total).toBe(0);
    expect(tracked.isDisposed).toBe(true);
    expect(disposed).toBe(1);
    expect(tracked.disposeAll().total).toBe(0);
  });
});