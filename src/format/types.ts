// Shared types for the sheet and markup formats (docs/SPEC.md §2 and §3).
// This module has no Node imports so the browser viewer can use it too.

export interface Vec {
  readonly x: number;
  readonly y: number;
}

interface Base {
  readonly handle: string;
  readonly layer: string;
}

export interface LineEl extends Base {
  readonly kind: 'L';
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface PolyEl extends Base {
  readonly kind: 'P';
  readonly closed: boolean;
  /** Flat list x0 y0 x1 y1 ... */
  readonly pts: readonly number[];
}

export interface CircleEl extends Base {
  readonly kind: 'C';
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

export interface TextEl extends Base {
  readonly kind: 'T';
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** Degrees, counter-clockwise. */
  readonly rot: number;
  readonly text: string;
}

export interface InsertEl extends Base {
  readonly kind: 'I';
  readonly sym: string;
  readonly x: number;
  readonly y: number;
  readonly rot: number;
  readonly scale: number;
  /** Empty string when the instance carries no tag. */
  readonly tag: string;
}

export type Element = LineEl | PolyEl | CircleEl | TextEl | InsertEl;
export type Primitive = LineEl | PolyEl | CircleEl;

export interface SymbolDef {
  readonly name: string;
  readonly prims: readonly Primitive[];
}

export interface Sheet {
  readonly id: string;
  readonly rev: number;
  readonly width: number;
  readonly height: number;
  readonly symbols: readonly SymbolDef[];
  readonly elements: readonly Element[];
}

export interface Markup {
  readonly id: string;
  /** Handle of the element in the old revision the markup points at. */
  readonly handle: string;
  readonly u: number;
  readonly v: number;
  readonly note: string;
}

export interface MarkupSet {
  readonly sheetId: string;
  readonly rev: number;
  readonly markups: readonly Markup[];
}

export class FormatError extends Error {
  constructor(readonly line: number, message: string) {
    super(`line ${line}: ${message}`);
    this.name = 'FormatError';
  }
}
