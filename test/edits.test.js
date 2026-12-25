import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followEdits } from '../src/edits.js';

const START = '{ "a": "one", "b": "one" }';

test('the agent\'s own edits explain the file, whatever its spacing', () => {
  const edits = followEdits(START);
  edits.asked('1', { old_string: '"one"', new_string: '"$&two"' });
  edits.answered('1', true);
  edits.asked('2', { old_string: '"b": "one"', new_string: '"b": "three"' });
  edits.answered('2', true);
  assert.ok(edits.explains('{ "a": "$&two", "b": "three" }'));
  assert.ok(edits.explains('{"a":"$&two","b":"three"}'));
  assert.ok(!edits.explains('{ "a": "$&two", "b": "four" }'));
});

test('replace_all reaches every match, and a failed edit none', () => {
  const edits = followEdits(START);
  edits.asked('1', { old_string: 'one', new_string: 'two', replace_all: true });
  edits.asked('2', { old_string: 'two', new_string: 'three' });
  edits.answered('1', true);
  edits.answered('2', false);
  assert.ok(edits.explains('{ "a": "two", "b": "two" }'));
});

test('the strings an edit really matched win over the ones it asked for', () => {
  const edits = followEdits('{ "a": "it’s" }');
  edits.asked('1', { old_string: "it's", new_string: "it's not" });
  edits.answered('1', true, { oldString: 'it’s', newString: 'it’s not' });
  assert.ok(edits.explains('{ "a": "it’s not" }'));
});

test('an edit with no answer may have landed or not', () => {
  const edits = followEdits(START);
  edits.asked('1', { old_string: '"b": "one"', new_string: '"b": "two"' });
  assert.ok(edits.explains(START));
  assert.ok(edits.explains('{ "a": "one", "b": "two" }'));
  assert.ok(!edits.explains('{ "a": "two", "b": "two" }'));
});
