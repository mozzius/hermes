/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// RUN: %hermes -O %s | %FileCheck --match-full-lines %s
// RUN: %hermes -O0 %s | %FileCheck --match-full-lines %s
// RUN: %shermes -exec %s | %FileCheck --match-full-lines %s

// Adding elements to an ordinary array skips the prototype chain while nothing
// in it can have elements. Check that a change to the chain is observed, also
// in the middle of filling an array, when the check has already passed.

print('fill');
// CHECK-LABEL: fill

// Fill Array(n) with an index that is not a constant. Call `hook` before
// storing element `at`.
function fill(n, at, hook) {
  var arr = Array(n);
  for (var i = 0; i < n; ++i) {
    if (i === at)
      hook(arr);
    arr[i] = i;
  }
  return arr;
}
// \return the own elements of `arr`, with '-' for a hole, and its length. This
// must not add elements to an array, since the prototype may have a setter.
function show(arr) {
  var res = '';
  for (var i = 0; i < arr.length; ++i) {
    res += (i ? ',' : '') +
        (Object.prototype.hasOwnProperty.call(arr, i) ? arr[i] : '-');
  }
  return res + ' length ' + arr.length;
}
function nothing() {}

print(show(fill(5, 0, nothing)));
// CHECK-NEXT: 0,1,2,3,4 length 5
print(show(Array(3)), show(new Array(3)), show(Array(0)));
// CHECK-NEXT: -,-,- length 3 -,-,- length 3  length 0

// Not in order, and past the end.
var arr = Array(6);
[4, 1, 5, 8].forEach(function (i) { arr[i] = i; });
print(show(arr));
// CHECK-NEXT: -,1,-,-,4,5,-,-,8 length 9
arr = Array(4);
for (var i = 3; i >= 0; --i)
  arr[i] = i;
print(show(arr));
// CHECK-NEXT: 0,1,2,3 length 4
arr = [];
for (var i = 0; i < 6; ++i)
  arr[i] = i;
print(show(arr));
// CHECK-NEXT: 0,1,2,3,4,5 length 6

// Storage that starts with room for the elements, and storage that does not.
[1, 255, 256, 257, 1000].forEach(function (n) {
  var arr = fill(n, 0, nothing);
  var sum = 0;
  for (var i = 0; i < n; ++i)
    sum += arr[i];
  print(n, arr.length, Object.keys(arr).length, sum === n * (n - 1) / 2);
});
// CHECK-NEXT: 1 1 1 true
// CHECK-NEXT: 255 255 255 true
// CHECK-NEXT: 256 256 256 true
// CHECK-NEXT: 257 257 257 true
// CHECK-NEXT: 1000 1000 1000 true
[2.5, -1, NaN, 4294967296].forEach(function (n) {
  try {
    print(Array(n).length);
  } catch (e) {
    print(e.name);
  }
});
// CHECK-NEXT: RangeError
// CHECK-NEXT: RangeError
// CHECK-NEXT: RangeError
// CHECK-NEXT: RangeError
// The room is not observable.
arr = Array(8);
print(0 in arr, Object.keys(arr).length, arr.concat([1]).length, arr.indexOf());
// CHECK-NEXT: false 0 9 -1
arr[20] = 20;
print(Object.keys(arr).join(), arr.length);
// CHECK-NEXT: 20 21
arr = Array(8);
arr.push(1);
print(Object.keys(arr).join(), arr.length);
// CHECK-NEXT: 8 9
arr = Array(8);
arr.length = 2;
arr[0] = 0;
arr[2] = 2;
print(show(arr));
// CHECK-NEXT: 0,-,2 length 3

// Values that need an allocation to be stored in some configurations.
arr = Array(3);
for (var i = 0; i < 3; ++i)
  arr[i] = i + 0.1;
print(show(arr));
// CHECK-NEXT: 0.1,1.1,2.1 length 3

print('setter');
// CHECK-LABEL: setter

