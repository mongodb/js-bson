import {
  expectType,
  expectError,
  expectDeprecated,
  expectNotDeprecated,
  expectAssignable
} from 'tsd';
import {
  Binary,
  Code,
  DBRef,
  Decimal128,
  Double,
  Int32,
  Long,
  MaxKey,
  MinKey,
  ObjectId,
  ObjectIdLike,
  BSONRegExp,
  BSONSymbol,
  Timestamp,
  UUID,
  DBRefLike,
  Document,
  Decimal128Extended,
  BSONValue,
  bsonType,
  BSONTypeTag
} from '../../bson'; // import from generated bson.d.ts
import type { InspectFn } from '../../src/parser/utils';

expectType<() => UUID>(Binary.prototype.toUUID);
expectType<() => Binary>(UUID.prototype.toBinary);

expectType<(encoding?: 'hex' | 'base64' | 'utf8' | 'utf-8') => string>(Binary.prototype.toString);

// NODE-7354: constructor signature must remain (buffer?: BinarySequence, subType?: number) — runtime coercion does not loosen the typed contract
expectAssignable<(buffer?: Uint8Array | number[], subType?: number) => Binary>(
  (b, s) => new Binary(b, s)
);
expectError(new Binary(new Uint8Array(0), 'not-a-number'));
expectError(new Binary(new Uint8Array(0), true));
expectError(new Binary(new Uint8Array(0), null));
expectType<(radix?: number) => string>(Double.prototype.toString);
expectType<(radix?: number) => string>(Long.prototype.toString);
expectType<(radix?: number) => string>(Int32.prototype.toString);

expectType<() => Decimal128Extended>(Decimal128.prototype.toJSON);
expectType<
  () => {
    code: string;
    scope?: Document;
  }
>(Code.prototype.toJSON);
expectType<() => DBRefLike & Document>(DBRef.prototype.toJSON);
expectType<() => string>(ObjectId.prototype.toJSON);
expectType<() => string>(BSONSymbol.prototype.toJSON);
expectType<
  () => {
    $timestamp: string;
  }
>(Timestamp.prototype.toJSON);
expectType<() => string>(Binary.prototype.toJSON);
expectType<() => number>(Double.prototype.toJSON);
expectType<() => number>(Int32.prototype.toJSON);

expectError(MaxKey.prototype.toJSON);
expectError(MinKey.prototype.toJSON);
expectError(Long.prototype.toJSON);
expectError(BSONRegExp.prototype.toJSON);

expectType<'Timestamp'>(Timestamp.prototype._bsontype)

expectType<'ObjectId'>(ObjectId.prototype._bsontype)
expectType<'BSONSymbol'>(BSONSymbol.prototype._bsontype)
expectType<'Binary'>(Binary.prototype._bsontype)
expectType<'Code'>(Code.prototype._bsontype)
expectType<'DBRef'>(DBRef.prototype._bsontype)
expectType<'Decimal128'>(Decimal128.prototype._bsontype)
expectType<'Double'>(Double.prototype._bsontype)
expectType<'Int32'>(Int32.prototype._bsontype)
expectType<'Long'>(Long.prototype._bsontype)
expectType<'MaxKey'>(MaxKey.prototype._bsontype)
expectType<'MinKey'>(MinKey.prototype._bsontype)
expectType<'BSONRegExp'>(BSONRegExp.prototype._bsontype)
expectType<'Binary'>(UUID.prototype._bsontype)

expectType<'Timestamp'>(Timestamp.prototype[bsonType])
expectType<'ObjectId'>(ObjectId.prototype[bsonType])
expectType<'BSONSymbol'>(BSONSymbol.prototype[bsonType])
expectType<'Binary'>(Binary.prototype[bsonType])
expectType<'Code'>(Code.prototype[bsonType])
expectType<'DBRef'>(DBRef.prototype[bsonType])
expectType<'Decimal128'>(Decimal128.prototype[bsonType])
expectType<'Double'>(Double.prototype[bsonType])
expectType<'Int32'>(Int32.prototype[bsonType])
expectType<'Long'>(Long.prototype[bsonType])
expectType<'MaxKey'>(MaxKey.prototype[bsonType])
expectType<'MinKey'>(MinKey.prototype[bsonType])
expectType<'BSONRegExp'>(BSONRegExp.prototype[bsonType])
expectType<'Binary'>(UUID.prototype[bsonType])

