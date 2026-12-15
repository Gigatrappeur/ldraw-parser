// ============================================================
// LDraw Parser – Type definitions
// ============================================================

import type { LDrawColor } from "./colors";

// ── Matrix / Geometry ────────────────────────────────────────

/** Column-major 4×4 matrix (same convention as Three.js / glTF) */
export type Matrix4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];


export interface Vec2 {
  u: number;
  v: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}



// ── TEXMAP ───────────────────────────────────────────────────

export type TexmapProjection = "PLANAR" | "CYLINDRICAL" | "SPHERICAL";

export interface TexmapPlanar {
  projection: "PLANAR";
  point1: Vec3;
  point2: Vec3;
  point3: Vec3;
  texture: string;
  glossmap?: string;
}

export interface TexmapCylindrical {
  projection: "CYLINDRICAL";
  point1: Vec3;
  point2: Vec3;
  point3: Vec3;
  angle: number;
  texture: string;
  glossmap?: string;
}

export interface TexmapSpherical {
  projection: "SPHERICAL";
  point1: Vec3;
  point2: Vec3;
  point3: Vec3;
  angle1: number;
  angle2: number;
  texture: string;
  glossmap?: string;
}

export type TexmapDefinition =
  | TexmapPlanar
  | TexmapCylindrical
  | TexmapSpherical;



// ── Flat geometry (output for GLB / SVG consumers) ───────────

export interface GeometryVertex {
  position: Vec3;
  /** UV coordinates (present when texmap is active) */
  uv?: Vec2;
}

/**
 * Direction d'une instance stud dans le repère de la pièce : direction de
 * l'axe local −Y (le « doigt » du stud, de la base y=0 au chapeau y=−4).
 * L'axe Y de LDraw pointe vers le bas : « up » = stud du dessus, « down » =
 * tube du dessous, « side » = latéral.
 */
export type StudDirection = "up" | "down" | "side";

/**
 * Tag d'un triangle appartenant à une instance stud : une pose de type 1 d'un
 * fichier dont le nom commence par « stud ». Toute la géométrie imbriquée dans
 * la pose (primitives 4-4cyli.dat etc. comprises) porte ce tag.
 */
export interface StudUnitTag {
	/** Nom de base du sous-fichier source, en minuscules, sans répertoire (ex. « stud4.dat »). */
	file: string;
	/** Index de l'instance dans la pièce, à partir de 0, dans l'ordre depth-first des poses de type 1. */
	index: number;
	/** Direction de l'axe local −Y de l'instance dans le repère de la pièce. */
	dir: StudDirection;
}

export interface GeometryMesh {
  /** Unique color code of this mesh group — resolve via FlatGeometry.colorTable */
  colorCode: number;
  triangles: Array<{
	a: GeometryVertex;
	b: GeometryVertex;
	c: GeometryVertex;
	/**
	 * Vrai si le triangle descend d'un sous-fichier dont le nom commence par
	 * « stud » (étiquette « stud ») ; `false` sinon. Toujours renseignée par
	 * le parser (optionnel dans le type pour ne pas casser les consommateurs
	 * existants qui construisent leurs propres maillages).
	 */
	isStud?: boolean;
	/**
	 * Tag de l'instance stud auquel ce triangle appartient (voir StudUnitTag) ;
	 * absent si le triangle ne descend pas d'une pose stud*. Toujours renseigné
	 * par le parser le cas échéant (optionnel dans le type pour ne pas casser
	 * les consommateurs existants qui construisent leurs propres maillages).
	 */
	unit?: StudUnitTag;
  }>;
  /** Texmap applied to this batch */
  texmap?: TexmapDefinition;
}

export interface GeometryEdges {
  colorCode: number;
  segments: Array<{ start: Vec3; end: Vec3 }>;
}

export interface FlatGeometry {
  meshes: GeometryMesh[];
  edges: GeometryEdges[];
  /** Color lookup table — resolves any mesh/edge colorCode back to LDrawColor */
  colorTable?: Map<number, LDrawColor>;
  /** Axis-aligned bounding box in LDraw units */
  aabb: {
	min: Vec3;
	max: Vec3;
	center: Vec3;
	size: Vec3;
	radius: number;
  };
}
