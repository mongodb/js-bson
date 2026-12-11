import { expect } from 'chai';
import * as BSON from '../register-bson';
import { Timestamp } from '../register-bson';
import { BSON_MAJOR_VERSION, BSON_VERSION_SYMBOL } from '../../src/constants';

describe('Timestamp', () => {
  describe('get i() and get t()', () => {
    it('i returns lower bits', () => {
      const l = new BSON.Long(1, 2);
      const ts = new BSON.Timestamp(l);
      expect(ts.i).to.equal(l.low);
    });

    it('t returns higher bits', () => {
      const l = new BSON.Long(1, 2);
      const ts = new BSON.Timestamp(l);
      expect(ts.t).to.equal(l.high);
    });

    describe('when signed negative input is provided to the constructor', () => {
      it('t and i return unsigned values', () => {
        const l = new BSON.Long(-1, -2);
        // Check the assumption that Long did NOT change the values to unsigned.
        expect(l).to.have.property('low', -1);
        expect(l).to.have.property('high', -2);

        const ts = new BSON.Timestamp(l);
        expect(ts).to.have.property('i', 0xffffffff); // -1 unsigned
        expect(ts).to.have.property('t', 0xfffffffe); // -2 unsigned
      });
    });
  });

  it('should always hold t and i as unsigned 32 bit values', () => {
    const bigIntInputs = [
      new BSON.Timestamp(0xffffffffffn),
      new BSON.Timestamp(0xffffffffffffffffn)
    ];
    const table = [
      // @ts-expect-error: Not advertized by the types, but constructs a 0 timestamp
      new BSON.Timestamp(),
      ...bigIntInputs,
      new BSON.Timestamp(new BSON.Long(0xffff_ffff, 0xffff_ffff, false)),
      new BSON.Timestamp(new BSON.Long(0xffff_ffff, 0xffff_ffff, true)),
      new BSON.Timestamp({ t: 0xffff_ffff, i: 0xffff_ffff }),
      // @ts-expect-error We do not advertise support for Int32 in the constructor of Timestamp
      // We do expect it to work so that round tripping the Int32 instance inside a Timestamp works
      new BSON.Timestamp({ t: new BSON.Int32(0x7fff_ffff), i: new BSON.Int32(0x7fff_ffff) }),
      new BSON.Timestamp(new BSON.Timestamp({ t: 0xffff_ffff, i: 0xffff_ffff }))
    ];

    for (const timestamp of table) {
      for (const value of [timestamp.t, timestamp.i]) {
        expect(Number.isInteger(value)).to.be.true;
        expect(value).to.be.within(0, 0xffff_ffff);
      }
    }
  });

  describe('is not a Long', () => {
    const timestamp = new Timestamp({ t: 100, i: 5 });

    it('is not an instance of Long and is not recognized by Long.isLong', () => {
      expect(timestamp).to.not.be.instanceOf(BSON.Long);
      expect(BSON.Long.isLong(timestamp)).to.be.false;
    });

    it('does not expose the Long members', () => {
      for (const member of [
        'low',
        'high',
        'unsigned',
        'add',
        'multiply',
        'shiftLeft',
        'toNumber'
      ]) {
        expect(timestamp).to.not.have.property(member);
      }
      for (const member of ['MAX_VALUE', 'fromInt', 'fromNumber']) {
        expect(Timestamp).to.not.have.property(member);
      }
    });

    it('is rejected by Long methods', () => {
      // @ts-expect-error: a Timestamp is not a valid Long operand
      expect(() => BSON.Long.ZERO.eq(timestamp)).to.throw(BSON.BSONError, /Timestamp/);
      // @ts-expect-error: a Timestamp is not a valid Long operand
      expect(() => BSON.Long.ONE.add(timestamp)).to.throw(BSON.BSONError, /Timestamp/);
      // @ts-expect-error: a Timestamp is not a valid Long operand
      expect(() => BSON.Long.fromValue(timestamp)).to.throw(BSON.BSONError, /Timestamp/);
    });

    it('converts to a Long with toLong()', () => {
      const long = timestamp.toLong();
      expect(long).to.be.instanceOf(BSON.Long);
      expect(long.unsigned).to.be.true;
      expect(long.toString()).to.equal(timestamp.toString());
      expect(new Timestamp(long).equals(timestamp)).to.be.true;
    });
  });

  describe('comparison', () => {
    const table: [name: string, a: Timestamp, b: Timestamp, expected: -1 | 0 | 1][] = [
      ['a lower t', new Timestamp({ t: 1, i: 9 }), new Timestamp({ t: 2, i: 0 }), -1],
      ['a higher t', new Timestamp({ t: 3, i: 0 }), new Timestamp({ t: 2, i: 9 }), 1],
      [
        'the same t and a lower i',
        new Timestamp({ t: 2, i: 1 }),
        new Timestamp({ t: 2, i: 2 }),
        -1
      ],
      [
        'the same t and a higher i',
        new Timestamp({ t: 2, i: 3 }),
        new Timestamp({ t: 2, i: 2 }),
        1
      ],
      ['equal values', new Timestamp({ t: 2, i: 2 }), new Timestamp({ t: 2, i: 2 }), 0],
      [
        'uint32 edges above int32 max',
        new Timestamp({ t: 0xffff_ffff, i: 0 }),
        new Timestamp({ t: 0x7fff_ffff, i: 0xffff_ffff }),
        1
      ],
      [
        'the same uint32 max value',
        new Timestamp({ t: 0xffff_ffff, i: 0xffff_ffff }),
        new Timestamp({ t: 0xffff_ffff, i: 0xffff_ffff }),
        0
      ]
    ];

    for (const [name, a, b, expected] of table) {
      context(`when comparing ${name}`, () => {
        it('compare() returns the order', () => {
          expect(a.compare(b)).to.equal(expected);
        });

        it('the comparison methods agree with compare()', () => {
          expect(a.equals(b)).to.equal(expected === 0);
          expect(a.eq(b)).to.equal(expected === 0);
          expect(a.notEquals(b)).to.equal(expected !== 0);
          expect(a.neq(b)).to.equal(expected !== 0);
          expect(a.ne(b)).to.equal(expected !== 0);
          expect(a.lessThan(b)).to.equal(expected < 0);
          expect(a.lt(b)).to.equal(expected < 0);
          expect(a.lessThanOrEqual(b)).to.equal(expected <= 0);
          expect(a.lte(b)).to.equal(expected <= 0);
          expect(a.le(b)).to.equal(expected <= 0);
          expect(a.greaterThan(b)).to.equal(expected > 0);
          expect(a.gt(b)).to.equal(expected > 0);
          expect(a.greaterThanOrEqual(b)).to.equal(expected >= 0);
          expect(a.gte(b)).to.equal(expected >= 0);
          expect(a.ge(b)).to.equal(expected >= 0);
        });
      });
    }

    it('compares with any Timestamp-shaped object through its t and i', () => {
      const timestamp = new Timestamp({ t: 5, i: 7 });
      const fromOtherBson = (t: number, i: number) =>
        ({ _bsontype: 'Timestamp', t, i }) as unknown as Timestamp;

      expect(timestamp.compare(fromOtherBson(5, 7))).to.equal(0);
      expect(timestamp.equals(fromOtherBson(5, 7))).to.be.true;
      expect(timestamp.compare(fromOtherBson(5, 8))).to.equal(-1);
      expect(timestamp.compare(fromOtherBson(4, 9))).to.equal(1);
      expect(timestamp.greaterThan(fromOtherBson(5, 6))).to.be.true;
    });

    it('throws when compared with something that is not a Timestamp', () => {
      const timestamp = new Timestamp({ t: 1, i: 1 });
      // @ts-expect-error: only a Timestamp can be compared with a Timestamp
      expect(() => timestamp.compare(new BSON.Long(1, 1, true))).to.throw(BSON.BSONError);
      // @ts-expect-error: only a Timestamp can be compared with a Timestamp
      expect(() => timestamp.greaterThan(5)).to.throw(BSON.BSONError);
      // @ts-expect-error: only a Timestamp can be compared with a Timestamp
      expect(() => timestamp.equals(undefined)).to.throw(BSON.BSONError);
    });
  });

  describe('toBigInt() and toString()', () => {
    it('toBigInt() returns the unsigned 64 bits', () => {
      expect(new Timestamp({ t: 2, i: 3 }).toBigInt()).to.equal((2n << 32n) | 3n);
      expect(new Timestamp({ t: 0xffff_ffff, i: 0xffff_ffff }).toBigInt()).to.equal(
        0xffff_ffff_ffff_ffffn
      );
    });

    it('toString() supports a radix', () => {
      const timestamp = new Timestamp({ t: 0xffff_ffff, i: 0xffff_ffff });
      expect(timestamp.toString(16)).to.equal('ffffffffffffffff');
      expect(timestamp.toString(2)).to.equal('1'.repeat(64));
    });

    it('toString() throws on a radix outside of 2-36', () => {
      expect(() => new Timestamp({ t: 1, i: 1 }).toString(1)).to.throw(BSON.BSONError);
      expect(() => new Timestamp({ t: 1, i: 1 }).toString(37)).to.throw(BSON.BSONError);
    });
  });

  describe('static fromBits()', () => {
    it('takes the low bits as i and the high bits as t', () => {
      const timestamp = Timestamp.fromBits(2, 1);
      expect(timestamp.t).to.equal(1);
      expect(timestamp.i).to.equal(2);
    });

    it('accepts the uint32 max for both', () => {
      const timestamp = Timestamp.fromBits(0xffff_ffff, 0xffff_ffff);
      expect(timestamp.toBigInt()).to.equal(0xffff_ffff_ffff_ffffn);
    });

    it('throws on a negative value', () => {
      expect(() => Timestamp.fromBits(-1, 0)).to.throw(BSON.BSONError);
      expect(() => Timestamp.fromBits(0, -1)).to.throw(BSON.BSONError);
    });
  });

  describe('static fromString()', () => {
    it('parses a decimal string', () => {
      const timestamp = Timestamp.fromString('4294967297', 10);
      expect(timestamp.t).to.equal(1);
      expect(timestamp.i).to.equal(1);
    });

    it('parses the uint64 max in decimal and in hex', () => {
      expect(Timestamp.fromString('18446744073709551615', 10).toBigInt()).to.equal(
        0xffff_ffff_ffff_ffffn
      );
      expect(Timestamp.fromString('ffffffffffffffff', 16).toBigInt()).to.equal(
        0xffff_ffff_ffff_ffffn
      );
    });

    it('round trips with toString() for a radix', () => {
      const timestamp = new Timestamp({ t: 0x8000_0000, i: 0x1234_5678 });
      for (const radix of [2, 8, 10, 16, 36]) {
        expect(Timestamp.fromString(timestamp.toString(radix), radix).equals(timestamp)).to.be.true;
      }
    });
  });

  describe('serialization', () => {
    const inputs = [
      { t: 0, i: 0 },
      { t: 1, i: 2 },
      { t: 0x7fff_ffff, i: 0x7fff_ffff },
      { t: 0x8000_0000, i: 0x8000_0000 },
      { t: 0xffff_ffff, i: 0xffff_ffff }
    ];

    for (const input of inputs) {
      it(`round trips { t: ${input.t}, i: ${input.i} } through BSON and EJSON`, () => {
        const timestamp = new Timestamp(input);
        const bytes = BSON.serialize({ a: timestamp });
        expect(BSON.calculateObjectSize({ a: timestamp })).to.equal(bytes.byteLength);
        const roundTripped = BSON.deserialize(bytes).a;
        expect(roundTripped).to.be.instanceOf(Timestamp);
        expect(roundTripped.t).to.equal(input.t);
        expect(roundTripped.i).to.equal(input.i);

        const ejson = BSON.EJSON.stringify({ a: timestamp }, { relaxed: false });
        const parsed = BSON.EJSON.parse(ejson, { relaxed: false }).a;
        expect(parsed).to.be.instanceOf(Timestamp);
        expect(parsed.equals(timestamp)).to.be.true;
      });
    }

    it('serializes the same bytes as the equivalent bigint', () => {
      const timestamp = new Timestamp({ t: 0x8000_0001, i: 0xffff_fffe });
      const fromBigInt = new Timestamp(0x8000_0001_ffff_fffen);
      expect(BSON.serialize({ a: timestamp })).to.deep.equal(BSON.serialize({ a: fromBigInt }));
    });

    it('serializes an object that has t and i', () => {
      const duck = {
        _bsontype: 'Timestamp',
        [BSON_VERSION_SYMBOL]: BSON_MAJOR_VERSION,
        t: 1,
        i: 2
      };
      expect(BSON.EJSON.serialize({ a: duck }, { relaxed: false })).to.deep.equal({
        a: { $timestamp: { t: 1, i: 2 } }
      });
    });
  });

  describe('new Timestamp()', () => {
    describe('with a bigint', () => {
      it('accepts the bounds of a uint64', () => {
        expect(new Timestamp(0n).toBigInt()).to.equal(0n);
        expect(new Timestamp(0xffff_ffff_ffff_ffffn).toBigInt()).to.equal(0xffff_ffff_ffff_ffffn);
      });

      it('reads a negative bigint as unsigned bits, like a signed Long', () => {
        expect(new Timestamp(-1n).toBigInt()).to.equal(0xffff_ffff_ffff_ffffn);
        expect(new Timestamp(-1n).toExtendedJSON()).to.deep.equal({
          $timestamp: { t: 0xffff_ffff, i: 0xffff_ffff }
        });
        expect(new Timestamp(-1n).toBigInt()).to.equal(
          new Timestamp(BSON.Long.fromNumber(-1)).toBigInt()
        );
      });

      it('accepts the int64 minimum', () => {
        expect(new Timestamp(-0x8000_0000_0000_0000n).toBigInt()).to.equal(0x8000_0000_0000_0000n);
      });

      it('reads the signed result of getBigInt64 as the same Timestamp as getBigUint64', () => {
        const bytes = new Uint8Array([0x01, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x80]);
        const view = new DataView(bytes.buffer);
        expect(new Timestamp(view.getBigInt64(0, true)).toBigInt()).to.equal(
          new Timestamp(view.getBigUint64(0, true)).toBigInt()
        );
      });

      it('throws on a bigint below the int64 minimum', () => {
        expect(() => new Timestamp(-0x8000_0000_0000_0000n - 1n)).to.throw(
          BSON.BSONError,
          /between -2\^63 and 2\^64 - 1/
        );
      });

      it('throws on a bigint above the uint64 max', () => {
        expect(() => new Timestamp(0xffff_ffff_ffff_ffffn + 1n)).to.throw(
          BSON.BSONError,
          /between -2\^63 and 2\^64 - 1/
        );
      });
    });

    it('reads a signed Long as unsigned bits', () => {
      expect(new Timestamp(BSON.Long.fromNumber(-1)).toBigInt()).to.equal(0xffff_ffff_ffff_ffffn);
    });

    it('accepts { t, i } object as input', () => {
      const input = { t: 89, i: 144 };
      const timestamp = new BSON.Timestamp(input);
      expect(timestamp.toExtendedJSON()).to.deep.equal({ $timestamp: input });
    });

    it('accepts timestamp object as input', () => {
      const input = new BSON.Timestamp({ t: 89, i: 144 });
      const timestamp = new BSON.Timestamp(input);
      expect(timestamp.toExtendedJSON()).to.deep.equal({ $timestamp: { t: input.t, i: input.i } });
    });

    it('truncates a fractional t and i', () => {
      const timestamp = new BSON.Timestamp({ t: 1.5, i: 2.9 });
      expect(timestamp.t).to.equal(1);
      expect(timestamp.i).to.equal(2);
      expect(timestamp.toBigInt()).to.equal((1n << 32n) | 2n);
      expect(timestamp.toString()).to.equal(((1n << 32n) | 2n).toString());
      expect(BSON.deserialize(BSON.serialize({ a: timestamp })).a.equals(timestamp)).to.be.true;
    });

    it('accepts { t, i } object as input and coerce to integer', () => {
      const input = { t: new BSON.Int32(89), i: new BSON.Int32(144) };
      // @ts-expect-error We do not advertise support for Int32 in the constructor of Timestamp
      const timestamp = new BSON.Timestamp(input);
      expect(timestamp.toExtendedJSON()).to.deep.equal({ $timestamp: { t: 89, i: 144 } });
    });

    describe('validation cases', () => {
      const table = [
        {
          title: 'throws when t is an object that is not an Int32',
          test: () =>
            // @ts-expect-error: testing bad input
            new Timestamp({
              t: {
                // Adding a valueOf function here to make sure number-like object still error.
                valueOf() {
                  return 2;
                }
              },
              i: 2
            }),
          message: /must provide t as a number/
        },
        {
          title: 'throws when i is an object that is not an Int32',
          test: () =>
            // @ts-expect-error: testing bad input
            new Timestamp({
              t: 2,
              i: {
                // Adding a valueOf function here to make sure number-like object still error.
                valueOf() {
                  return 2;
                }
              }
            }),
          message: /must provide i as a number/
        },
        {
          title: 'throws when t is not a number',
          test: () =>
            // @ts-expect-error: testing bad input
            new Timestamp({ t: true, i: 2 }),
          message: /must provide t as a number/
        },
        {
          title: 'throws when i is not a number',
          test: () =>
            // @ts-expect-error: testing bad input
            new Timestamp({ t: 2, i: true }),
          message: /must provide i as a number/
        },
        {
          title: 'throws when t is negative',
          test: () => new Timestamp({ t: -2, i: 2 }),
          message: /must provide a positive t/
        },
        {
          title: 'throws when i is negative',
          test: () => new Timestamp({ t: 2, i: -2 }),
          message: /must provide a positive i/
        },
        {
          title: 'throws when t is above uint32 max',
          test: () => new Timestamp({ t: 0xffff_ffff + 1, i: 2 }),
          message: /must provide t equal or less than uint32 max/
        },
        {
          title: 'throws when i is above uint32 max',
          test: () => new Timestamp({ t: 2, i: 0xffff_ffff + 1 }),
          message: /must provide i equal or less than uint32 max/
        },
        {
          title: 'throws when two numbers are passed as arguments',
          // @ts-expect-error: testing bad inputs
          test: () => new Timestamp(2, 3),
          message: /can only be constructed with/
        },
        {
          title: 'throws on a completely unsupported input',
          // @ts-expect-error: testing bad inputs, symbol is arbitrary here
          test: () => new Timestamp(Symbol('a')),
          message: /can only be constructed with/
        }
      ];

      for (const { title, test, message } of table) {
        it(title, () => {
          expect(test).to.throw(message);
        });
      }
    });
  });
});
