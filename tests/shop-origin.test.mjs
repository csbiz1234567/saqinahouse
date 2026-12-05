import test from 'node:test';
import assert from 'node:assert/strict';
import {sameStorefrontOrigin} from '../server/shop-origin.js';

test('storefront POSTs require a matching HTTPS origin on an approved host', () => {
  for (const host of ['saqinahouse.com', 'saqina-house.vercel.app']) {
    assert.equal(sameStorefrontOrigin({host, origin: 'https://' + host}), true);
  }
  const host = 'saqinahouse.com';
  for (const origin of [undefined, 'null', 'http://' + host, 'https://saqina-house.vercel.app', 'https://www.saqinahouse.com']) {
    assert.equal(sameStorefrontOrigin({host, origin}), false);
  }
  assert.equal(sameStorefrontOrigin({host: 'example.com', origin: 'https://example.com'}), false);
});