// Common BSONValue interface
declare const bsonValue: BSONValue;
expectType<BSONTypeTag>(bsonValue._bsontype);
expectType<BSONTypeTag>(bsonValue[bsonType]);
expectType<(depth?: number | undefined, options?: unknown, inspect?: InspectFn | undefined) => string>(bsonValue.inspect);

expectNotDeprecated(new ObjectId('foo'));
expectError(new ObjectId(42));
expectError(new ObjectId(42 as string | number));

// Timestamp accepts timestamp because constructor allows: {i:number, t:number}
new Timestamp(new Timestamp(0n))

expectType<(position: number, length: number) => Uint8Array>(Binary.prototype.read);

// Timestamp members that stay must be accessible and non-deprecated
declare const timestamp: Timestamp;
expectNotDeprecated(timestamp.toString);
expectNotDeprecated(timestamp.compare);
expectNotDeprecated(timestamp.equals);
expectNotDeprecated(timestamp.eq);
expectNotDeprecated(timestamp.notEquals);
expectNotDeprecated(timestamp.neq);
expectNotDeprecated(timestamp.ne);
expectNotDeprecated(timestamp.lessThan);
expectNotDeprecated(timestamp.lt);
expectNotDeprecated(timestamp.lessThanOrEqual);
expectNotDeprecated(timestamp.lte);
expectNotDeprecated(timestamp.le);
expectNotDeprecated(timestamp.greaterThan);
expectNotDeprecated(timestamp.gt);
expectNotDeprecated(timestamp.greaterThanOrEqual);
expectNotDeprecated(timestamp.gte);
expectNotDeprecated(timestamp.ge);
expectNotDeprecated(timestamp.toBigInt);
expectNotDeprecated(timestamp.toLong);
expectNotDeprecated(timestamp.t);
expectNotDeprecated(timestamp.i);
expectNotDeprecated(timestamp.toJSON);

// Non-deprecated static methods
expectNotDeprecated(Timestamp.fromBits);
expectNotDeprecated(Timestamp.fromString);

// The comparison methods only take a Timestamp
expectType<boolean>(timestamp.equals(timestamp));
expectType<0 | 1 | -1>(timestamp.compare(timestamp));
expectError(timestamp.equals(5));
expectError(timestamp.equals('5'));
expectError(timestamp.greaterThan(Long.ONE));
expectType<Long>(timestamp.toLong());

// A Timestamp is not a Long
expectError(Timestamp.MAX_VALUE);
expectError(Timestamp.fromInt);
expectError(Timestamp.fromNumber);
expectError(timestamp.add);
expectError(timestamp.subtract);
expectError(timestamp.sub);
expectError(timestamp.multiply);
expectError(timestamp.mul);
expectError(timestamp.divide);
expectError(timestamp.div);
expectError(timestamp.modulo);
expectError(timestamp.mod);
expectError(timestamp.rem);
expectError(timestamp.negate);
expectError(timestamp.neg);
expectError(timestamp.comp);
expectError(timestamp.isZero);
expectError(timestamp.eqz);
expectError(timestamp.high);
expectError(timestamp.low);
expectError(timestamp.and);
expectError(timestamp.or);
expectError(timestamp.xor);
expectError(timestamp.not);
expectError(timestamp.shiftLeft);
expectError(timestamp.shl);
expectError(timestamp.shiftRight);
expectError(timestamp.shr);
expectError(timestamp.shiftRightUnsigned);
expectError(timestamp.shr_u);
expectError(timestamp.shru);
expectError(timestamp.toSigned);
expectError(timestamp.toUnsigned);
expectError(timestamp.isNegative);
expectError(timestamp.isPositive);
expectError(timestamp.unsigned);
expectError(timestamp.toInt);
expectError(timestamp.toNumber);
expectError(timestamp.toBytes);
expectError(timestamp.toBytesLE);
expectError(timestamp.toBytesBE);
expectError(timestamp.getHighBits);
expectError(timestamp.getHighBitsUnsigned);
expectError(timestamp.getLowBits);
expectError(timestamp.getLowBitsUnsigned);
expectError(timestamp.__isLong__);
expectError(timestamp.getNumBitsAbs);
expectError(timestamp.isEven);
expectError(timestamp.isOdd);

// A Timestamp is not accepted where a Long is expected
expectError(Long.ZERO.eq(timestamp));
expectError(Long.ZERO.add(timestamp));
