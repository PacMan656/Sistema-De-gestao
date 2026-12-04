import test from 'node:test';
import assert from 'node:assert/strict';
import { assignPort, confirmDevices, deviceKind, devicesMissingFrom, networkLinksOf, resizeNetworkLinks, sectorNetworkSchema } from '../src/shared/network.ts';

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

test('a scanned device is found by what disappears and is recorded on one point only', () => {
  const pc = { ip: '10.0.0.2', mac: 'AA-BB-CC-00-00-01', name: 'pc' };
  const printer = { ip: '10.0.0.3', mac: 'AA-BB-CC-00-00-02', name: '' };
  assert.deepEqual(devicesMissingFrom([pc, printer], [printer]), [pc]);
  const saved = confirmDevices([{ port: 1, equipmentId: 7, mac: pc.mac }, { port: 2, equipmentId: null, mac: printer.mac }], 9, [{ mac: pc.mac, equipmentId: 7 }]);
  assert.deepEqual(saved, [{ port: 1, equipmentId: null }, { port: 2, equipmentId: null, mac: printer.mac }, { port: 9, equipmentId: 7, mac: pc.mac }]);
  assert.deepEqual(confirmDevices(saved, 9, [{ mac: printer.mac, equipmentId: null }])[2], { port: 9, equipmentId: null, mac: printer.mac });
  assert.deepEqual(sectorNetworkSchema.parse({ networkLinks: saved }).networkLinks, saved);
  assert.equal(sectorNetworkSchema.safeParse({ networkLinks: [{ port: 1, equipmentId: null, mac: 'x' }] }).success, false);
});

test('a phone and the computer behind it share a port', () => {
  const phone = 'C0-74-AD-00-00-01', pc = 'AA-BB-CC-00-00-01';
  const links = confirmDevices([], 7, [{ mac: pc, equipmentId: null }, { mac: phone, equipmentId: 3 }]);
  assert.deepEqual(links, [{ port: 7, equipmentId: 3, mac: phone, extras: [{ equipmentId: null, mac: pc }] }]);
  const both = [{ port: 7, equipmentId: 3, extras: [{ equipmentId: 4, mac: pc }] }];
  assert.deepEqual(assignPort(both, 4, 8), [{ port: 7, equipmentId: 3 }, { port: 8, equipmentId: 4 }]);
  assert.deepEqual(assignPort(both, 3, null), [{ port: 7, equipmentId: 4, mac: pc }]);
  assert.deepEqual(sectorNetworkSchema.parse({ networkLinks: both }).networkLinks, both);
  assert.equal(sectorNetworkSchema.safeParse({ networkLinks: [...both, { port: 8, equipmentId: 4 }] }).success, false);
});

test('device type is guessed from the gateway, open services and manufacturer', () => {
  const device = { ip: '10.0.0.9', mac: 'AA-BB-CC-00-00-09', name: '' };
  assert.equal(deviceKind({ ...device, gateway: true, ports: [9100] }), 'Roteador principal');
  assert.equal(deviceKind({ ...device, ports: [9100] }), 'Impressora');
  assert.equal(deviceKind({ ...device, mac: 'C0-74-AD-00-00-09' }), 'Telefone');
  assert.equal(deviceKind(device), 'Desconhecido');
});