var sets = '';
var accessor = {
  configurable: true,
  get: function () { return 'inherited'; },
  set: function (value) { sets += '<' + value + '>'; },
};
[Array.prototype, Object.prototype].forEach(function (proto) {
  sets = '';
  print(show(fill(5, 2, function () {
    Object.defineProperty(proto, 3, accessor);
  })), 'sets', sets);
  // It stays in effect for new arrays, until it is removed.
  print(show(fill(5, 0, nothing)), 'sets', sets);
  delete proto[3];
  print(show(fill(5, 0, nothing)), 'sets', sets);
});
// CHECK-NEXT: 0,1,2,-,4 length 5 sets <3>
// CHECK-NEXT: 0,1,2,-,4 length 5 sets <3><3>
// CHECK-NEXT: 0,1,2,3,4 length 5 sets <3><3>
// CHECK-NEXT: 0,1,2,-,4 length 5 sets <3>
// CHECK-NEXT: 0,1,2,-,4 length 5 sets <3><3>
// CHECK-NEXT: 0,1,2,3,4 length 5 sets <3><3>

print('read-only');
// CHECK-LABEL: read-only

// An inherited element that is not writable refuses the assignment, and one
// that is writable does not.
[Array.prototype, Object.prototype].forEach(function (proto) {
  print(show(fill(5, 2, function () {
    Object.defineProperty(
        proto, 3, {value: 'inherited', writable: false, configurable: true});
  })));
  delete proto[3];
  print(show(fill(5, 2, function () { proto[3] = 'inherited'; })));
  delete proto[3];
  Array.prototype.length = 0;
  print(show(fill(5, 0, nothing)));
});
// CHECK-NEXT: 0,1,2,-,4 length 5
// CHECK-NEXT: 0,1,2,3,4 length 5
// CHECK-NEXT: 0,1,2,3,4 length 5
// CHECK-NEXT: 0,1,2,-,4 length 5
// CHECK-NEXT: 0,1,2,3,4 length 5
// CHECK-NEXT: 0,1,2,3,4 length 5

print('prototype');
// CHECK-LABEL: prototype

// The prototype of the array that is filled changes.
sets = '';
print(show(fill(5, 2, function (arr) {
  Object.setPrototypeOf(arr, Object.defineProperty([], 3, accessor));
})), 'sets', sets);
// CHECK-NEXT: 0,1,2,-,4 length 5 sets <3>
print(Array.prototype.slice.call(fill(3, 1, function (arr) {
  Object.setPrototypeOf(arr, null);
})).join());
// CHECK-NEXT: 0,1,2

// A Proxy after Array.prototype.
var log = '';
print(show(fill(4, 2, function () {
  Object.setPrototypeOf(Array.prototype, new Proxy(Object.prototype, {
    set: function (target, key, value, receiver) {
      log += '<' + key + '>';
      return Reflect.set(target, key, value, receiver);
    },
  }));
})));
Object.setPrototypeOf(Array.prototype, Object.prototype);
// CHECK-NEXT: 0,1,2,3 length 4
print(log);
// CHECK-NEXT: <2><3>

print('array');
// CHECK-LABEL: array

// The array itself refuses new elements.
print(show(fill(4, 2, function (arr) { Object.preventExtensions(arr); })));
// CHECK-NEXT: 0,1,-,- length 4
print(show(fill(4, 2, function (arr) { Object.freeze(arr); })));
// CHECK-NEXT: 0,1,-,- length 4
arr = [0, 1];
Object.defineProperty(arr, 'length', {writable: false});
for (var i = 2; i < 4; ++i)
  arr[i] = i;
print(show(arr));
// CHECK-NEXT: 0,1 length 2
// It becomes sparse.
arr = fill(4, 2, function (arr) { arr[50000000] = 'far'; });
print(arr[1], arr[2], arr[3], arr[50000000], arr.length);
// CHECK-NEXT: 1 2 3 far 50000001

// Array.prototype itself, and a subclass.
Array.prototype[0] = 'own';
print([][0], Array.prototype.length);
// CHECK-NEXT: own 1
Array.prototype.length = 0;
class Sub extends Array {}
var sub = new Sub(3);
for (var i = 0; i < 3; ++i)
  sub[i] = i;
print(show(sub), sub instanceof Sub);
// CHECK-NEXT: 0,1,2 length 3 true
Object.defineProperty(Sub.prototype, 1, accessor);
sets = '';
sub = new Sub(3);
for (var i = 0; i < 3; ++i)
  sub[i] = i;
print(show(sub), 'sets', sets);
// CHECK-NEXT: 0,-,2 length 3 sets <1>
