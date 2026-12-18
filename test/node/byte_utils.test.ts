import { types, inspect } from 'node:util';
import { expect } from 'chai';
import { isBufferOrUint8Array } from './tools/utils';
import { Binary } from '../../src';
import { ByteUtils } from '../../src/utils/byte_utils';
import { nodeJsByteUtils } from '../../src/utils/node_byte_utils';
import { webByteUtils } from '../../src/utils/web_byte_utils';
import * as sinon from 'sinon';
import { loadCJSModuleBSON, loadReactNativeCJSModuleBSON, loadESModuleBSON } from '../load_bson';
import * as crypto from 'node:crypto';
import { utf8WebPlatformSpecTests } from './data/utf8_wpt_error_cases';

type ByteUtilTest<K extends keyof ByteUtils> = {
  name: string;
  inputs: Parameters<ByteUtils[K]> | (() => Parameters<ByteUtils[K]>);
  expectation: (result: {
    web: boolean;
    output: ReturnType<ByteUtils[K]> | null;
    error: Error | null;
    inputs: Parameters<ByteUtils[K]>;
  }) => void;
};

const isNode14OrLower = (() => {
  let [majorVersion] = process.version.split('.');
  majorVersion = majorVersion.slice(1); // drop 'v'
  return Number.parseInt(majorVersion, 10) <= 14;
})();

const isNode19OrHigher = (() => {
  let [majorVersion] = process.version.split('.');
  majorVersion = majorVersion.slice(1); // drop 'v'
  return Number.parseInt(majorVersion, 10) >= 19;
})();

const testArrayBuffer = new ArrayBuffer(8);

const isUint8ArrayTests: ByteUtilTest<'isUint8Array'>[] = [
  {
    name: 'should detect Uint8Array',
    inputs: [new Uint8Array()],
    expectation({ output }) {
      expect(output).to.be.true;
    }
  },
  {
    name: 'should detect Buffer',
    inputs: [Buffer.alloc(0)],
    expectation({ output }) {
      expect(output).to.be.true;
    }
  },
  {
    name: 'should return false for non-Uint8Array values',
    inputs: ['hello'],
    expectation({ output }) {
      expect(output).to.be.false;
    }
  }
];

