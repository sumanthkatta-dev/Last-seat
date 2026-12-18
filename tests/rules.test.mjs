// Run from the project root with the Firebase database emulator:
//   npx firebase-tools@13.35.1 emulators:exec --only database --project demo-lastseat "node tests/rules.test.mjs"
// (needs firebase.json pointing at database.rules.json, plus: npm i -D @firebase/rules-unit-testing)
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import fs from 'node:fs';

const rules = fs.readFileSync('database.rules.json', 'utf8');
const env = await initializeTestEnvironment({
  projectId: 'demo-lastseat',
  database: { rules, host: '127.0.0.1', port: 9199 }
});

const TS = { '.sv': 'timestamp' };
const DAY = 86400000;
const results = [];
const check = async (label, promise, expectOk) => {
  try {
    await (expectOk ? assertSucceeds(promise) : assertFails(promise));
    results.push([true, label]);
  } catch (e) {
    results.push([false, label + '  <-- ' + String(e.message).split('\n')[0]]);
  }
};

const db = (uid) => (uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database());
const meta = (uid, over = {}) => ({
  name: 'Driving school car', ownerUid: uid, createdAt: TS, expiresAt: Date.now() + 30 * DAY,
  start: { lat: 17.38, lng: 78.48 }, destination: { lat: 17.39, lng: 78.49 }, sameAsStart: false, ...over
});
const chan = (uid, key = 'ABCDEFGH2345', over = {}) => ({ meta: meta(uid, over), secret: { driverKey: key } });

const CODE = 'K7M2QX9P', KEY = 'ABCDEFGH2345';
const A = 'owner-A', B = 'driver-B', C = 'viewer-C';

// ---- creation ----
await check('owner creates a valid channel', db(A).ref(`channels/${CODE}`).set(chan(A, KEY)), true);
await check('second user cannot overwrite existing code', db(C).ref(`channels/${CODE}`).set(chan(C)), false);
await check('owner cannot silently overwrite own code either (create-only)', db(A).ref(`channels/${CODE}`).set(chan(A, 'ZZZZZZZZ2222')), false);
await check('unauthenticated create is denied', db(null).ref('channels/UNAUTH22').set(chan('x')), false);
await check('create with someone else as ownerUid is denied', db(C).ref('channels/FAKEOWN2').set(chan(A)), false);
await check('lowercase / bad-format code is denied', db(A).ref('channels/k7m2qx9p').set(chan(A)), false);
await check('7-char code is denied', db(A).ref('channels/ABCDEFG').set(chan(A)), false);
await check('already-expired expiresAt is denied', db(A).ref('channels/EXPIRED2').set(chan(A, KEY, { expiresAt: Date.now() - 1000 })), false);
await check('expiresAt > 32 days is denied', db(A).ref('channels/LONGLIVE').set(chan(A, KEY, { expiresAt: Date.now() + 40 * DAY })), false);
await check('lat 999 is denied', db(A).ref('channels/BADLAT22').set(chan(A, KEY, { start: { lat: 999, lng: 1 } })), false);
await check('empty name is denied', db(A).ref('channels/NONAME22').set(chan(A, KEY, { name: '' })), false);
await check('name > 60 chars is denied', db(A).ref('channels/LONGNAME').set(chan(A, KEY, { name: 'x'.repeat(61) })), false);
await check('forged createdAt (not server time) is denied', db(A).ref('channels/FAKETIME').set(chan(A, KEY, { createdAt: 5 })), false);
await check('extra unknown field in meta is denied', db(A).ref('channels/EXTRAFLD').set(chan(A, KEY, { evil: 'x' })), false);
await check('short driver key is denied', db(A).ref('channels/SHORTKEY').set(chan(A, 'ABC')), false);
await check('meta-only ghost channel (no secret) is denied', db(A).ref('channels/GHOST222/meta').set(meta(A)), false);

// ---- reading ----
await check('anyone signed in can read meta by code', db(C).ref(`channels/${CODE}/meta`).get(), true);
await check('LISTING all channels is denied', db(C).ref('channels').get(), false);
await check('reading whole channel (incl. secret) is denied for viewer', db(C).ref(`channels/${CODE}`).get(), false);
await check('viewer cannot read secret key', db(C).ref(`channels/${CODE}/secret`).get(), false);
await check('viewer cannot read drivers node', db(C).ref(`channels/${CODE}/drivers`).get(), false);
await check('owner can read secret key', db(A).ref(`channels/${CODE}/secret`).get(), true);

// ---- tampering ----
await check('viewer cannot change driver key', db(C).ref(`channels/${CODE}/secret/driverKey`).set('ZZZZZZZZ9999'), false);
await check('viewer cannot change meta name', db(C).ref(`channels/${CODE}/meta/name`).set('hacked'), false);
await check('viewer cannot change meta ownerUid to self', db(C).ref(`channels/${CODE}/meta/ownerUid`).set(C), false);
await check('owner cannot rewrite meta piecemeal either (immutable)', db(A).ref(`channels/${CODE}/meta/name`).set('renamed'), false);

// ---- driver claim ----
await check('claim driver with WRONG key is denied', db(B).ref(`channels/${CODE}/drivers/${B}`).set({ key: 'WRONGWRONG22', at: Date.now() }), false);
await check('claim driver on behalf of ANOTHER uid is denied', db(B).ref(`channels/${CODE}/drivers/${C}`).set({ key: KEY, at: Date.now() }), false);
await check('unauthenticated claim is denied', db(null).ref(`channels/${CODE}/drivers/x`).set({ key: KEY, at: Date.now() }), false);
await check('claim driver with RIGHT key succeeds', db(B).ref(`channels/${CODE}/drivers/${B}`).set({ key: KEY, at: Date.now() }), true);

