import { BSONError } from '../error';

const FLOAT = new Float64Array(1);
const INT64 = new BigInt64Array(FLOAT.buffer, 0, 1);
const BYTES = new Uint8Array(FLOAT.buffer, 0, 8);

INT64[0] = 0x0102030405060708n;
// Little endian [8, 7, 6, 5, 4, 3, 2, 1]
// Big endian    [1, 2, 3, 4, 5, 6, 7, 8]
const isBigEndian = BYTES[7] === 8;

/**
 * @experimental
 * @public
 *
 * A collection of functions that get or set various numeric types and bit widths from a Uint8Array.
 */
export type NumberUtils = {
  /** Is true if the current system is big endian. */
  isBigEndian: boolean;
  /**
   * Parses a signed int32 at offset. Throws a `RangeError` if value is negative.
   */
  getNonnegativeInt32LE: (source: Uint8Array, offset: number) => number;
  getInt32LE: (source: Uint8Array, offset: number) => number;
  getUint32LE: (source: Uint8Array, offset: number) => number;
  getUint32BE: (source: Uint8Array, offset: number) => number;
  /**
   * Parses a signed int64 at offset. Throws a `BSONError` if out of bounds.
   */
  getBigInt64LE: (source: Uint8Array, offset: number) => bigint;
  getFloat64LE: (source: Uint8Array, offset: number) => number;
  setInt32BE: (destination: Uint8Array, offset: number, value: number) => 4;
  setInt32LE: (destination: Uint8Array, offset: number, value: number) => 4;
  /**
   * Writes a signed int64 at offset. Throws a `BSONError` if out of bounds.
   */
  setBigInt64LE: (destination: Uint8Array, offset: number, value: bigint) => 8;
  setFloat64LE: (destination: Uint8Array, offset: number, value: number) => 8;
};

/**
 * Number parsing and serializing utilities.
 *
 * @experimental
 * @public
 */
