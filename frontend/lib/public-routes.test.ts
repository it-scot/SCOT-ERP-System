import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPublicRoute } from './public-routes.ts';

describe('public routes', () => {
  it('allows the public booking page and onboarding links', () => {
    assert.equal(isPublicRoute('/bookings/public'), true);
    assert.equal(isPublicRoute('/onboarding/invite-token'), true);
  });

  it('keeps staff pages private', () => {
    assert.equal(isPublicRoute('/bookings'), false);
    assert.equal(isPublicRoute('/'), false);
    assert.equal(isPublicRoute(null), false);
  });
});
