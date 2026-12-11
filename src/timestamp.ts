import { BSONValue, bsonType } from './bson_value';
import { BSONError } from './error';
import type { Int32 } from './int_32';
import { Long } from './long';
import { type InspectFn, defaultInspect } from './parser/utils';

/** @public */
export interface TimestampExtended {
  $timestamp: {
    t: number;
    i: number;
  };
}

const UINT32_MAX = 0xffff_ffff;
const UINT64_MAX = 0xffff_ffff_ffff_ffffn;
const INT64_MIN = -0x8000_0000_0000_0000n;

/**
 * @public
 * @category BSONType
 *
 * A special type for _internal_ MongoDB use and is **not** associated with the regular Date type.
 */
export class Timestamp extends BSONValue {
  get _bsontype(): 'Timestamp' {
    return 'Timestamp';
  }
  get [bsonType](): 'Timestamp' {
    return 'Timestamp';
  }

  /** @internal */
  private readonly _t: number;
  /** @internal */
  private readonly _i: number;

  /**
   * An incrementing ordinal for operations within a given second.
   */
  get i(): number {
    return this._i;
  }

  /**
   * A `time_t` value measuring seconds since the Unix epoch
   */
  get t(): number {
    return this._t;
  }

  /**
   * @param int - A 64-bit bigint representing the Timestamp, from -2^63 to 2^64 - 1.
   * A signed value is read as unsigned bits, the same way a signed `Long` is.
   */
  constructor(int: bigint);
  /**
   * @param long - A 64-bit Long representing the Timestamp. Its bits are read as an unsigned value.
   */
  constructor(long: Long);
  /**
   * @param value - A pair of two values indicating timestamp and increment.
   */
  constructor(value: { t: number; i: number });
  constructor(low?: bigint | Long | { t: number | Int32; i: number | Int32 }) {
    super();
    if (low == null) {
      this._t = 0;
      this._i = 0;
    } else if (typeof low === 'bigint') {
      if (low < INT64_MIN || low > UINT64_MAX) {
        throw new BSONError(
          'A Timestamp constructed from a bigint must be between -2^63 and 2^64 - 1'
        );
      }
      const unsigned = BigInt.asUintN(64, low);
      this._t = Number(unsigned >> 32n);
      this._i = Number(unsigned & 0xffff_ffffn);
    } else if (Long.isLong(low)) {
      this._t = low.high >>> 0;
      this._i = low.low >>> 0;
    } else if (typeof low === 'object' && 't' in low && 'i' in low) {
      if (typeof low.t !== 'number' && (typeof low.t !== 'object' || low.t._bsontype !== 'Int32')) {
        throw new BSONError('Timestamp constructed from { t, i } must provide t as a number');
      }
      if (typeof low.i !== 'number' && (typeof low.i !== 'object' || low.i._bsontype !== 'Int32')) {
        throw new BSONError('Timestamp constructed from { t, i } must provide i as a number');
      }
      const t = Number(low.t);
      const i = Number(low.i);
      if (t < 0 || Number.isNaN(t)) {
        throw new BSONError('Timestamp constructed from { t, i } must provide a positive t');
      }
      if (i < 0 || Number.isNaN(i)) {
        throw new BSONError('Timestamp constructed from { t, i } must provide a positive i');
      }
      if (t > UINT32_MAX) {
        throw new BSONError(
          'Timestamp constructed from { t, i } must provide t equal or less than uint32 max'
        );
      }
      if (i > UINT32_MAX) {
        throw new BSONError(
          'Timestamp constructed from { t, i } must provide i equal or less than uint32 max'
        );
      }

      // Fractions are truncated, the same way the 32 bit fields of the BSON value are written
      this._t = t >>> 0;
      this._i = i >>> 0;
    } else {
      throw new BSONError(
        'A Timestamp can only be constructed with: bigint, Long, or { t: number; i: number }'
      );
    }
  }

  /**
   * Compares this Timestamp with another one, by `t` and then by `i`.
   *
   * @returns -1 if this is less than `other`, 0 if they are equal, 1 if this is greater than `other`
   */
  compare(other: Timestamp): 0 | 1 | -1 {
    if (other == null || other._bsontype !== 'Timestamp') {
      throw new BSONError('A Timestamp can only be compared with another Timestamp');
    }
    const t = other.t;
    const i = other.i;
    if (this._t !== t) return this._t > t ? 1 : -1;
    if (this._i !== i) return this._i > i ? 1 : -1;
    return 0;
  }

  /** Returns whether this Timestamp is equal to the given one. */
  equals(other: Timestamp): boolean {
    return this.compare(other) === 0;
  }

  /** This is an alias of {@link Timestamp.equals} */
  eq(other: Timestamp): boolean {
    return this.equals(other);
  }

