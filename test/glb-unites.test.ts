// ============================================================
// LDraw Parser – tags d'unités jusqu'au GLB (patch 005)
// ============================================================

import { describe, test, expect } from "bun:test";
import { buildGltfPayload } from "../src/glb2";
import { weldMesh, mergeWeldedMeshes } from "../src/weld";
import { transformGeometry } from "../src/postprocess";
import { buildColorTable } from "./color-table";
import type { LDrawColor } from "../src/colors";
import type { StudUnitTag } from "../src/types";

function makeVec(x: number, y: number, z: number) {
  return { x, y, z };
}

interface TriSpec {
  unit?: StudUnitTag;
}

function makeMesh(tris: Array<[number, number, number, number, number, number, number, number, number]>, extra: TriSpec[] = [], colorCode = 4): any {
  return {
    colorCode,
    triangles: tris.map((t, i) => ({
      a: { position: makeVec(t[0], t[1], t[2]) },
      b: { position: makeVec(t[3], t[4], t[5]) },
      c: { position: makeVec(t[6], t[7], t[8]) },
      ...(extra[i]?.unit ? { unit: extra[i].unit } : {}),
    })),
  };
}

function makeFlatGeometry(meshes: any[]) {
  const colorTable = new Map<number, LDrawColor>();
  const table = buildColorTable();
  for (const m of meshes) {
    colorTable.set(m.colorCode, table.get(m.colorCode)!);
  }
  return { meshes, edges: [], colorTable, aabb: { min: makeVec(-5, -5, -5), max: makeVec(5, 5, 5), center: makeVec(0, 0, 0), size: makeVec(10, 10, 10), radius: 8.66 } };
}

const T1: StudUnitTag = { file: "stud.dat", index: 3, dir: "up" };
const T2: StudUnitTag = { file: "stud4.dat", index: 0, dir: "down" };

// ── weld : conservation des tags par triangle ────────────────

describe("weldMesh — triUnits", () => {
  test("conserve un tag par triangle, dans l'ordre d'entrée", () => {
    const mesh = makeMesh(
      [[0, 0, 0, 10, 0, 0, 0, 10, 0], [0, 0, 0, 0, 10, 0, 10, 0, 0]],
      [{ unit: T1 }, { unit: T2 }],
    );
    const welded = weldMesh(mesh);
    expect(welded.triUnits).toEqual([T1, T2]);
  });

  test("null pour les triangles sans tag quand d'autres sont taggués", () => {
    const mesh = makeMesh(
      [[0, 0, 0, 10, 0, 0, 0, 10, 0], [0, 0, 0, 0, 10, 0, 10, 0, 0]],
      [{}, { unit: T1 }],
    );
    const welded = weldMesh(mesh);
    expect(welded.triUnits).toEqual([null, T1]);
  });

  test("absent quand aucun triangle n'est taggué", () => {
    const mesh = makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]]);
    const welded = weldMesh(mesh);
    expect(welded.triUnits).toBeUndefined();
  });
});

describe("mergeWeldedMeshes — triUnits", () => {
  test("concatène les tags dans le même ordre que les indices", () => {
    const a = weldMesh(makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]], [{ unit: T1 }]));
    const b = weldMesh(makeMesh([[0, 0, 0, 0, 10, 0, 10, 0, 0]], [{ unit: T2 }]));
    const merged = mergeWeldedMeshes([a, b]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.triUnits).toEqual([T1, T2]);
  });

  test("un maillage sans tag contribue des null", () => {
    const a = weldMesh(makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]], [{ unit: T1 }]));
    const b = weldMesh(makeMesh([[0, 0, 0, 0, 10, 0, 10, 0, 0]]));
    const merged = mergeWeldedMeshes([a, b]);
    expect(merged[0]!.triUnits).toEqual([T1, null]);
  });

  test("absent si aucun maillage n'a de tag", () => {
    const a = weldMesh(makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]]));
    const b = weldMesh(makeMesh([[0, 0, 0, 0, 10, 0, 10, 0, 0]]));
    const merged = mergeWeldedMeshes([a, b]);
    expect(merged[0]!.triUnits).toBeUndefined();
  });
});