// ---- live location ----
const live = (over = {}) => ({ lat: 17.385, lng: 78.486, accuracy: 12, speed: 8.5, updatedAt: TS, ...over });
await check('driver writes live location', db(B).ref(`channels/${CODE}/live`).set(live()), true);
await check('owner writes live location', db(A).ref(`channels/${CODE}/live`).set(live()), true);
await check('viewer cannot write live location', db(C).ref(`channels/${CODE}/live`).set(live()), false);
await check('unauthenticated cannot write live', db(null).ref(`channels/${CODE}/live`).set(live()), false);
await check('driver: lat 999 denied', db(B).ref(`channels/${CODE}/live`).set(live({ lat: 999 })), false);
await check('driver: forged updatedAt denied', db(B).ref(`channels/${CODE}/live`).set(live({ updatedAt: 1 })), false);
await check('driver: extra field denied', db(B).ref(`channels/${CODE}/live`).set(live({ note: 'x' })), false);
await check('viewer can read live location', db(C).ref(`channels/${CODE}/live`).get(), true);
await check('driver can stop sharing (delete live)', db(B).ref(`channels/${CODE}/live`).remove(), true);
await check('driver cannot delete the channel', db(B).ref(`channels/${CODE}`).remove(), false);
await check('viewer cannot delete the channel', db(C).ref(`channels/${CODE}`).remove(), false);

// ---- demo paths still work ----
const bus = (over = {}) => ({ location: { lat: 17.38, lng: 78.5 }, isLive: true, isUsingRealLocation: true, timestamp: Date.now(), currentStopIndex: 1, routeDirection: 'to', arrivedStops: [0], autoDetectedStops: [0], departedStops: [], distanceToCurrentStop: 12.5, ...over });
await check('DEMO: pilot writes bus-42 (no login)', db(null).ref('buses/bus-42').set(bus()), true);
await check('DEMO: student reads bus-42 (no login)', db(null).ref('buses/bus-42').get(), true);
await check('DEMO: stop request written', db(null).ref('buses/bus-42/stopRequests').set([{ stopId: 1302, stopName: 'TV Tower', passengerId: 'passenger-1', timestamp: Date.now() }]), true);
await check('DEMO: clear stop requests', db(null).ref('buses/bus-42/stopRequests').set([]), true);
await check('DEMO: lat 999 denied', db(null).ref('buses/bus-42').set(bus({ location: { lat: 999, lng: 0 } })), false);
await check('DEMO: unknown field denied', db(null).ref('buses/bus-42').set(bus({ evil: 1 })), false);
await check('DEMO: other bus id denied', db(null).ref('buses/bus-99').set(bus()), false);
await check('DEMO: arbitrary path denied', db(null).ref('anything').set({ a: 1 }), false);
await check('DEMO: root read denied', db(null).ref('/').get(), false);
await check('DEMO: adminRoutes read open', db(null).ref('adminRoutes').get(), true);
await check('DEMO: adminRoutes valid write', db(null).ref('adminRoutes/to').set({ mode: 'replace', stops: { 0: { name: 'A', location: { lat: 17.3, lng: 78.5 } }, 1: { name: 'B' } } }), true);
await check('DEMO: adminRoutes bad direction denied', db(null).ref('adminRoutes/evil').set({ mode: 'add' }), false);
await check('DEMO: adminRoutes bad mode denied', db(null).ref('adminRoutes/to').set({ mode: 'hack' }), false);

// ---- renewal (expiry slides forward while the tracker is used) ----
await check('driver renews expiry', db(B).ref(`channels/${CODE}/meta/expiresAt`).set(Date.now() + 31 * DAY), true);
await check('owner renews expiry', db(A).ref(`channels/${CODE}/meta/expiresAt`).set(Date.now() + 31.5 * DAY), true);
await check('viewer cannot renew', db(C).ref(`channels/${CODE}/meta/expiresAt`).set(Date.now() + 31.9 * DAY), false);
await check('unauthenticated cannot renew', db(null).ref(`channels/${CODE}/meta/expiresAt`).set(Date.now() + 31.9 * DAY), false);
await check('renewal cannot shorten the expiry', db(A).ref(`channels/${CODE}/meta/expiresAt`).set(Date.now() + 10 * DAY), false);
await check('renewal beyond 32 days is denied', db(A).ref(`channels/${CODE}/meta/expiresAt`).set(Date.now() + 40 * DAY), false);
await env.withSecurityRulesDisabled(async (ctx) => {
  await ctx.database().ref('channels/EXPIRED22').set({ meta: meta(A, { expiresAt: Date.now() - 1000, createdAt: 1 }), secret: { driverKey: KEY } });
});
await check('an expired tracker cannot be renewed', db(A).ref('channels/EXPIRED22/meta/expiresAt').set(Date.now() + 30 * DAY), false);
await check('an expired tracker is unreadable', db(C).ref('channels/EXPIRED22/meta').get(), false);

// ---- owner delete last (so earlier tests have a channel) ----
await check('owner can delete own channel', db(A).ref(`channels/${CODE}`).remove(), true);

await env.cleanup();
let failed = 0;
for (const [ok, label] of results) { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + label); }
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
