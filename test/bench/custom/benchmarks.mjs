/* eslint-disable strict */
import { BSON } from '../../../lib/bson.mjs';

const ObjectId_isValid = {
  name: 'ObjectId_isValid',
  tags: ['alerting-benchmark', 'objectid'],
  benchmarks: [
    function objectid_isvalid_wrong_string_length() {
      BSON.ObjectId.isValid('a');
    },
    /** wrong character at the start, could be the most short circuited code path */
    function objectid_isvalid_invalid_hex_at_start() {
      BSON.ObjectId.isValid('g6e84ebdc96f4c0772f0cbbf');
    },
    /** wrong character at the end, could be the least short circuited code path */
    function objectid_isvalid_invalid_hex_at_end() {
      BSON.ObjectId.isValid('66e84ebdc96f4c0772f0cbbg');
    },
    function objectid_isvalid_valid_hex_string() {
      BSON.ObjectId.isValid('66e84ebdc96f4c0772f0cbbf');
    }
  ]
};

const Long_fromString = {
  name: 'Long_fromString',
  tags: ['long'],
  benchmarks: [
    function long_fromstring_short_decimal() {
      BSON.Long.fromString('123456');
    },
    function long_fromstring_max_decimal() {
      BSON.Long.fromString('9223372036854775807');
    },
    function long_fromstring_min_decimal() {
      BSON.Long.fromString('-9223372036854775808');
    },
    function long_fromstring_leading_zeros() {
      BSON.Long.fromString('000000000000000000123');
    },
    function long_fromstring_hex_unsigned() {
      BSON.Long.fromString('ffffffffffffffff', true, 16);
    }
  ]
};

// Add benchmarks here:
export const suites = [ObjectId_isValid, Long_fromString];
