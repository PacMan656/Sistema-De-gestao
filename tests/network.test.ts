import test from 'node:test';
import assert from 'node:assert/strict';
import { assignPort, networkLinksOf, resizeNetworkLinks } from '../src/shared/network.ts';

test('network points take free ports, keep existing links and read the first saved format', () => {
  const first = resizeNetworkLinks([{ port: 2, equipmentId: 7 }], 3, [1, 3]);
  assert.deepEqual(first.map(link => link.port), [2, 4, 5]);
  assert.equal(first[0].equipmentId, 7);
  assert.deepEqual(resizeNetworkLinks(first, 1, []), [first[0]]);
  assert.equal(resizeNetworkLinks([], 2, Array.from({ length: 47 }, (_, index) => index + 1))[1].port, null);
  assert.deepEqual(networkLinksOf({ networkPoints: 2, switchPorts: [9] }), [{ port: 9, equipmentId: null }, { port: null, equipmentId: null }]);
  assert.deepEqual(networkLinksOf({ networkLinks: [], networkPoints: 0, switchPorts: [] }), []);
});

test('assigning a port moves the equipment and creates missing points', () => {
  const links = [{ port: 1, equipmentId: 7 }, { port: 2, equipmentId: null }];
  assert.deepEqual(assignPort(links, 7, 2), [{ port: 1, equipmentId: null }, { port: 2, equipmentId: 7 }]);
  assert.deepEqual(assignPort(links, 8, 9), [...links, { port: 9, equipmentId: 8 }]);
  assert.deepEqual(assignPort(links, 7, null), [{ port: 1, equipmentId: null }, { port: 2, equipmentId: null }]);
});