const toLocalBufferTypeTests: ByteUtilTest<'toLocalBufferType'>[] = [
  {
    name: 'should transform to local type',
    inputs: [new Uint8Array()],
    expectation({ web, output }) {
      if (web) {
        expect(types.isUint8Array(output), 'expected output to be a Uint8Array').to.be.true;
      } else {
        expect(Buffer.isBuffer(output), 'expected output to be a Buffer').to.be.true;
      }
    }
  },
  {
    name: 'should account for the input view byteLength and byteOffset',
    inputs: [new Uint8Array(testArrayBuffer, 1, 3)],
    expectation({ web, output, error }) {
      expect(error).to.be.null;
      if (web) {
        expect(types.isUint8Array(output), 'expected output to be a Uint8Array').to.be.true;
      } else {
        expect(Buffer.isBuffer(output), 'expected output to be a Buffer').to.be.true;
      }
      expect(output).to.have.property('byteLength', 3);
      expect(output).to.have.property('byteOffset', 1);
    }
  },
  ...[
    Uint8Array,
    Int8Array,
    Uint8ClampedArray,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array
  ].map(TypedArray => {
    return {
      name: `should create view if input is typed array ${TypedArray.name}`,
      inputs: [new TypedArray(testArrayBuffer)],
      expectation({ output, error }) {
        expect(error).to.be.null;
        expect(
          isBufferOrUint8Array(output),
          `expected output to be instanceof buffer or uint8Array`
        ).to.be.true;
        expect(output).to.have.property('byteLength', testArrayBuffer.byteLength);
      }
    } as ByteUtilTest<'toLocalBufferType'>;
  }),
  ...[0, 12, -1, '', 'foo', null, undefined, ['list'], {}, /x/].map(item => {
    return {
      name: `should throw if input is ${typeof item}: ${inspect(item)}`,
      inputs: [item],
      expectation({ output, error }) {
        expect(output).to.be.null;
        expect(error).to.have.property('name', 'BSONError');
      }
    } as ByteUtilTest<'toLocalBufferType'>;
  })
];
const allocateTests: ByteUtilTest<'allocate'>[] = [
  {
    name: 'should return a byteArray with byteLength equal to size',
    inputs: [3],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 3);
      output?.set([1, 2, 3], 0);
      expect([...(output ?? [])]).to.deep.equal([1, 2, 3]);
    }
  },
  {
    name: 'should throw if argument is invalid size',
    inputs: [-1],
    expectation({ error }) {
      expect(error).to.have.property('name', 'RangeError');
    }
  },
  {
    name: 'should throw if no argument is supplied',
    // @ts-expect-error: testing bad input
    inputs: [],
    expectation({ error }) {
      expect(error).to.have.property('name', 'TypeError');
    }
  },
  {
    name: 'should throw if invalid typed argument is supplied',
    // @ts-expect-error: testing bad input
    inputs: ['abc'],
    expectation({ error }) {
      expect(error).to.have.property('name', 'TypeError');
    }
  },
  {
    name: 'should handle zero sized allocation',
    inputs: [0],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
    }
  }
];
const equalsTests: ByteUtilTest<'equals'>[] = [
  {
    name: 'should return true for zero sized buffers',
    inputs: [new Uint8Array(), new Uint8Array()],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.true;
    }
  },
  {
    name: 'should return true for equal buffers',
    inputs: [Uint8Array.from([1, 2, 3]), Uint8Array.from([1, 2, 3])],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.true;
    }
  },
  {
    name: 'should return true for different Buffer instances whose contents are equal',
    inputs: [Uint8Array.from([1, 2, 3]), Buffer.from([1, 2, 3])],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.true;
    }
  },
  {
    name: 'should return false for buffers with a different length',
    inputs: [Uint8Array.from([1, 2]), Uint8Array.from([1, 2, 3])],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.false;
    }
  },
  {
    name: 'should return false for buffers with different content',
    inputs: [Uint8Array.from([1, 2, 3]), Uint8Array.from([1, 2, 4])],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.false;
    }
  }
];
const fromNumberArrayTests: ByteUtilTest<'fromNumberArray'>[] = [
  {
    name: 'should construct a buffer from an array with numbers',
    inputs: [[1, 2, 3]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([1, 2, 3]));
    }
  },
  {
    name: 'should construct an empty buffer from an empty array',
    inputs: [[]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
    }
  }
];
const fromBase64Tests: ByteUtilTest<'fromBase64'>[] = [
  {
    name: 'should create buffer from base64 input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8').toString('base64')],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8'));
    }
  },
  {
    name: 'should return empty buffer for empty string input',
    inputs: [''],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
    }
  }
];
const toUTF8Tests: ByteUtilTest<'toUTF8'>[] = [
  {
    name: 'should create buffer from utf8 input',
    inputs: ['hello world!'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('hello world!', 'utf8'));
    }
  },
  {
    name: 'should return empty buffer for empty string input',
    inputs: [''],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
    }
  }
];
const toBase64Tests: ByteUtilTest<'toBase64'>[] = [
  {
    name: 'should create base64 string from buffer input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8')],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8').toString('base64'));
    }
  },
  {
    name: 'should return empty string for empty buffer input',
    inputs: [Buffer.alloc(0)],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.a('string').with.lengthOf(0);
    }
  }
];
const fromHexTests: ByteUtilTest<'fromHex'>[] = [
  {
    name: 'should create buffer from hex input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8').toString('hex')],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8'));
    }
  },
  {
    name: 'should return empty buffer for empty string input',
    inputs: [''],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
    }
  },
  {
    name: 'should use leading valid hex characters',
    inputs: ['abxxcd'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abxxcd', 'hex'));
      expect(output).to.deep.equal(Buffer.from('ab', 'hex'));
    }
  },
  {
    name: 'should slice input strings down to nearest even length (len: 1)',
    inputs: ['a'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('a', 'hex'));
      expect(output).to.deep.equal(Buffer.alloc(0));
      expect(output).to.have.property('byteLength', 0);
    }
  },
  {
    name: 'should slice input strings down to nearest even length (len: 5)',
    inputs: ['abcde'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abcde', 'hex'));
      expect(output).to.have.property('byteLength', 2);
      expect(output).to.have.property('0', 0xab);
      expect(output).to.have.property('1', 0xcd);
      expect(output).to.not.have.property('2');
    }
  },
  {
    name: 'should return empty buffer when no characters are valid hex',
    inputs: ['xxxx'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('xxxx', 'hex'));
      expect(output).to.have.property('byteLength', 0);
    }
  },
  {
    name: 'should ignore double digit hex subsequence that ends with invalid character',
    inputs: ['abcx'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abcx', 'hex'));
      expect(output).to.have.property('byteLength', 1);
      expect(output).to.have.property('0', 0xab);
    }
  },
  {
    name: 'should ignore double digit hex subsequence that starts with invalid character',
    inputs: ['abxc'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abxc', 'hex'));
      expect(output).to.have.property('byteLength', 1);
      expect(output).to.have.property('0', 0xab);
    }
  }
];
const toHexTests: ByteUtilTest<'toHex'>[] = [
  {
    name: 'should create hex string from buffer input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8')],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8').toString('hex'));
    }
  },
  {
    name: 'should return empty string for empty buffer input',
    inputs: [Buffer.alloc(0)],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.a('string').with.lengthOf(0);
    }
  }
];
const fromISO88591Tests: ByteUtilTest<'fromISO88591'>[] = [
  {
    name: 'should create buffer from ISO-8859-1 input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8').toString('latin1')],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8'));
    }
  },
  {
    name: 'should return empty buffer for empty string input',
    inputs: [''],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
    }
  }
];
const toISO88591Tests: ByteUtilTest<'toISO88591'>[] = [
  {
    name: 'should create latin1 string from buffer input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8')],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8').toString('latin1'));
    }
  },
  {
    name: 'should return empty string for empty buffer input',
    inputs: [Buffer.alloc(0)],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.a('string').with.lengthOf(0);
    }
  }
];
const encodeUTF8IntoTests: ByteUtilTest<'encodeUTF8Into'>[] = [
  {
    name: 'should insert utf8 bytes into buffer',
    inputs: [Buffer.alloc(7), 'abc\u{1f913}', 0],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(7);
      expect(inputs[0]).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8'));
    }
  },
  {
    name: 'should return 0 and not modify input buffer',
    inputs: [Uint8Array.from([2, 2]), '', 0],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(0);
      expect(inputs[0]).to.deep.equal(Uint8Array.from([2, 2]));
    }
  },
  {
    name: 'should insert replacement character bytes if string is not encodable',
    inputs: [Uint8Array.from({ length: 10 }, () => 2), '\u{1f913}'.slice(0, 1), 2],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[0]).to.have.property('2', 0xef);
      expect(inputs[0]).to.have.property('3', 0xbf);
      expect(inputs[0]).to.have.property('4', 0xbd);
      const backToString = Buffer.from(inputs[0].subarray(2, 5)).toString('utf8');
      const replacementCharacter = '\u{fffd}';
      expect(backToString).to.equal(replacementCharacter);
    }
  }
];

