// Everything the player can read, and the thought shown in the notebook for each stage.

export const PASS_TIMES = ['19:52', '19:59', '20:06', '20:13', '20:20', '20:27', '20:34', '20:41', '20:48'];
export const DOOR_CODE = '1952';
export const TARGET_AZ = 315;
export const TARGET_EL = 35;
export const TARGET_FREQ = 1420.4;
export const TARGET_POL = 68;

export const NOTES = {
  manifest: {
    title: 'Delivery docket',
    kind: 'form',
    text: `MERIDIAN FLAT RADIO OBSERVATORY
Goods inwards — URGENT

1 × fuel pump relay, genset, 24 V
Ordered by: T. Reyes, station mechanic
Promised: the 11th
Today: the 14th

Road closed by flood water at the 40 km post.
Driver to continue on foot if safe.`,
  },
  sign: {
    title: 'Sign at the edge of the compound',
    kind: 'sign',
    text: `MERIDIAN FLAT RADIO OBSERVATORY

RADIO QUIET ZONE
Switch off all transmitters beyond this point.

Seven dishes. One sky. Please don't shout.`,
  },
  tomas: {
    title: "Note pinned by the quarters door",
    kind: 'hand',
    text: `DRIVER —

If you got through: we couldn't wait for you. We've taken the station truck across the pan to the relay dish at Kettle Ridge. It has its own battery. It's a two-metre dish and it probably won't hear a thing, but it's something.

If you are reading this before dusk on the 14th, the big array can still do it, and you're the only one here.

Fit the relay. Socket's on the genset panel, I left the cover off. Then start her like this:

   1. ISOLATOR on
   2. FUEL open
   3. hold GLOW until the lamp goes OUT
   4. START

Skip the glow and she just coughs at you.

Then read what Ilse left in the control room.

— Tomás`,
  },
  whiteboard: {
    title: 'Whiteboard in the crew quarters',
    kind: 'board',
    text: `PASSES — once a night, 7 min later each night

  1   19:52   ✗  heard
  2   19:59   ✗  heard
  3   20:06   ✗  heard, recorded
  4   20:13   ✗  recorded
  5   20:20   ✗  recorded
  6   20:27   ✗  recorded — it's getting fainter
  7   20:34   ✗  recorded
  8   20:41   —  POWER LOST 20:38 !!!
  9   20:48   ←  THE LAST ONE. Geometry closes.  — Wen

(underneath, in another hand)
9 is the 14th. If the relay isn't here by the 13th we go to Kettle Ridge.`,
  },
  logbook: {
    title: "Station log — Dr Ilse Varga",
    kind: 'book',
    text: `6th.  19:52. The chart pen on dish 4 went mad for eleven seconds. Four tones. I know those four tones. Everyone who has ever worked here knows them. It is Halloran's interval signal, the four notes he keyed out on first-light night, thirty-one years ago.

7th.  Again, seven minutes later than yesterday. Same point in the sky. Ada has checked every transmitter we own. It is not us.

8th.  Wen has done the sums twice. Fifteen and a half light-years out, fifteen and a half back. Thirty-one years. Something out there is handing our own hello back to us.

11th.  Wen again: nine passes, then the geometry closes and that is that. No relay on the supply truck, no supply truck. The rain has turned the pan into a lake.

13th.  The genset relay burned out at 20:38, three minutes before pass eight. We sat in the dark and listened to nothing. Tomás says the spare is on the truck and the truck is on the wrong side of forty kilometres of water.

We go to Kettle Ridge at first light. I have changed the control room code so I'd remember it, and left a note on the door.`,
  },
  doornote: {
    title: 'Note taped to the control room door',
    kind: 'hand',
    text: `Changed the code again. Sorry.

It's the time we first heard it.

— I.`,
  },
  ilse: {
    title: "Ilse's instructions, on the console",
    kind: 'hand',
    text: `To whoever is here on the 14th —

The console forgets where it was pointing whenever the power drops. But dish 4 seized mid-track on the last night and she is still looking straight at it.

1. Walk out to dish 4. Read the two setting circles on her pedestal: azimuth and elevation.
2. Dial them in here on the two left-hand wheels. Press SLEW.
3. You need all seven dishes. If one shows a fault, it is locked out at its own box. Go and unlock it.
4. Find the signal on the receiver, right-hand wheels. It sits near the hydrogen line. Tune until the trace stands up, then turn the polariser until it stands tallest.
5. When the PASS lamp lights, press LISTEN.

It lasts eleven seconds. Please don't miss it.

— Ilse Varga`,
  },
  chart: {
    title: 'Strip chart pinned to the wall',
    kind: 'form',
    text: `A long strip of chart paper. Seven nights of traces, each a little smaller than the last: four sharp spikes in a row.

Someone has circled the first one in red and written beside it:

      1420.4 MHz   !!!

and further down, smaller:

      it is exactly his four notes. to the millisecond.`,
  },
  plaque: {
    title: 'Brass plaque on the mast',
    kind: 'sign',
    text: `FIRST LIGHT

On this night Professor E. Halloran
opened the array and, against regulations,
keyed four tones to the sky.

Asked why, he said:
"In case anyone is up."`,
  },
  camp: {
    title: 'Note in the junction box at dish 6',
    kind: 'hand',
    text: `Locked 6 out here at the box so nobody slews it while Ada is up the ladder re-seating the feed. If we are gone and it's still locked: lever UP.

The chair is Ilse's. She sat out here for every pass with the headphones on a long lead. She says if somebody is saying hello you don't listen from indoors.

— Wen`,
  },
};

// The player's own thought for the notebook, by progress.
export function thought(S) {
  if (S.ended) return '';
  if (S.listening) return 'Listen.';
  if (S.tuned && S.aligned && S.dish6) return 'Everything is ready. The PASS lamp is lit. Press LISTEN.';
  if (S.aligned && !S.dish6) return 'Six dishes turned. Dish 6 shows a fault: it is locked out at its own box, out across the water to the north-east.';
  if (S.aligned && S.dish6) return 'All seven are on it. Now the receiver: the two right-hand wheels on the console.';
  if (S.doorOpen && S.sawIlse) return 'The console needs an azimuth and an elevation. Dish 4, at the end of the boardwalk, is still pointing at the source.';
  if (S.doorOpen) return 'I am in the control room. Ilse left something on the console.';
  if (S.power) return 'Power is on. The control room keypad is live. The code is "the time we first heard it".';
  if (S.relay) return 'The relay is in. Tomás wrote down how to start the generator.';
  if (S.arrived) return 'Nobody here. The station is dark. The relay in my bag is for the generator.';
  return 'Three days late with one small box. The truck is stuck. The station is straight ahead.';
}

export const ENDING_RADIO = [
  [0.0, '[the handheld radio on the desk crackles]'],
  [3.0, '"Meridian, Meridian, this is Kettle Ridge."'],
  [7.5, '"We saw the dishes turn from thirty kilometres out."'],
  [12.5, '"Whoever you are — did you hear it?"'],
  [17.5, '"It didn\'t just come back, did it."'],
  [22.0, '"Tell me it didn\'t just come back."'],
];
