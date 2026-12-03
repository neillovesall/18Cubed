/// <reference types="vite/client" />

declare module 'occt-import-js' {
  export interface OcctMesh {
    name?: string;
    color?: [number, number, number];
    attributes: {
      position: { array: number[] };
      normal?: { array: number[] };
    };
    index?: { array: number[] };
  }

  export interface OcctImportResult {
    success: boolean;
    meshes: OcctMesh[];
  }

  export interface OcctInstance {
    ReadStepFile(fileBuffer: Uint8Array, params?: Record<string, unknown>): OcctImportResult;
    ReadIgesFile?(fileBuffer: Uint8Array, params?: Record<string, unknown>): OcctImportResult;
    ReadBrepFile?(fileBuffer: Uint8Array, params?: Record<string, unknown>): OcctImportResult;
  }

  export interface OcctInitOptions {
    locateFile?: (path: string, scriptDirectory?: string) => string;
  }

  export default function occtimportjs(options?: OcctInitOptions): Promise<OcctInstance>;
}

declare module 'occt-import-js/dist/occt-import-js.wasm?url' {
  const url: string;
  export default url;
}