const fromUTF8Tests: ByteUtilTest<'fromUTF8'>[] = [
  {
    name: 'should create utf8 string from buffer input',
    inputs: [Buffer.from('abc\u{1f913}', 'utf8'), 0, 7, false],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from('abc\u{1f913}', 'utf8').toString('utf8'));
    }
  },
  {
    name: 'should return empty string for empty buffer input',
    inputs: [Buffer.alloc(0), 0, 1, false],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.be.a('string').with.lengthOf(0);
    }
  },
  {
    name: 'should insert replacement character fatal is false and string is invalid',
    inputs: [Buffer.from('616263f09fa4', 'hex'), 0, 7, false],
    expectation({ error, output }) {
      expect(error).to.not.exist;
      expect(output).to.equal('abc\uFFFD');
    }
  },
  ...utf8WebPlatformSpecTests.map(t => ({
    name: t.name,
    inputs: [Uint8Array.from(t.input), 0, t.input.length, true] as [
      buffer: Uint8Array,
      start: number,
      end: number,
      fatal: boolean
    ],
    expectation({ error }) {
      expect(error).to.match(/Invalid UTF-8 string in BSON document/i);
    }
  })),
  ...utf8WebPlatformSpecTests.map(t => {
    // A long string at an offset inside a larger buffer, with the invalid bytes at the end
    const prefix = Buffer.from('xx' + 'é'.repeat(40), 'utf8');
    const buffer = Buffer.concat([prefix, Uint8Array.from(t.input), Buffer.from('yy')]);
    return {
      name: `${t.name} (long string at an offset)`,
      inputs: [buffer, 2, buffer.length - 2, true] as [
        buffer: Uint8Array,
        start: number,
        end: number,
        fatal: boolean
      ],
      expectation({ error }) {
        expect(error).to.match(/Invalid UTF-8 string in BSON document/i);
      }
    };
  }),
  {
    name: 'should return a valid long string containing U+FFFD when fatal is true',
    inputs: [Buffer.from('xx' + 'é'.repeat(40) + '�' + 'a'.repeat(30) + 'yy'), 2, 115, true],
    expectation({ error, output }) {
      expect(error).to.be.null;
      expect(output).to.equal('é'.repeat(40) + '�' + 'a'.repeat(30));
    }
  }
];

