/** Test-only server: production Room/engine, fixed server-side seed. Never imported by the app. */
import { Server } from 'colyseus';
import { LastOrbitRoom, type RoomOptions } from '../src/room';

if (process.env.LO_FIXED_ONLINE_TEST !== '1') throw new Error('test fixture only');
const port = 2579;
class FixedOnlineRoom extends LastOrbitRoom {
  override onCreate(options: RoomOptions): void {
    super.onCreate({ ...options, playerCount: 2, humanSeats: 2, factions: [null, null],
      modules: { sunFury: true, derelicts: true }, seed: 276,
      reactionMs: 45_000, turnMs: 120_000 });
  }
}
const server = new Server();
server.define('last_orbit', FixedOnlineRoom);
server.listen(port, '127.0.0.1').then(
  () => console.log('R1_FIXED_ONLINE_READY'),
  err => { console.error(err); process.exit(1); },
);
