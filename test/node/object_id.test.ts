import { Buffer } from 'buffer';
import { BSON, BSONError, EJSON, ObjectId } from '../register-bson';
import * as util from 'util';
import { expect } from 'chai';
import { bufferFromHexArray } from './tools/utils';
import { isBufferOrUint8Array } from './tools/utils';
import { loadCJSModuleBSON } from '../load_bson';
import * as crypto from 'node:crypto';

describe('ObjectId', function () {
  describe('static createFromTime()', () => {
    it('creates an objectId with user defined value in the timestamp field', function () {
      const a = ObjectId.createFromTime(1);
      expect(a.id.slice(0, 4)).to.deep.equal(Buffer.from([0, 0, 0, 1]));
      expect(a.getTimestamp()).to.deep.equal(new Date(1 * 1000));
      expect(a.getTimestamp().getTime()).to.equal(1000);
    });
  });

  describe('toHexString()', () => {
    it('returns a lowercase string when constructed from an uppercase hex string', function () {
      const hex = 'AABBCCDDEEFF001122334455';
      expect(new ObjectId(hex).toHexString()).to.equal(hex.toLowerCase());
    });

    it('reflects the new bytes after the id is reassigned', function () {
      const oid = new ObjectId('00'.repeat(12));
      oid.id = new Uint8Array(12).fill(0xff);
      expect(oid.toHexString()).to.equal('ff'.repeat(12));
    });

    it('does not expose a cacheHexString flag', function () {
      expect(ObjectId).to.not.have.property('cacheHexString');
    });
  });

  describe('getTimestamp()', () => {
    it('fetches the big endian int32 leading the Oid and create a Date instance', function () {
      const a = new ObjectId('00000002' + '00'.repeat(8));
      expect(a.id.slice(0, 4)).to.deep.equal(Buffer.from([0, 0, 0, 2]));
      expect(Object.prototype.toString.call(a.getTimestamp())).to.equal('[object Date]');
      expect(a.getTimestamp()).to.deep.equal(new Date(2 * 1000));
      expect(a.getTimestamp().getTime()).to.equal(2000);
    });
  });

  describe('_bsontype casing cross compatibility', () => {
    it('EJSON stringify understands capital or lowercase D _bsontype', () => {
      const resultFromCapitalD = EJSON.stringify(
        { a: new ObjectId('00'.repeat(12)) },
        { relaxed: false }
      );
      const resultFromLowercaseD = EJSON.stringify(
        {
          a: new (class extends ObjectId {
            get _bsontype() {
              return 'ObjectId';
            }
          })('00'.repeat(12))
        },
        { relaxed: false }
      );

      expect(JSON.parse(resultFromCapitalD))
        .to.have.property('a')
        .that.deep.equals({ $oid: '00'.repeat(12) });
      expect(JSON.parse(resultFromLowercaseD))
        .to.have.property('a')
        .that.deep.equals({ $oid: '00'.repeat(12) });
    });

    it('EJSON stringify understands capital or lowercase D _bsontype', () => {
      const resultFromCapitalD = BSON.serialize(
        { a: new ObjectId('00'.repeat(12)) },
        { relaxed: false }
      );
      const resultFromLowercaseD = BSON.serialize(
        {
          a: new (class extends ObjectId {
            get _bsontype() {
              return 'ObjectId';
            }
          })('00'.repeat(12))
        },
        { relaxed: false }
      );

      const expectedBytes = bufferFromHexArray([
        '07', // oid type
        '6100', // 'a\x00'
        '00'.repeat(12) // oid bytes
      ]);

      expect(resultFromCapitalD).to.deep.equal(expectedBytes);
      expect(resultFromLowercaseD).to.deep.equal(expectedBytes);
    });
  });

  it('creates an objectId with user defined value in the timestamp field', function () {
    const a = ObjectId.createFromTime(1);
    expect(a.id.slice(0, 4)).to.deep.equal(Buffer.from([0, 0, 0, 1]));
    expect(a.getTimestamp()).to.deep.equal(new Date(1 * 1000));
    expect(a.getTimestamp().getTime()).to.equal(1000);
  });

  it('should correctly create ObjectId from ObjectId', function () {
    const noArgObjID = new ObjectId();
    expect(new ObjectId(noArgObjID).id).to.deep.equal(Buffer.from(noArgObjID.id, 'hex'));
  });

  const invalidInputs = [
    { input: [], description: 'empty array' },
    { input: ['abcdefŽhijkl'], description: 'nonempty array' },
    { input: {}, description: 'empty object' }
  ];

  for (const { input, description } of invalidInputs) {
    it(`should throw error if ${description} is passed in`, function () {
      expect(() => new ObjectId(input)).to.throw(BSONError);
    });
  }

  it('should throw error if object without an id property is passed in', function () {
    const noArgObjID = new ObjectId();
    const objectIdLike = {
      toHexString: function () {
        return noArgObjID.toHexString();
      }
    };
    expect(() => new ObjectId(objectIdLike)).to.throw(BSONError);
  });

  it('should correctly create ObjectId from object with valid string id', function () {
    const objectValidString24Hex = {
      id: 'aaaaaaaaaaaaaaaaaaaaaaaa'
    };
    const buf24Hex = Buffer.from('aaaaaaaaaaaaaaaaaaaaaaaa', 'hex');
    expect(new ObjectId(objectValidString24Hex).id).to.deep.equal(buf24Hex);
  });

  it('should correctly create ObjectId from object with valid string id and toHexString method', function () {
    function new24HexToHexString() {
      return 'BBBBBBBBBBBBBBBBBBBBBBBB';
    }
    const buf24hex = Buffer.from('BBBBBBBBBBBBBBBBBBBBBBBB', 'hex');
    const objectValidString24Hex = {
      id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      toHexString: new24HexToHexString
    };
    const objectValidString12Bytes = {
      id: 'abcdefghijkl',
      toHexString: new24HexToHexString
    };
    expect(new ObjectId(objectValidString24Hex).id).to.deep.equal(buf24hex);
    expect(new ObjectId(objectValidString12Bytes).id).to.deep.equal(buf24hex);
  });

  it('should correctly create ObjectId from object with valid Buffer id', function () {
    const validBuffer24Hex = Buffer.from('AAAAAAAAAAAAAAAAAAAAAAAA', 'hex');
    const validBuffer12Array = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const objectBufferId = {
      id: validBuffer24Hex
    };
    const objectBufferFromArray = {
      id: validBuffer12Array
    };
    expect(new ObjectId(objectBufferId).id).to.deep.equals(validBuffer24Hex);
    expect(new ObjectId(objectBufferFromArray).id).to.deep.equals(validBuffer12Array);
  });

  it('should correctly create ObjectId from object with valid Buffer id and toHexString method', function () {
    const validBuffer24Hex = Buffer.from('AAAAAAAAAAAAAAAAAAAAAAAA', 'hex');
    const validBuffer12Array = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const bufferNew24Hex = Buffer.from('BBBBBBBBBBBBBBBBBBBBBBBB', 'hex');
    function newToHexString() {
      return 'BBBBBBBBBBBBBBBBBBBBBBBB';
    }
    const objectBufferHex = {
      id: validBuffer24Hex,
      toHexString: newToHexString
    };
    const objectBufferArray = {
      id: validBuffer12Array,
      toHexString: newToHexString
    };
    expect(new ObjectId(objectBufferHex).id).to.deep.equal(bufferNew24Hex);
    expect(new ObjectId(objectBufferArray).id).to.deep.equal(bufferNew24Hex);
  });

  it('should throw error if object with non-Buffer non-string id is passed in', function () {
    const objectNumId = {
      id: 5
    };
    const objectNullId = {
      id: null
    };
    expect(() => new ObjectId(objectNumId)).to.throw(BSONError);
    expect(() => new ObjectId(objectNullId)).to.throw(BSONError);
  });

  it('should throw an error if object with invalid string id is passed in', function () {
    const objectInvalid24HexStr = {
      id: 'FFFFFFFFFFFFFFFFFFFFFFFG'
    };
    expect(() => new ObjectId(objectInvalid24HexStr)).to.throw(BSONError);
  });

  it('should correctly create ObjectId from object with invalid string id and toHexString method', function () {
    function newToHexString() {
      return 'BBBBBBBBBBBBBBBBBBBBBBBB';
    }
    const objectInvalid24HexStr = {
      id: 'FFFFFFFFFFFFFFFFFFFFFFFG',
      toHexString: newToHexString
    };
    const bufferNew24Hex = Buffer.from('BBBBBBBBBBBBBBBBBBBBBBBB', 'hex');
    expect(new ObjectId(objectInvalid24HexStr).id).to.deep.equal(bufferNew24Hex);
  });

  it('should throw an error if object with invalid Buffer id is passed in', function () {
    const objectInvalidBuffer = {
      id: Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
    };
    expect(() => new ObjectId(objectInvalidBuffer)).to.throw(BSONError);
  });

  it('should correctly create ObjectId from object with invalid Buffer id and toHexString method', function () {
    function newToHexString() {
      return 'BBBBBBBBBBBBBBBBBBBBBBBB';
    }
    const objectInvalidBuffer = {
      id: Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
      toHexString: newToHexString
    };
    const bufferNew24Hex = Buffer.from('BBBBBBBBBBBBBBBBBBBBBBBB', 'hex');
    expect(new ObjectId(objectInvalidBuffer).id).to.deep.equal(bufferNew24Hex);
  });

  for (const input of [42, 0x2a, 4.2, NaN]) {
    it(`should fail to create ObjectId from ${input}`, function () {
      expect(() => {
        new ObjectId(input);
      }).to.throw(/Argument passed in does not match the accepted types/);
    });
  }

  it('should correctly create ObjectId undefined or null', function () {
    const objNull = new ObjectId(null);
    const objNoArg = new ObjectId();
    const objUndef = new ObjectId(undefined);
    expect(
      isBufferOrUint8Array(objNull.id),
      `expected objNull.id to be instanceof buffer or uint8Array`
    ).to.be.true;
    expect(
      isBufferOrUint8Array(objNoArg.id),
      `expected objNoArg.id to be instanceof buffer or uint8Array`
    ).to.be.true;
    expect(
      isBufferOrUint8Array(objUndef.id),
      `expected objUndef.id to be instanceof buffer or uint8Array`
    ).to.be.true;
  });

  it('should throw error if non-12 byte non-24 hex string passed in', function () {
    expect(() => new ObjectId('FFFFFFFFFFFFFFFFFFFFFFFG')).to.throw(BSONError);
    expect(() => new ObjectId('thisstringisdefinitelytoolong')).to.throw(BSONError);
    expect(() => new ObjectId('tooshort')).to.throw(BSONError);
    expect(() => new ObjectId('101010')).to.throw(BSONError);
    expect(() => new ObjectId('')).to.throw(BSONError);
  });

  it('should correctly create ObjectId from 24 hex string', function () {
    const validStr24Hex = 'FFFFFFFFFFFFFFFFFFFFFFFF';
    expect(new ObjectId(validStr24Hex).id).to.deep.equal(Buffer.from(validStr24Hex, 'hex'));
  });

  it('should fail to create ObjectId from 12 byte sequence', function () {
    const byteSequence12 = '111111111111';
    expect(() => new ObjectId(byteSequence12)).to.throw(BSONError);
  });

  it('should correctly create ObjectId from uppercase hexstring', function (done) {
    let a = 'AAAAAAAAAAAAAAAAAAAAAAAA';
    let b = new ObjectId(a);
    let c = b.equals(a); // => false
    expect(true).to.equal(c);

    a = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    b = new ObjectId(a);
    c = b.equals(a); // => true
    expect(true).to.equal(c);
    expect(a).to.equal(b.toString());

    done();
  });

  it('should correctly create ObjectId from valid Buffer', function (done) {
    if (!Buffer.from) return done();
    let a = 'AAAAAAAAAAAAAAAAAAAAAAAA';
    let b = new ObjectId(Buffer.from(a, 'hex'));
    let c = b.equals(a); // => false
    expect(true).to.equal(c);

    a = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    b = new ObjectId(Buffer.from(a, 'hex'));
    c = b.equals(a); // => true
    expect(a).to.equal(b.toString());
    expect(true).to.equal(c);
    done();
  });

  it('should throw an error if invalid Buffer passed in', function () {
    const a = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(() => new ObjectId(a)).to.throw(BSONError);
  });

  it('should correctly allow for node.js inspect to work with ObjectId', function (done) {
    const a = 'AAAAAAAAAAAAAAAAAAAAAAAA';
    const b = new ObjectId(a);
    expect(util.inspect(b)).to.equal(`new ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa')`);

    done();
  });

  it('constructs a structurally equal copy from another ObjectId instance', function () {
    const original = new ObjectId('6b61666665656b6c61746368');
    const copy = new ObjectId(original);
    expect(copy.equals(original)).to.be.true;
    expect(copy.id).to.deep.equal(original.id);
    expect(copy.toHexString()).to.equal(original.toHexString());
    // The copy holds the same packed fields, so a structural comparison treats the two as equal.
    expect(copy).to.deep.equal(original);
  });

  it('constructs from a different-build ObjectId-like via its hex representation', function () {
    const hex = '6b61666665656b6c61746368';
    const foreign = {
      _bsontype: 'ObjectId',
      id: new ObjectId(hex).id,
      toHexString: () => hex
    } as unknown as ObjectId;
    expect(new ObjectId(foreign).toHexString()).to.equal(hex);
  });

  context('isValid()', () => {
    context('when called with typed array', () => {
      it('returns true for 12 byteLength', () =>
        expect(ObjectId.isValid(Buffer.alloc(12))).to.be.true);

      it('returns false for greater than 12 byteLength', () =>
        expect(ObjectId.isValid(Buffer.alloc(0))).to.be.false);

      it('returns false for less than 12 byteLength', () =>
        expect(ObjectId.isValid(Buffer.alloc(13))).to.be.false);
    });

    context('when called with a string', () => {
      it('returns true for 24 hex characters', () =>
        expect(ObjectId.isValid('f'.repeat(24))).to.be.true);

      it('returns false for string not of length 24', () =>
        expect(ObjectId.isValid('f'.repeat(12))).to.be.false);

      it('returns false strings of length 24 that are not hex characters', () =>
        expect(ObjectId.isValid('🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶')).to.be.false);
    });

    context('when called with a number', () => {
      it('returns false for any number (0)', () => expect(ObjectId.isValid(0)).to.be.false);

      it('returns false for any number (MIN_SAFE_INTEGER)', () =>
        expect(ObjectId.isValid(Number.MIN_SAFE_INTEGER)).to.be.false);

      it('returns false for any number (NaN)', () => expect(ObjectId.isValid(NaN)).to.be.false);
    });

    context('when called with a ObjectId or ObjectIdLike', () => {
      it('returns true for ObjectId', () => expect(ObjectId.isValid(new ObjectId())).to.be.true);

      it('returns true for ObjectIdLike', () =>
        expect(
          ObjectId.isValid({
            get id() {
              return this.toHexString();
            },
            toHexString() {
              return '0'.repeat(24);
            }
          })
        ).to.be.true);
    });
  });

  describe('.equals(otherId)', () => {
    /*
     * ObjectId.equals() covers many varieties of cases passed into it In an attempt to handle ObjectId-like objects
     * Each test covers a corresponding if stmt in the equals method.
     */
    const oidString = '6b61666665656b6c61746368';
    const oid = new ObjectId(oidString);
    it('should return false for an undefined otherId', () => {
      // otherId === undefined || otherId === null
      expect(oid.equals(null)).to.be.false;
      expect(oid.equals(undefined)).to.be.false;
      expect(oid.equals()).to.be.false;
    });

    it('should return true for another ObjectId with the same bytes', () => {
      // otherId instanceof ObjectId
      const equalOid = new ObjectId(oid.id);
      expect(oid.equals(equalOid)).to.be.true;
    });

    it('should return true if otherId is a valid 24 char hex string', () => {
      // typeof otherId === 'string' && ObjectId.isValid(otherId) && otherId.length === 24
      const equalOid = oidString;
      expect(oid.equals(equalOid)).to.be.true;
    });

    it('should return true if otherId is an object with a toHexString function, regardless of casing', () => {
      /*
      typeof otherId === 'object' &&
      'toHexString' in otherId &&
      typeof otherId.toHexString === 'function'
      */
      expect(oid.equals({ toHexString: () => oidString.toLowerCase() })).to.be.true;
      expect(oid.equals({ toHexString: () => oidString.toUpperCase() })).to.be.true;
    });

    it('should return false if toHexString does not return a string', () => {
      // typeof otherIdString === 'string'

      // Now that we call toLowerCase() make sure we guard the call with a type check
      expect(() => oid.equals({ toHexString: () => 100 })).to.not.throw(TypeError);
      expect(oid.equals({ toHexString: () => 100 })).to.be.false;
    });

    it('does not rely on toString when comparing against another ObjectId', () => {
      // A real ObjectId with the same bytes; tampering with toString must not change the result,
      // because equality of two ObjectId instances is by value, not by their string form.
      const equalId = new ObjectId(oid.id);
      equalId.toString = () => oidString + 'wrong';
      expect(oid.toString()).to.not.equal(equalId.toString());
      expect(oid.equals(equalId)).to.be.true;
    });

    it('compares by value against an ObjectId from a different bson build', () => {
      // A different copy of bson yields ObjectIds with the same _bsontype and public API but a
      // different internal layout; equality must fall back to the public hex representation.
      const foreignEqual = {
        _bsontype: 'ObjectId',
        id: oid.id,
        toHexString: () => oidString
      } as unknown as ObjectId;
      const other = new ObjectId();
      const foreignOther = {
        _bsontype: 'ObjectId',
        id: other.id,
        toHexString: () => other.toHexString()
      } as unknown as ObjectId;

      expect(oid.equals(foreignEqual)).to.be.true;
      expect(oid.equals(foreignOther)).to.be.false;
    });

    it('falls back to hex when the other id is ObjectId-like with a stray numeric i3', () => {
      // _bsontype 'ObjectId' plus a numeric `i3` must not trigger the same-build fast path;
      // without all four packed fields it should compare by the public hex string.
      const lookalike = {
        _bsontype: 'ObjectId',
        i3: 123,
        toHexString: () => oidString
      } as unknown as ObjectId;
      expect(oid.equals(lookalike)).to.be.true;
    });
  });

  it('preserves the bytes of a buffer passed to the constructor', function () {
    const inBuffer = Buffer.from('00112233445566778899aabb', 'hex');

    const objectId = new ObjectId(inBuffer);

    // .id is rebuilt from the stored fields on each access, so it is a distinct buffer instance
    expect(objectId.id).to.not.equal(inBuffer);
    // with equal contents
    expect(objectId.id).to.deep.equal(inBuffer);
    expect(Buffer.prototype.equals.call(inBuffer, objectId.id)).to.be.true;
    expect(objectId.toHexString()).to.equal('00112233445566778899aabb');
  });

  it('accepts a non-Uint8Array view of 12 bytes', function () {
    const hex = '0011223344556677889900ff';
    const ab = new ArrayBuffer(12);
    new Uint8Array(ab).set(Buffer.from(hex, 'hex'));
    expect(new ObjectId(new Int8Array(ab) as unknown as Uint8Array).toHexString()).to.equal(hex);
    expect(new ObjectId(new Uint16Array(ab) as unknown as Uint8Array).toHexString()).to.equal(hex);
  });

  context('createFromHexString()', () => {
    context('when called with a hex sequence', () => {
      it('returns a ObjectId instance with the decoded bytes', () => {
        const bytes = Buffer.from('0'.repeat(24), 'hex');
        const binary = ObjectId.createFromHexString(bytes.toString('hex'));
        expect(binary).to.have.deep.property('id', bytes);
      });
    });

    context('when called with an incorrect length string', () => {
      it('throws an error indicating the expected length of 24', () => {
        expect(() => ObjectId.createFromHexString('')).to.throw(/24/);
      });
    });
  });

  context('createFromBase64()', () => {
    context('when called with a base64 sequence', () => {
      it('returns a ObjectId instance with the decoded bytes', () => {
        const bytes = Buffer.from('A'.repeat(16), 'base64');
        const binary = ObjectId.createFromBase64(bytes.toString('base64'));
        expect(binary).to.have.deep.property('id', bytes);
      });
    });

    context('when called with an incorrect length string', () => {
      it('throws an error indicating the expected length of 16', () => {
        expect(() => ObjectId.createFromBase64('')).to.throw(/16/);
      });
    });
  });

  context('serializeInto()', () => {
    it('writes oid bytes to input buffer', () => {
      const oid = new ObjectId('61'.repeat(12));
      const buffer = new Uint8Array(20);
      // @ts-expect-error: internal method
      oid.serializeInto(buffer, 0);
      expect(buffer.subarray(0, 12)).to.deep.equal(Buffer.from('61'.repeat(12), 'hex'));
    });

    it('writes oid bytes to input buffer at offset', () => {
      const oid = new ObjectId('61'.repeat(12));
      const buffer = new Uint8Array(20);
      // @ts-expect-error: internal method
      oid.serializeInto(buffer, 5);
      expect(buffer.subarray(5, 5 + 12)).to.deep.equal(Buffer.from('61'.repeat(12), 'hex'));
    });

    it('does not validate input types', () => {
      const oid = new ObjectId('61'.repeat(12));
      const object = {};
      // @ts-expect-error: internal method
      oid.serializeInto(object, 'b');
      expect(object).to.deep.equal({
        b: 0x61,
        b1: 0x61,
        b2: 0x61,
        b3: 0x61,
        b4: 0x61,
        b5: 0x61,
        b6: 0x61,
        b7: 0x61,
        b8: 0x61,
        b9: 0x61,
        b10: 0x61,
        b11: 0x61
      });
    });
  });

  describe('lazy secure-random initialization (NODE-7667)', function () {
    // Regression test for https://jira.mongodb.org/browse/NODE-7667
    // Cloudflare Workers forbid generating random values in the global scope (i.e. during module
    // evaluation, before any request handler runs). BSON must therefore not request secure random
    // bytes when the module is loaded - only when an ObjectId is actually created.
    it('does not request secure random bytes at module-evaluation time, only on first ObjectId creation', function () {
      let getRandomValuesCalls = 0;
      const { exports } = loadCJSModuleBSON({
        crypto: {
          getRandomValues(buffer: Uint8Array) {
            getRandomValuesCalls += 1;
            buffer.set(crypto.randomBytes(buffer.byteLength), 0);
            return buffer;
          }
        }
      });

      // Loading BSON (running ObjectId's static initializer) must not touch secure random.
      expect(
        getRandomValuesCalls,
        'BSON requested secure random bytes at module-evaluation time'
      ).to.equal(0);

      // The process-unique bytes are generated lazily, on the first ObjectId.
      new exports.BSON.ObjectId();
      expect(getRandomValuesCalls).to.equal(1);

      // ...and cached: later ObjectIds reuse them rather than re-generating.
      new exports.BSON.ObjectId();
      expect(getRandomValuesCalls).to.equal(1);
    });
  });
});