const utf8ByteLengthTests: ByteUtilTest<'utf8ByteLength'>[] = [
  {
    name: 'should return zero for empty string',
    inputs: [''],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.equal(0);
    }
  },
  {
    name: 'should return zero for empty string',
    inputs: ['abc\u{1f913}'],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.equal(7);
    }
  }
];
const randomBytesTests: ByteUtilTest<'randomBytes'>[] = [
  {
    name: 'when byteLength is 0 returns zero byteLength buffer',
    inputs: [0],
    expectation({ output, error }) {
      expect(error, error?.message).to.be.null;
      expect(output).to.be.instanceOf(Uint8Array);
      expect(output).to.have.property('byteLength', 0);
    }
  },
  {
    name: 'when byteLength is non-zero positive integer returns buffer with input byteLength',
    inputs: [10],
    expectation({ output, error }) {
      expect(error, error?.message).to.be.null;
      expect(output).to.be.instanceOf(Uint8Array);
      expect(output).to.have.property('byteLength', 10);
    }
  },
  {
    name: 'when byteLength is negative throws an error',
    inputs: [-1],
    expectation({ output, error }) {
      expect(error?.name, error?.message).to.equal('RangeError');
      expect(output).to.not.exist;
    }
  },
  {
    name: 'when byteLength is beyond the supported length for arrays',
    inputs: [4294967296],
    expectation({ output, error }) {
      if (isNode19OrHigher) {
        // Node 19 on linux (not macos) throws a QuotaExceededError: The requested length exceeds 65,536 bytes
        // At least we can assert an Error is thrown
        expect(error).to.exist;
      } else {
        expect(error?.name, error?.message).to.equal('RangeError');
      }
      expect(output).to.not.exist;
    }
  }
];
const swap32Tests: ByteUtilTest<'swap32'>[] = [
  {
    name: 'swaps byte order in-place',
    inputs: () => [Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([4, 3, 2, 1, 8, 7, 6, 5]));
    }
  },
  {
    name: 'throws if buffer is not a multiple of 4 bytes',
    inputs: [Buffer.from([1, 2, 3])],
    expectation({ error }) {
      expect(error).to.be.instanceOf(RangeError);
    }
  }
];
const compareTests: ByteUtilTest<'compare'>[] = [
  {
    name: 'returns 0 for two equal arrays (same content)',
    inputs: [new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])],
    expectation({ output }) {
      expect(output).to.equal(0);
    }
  },
  {
    name: 'returns 0 when comparing the same buffer by reference',
    inputs: (() => {
      const buf = new Uint8Array([5, 6, 7]);
      return [buf, buf];
    })(),
    expectation({ output }) {
      expect(output).to.equal(0);
    }
  },
  {
    name: 'array a is lexicographically less than array b (first differing byte)',
    inputs: [new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])],
    expectation({ output }) {
      expect(output).to.equal(-1);
    }
  },
  {
    name: 'array a is lexicographically greater than array b (first differing byte)',
    inputs: [new Uint8Array([1, 2, 4]), new Uint8Array([1, 2, 3])],
    expectation({ output }) {
      expect(output).to.equal(1);
    }
  },
  {
    name: 'a is a strict prefix of b (a shorter, same starting bytes) -> a < b',
    inputs: [new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])],
    expectation({ output }) {
      expect(output).to.equal(-1);
    }
  },
  {
    name: 'b is a strict prefix of a (b shorter, same starting bytes) -> a > b',
    inputs: [new Uint8Array([1, 2, 3]), new Uint8Array([1, 2])],
    expectation({ output }) {
      expect(output).to.equal(1);
    }
  },
  {
    name: 'handles empty arrays',
    inputs: [new Uint8Array([]), new Uint8Array([])],
    expectation({ output }) {
      expect(output).to.equal(0);
    }
  }
];
const concatTests: ByteUtilTest<'concat'>[] = [
  {
    name: 'concatenates two non-empty arrays',
    inputs: [[new Uint8Array([1, 2]), new Uint8Array([3, 4])]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([1, 2, 3, 4]));
    }
  },
  {
    name: 'concatenates multiple arrays in order',
    inputs: [[new Uint8Array([1]), new Uint8Array([2, 3]), new Uint8Array([4, 5, 6])]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([1, 2, 3, 4, 5, 6]));
    }
  },
  {
    name: 'returns an empty Uint8Array when given an empty list',
    inputs: [[]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.have.property('byteLength', 0);
      expect(output).to.deep.equal(Buffer.from([]));
    }
  },
  {
    name: 'returns the same contents when given a single array',
    inputs: [[new Uint8Array([7, 8, 9])]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([7, 8, 9]));
    }
  },
  {
    name: 'handles concatenation with empty arrays inside the list',
    inputs: [
      [new Uint8Array([]), new Uint8Array([1, 2, 3]), new Uint8Array([]), new Uint8Array([4])]
    ],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([1, 2, 3, 4]));
    }
  },
  {
    name: 'result has correct total byteLength',
    inputs: [[new Uint8Array([1, 2]), new Uint8Array([3]), new Uint8Array([4, 5, 6])]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      // 2 + 1 + 3 = 6
      expect(output).to.have.property('byteLength', 6);
      expect(output).to.deep.equal(Buffer.from([1, 2, 3, 4, 5, 6]));
    }
  },
  {
    name: 'concatenates arrays with overlapping contents correctly',
    inputs: [[new Uint8Array([0, 0, 1]), new Uint8Array([1, 0, 0])]],
    expectation({ output, error }) {
      expect(error).to.be.null;
      expect(output).to.deep.equal(Buffer.from([0, 0, 1, 1, 0, 0]));
    }
  }
];
const copyTests: ByteUtilTest<'copy'>[] = [
  {
    name: 'should copy bytes from source to target buffer, with no offsets',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0])],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(5);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([1, 2, 3, 4, 5]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([0, 0, 1, 2, 3]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify high targetOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 10],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(0);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([0, 0, 0, 0, 0]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify negative targetOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), -1],
    expectation({ error }) {
      expect(error).to.match(/The value of "targetStart" is out of range/i);
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset and sourceOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, 1],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([0, 0, 2, 3, 4]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify undefined targetOffset and valid sourceOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), undefined, 1],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(4);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([2, 3, 4, 5, 0]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset and high sourceOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, 10],
    expectation({ error }) {
      expect(error).to.match(/The value of "sourceStart" is out of range/i);
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset and negative sourceOffset',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, -1],
    expectation({ error }) {
      expect(error).to.match(/The value of "sourceStart" is out of range/i);
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset, sourceOffset, and sourceEnd',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, 1, 3],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(2);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([0, 0, 2, 3, 0]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset, undefined sourceOffset, and valid sourceEnd',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, undefined, 3],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([0, 0, 1, 2, 3]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify undefined targetOffset, valid sourceOffset, and valid sourceEnd',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), undefined, 1, 3],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(2);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([2, 3, 0, 0, 0]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify undefined targetOffset, undefined sourceOffset, and valid sourceEnd',
    inputs: [
      Uint8Array.from([1, 2, 3, 4, 5]),
      Uint8Array.from([0, 0, 0, 0, 0]),
      undefined,
      undefined,
      3
    ],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([1, 2, 3, 0, 0]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset, valid sourceOffset, and high sourceEnd',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, 1, 10],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([0, 0, 2, 3, 4]));
    }
  },
  {
    name: 'should copy bytes from source to target buffer, specify valid targetOffset, valid sourceOffset, and negative sourceEnd',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([0, 0, 0, 0, 0]), 2, 1, -1],
    expectation({ error }) {
      expect(error).to.match(
        /The value of "sourceEnd" is out of range. It must be >= 0. Received -1/i
      );
    }
  },
  {
    name: 'should not copy bytes from source to empty target buffer',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([])],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(0);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([]));
    }
  },
  {
    name: 'should not copy bytes from empty source to target buffer',
    inputs: [Uint8Array.from([]), Uint8Array.from([1, 2, 3, 4, 5])],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(0);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([1, 2, 3, 4, 5]));
    }
  },
  {
    name: 'should copy bytes from source to smaller target buffer',
    inputs: [Uint8Array.from([1, 2, 3, 4, 5]), Uint8Array.from([6, 7, 8])],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([1, 2, 3]));
    }
  },
  {
    name: 'should copy bytes from smaller source to target buffer',
    inputs: [Uint8Array.from([1, 2, 3]), Uint8Array.from([6, 7, 8, 9, 10])],
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(3);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([1, 2, 3, 9, 10]));
    }
  },
  {
    name: 'should copy bytes from one buffer to itself',
    inputs: () => {
      const buf = Uint8Array.from([1, 2, 3, 4, 5]);
      return [buf, buf, 1, 2, 3];
    },
    expectation({ output, error, inputs }) {
      expect(error).to.be.null;
      expect(output).to.equal(1);
      expect(inputs[1]).to.deep.equal(Uint8Array.from([1, 3, 3, 4, 5]));
    }
  }
];

