import assert from 'node:assert/strict';
import test from 'node:test';
import { proofDetailsLabel } from '../src/components/common/ProofLogDrawer.js';

test('proof detail toggles are named by service and endpoint', () => {
  assert.equal(
    proofDetailsLabel({ serviceDisplayName: 'Inventory', httpMethod: 'GET', endpointPath: '/v1/items' }),
    'Details for Inventory: GET /v1/items',
  );
  // Same service and path, different method: names stay distinguishable.
  assert.notEqual(
    proofDetailsLabel({ serviceDisplayName: 'Inventory', httpMethod: 'GET', endpointPath: '/v1/items' }),
    proofDetailsLabel({ serviceDisplayName: 'Inventory', httpMethod: 'POST', endpointPath: '/v1/items' }),
  );
});