export const NumberUtils: NumberUtils = {
  isBigEndian,

  getNonnegativeInt32LE(source: Uint8Array, offset: number): number {
    if (source[offset + 3] > 127) {
      throw new RangeError(`Size cannot be negative at offset: ${offset}`);
    }
    return (
      source[offset] |
      (source[offset + 1] << 8) |
      (source[offset + 2] << 16) |
      (source[offset + 3] << 24)
    );
  },

  /** Reads a little-endian 32-bit integer from source */
  getInt32LE(source: Uint8Array, offset: number): number {
    return (
      source[offset] |
      (source[offset + 1] << 8) |
      (source[offset + 2] << 16) |
      (source[offset + 3] << 24)
    );
  },

  /** Reads a little-endian 32-bit unsigned integer from source */
  getUint32LE(source: Uint8Array, offset: number): number {
    return (
      source[offset] +
      source[offset + 1] * 256 +
      source[offset + 2] * 65536 +
      source[offset + 3] * 16777216
    );
  },

  /** Reads a big-endian 32-bit integer from source */
  getUint32BE(source: Uint8Array, offset: number): number {
    return (
      source[offset + 3] +
      source[offset + 2] * 256 +
      source[offset + 1] * 65536 +
      source[offset] * 16777216
    );
  },

  /** Reads a little-endian 64-bit integer from source */
  getBigInt64LE: isBigEndian
    ? (source: Uint8Array, offset: number) => {
        const first = source[offset];
        const final = source[offset + 7];
        if (first === undefined || final === undefined) {
          throw new BSONError('Attempt to access memory outside buffer bounds');
        }
        BYTES[7] = first;
        BYTES[6] = source[offset + 1];
        BYTES[5] = source[offset + 2];
        BYTES[4] = source[offset + 3];
        BYTES[3] = source[offset + 4];
        BYTES[2] = source[offset + 5];
        BYTES[1] = source[offset + 6];
        BYTES[0] = final;
        return INT64[0];
      }
    : (source: Uint8Array, offset: number) => {
        const first = source[offset];
        const final = source[offset + 7];
        if (first === undefined || final === undefined) {
          throw new BSONError('Attempt to access memory outside buffer bounds');
        }
        BYTES[0] = first;
        BYTES[1] = source[offset + 1];
        BYTES[2] = source[offset + 2];
        BYTES[3] = source[offset + 3];
        BYTES[4] = source[offset + 4];
        BYTES[5] = source[offset + 5];
        BYTES[6] = source[offset + 6];
        BYTES[7] = final;
        return INT64[0];
      },

  /** Reads a little-endian 64-bit float from source */
  getFloat64LE: isBigEndian
    ? (source: Uint8Array, offset: number) => {
        BYTES[7] = source[offset];
        BYTES[6] = source[offset + 1];
        BYTES[5] = source[offset + 2];
        BYTES[4] = source[offset + 3];
        BYTES[3] = source[offset + 4];
        BYTES[2] = source[offset + 5];
        BYTES[1] = source[offset + 6];
        BYTES[0] = source[offset + 7];
        return FLOAT[0];
      }
    : (source: Uint8Array, offset: number) => {
        BYTES[0] = source[offset];
        BYTES[1] = source[offset + 1];
        BYTES[2] = source[offset + 2];
        BYTES[3] = source[offset + 3];
        BYTES[4] = source[offset + 4];
        BYTES[5] = source[offset + 5];
        BYTES[6] = source[offset + 6];
        BYTES[7] = source[offset + 7];
        return FLOAT[0];
      },

  /** Writes a big-endian 32-bit integer to destination, can be signed or unsigned */
  setInt32BE(destination: Uint8Array, offset: number, value: number): 4 {
    destination[offset + 3] = value;
    value >>>= 8;
    destination[offset + 2] = value;
    value >>>= 8;
    destination[offset + 1] = value;
    value >>>= 8;
    destination[offset] = value;
    return 4;
  },

  /** Writes a little-endian 32-bit integer to destination, can be signed or unsigned */
  setInt32LE(destination: Uint8Array, offset: number, value: number): 4 {
    destination[offset] = value;
    value >>>= 8;
    destination[offset + 1] = value;
    value >>>= 8;
    destination[offset + 2] = value;
    value >>>= 8;
    destination[offset + 3] = value;
    return 4;
  },

  /** Write a little-endian 64-bit integer to source */
  setBigInt64LE: isBigEndian
    ? (destination: Uint8Array, offset: number, value: bigint) => {
        INT64[0] = value;
        destination[offset] = BYTES[7];
        destination[offset + 1] = BYTES[6];
        destination[offset + 2] = BYTES[5];
        destination[offset + 3] = BYTES[4];
        destination[offset + 4] = BYTES[3];
        destination[offset + 5] = BYTES[2];
        destination[offset + 6] = BYTES[1];
        destination[offset + 7] = BYTES[0];
        return 8;
      }
    : (destination: Uint8Array, offset: number, value: bigint) => {
        INT64[0] = value;
        destination[offset] = BYTES[0];
        destination[offset + 1] = BYTES[1];
        destination[offset + 2] = BYTES[2];
        destination[offset + 3] = BYTES[3];
        destination[offset + 4] = BYTES[4];
        destination[offset + 5] = BYTES[5];
        destination[offset + 6] = BYTES[6];
        destination[offset + 7] = BYTES[7];
        return 8;
      },

  /** Writes a little-endian 64-bit float to destination */
  setFloat64LE: isBigEndian
    ? (destination: Uint8Array, offset: number, value: number) => {
        FLOAT[0] = value;
        destination[offset] = BYTES[7];
        destination[offset + 1] = BYTES[6];
        destination[offset + 2] = BYTES[5];
        destination[offset + 3] = BYTES[4];
        destination[offset + 4] = BYTES[3];
        destination[offset + 5] = BYTES[2];
        destination[offset + 6] = BYTES[1];
        destination[offset + 7] = BYTES[0];
        return 8;
      }
    : (destination: Uint8Array, offset: number, value: number) => {
        FLOAT[0] = value;
        destination[offset] = BYTES[0];
        destination[offset + 1] = BYTES[1];
        destination[offset + 2] = BYTES[2];
        destination[offset + 3] = BYTES[3];
        destination[offset + 4] = BYTES[4];
        destination[offset + 5] = BYTES[5];
        destination[offset + 6] = BYTES[6];
        destination[offset + 7] = BYTES[7];
        return 8;
      }
};
