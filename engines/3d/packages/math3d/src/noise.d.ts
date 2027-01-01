export declare function valueNoise2D(x: number, y: number, seed?: number): number;
export declare function valueNoise3D(x: number, y: number, z: number, seed?: number): number;
export interface FbmOptions {
    seed?: number;
    octaves?: number;
    lacunarity?: number;
    gain?: number;
}
export declare function fbm2D(x: number, y: number, options?: FbmOptions): number;
export declare function fbm3D(x: number, y: number, z: number, options?: FbmOptions): number;