const utils = new Map([
  ['nodeJsByteUtils', nodeJsByteUtils],
  ['webByteUtils', webByteUtils]
]);

const table = new Map<keyof ByteUtils, ByteUtilTest<keyof ByteUtils>[]>([
  ['isUint8Array', isUint8ArrayTests],
  ['toLocalBufferType', toLocalBufferTypeTests],
  ['allocate', allocateTests],
  ['equals', equalsTests],
  ['fromNumberArray', fromNumberArrayTests],
  ['fromBase64', fromBase64Tests],
  ['toUTF8', toUTF8Tests],
  ['toBase64', toBase64Tests],
  ['fromHex', fromHexTests],
  ['toHex', toHexTests],
  ['fromISO88591', fromISO88591Tests],
  ['toISO88591', toISO88591Tests],
  ['encodeUTF8Into', encodeUTF8IntoTests],
  ['fromUTF8', fromUTF8Tests],
  ['utf8ByteLength', utf8ByteLengthTests],
  ['randomBytes', randomBytesTests],
  ['swap32', swap32Tests],
  ['compare', compareTests],
  ['concat', concatTests],
  ['copy', copyTests]
]);

describe('ByteUtils', () => {
  it('should be set to the nodeJsByteUtils when run on Node.js', () => {
    // The import at the top of our Mocha tests will always be the nodejs version
    // since the import will happen in an environment the defines a global Buffer
    expect(ByteUtils).to.equal(nodeJsByteUtils);
  });

  describe('toLocalBufferType special cases', () => {
    let objectProtoToStringSpy;
    beforeEach(() => {
      objectProtoToStringSpy = sinon.spy(Object.prototype, 'toString');
    });

    afterEach(() => {
      sinon.restore();
    });

    class MyArrayBufferWithNullishToStringTag extends ArrayBuffer {
      calls = 0;
      // @ts-expect-error: checking to see if we fallback to Object.prototype.toString
      get [Symbol.toStringTag]() {
        this.calls++;
        if (this.calls === 1) {
          return null;
        }
        return super[Symbol.toStringTag];
      }
    }

    class MyArrayBufferWithNormalToStringTag extends ArrayBuffer {
      calls = 0;
      get [Symbol.toStringTag]() {
        this.calls++;
        return super[Symbol.toStringTag];
      }
    }

    describe('nodejs', () => {
      it('should return input instance if it is already the correct type', () => {
        const nodejsBuffer = Buffer.from('abc', 'utf8');
        expect(nodeJsByteUtils.toLocalBufferType(nodejsBuffer)).to.equal(nodejsBuffer);
      });

      it('should create a view on a SharedArrayBuffer', function () {
        const arrayBufferIn = new SharedArrayBuffer(3);
        const bufferOut = nodeJsByteUtils.toLocalBufferType(arrayBufferIn);
        expect(bufferOut).to.be.an.instanceOf(Buffer);
        expect(bufferOut.buffer).to.equal(arrayBufferIn);
      });

      it('should use toStringTag getter defined on ArrayBuffer', () => {
        const input = new MyArrayBufferWithNormalToStringTag(0);
        const result = nodeJsByteUtils.toLocalBufferType(input);
        expect(Buffer.isBuffer(result), 'expected nodejs Buffer instance').to.be.true;
        expect(input.calls).to.equal(1);
        expect(objectProtoToStringSpy).to.not.have.been.called;
      });

      it('should attempt fallback to Object.prototype.toString call if toStringTag does not exist on ArrayBuffer', () => {
        const input = new MyArrayBufferWithNullishToStringTag(0);
        // @ts-expect-error: Checking a custom type that overrides toStringTag behavior
        const result = nodeJsByteUtils.toLocalBufferType(input);
        expect(Buffer.isBuffer(result), 'expected nodejs Buffer instance').to.be.true;
        expect(objectProtoToStringSpy).to.be.calledOnce;
      });
    });

    describe('web', () => {
      it('should return input instance if it is already the correct type', () => {
        const uint8array = new Uint8Array(8);
        expect(webByteUtils.toLocalBufferType(uint8array)).to.equal(uint8array);
      });

      it('should create a view on a SharedArrayBuffer', function () {
        const arrayBufferIn = new SharedArrayBuffer(3);
        const bufferOut = webByteUtils.toLocalBufferType(arrayBufferIn);
        expect(types.isUint8Array(bufferOut), 'expected Uint8Array instance').to.be.true;
        expect(bufferOut.buffer).to.equal(arrayBufferIn);
      });

      it('should use toStringTag getter defined on ArrayBuffer', () => {
        const input = new MyArrayBufferWithNormalToStringTag(0);
        const result = webByteUtils.toLocalBufferType(input);
        expect(types.isUint8Array(result), 'expected Uint8Array instance').to.be.true;
        expect(input.calls).to.equal(1);
        expect(objectProtoToStringSpy).to.not.have.been.called;
      });

      it('should attempt fallback to Object.prototype.toString call if toStringTag does not exist on ArrayBuffer', () => {
        const input = new MyArrayBufferWithNullishToStringTag(0);
        // @ts-expect-error: Checking a custom type that overrides toStringTag behavior
        const result = webByteUtils.toLocalBufferType(input);
        expect(types.isUint8Array(result), 'expected a Uint8Array instance').to.be.true;
        expect(objectProtoToStringSpy).to.be.calledOnce;
      });
    });
  });

  describe('fromUTF8 basic latin optimization', () => {
    afterEach(() => {
      sinon.restore();
    });

    context('Given a basic latin string', () => {
      it('should not invoke Buffer.toString', () => {
        const buffer = Buffer.from('abcdef', 'utf8');
        const spy = sinon.spy(buffer, 'toString');
        nodeJsByteUtils.fromUTF8(buffer, 0, 6, false);
        expect(spy).to.not.have.been.called;
      });

      it('should not invoke TextDecoder.decode', () => {
        const utf8Bytes = Buffer.from('abcdef', 'utf8');
        const buffer = new Uint8Array(utf8Bytes.buffer, utf8Bytes.byteOffset, utf8Bytes.byteLength);
        const spy = sinon.spy(TextDecoder.prototype, 'decode');
        webByteUtils.fromUTF8(buffer, 0, 6, false);
        expect(spy).to.not.have.been.called;
      });
    });
  });

  describe('randomBytes fallback case when crypto is not present', () => {
    describe('web', function () {
      let bsonWithNoCryptoCtx;
      let bsonWithNoCryptoMod;
      before(function () {
        const { context, exports } = loadCJSModuleBSON({
          crypto: null,
          // if we don't add a copy of Math here then we cannot spy on it for the test
          Math: {
            pow: Math.pow,
            floor: Math.floor,
            random: Math.random
          }
        });
        bsonWithNoCryptoCtx = context;
        bsonWithNoCryptoMod = exports;
      });

      after(function () {
        sinon.restore();
        bsonWithNoCryptoCtx = null;
        bsonWithNoCryptoMod = null;
      });

      it('UUID constructor will invoke Math.random 16 times', () => {
        const randomSpy = sinon.spy(bsonWithNoCryptoCtx.Math, 'random');
        new bsonWithNoCryptoMod.BSON.UUID();
        // 16 is the length of a UUID
        expect(randomSpy).to.have.callCount(16);
      });
    });

    describe('nodejs es module environment imports crypto', function () {
      let bsonImportedFromESMMod;

      beforeEach(async function () {
        const { exports } = await loadESModuleBSON();
        bsonImportedFromESMMod = exports;
      });

      after(function () {
        sinon.restore();
        bsonImportedFromESMMod = null;
      });

      it('UUID constructor will use crypto randomBytes', () => {
        const randomBytesSpy = sinon.spy(crypto, 'randomBytes');
        new bsonImportedFromESMMod.BSON.UUID();
        expect(randomBytesSpy).to.have.callCount(1);
      });
    });

    describe('react native environment when crypto is not present', function () {
      let bsonWithNoCryptoAndRNProductCtx;
      let bsonWithNoCryptoAndRNProductMod;
      let consoleWarnSpy;
      before(function () {
        const fakeConsole = {
          warn: () => {
            // ignore
          }
        };
        consoleWarnSpy = sinon.spy(fakeConsole, 'warn');
        const { context, exports } = loadReactNativeCJSModuleBSON({
          crypto: null,
          // if we don't add a copy of Math here then we cannot spy on it for the test
          Math: {
            pow: Math.pow,
            floor: Math.floor,
            random: Math.random
          },
          console: fakeConsole,
          navigator: { product: 'ReactNative' }
        });

        bsonWithNoCryptoAndRNProductCtx = context;
        bsonWithNoCryptoAndRNProductMod = exports;
      });

      after(function () {
        sinon.restore();
        bsonWithNoCryptoAndRNProductCtx = null;
        bsonWithNoCryptoAndRNProductMod = null;
      });

      it('a console warning is logged with a message about how to make crypto available', () => {
        expect(consoleWarnSpy).to.have.been.calledOnceWithExactly(
          'BSON: For React Native please polyfill crypto.getRandomValues, e.g. using: https://www.npmjs.com/package/react-native-get-random-values.'
        );
      });

      it('UUID constructor will invoke Math.random 16 times', () => {
        const randomSpy = sinon.spy(bsonWithNoCryptoAndRNProductCtx.Math, 'random');
        new bsonWithNoCryptoAndRNProductMod.BSON.UUID();
        // 16 is the length of a UUID
        expect(randomSpy).to.have.callCount(16);
      });
    });

    describe('react native uses vendored serialization', function () {
      let bsonWithNoCryptoAndRNProductMod;
      before(function () {
        const fakeConsole = {
          warn: () => {
            // ignore
          }
        };
        const { exports } = loadReactNativeCJSModuleBSON({
          crypto: null,
          // if we don't add a copy of Math here then we cannot spy on it for the test
          Math: {
            pow: Math.pow,
            floor: Math.floor,
            random: Math.random
          },
          console: fakeConsole,
          navigator: { product: 'ReactNative' }
        });

        bsonWithNoCryptoAndRNProductMod = exports;
      });

      after(function () {
        bsonWithNoCryptoAndRNProductMod = null;
      });

      it('successfully serializes UTF8 and Base 64', () => {
        const serialize = bsonWithNoCryptoAndRNProductMod.BSON.serialize;
        expect(() => {
          serialize({ text: '😀', binary: new Binary('1234').toString('base64') });
        }).to.not.throw;
      });
    });
  });

  for (const [byteUtilsName, byteUtils] of utils) {
    for (const [utility, tests] of table) {
      const maybeDescribe = isNode14OrLower && /base64/i.test(utility) ? describe.skip : describe;
      maybeDescribe(`${byteUtilsName}.${utility}()`, () => {
        for (const test of tests) {
          it(test.name, function () {
            expect(byteUtils).to.have.property(utility).that.is.a('function');
            let output = null;
            let error = null;
            const inputs: Parameters<ByteUtils[typeof utility]> =
              typeof test.inputs === 'function' ? test.inputs() : test.inputs;

            try {
              output = byteUtils[utility].call(null, ...inputs);
            } catch (thrownError) {
              error = thrownError;
            }

            if (error != null) {
              expect(output).to.be.null;
            }

            if (output != null) {
              expect(error).to.be.null;
            }

            test.expectation({
              web: byteUtilsName === 'webByteUtils',
              output,
              error,
              inputs
            });
          });
        }
      });
    }
  }
});
