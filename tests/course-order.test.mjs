import assert from 'node:assert/strict';
import { applyCourseOrder, canSortCourses, markOriginalIndex, moveItem, orderCourses, setPersonalOrder, setSharedOrder, sortsShared, usePersonalOrder } from '../src/modules/course-order.js';

const courses = ['a', 'b', 'c', 'd'].map(id => ({ id }));
assert.deepEqual(orderCourses(courses, ['c', 'a']).map(c => c.id), ['c', 'a', 'b', 'd']);
assert.deepEqual(moveItem(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
assert.deepEqual(moveItem(['a', 'b', 'c', 'd'], 3, 1), ['a', 'd', 'b', 'c']);

const semesters = markOriginalIndex([{ id: 's4', courses: courses.map(c => ({ ...c })) }]);
setSharedOrder({ s4: ['d', 'c', 'b', 'a'] });
assert.equal(applyCourseOrder(semesters), true);
assert.deepEqual(semesters[0].courses.map(c => c.id), ['d', 'c', 'b', 'a']);
// Member: thứ tự riêng đè thứ tự chung.
usePersonalOrder(true);
setPersonalOrder({ s4: ['b', 'a'] });
applyCourseOrder(semesters);
assert.deepEqual(semesters[0].courses.map(c => c.id), ['b', 'a', 'c', 'd']);
// Bỏ thứ tự riêng: về thứ tự chung.
setPersonalOrder({});
applyCourseOrder(semesters);
assert.deepEqual(semesters[0].courses.map(c => c.id), ['d', 'c', 'b', 'a']);
// Không phải Member thì không dùng thứ tự riêng.
usePersonalOrder(false);
setPersonalOrder({ s4: ['a'] });
applyCourseOrder(semesters);
assert.deepEqual(semesters[0].courses.map(c => c.id), ['d', 'c', 'b', 'a']);

assert.deepEqual(['admin', 'mod', 'member', 'user', 'guest'].map(canSortCourses), [true, true, true, false, false]);
assert.deepEqual(['admin', 'mod', 'member'].map(sortsShared), [true, true, false]);
console.log('course-order tests passed');