  /** Returns whether this Timestamp is not equal to the given one. */
  notEquals(other: Timestamp): boolean {
    return !this.equals(other);
  }

  /** This is an alias of {@link Timestamp.notEquals} */
  neq(other: Timestamp): boolean {
    return this.notEquals(other);
  }

  /** This is an alias of {@link Timestamp.notEquals} */
  ne(other: Timestamp): boolean {
    return this.notEquals(other);
  }

  /** Returns whether this Timestamp is less than the given one. */
  lessThan(other: Timestamp): boolean {
    return this.compare(other) < 0;
  }

  /** This is an alias of {@link Timestamp.lessThan} */
  lt(other: Timestamp): boolean {
    return this.lessThan(other);
  }

  /** Returns whether this Timestamp is less than or equal to the given one. */
  lessThanOrEqual(other: Timestamp): boolean {
    return this.compare(other) <= 0;
  }

  /** This is an alias of {@link Timestamp.lessThanOrEqual} */
  lte(other: Timestamp): boolean {
    return this.lessThanOrEqual(other);
  }

  /** This is an alias of {@link Timestamp.lessThanOrEqual} */
  le(other: Timestamp): boolean {
    return this.lessThanOrEqual(other);
  }

  /** Returns whether this Timestamp is greater than the given one. */
  greaterThan(other: Timestamp): boolean {
    return this.compare(other) > 0;
  }

  /** This is an alias of {@link Timestamp.greaterThan} */
  gt(other: Timestamp): boolean {
    return this.greaterThan(other);
  }

  /** Returns whether this Timestamp is greater than or equal to the given one. */
  greaterThanOrEqual(other: Timestamp): boolean {
    return this.compare(other) >= 0;
  }

  /** This is an alias of {@link Timestamp.greaterThanOrEqual} */
  gte(other: Timestamp): boolean {
    return this.greaterThanOrEqual(other);
  }

  /** This is an alias of {@link Timestamp.greaterThanOrEqual} */
  ge(other: Timestamp): boolean {
    return this.greaterThanOrEqual(other);
  }

  /** Returns the 64 bits of this Timestamp (`t` in the high 32 bits and `i` in the low 32 bits) as an unsigned bigint. */
  toBigInt(): bigint {
    return (BigInt(this._t) << 32n) | BigInt(this._i);
  }

  /** Returns the 64 bits of this Timestamp as an unsigned Long. */
  toLong(): Long {
    return Long.fromBits(this._i | 0, this._t | 0, true);
  }

  /**
   * Returns the 64 bits of this Timestamp as an unsigned integer string.
   *
   * @param radix - the radix of the string (2-36), defaults to 10
   */
  toString(radix?: number): string {
    radix = radix || 10;
    if (radix < 2 || 36 < radix) throw new BSONError('radix');
    return this.toBigInt().toString(radix);
  }

  toJSON(): { $timestamp: string } {
    return {
      $timestamp: this.toString()
    };
  }

  /**
   * Returns a Timestamp for the given high and low bits. Each is assumed to use 32 bits.
   *
   * @param lowBits - the low 32-bits.
   * @param highBits - the high 32-bits.
   */
  static fromBits(lowBits: number, highBits: number): Timestamp {
    return new Timestamp({ i: lowBits, t: highBits });
  }

  /**
   * Returns a Timestamp from the given string, optionally using the given radix.
   *
   * @param str - the textual representation of the Timestamp.
   * @param optRadix - the radix in which the text is written.
   */
  static fromString(str: string, optRadix: number): Timestamp {
    return new Timestamp(Long.fromString(str, true, optRadix));
  }

  /** @internal */
  toExtendedJSON(): TimestampExtended {
    return { $timestamp: { t: this.t, i: this.i } };
  }

  /** @internal */
  static fromExtendedJSON(doc: TimestampExtended): Timestamp {
    // The Long check is necessary because extended JSON has different behavior given the size of the input number
    const i = Long.isLong(doc.$timestamp.i)
      ? doc.$timestamp.i.getLowBitsUnsigned() // Need to fetch the least significant 32 bits
      : doc.$timestamp.i;
    const t = Long.isLong(doc.$timestamp.t)
      ? doc.$timestamp.t.getLowBitsUnsigned() // Need to fetch the least significant 32 bits
      : doc.$timestamp.t;
    return new Timestamp({ t, i });
  }

  inspect(depth?: number, options?: unknown, inspect?: InspectFn): string {
    inspect ??= defaultInspect;
    const t = inspect(this.t, options);
    const i = inspect(this.i, options);
    return `new Timestamp({ t: ${t}, i: ${i} })`;
  }
}
