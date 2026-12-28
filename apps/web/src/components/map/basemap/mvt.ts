/** A small Mapbox Vector Tile reader: just enough protobuf to get the layers we
 * paint, so the map doesn't have to ship a rendering library.
 * Spec: https://github.com/mapbox/vector-tile-spec/tree/master/2.1 */

export type Props = Record<string, string | number | boolean>;

export interface Feature {
  id: number;
  /** 1 point, 2 line, 3 polygon */
  type: number;
  props: Props;
  /** One flat [x, y, x, y, ...] array per part, scaled to EXTENT. Rings are left open. */
  parts: number[][];
}

/** Every layer is rescaled to this many units per tile side. */
export const EXTENT = 4096;

const utf8 = new TextDecoder();

class Reader {
  pos = 0;
  private view: DataView;
  constructor(readonly buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  get done() {
    return this.pos >= this.buf.length;
  }
  /** Plain arithmetic rather than bit shifts, so 64-bit ids don't wrap. */
  varint(): number {
    let value = 0;
    let scale = 1;
    for (;;) {
      if (this.pos >= this.buf.length) throw new Error("vector tile ended early");
      const byte = this.buf[this.pos++];
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
      scale *= 128;
    }
  }
  bytes(): Uint8Array {
    const length = this.varint();
    const start = this.pos;
    this.pos += length;
    if (this.pos > this.buf.length) throw new Error("vector tile ended early");
    return this.buf.subarray(start, this.pos);
  }
  string() {
    return utf8.decode(this.bytes());
  }
  float() {
    this.pos += 4;
    return this.view.getFloat32(this.pos - 4, true);
  }
  double() {
    this.pos += 8;
    return this.view.getFloat64(this.pos - 8, true);
  }
  skip(wire: number) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.pos += 8;
    else if (wire === 2) this.bytes();
    else if (wire === 5) this.pos += 4;
    else throw new Error(`unknown wire type ${wire}`);
  }
}

const unzigzag = (n: number) => (n % 2 ? -(n + 1) / 2 : n / 2);

function readValue(buf: Uint8Array): string | number | boolean {
  const r = new Reader(buf);
  let value: string | number | boolean = "";
  while (!r.done) {
    const key = r.varint();
    const field = key >> 3;
    if (field === 1) value = r.string();
    else if (field === 2) value = r.float();
    else if (field === 3) value = r.double();
    else if (field === 4 || field === 5) value = r.varint();
    else if (field === 6) value = unzigzag(r.varint());
    else if (field === 7) value = r.varint() !== 0;
    else r.skip(key & 7);
  }
  return value;
}

function readGeometry(buf: Uint8Array, scale: number): number[][] {
  const r = new Reader(buf);
  const parts: number[][] = [];
  let part: number[] = [];
  let x = 0;
  let y = 0;
  while (!r.done) {
    const command = r.varint();
    const op = command & 7;
    if (op === 7) continue; // ClosePath: consumers close rings themselves
    for (let n = command >> 3; n > 0; n--) {
      x += unzigzag(r.varint());
      y += unzigzag(r.varint());
      if (op === 1) parts.push((part = []));
      part.push(x * scale, y * scale);
    }
  }
  return parts;
}

function readFeature(buf: Uint8Array, keys: string[], values: Props[string][], scale: number): Feature {
  const r = new Reader(buf);
  const feature: Feature = { id: 0, type: 0, props: {}, parts: [] };
  while (!r.done) {
    const key = r.varint();
    const field = key >> 3;
    if (field === 1) feature.id = r.varint();
    else if (field === 2) {
      const tags = new Reader(r.bytes());
      while (!tags.done) feature.props[keys[tags.varint()]] = values[tags.varint()];
    } else if (field === 3) feature.type = r.varint();
    else if (field === 4) feature.parts = readGeometry(r.bytes(), scale);
    else r.skip(key & 7);
  }
  return feature;
}

/** Reads only the named layers; the rest (house numbers, POIs...) are skipped unparsed. */
export function readTile(data: ArrayBuffer, wanted: readonly string[]): Record<string, Feature[]> {
  const layers: Record<string, Feature[]> = {};
  const r = new Reader(new Uint8Array(data));
  while (!r.done) {
    const key = r.varint();
    if (key >> 3 !== 3) {
      r.skip(key & 7);
      continue;
    }
    const layer = new Reader(r.bytes());
    let name = "";
    let extent = EXTENT;
    const keys: string[] = [];
    const values: Props[string][] = [];
    const features: Uint8Array[] = [];
    while (!layer.done) {
      const k = layer.varint();
      const field = k >> 3;
      if (field === 1) {
        name = layer.string();
        if (!wanted.includes(name)) break;
      } else if (field === 2) features.push(layer.bytes());
      else if (field === 3) keys.push(layer.string());
      else if (field === 4) values.push(readValue(layer.bytes()));
      else if (field === 5) extent = layer.varint();
      else layer.skip(k & 7);
    }
    if (!wanted.includes(name)) continue;
    layers[name] = features.map((f) => readFeature(f, keys, values, EXTENT / extent));
  }
  return layers;
}