// ── postprocess : transformGeometry conserve les tags ────────

describe("transformGeometry — conservation des tags", () => {
  test("les triangles gardent leur unit après échelle et repère", () => {
    const geo = makeFlatGeometry([makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]], [{ unit: T1 }])]);
    const out = transformGeometry(geo, 2, true);
    expect(out.meshes[0]!.triangles[0]!.unit).toEqual(T1);
  });
});

// ── GLB : sérialisation dans extras.ldrawUnits ───────────────

async function payload(meshes: any[], opts: Record<string, unknown> = {}) {
  return buildGltfPayload(makeFlatGeometry(meshes) as any, { weld: { smoothNormals: true }, ...opts } as any);
}

function readRows(p: Awaited<ReturnType<typeof buildGltfPayload>>, prim: any): { rows: number[][], files: string[] } {
  const ex = prim.extras?.ldrawUnits;
  expect(ex).toBeDefined();
  const acc = (p.json["accessors"] as any)[ex.accessor] as any;
  expect(acc.componentType).toBe(5123); // UNSIGNED_SHORT
  expect(acc.type).toBe("VEC3");
  const bv = (p.json["bufferViews"] as any)[acc.bufferView] as any;
  const bin = Buffer.concat(p.binaryChunks.map((c: Uint8Array) => Buffer.from(c)));
  const rows: number[][] = [];
  for (let t = 0; t < acc.count; t++) {
    const o = bv.byteOffset + t * 6;
    rows.push([bin.readUInt16LE(o), bin.readUInt16LE(o + 2), bin.readUInt16LE(o + 4)]);
  }
  return { rows, files: ex.files };
}

describe("buildGltfPayload — extras.ldrawUnits", () => {
  test("sérialise un tag par triangle, aligné sur les indices", async () => {
    const p = await payload([makeMesh(
      [[0, 0, 0, 10, 0, 0, 0, 10, 0], [0, 0, 0, 0, 10, 0, 10, 0, 0]],
      [{ unit: T1 }, { unit: T2 }],
    )]);
    const prim = (p.json["meshes"] as any[])[0]!.primitives[0]!;
    const idxAcc = (p.json["accessors"] as any)[prim.indices] as any;
    const { rows, files } = readRows(p, prim);
    expect(files).toEqual(["stud.dat", "stud4.dat"]);
    expect(rows).toEqual([[0, 3, 0], [1, 0, 1]]); // [fichier, instance, direction]
    expect(rows.length).toBe(idxAcc.count / 3);
  });

  test("0xFFFF pour les triangles sans tag", async () => {
    const p = await payload([makeMesh(
      [[0, 0, 0, 10, 0, 0, 0, 10, 0], [0, 0, 0, 0, 10, 0, 10, 0, 0]],
      [{}, { unit: T1 }],
    )]);
    const prim = (p.json["meshes"] as any[])[0]!.primitives[0]!;
    const { rows } = readRows(p, prim);
    expect(rows).toEqual([[0xFFFF, 0xFFFF, 0xFFFF], [0, 3, 0]]);
  });

  test("absent avec units:false", async () => {
    const p = await payload([makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]], [{ unit: T1 }])], { units: false });
    const prim = (p.json["meshes"] as any[])[0]!.primitives[0]!;
    expect(prim.extras).toBeUndefined();
  });

  test("absent quand aucun triangle n'est taggué", async () => {
    const p = await payload([makeMesh([[0, 0, 0, 10, 0, 0, 0, 10, 0]])]);
    const prim = (p.json["meshes"] as any[])[0]!.primitives[0]!;
    expect(prim.extras).toBeUndefined();
  });
});