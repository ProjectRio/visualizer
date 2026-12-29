// running.js: demos of runners racing round the bases, and racing a throw. The
// page is plays.js; the plays are rio_visualizer/running.py, on pyrio's port of
// the game's running code.
import { startPage } from './plays.js';

const POSITIONS = [[0, 'P'], [1, 'C'], [2, '1B'], [3, '2B'], [4, '3B'], [5, 'SS'], [6, 'LF'], [7, 'CF'], [8, 'RF']];
const BOTH = ['race', 'throw'];
const THROW = ['throw'];

startPage({
  path: '/running',
  title: 'Running demos',
  who: 'Runner',
  tableNote: 'Frames from contact, unstarred, pressing 20 times a second to mash. All but home to 1st are with the ball in the outfield.',
  api: '/api/running',
  state: {
    move: 'race', from: 0, to: 1, ball: 'infield', mash: 'human', hand: 'right', box: 'default', lanes: 'apart',
    characters: [{ id: 6, starred: false }, { id: 0, starred: false }, { id: 9, starred: false }],
    thrower: 0, receiver: 0, position: 5, fielded: 130, flick: 'no', chemistry: 'none',
  },
  moves: [['race', 'Race'], ['throw', 'Beat the throw']],
  options: [
    { key: 'from', label: 'From', moves: BOTH, options: [[0, 'Home'], [1, '1st'], [2, '2nd'], [3, '3rd']] },
    // Only bases past the one they start on.
    ...[0, 1, 2, 3].map(from => ({
      key: 'to', label: 'To', moves: BOTH, when: s => s.from === from,
      options: [[1, '1st'], [2, '2nd'], [3, '3rd'], [4, 'Home']].slice(from),
    })),
    { key: 'ball', label: 'The ball is in the', moves: BOTH, options: [['infield', 'Infield'], ['outfield', 'Outfield']] },
    { key: 'mash', label: 'Mashing', moves: BOTH, options: [['none', 'None'], ['human', '20 a second'], ['tas', 'Every frame']] },
    { key: 'hand', label: 'Bats', moves: BOTH, when: s => s.from === 0, options: [['right', 'Righty'], ['left', 'Lefty']] },
    { key: 'box', label: "Place in the batter's box", moves: BOTH, when: s => s.from === 0, options: [['default', 'Default'], ['closest', 'Closest to 1st'], ['farthest', 'Farthest']] },
    { key: 'lanes', label: 'Draw runners', moves: BOTH, when: s => s.characters.length > 1, options: [['apart', 'Side by side'], ['true', 'On their real line']] },
    { key: 'thrower', label: 'Fielder', moves: THROW, character: true },
    { key: 'position', label: 'Throwing from', moves: THROW, options: POSITIONS },
    { key: 'fielded', label: 'Has the ball on frame', moves: THROW, range: [1, 400, 1] },
    { key: 'flick', label: 'Flick the stick to the base', moves: THROW, options: [['no', 'No'], ['yes', 'Yes']] },
    { key: 'chemistry', label: 'Chemistry with the receiver', moves: THROW, options: [['none', 'Neutral'], ['good', 'Good']] },
    { key: 'receiver', label: 'Receiver', moves: THROW, character: true },
  ],
  // Keep the end base past the start.
  tidy: s => { if (s.to <= s.from) s.to = s.from + 1; },
  shows: [['trails', 'Paths, one dot a frame']],
  columns: [
    ['name', 'Character', 'text'], ['speed', 'Speed', 0], ['to_first', 'Home to 1st, righty', 0], ['to_first_left', 'Home to 1st, lefty', 0],
    ['to_second', 'Home to 2nd', 0], ['to_third', 'Home to 3rd', 0], ['to_home', 'All the way round', 0],
    ['first_to_third', '1st to 3rd', 0], ['second_to_home', '2nd to home', 0],
  ],
  sort: { key: 'to_first', down: false },
  setup: s => [s.move, s.stadium, s.from, s.to, s.position].join(),
  framing: () => ({ balls: 0, fit: true, straight: true }),
});
