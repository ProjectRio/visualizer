// fielding.js: demos of fielders jumping, wall jumping, clambering, diving and
// throwing. The page is plays.js; the plays are rio_visualizer/fielding.py, on
// pyrio's port of the game's fielding code.
import { startPage } from './plays.js';

const POSITIONS = [[0, 'P'], [1, 'C'], [2, '1B'], [3, '2B'], [4, '3B'], [5, 'SS'], [6, 'LF'], [7, 'CF'], [8, 'RF']];

const PRESS = (s) => s.measure === 'press';
const CONTACT = (s) => s.measure === 'contact';
const OPTIONS = [
  { key: 'measure', label: 'Measure from', moves: ['jump', 'dive', 'wall'], options: [['press', 'The A press'], ['contact', 'Contact']] },
  { key: 'ball_type', label: 'Ball', moves: ['dive'], when: PRESS, options: [['fly', 'Fly ball'], ['liner', 'Line drive']] },
  { key: 'pace', label: 'When A is pressed, the fielder is', moves: ['jump', 'dive'], when: PRESS, options: [['standing', 'Standing'], ['jogging', 'Jogging'], ['sprinting', 'Sprinting']] },
  { key: 'position', label: 'Position', moves: ['jump', 'dive', 'wall'], when: CONTACT, options: POSITIONS },
  { key: 'hit_position', send: 'position', label: 'Fielder', moves: ['hit'], options: [['auto', 'Best placed'], ...POSITIONS] },
  { key: 'by', label: 'Get the ball there by', moves: ['throw'], options: [['throw', 'Throwing it'], ['carry', 'Running it in']] },
  { key: 'throw_from', send: 'position', label: 'From', moves: ['throw'], options: POSITIONS },
  { key: 'base', label: 'To', moves: ['throw'], options: [[1, 'First'], [2, 'Second'], [3, 'Third'], [0, 'Home']] },
  { key: 'flick', label: 'Flick the stick to the base', moves: ['throw'], when: s => s.by === 'throw', options: [['none', 'No'], ['early', 'Before the catch'], ['hand', 'Ball in hand']] },
  { key: 'chemistry', label: 'Chemistry with the receiver', moves: ['throw'], when: s => s.by === 'throw', options: [['none', 'Neutral'], ['good', 'Good'], ['bad', 'Bad, goes wide']] },
  { key: 'runner', label: 'A runner to throw out', moves: ['throw'], when: s => s.by === 'throw', options: [['yes', 'Yes'], ['no', 'No']] },
  { key: 'receiver', label: 'Receiver', moves: ['throw'], when: s => s.by === 'throw', character: true },
  { key: 'aim', label: 'Where the ball goes', moves: ['dive'], options: [['limit', "Each fielder's limit"], ['fixed', 'Same distance']] },
  { key: 'aim', label: 'Ball height', moves: ['wall'], options: [['limit', "Each fielder's limit"], ['fixed', 'Same height']] },
  { key: 'distance', label: 'Ball distance from the fielder', moves: ['dive'], when: s => s.aim === 'fixed', range: [0.5, 25, 0.1] },
  { key: 'ball_height', label: 'Ball height at the wall', moves: ['wall'], when: s => s.aim === 'fixed', range: [0.5, 14, 0.1] },
  { key: 'dive_frames', label: 'Frames until the ball gets there', moves: ['dive'], when: PRESS, range: [7, 61, 1] },
  { key: 'liner_height', label: 'Line drive height', moves: ['dive'], when: s => PRESS(s) && s.ball_type === 'liner', range: [0.1, 4, 0.05] },
  { key: 'wall_frames', label: 'Frames until the ball gets there', moves: ['wall'], when: PRESS, range: [10, 60, 1] },
  { key: 'wall_distance', label: 'Distance from the ball at the wall', moves: ['wall'], when: PRESS, range: [0.5, 10, 0.1] },
  { key: 'approach', label: 'Angle into the wall (degrees)', moves: ['wall'], when: PRESS, range: [-80, 80, 1] },
  { key: 'wall_angle', label: 'Part of the wall (degrees from centre)', moves: ['wall'], range: [-38, 38, 1] },
  { key: 'frames_jump', send: 'frames', label: 'Top of the jump, frames after contact', moves: ['jump'], when: CONTACT, range: [40, 300, 1] },
  { key: 'frames_dive', send: 'frames', label: 'Hang time (frames)', moves: ['dive'], when: CONTACT, range: [30, 300, 1] },
  { key: 'frames_wall', send: 'frames', label: 'Frames from contact to the wall', moves: ['wall'], when: CONTACT, range: [80, 360, 1] },
];
const COLUMNS = [
  ['name', 'Character', 'text'], ['speed', 'Jog speed', 3], ['stand', 'Standing catch height', 2], ['jump', 'Jump catch height', 2],
  ['jump_radius', 'Jump catch radius', 2], ['wall', 'Wall ability', 'text'], ['wall_top', 'Wall jump catch height', 2],
  ['throw_speed', 'Throw speed', 3], ['to_first', 'Short to first, frames', 0],
  ['dive_range', 'Dive range', 2], ['dive_35', 'Dive reach, 35 frames', 2], ['dive_best', 'Dive reach, earliest press', 2], ['abilities', 'Fielding abilities', 'text'],
];

startPage({
  path: '/fielding',
  title: 'Fielding demos',
  who: 'Fielder',
  tableNote: 'Distances in field units. Dives are with a jogging start.',
  api: '/api/fielding',
  state: {
    move: 'jump', measure: 'press', pace: 'jogging', position: 7,
    characters: [{ id: 0, starred: false }, { id: 1, starred: false }, { id: 2, starred: false }],
    ball_type: 'fly', aim: 'limit', dive_frames: 35, liner_height: 1, distance: 6,
    wall_distance: 4, approach: 0, wall_frames: 35, wall_angle: 0, ball_height: 6,
    frames_jump: 90, frames_dive: 110, frames_wall: 230,
    throw_from: 5, base: 1, by: 'throw', flick: 'none', chemistry: 'none', runner: 'yes', receiver: 0,
    hit_position: 'auto', hit: { hit_type: 1, charge_up: 1 },
  },
  moves: [['jump', 'Jump'], ['wall', 'Wall jump'], ['dive', 'Dive'], ['throw', 'Throw'], ['hit', 'Catch a hit']],
  options: OPTIONS,
  shows: [['zone', 'Catch hitbox'], ['rings', 'Ranges'], ['trails', 'Paths, one dot a frame']],
  columns: COLUMNS,
  sort: { key: 'dive_best', down: true },
  hitForm: ['Matchup', 'Swing', 'Pitch & contact position', 'RNG & overrides'],
  setup: s => [s.move, s.measure, s.stadium, s.position, s.wall_angle, s.characters.length, s.ball_type, s.throw_from, s.base, s.by,
    s.move === 'hit' ? JSON.stringify([s.hit, s.hit_position]) : ''].join(),
  framing: (s, view) => {
    if (s.move === 'throw') return { balls: 0, fit: true };
    if (s.move === 'hit') return view === 'field' ? { balls: 0, straight: true } : { balls: -12 };
    return { balls: s.move === 'jump' && view !== 'field' ? null : -25 };
  },
});
