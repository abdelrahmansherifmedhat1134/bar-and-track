// Static training data: exercise library, session templates, run-walk ladder.
// Pure data — no DOM, importable from Node tests.

/*
 Exercise fields
 n      display name
 k      'reps' | 'hold' (seconds)
 lo/hi  bodyweight target range
 wlo/whi range once loaded with the dip belt (presence = belt-loadable)
 always always loaded with a plate in hand (start = first load in kg)
 step   kg per load increase
 bwPct  fraction of bodyweight moved (for realistic e1RM estimates)
 tempo  prescribed eccentric-pause-concentric-top tempo
 g      muscles worked [primary, ...secondary]
 main   compound lift: longer rest
 knee   knee-dominant (ACL caution)   sh: stresses the front of the shoulder
 next   harder variant once the top of the range is easy
 test   test key used to seed targets; tf = factor applied to that test
 each   reps/hold are per side
*/
export const EX = {
  genwarm: { n: 'General warm-up', k: 'hold', lo: 180, hi: 180, g: [], prep: 1, timer: 1, alt: [],
    cues: ['Easy jog on the spot, jump rope with small low hops, or a brisk walk with arm circles.', 'Raise your pulse until you feel warm, not tired.', 'Finish with 10 arm circles each way and 10 hip circles.'] },
  pullup: { n: 'Pull-up', k: 'reps', lo: 5, hi: 12, wlo: 5, whi: 8, step: 2.5, bwPct: 1.0, tempo: '3-0-1-0', g: ['back', 'biceps', 'reardelt'], main: 1, test: 'pull', alt: ['chinup', 'invrow'],
    cues: ['Grip just outside shoulders. Full dead hang at the bottom, chin over the bar at the top.', 'Start each rep by pulling the shoulders down and back, then drive the elbows to your ribs.', 'Legs together and slightly in front (hollow body). No kipping or swinging.', 'Lower in 3 s. The lowering builds a lot of the muscle.'] },
  chinup: { n: 'Chin-up', k: 'reps', lo: 6, hi: 12, wlo: 5, whi: 8, step: 2.5, bwPct: 1.0, tempo: '3-0-1-0', g: ['back', 'biceps'], main: 1, test: 'pull', tf: 1.1, alt: ['pullup', 'invrow'],
    cues: ['Palms facing you, shoulder-width grip.', 'Full hang to chest near the bar. Ribs down, legs still.', 'Lower in 2–3 s.'] },
  dip: { n: 'Parallel bar dip', k: 'reps', lo: 6, hi: 15, wlo: 6, whi: 10, step: 2.5, bwPct: 1.0, tempo: '2-0-1-0', g: ['chest', 'triceps', 'frontdelt'], main: 1, sh: 1, test: 'dip', alt: ['pushup'],
    cues: ['Lock out at the top with the shoulders pushed down, away from your ears.', 'Lean slightly forward. Lower until the upper arm is about parallel to the floor, no deeper than the shoulder tolerates.', 'Elbows go back, not out. 2–3 s down, no bounce.', 'Stop the set if the front of the shoulder pinches.'] },
  pushup: { n: 'Push-up', k: 'reps', lo: 10, hi: 25, wlo: 8, whi: 15, step: 5, bwPct: 0.65, tempo: '2-0-1-0', g: ['chest', 'triceps', 'frontdelt'], test: 'push', alt: ['triext', 'diamond'],
    cues: ['Hands on parallettes or low dip bars for extra depth.', 'Body in one line, glutes and abs tight, elbows about 45° from the body.', 'Once 25 is easy, a plate goes on your upper back.'] },
  invrow: { n: 'Inverted row', k: 'reps', lo: 8, hi: 15, bwPct: 0.55, tempo: '2-1-1-0', g: ['back', 'biceps', 'reardelt'], main: 1, test: 'row', alt: ['chinup'], next: 'invrowfe',
    cues: ['Under the dip bars, body straight, heels on the floor.', 'Pull the chest to the bar, squeeze the shoulder blades, pause 1 s.', 'The more horizontal the body, the harder it is.'] },
  invrowfe: { n: 'Inverted row, feet up', k: 'reps', lo: 8, hi: 15, wlo: 8, whi: 12, step: 5, bwPct: 0.70, tempo: '2-1-1-0', g: ['back', 'biceps', 'reardelt'], main: 1, test: 'row', tf: 0.8, alt: ['invrow'],
    cues: ['Feet on a chair so the body is horizontal.', 'Chest to the bar, 1 s squeeze. Add a weighted vest or light plate once 15 is easy.'] },
  pike: { n: 'Handstand push-up (pike)', k: 'reps', lo: 5, hi: 12, bwPct: 0.72, tempo: '2-0-1-0', g: ['frontdelt', 'triceps', 'latdelt'], main: 1, sh: 1, test: 'push', tf: 0.4, alt: ['pushup', 'pikeel'], next: 'pikeel',
    cues: ['Hips high, head travels forward of the hands (tripod), elbows tucked ~30–45°.', 'Push tall at the top (shrug/elevate the shoulder blades slightly).', 'Only as deep as is pain-free for the shoulder. Stop at any front pinch.'] },
  pikeel: { n: 'Wall handstand push-up', k: 'reps', lo: 4, hi: 10, bwPct: 0.90, tempo: '2-0-1-0', g: ['frontdelt', 'triceps', 'latdelt'], main: 1, sh: 1, test: 'push', tf: 0.3, alt: ['pike', 'pushup'], next: 'hspu_def',
    cues: ['Hands shoulder-width or slightly wider near the wall; ribs down, glutes tight.', 'Lower head forward of the hands so wrists, elbows and head form a triangle.', 'Elbows stay tucked ~30–45° (do not flare sideways).', 'Press straight up and finish tall through the shoulders. Stop at any shoulder pinch.'] },
  hspu_def: { n: 'Deficit wall handstand push-up', k: 'reps', lo: 3, hi: 8, bwPct: 0.92, tempo: '2-0-1-0', g: ['frontdelt', 'triceps', 'latdelt'], main: 1, sh: 1, alt: ['pikeel'],
    cues: ['Hands on parallettes or low blocks for extra controlled range.', 'Keep the hollow body rigid and elbows tucked forward.', 'Only use depth that feels completely smooth in the shoulders.'] },
  diamond: { n: 'Diamond push-up', k: 'reps', lo: 8, hi: 20, bwPct: 0.65, tempo: '2-0-1-0', g: ['triceps', 'chest', 'frontdelt'], sh: 1, test: 'push', tf: 0.6, alt: ['triext', 'pushup'],
    cues: ['Use a slightly wider triangle (thumbs ~5–10 cm apart) if touching hands pinches the shoulder.', 'Turn hands slightly outward and keep shoulders packed down away from the ears.', 'Elbows track straight back along the ribs—never flare out.', 'Switch to Incline bar triceps extensions if the shoulder joint still feels pinched.'] },
  triext: { n: 'Incline bar triceps extension', k: 'reps', lo: 8, hi: 15, bwPct: 0.50, tempo: '3-0-1-0', g: ['triceps'], alt: ['diamond', 'pushup'],
    cues: ['Hands shoulder-width on a waist-high bar, body straight.', 'Bend only at the elbows to lower your forehead under the bar—full triceps stretch.', 'Keep elbows pointing forward (not flared) and shoulders quiet.', 'Easier on the front of the shoulder than diamond push-ups, and hits the long head harder.'] },
  platelat: { n: 'Plate lateral raise', k: 'reps', lo: 12, hi: 25, always: 1, start: 2.5, step: 1.25, tempo: '2-1-1-0', g: ['latdelt'], alt: [],
    cues: ['A light plate in each hand, gripped at the rim.', 'Raise slightly forward of the midline (scapular plane ~30°) to shoulder height.', 'Slight elbow bend, thumbs neutral/slightly up, slow lowering, no swinging.'] },
  revfly: { n: 'Plate rear-delt fly', k: 'reps', lo: 12, hi: 20, always: 1, start: 2.5, step: 1.25, tempo: '2-1-1-0', g: ['reardelt', 'back'], alt: ['bandface'],
    cues: ['Hinge forward ~45° or lie chest-down on a bench with light plates.', 'Raise arms out wide leading with the pinky/back of the hand, squeeze shoulder blades gently.', 'Slow 2 s lowering. Balances all the pressing work and protects the shoulders.'] },
  curl: { n: 'Plate / towel curl', k: 'reps', lo: 10, hi: 20, always: 1, start: 2.5, step: 1.25, tempo: '3-0-1-0', g: ['biceps'], alt: ['chinup'],
    cues: ['Hold a plate (or two lighter plates) with elbows pinned near your ribs.', 'Curl smoothly without swinging the torso; pause 1 s at the top.', 'Lower in 3 s to full elbow extension.'] },
  hkr: { n: 'Hanging knee raise', k: 'reps', lo: 10, hi: 15, g: ['core'], next: 'hlr', alt: ['deadbug'],
    cues: ['Dead hang, shoulders engaged. Curl the pelvis up as the knees come to the chest.', 'No swinging; pause between reps if needed.'] },
  hlr: { n: 'Hanging leg raise', k: 'reps', lo: 6, hi: 12, g: ['core'], next: 'toestobar', alt: ['hkr'],
    cues: ['Legs straight, raise to at least hip height, controlled lowering.'] },
  toestobar: { n: 'Toes-to-bar', k: 'reps', lo: 5, hi: 12, g: ['core'], alt: ['hlr'],
    cues: ['From a controlled hang, curl the pelvis up and tap the toes toward the bar without swinging.', 'Lower slowly with straight legs.'] },
  splitsq: { n: 'Split squat', k: 'reps', lo: 8, hi: 12, always: 1, start: 0, step: 2.5, bwPct: 0.85, tempo: '2-0-1-0', g: ['quads', 'glutes'], main: 1, knee: 1, each: 1, alt: ['stepup', 'boxsq', 'tke'],
    cues: ['Long stance, back knee goes straight down. Plates at your sides (start with bodyweight).', 'Front knee tracks over the second toe, never caving inward.', 'Only as deep as the knee feels stable. Stop at any sharp pain or instability.'] },
  stepup: { n: 'Step-up (low box)', k: 'reps', lo: 8, hi: 12, always: 1, start: 0, step: 2.5, bwPct: 0.85, g: ['quads', 'glutes'], main: 1, knee: 1, each: 1, alt: ['splitsq', 'tke'],
    cues: ['Box no higher than knee height. Drive through the whole front foot.', 'Step down slowly. Knee stays over the toes.'] },
  boxsq: { n: 'Box squat', k: 'reps', lo: 10, hi: 15, always: 1, start: 0, step: 2.5, bwPct: 1.0, tempo: '2-1-1-0', g: ['quads', 'glutes'], main: 1, knee: 1, alt: ['splitsq', 'tke'],
    cues: ['Plate held at the chest. Sit back to a chair, touch lightly, stand.', 'Knees out over the toes, no twisting.'] },
  tke: { n: 'Terminal knee extension', k: 'reps', lo: 12, hi: 20, g: ['quads'], each: 1, alt: ['boxsq'],
    cues: ['Loop a band around a fixed post behind the knee (or squeeze a towel roll under the knee lying down).', 'Start slightly bent and straighten fully, squeezing the quad for 2 s.', 'Low-shear, ACL-friendly way to keep quad activation when deeper knee bends irritate it.'] },
  slrdl: { n: 'Single-leg RDL', k: 'reps', lo: 8, hi: 12, always: 1, start: 0, step: 2.5, bwPct: 0.80, tempo: '3-0-1-0', g: ['hams', 'glutes', 'lowback'], main: 1, each: 1, alt: ['hipthrust'],
    cues: ['Soft knee on the standing leg; hinge at the hip as the free leg goes back.', 'Back flat, plate close to the leg. Stop at the hamstring stretch.', 'Holding a wall for balance is fine.'] },
  hipthrust: { n: 'Hip thrust', k: 'reps', lo: 10, hi: 20, always: 1, start: 5, step: 5, tempo: '2-1-1-0', g: ['glutes', 'hams'], main: 1, alt: ['glutebr'],
    cues: ['Upper back on a bench, plate on the hips over a folded towel.', 'Chin tucked, ribs down. Drive up until the hips are level, squeeze 1 s.'] },
  slcurl: { n: 'Slider leg curl', k: 'reps', lo: 8, hi: 15, tempo: '3-0-1-0', g: ['hams'], next: 'slcurl1', alt: ['hipthrust'],
    cues: ['On your back, heels on a towel on a smooth floor, hips up.', 'Slide the heels in, then out slowly, hips staying up.', 'Strong hamstrings help stabilise a knee without an ACL.'] },
  slcurl1: { n: 'Single-leg slider curl', k: 'reps', lo: 6, hi: 12, tempo: '3-0-1-0', g: ['hams'], each: 1, alt: ['slcurl'],
    cues: ['Same as slider leg curl, one heel at a time with hips level.', 'Keep the pelvis from twisting; slow 3 s lowering.'] },
  calf: { n: 'Single-leg calf raise', k: 'reps', lo: 12, hi: 20, always: 1, start: 0, step: 2.5, bwPct: 1.0, tempo: '2-1-1-0', g: ['calves'], each: 1, alt: [],
    cues: ['Ball of the foot on a step, full stretch at the bottom, 1 s pause at the top.'] },
  backext: { n: 'Back extension', k: 'reps', lo: 10, hi: 20, g: ['lowback', 'glutes'], alt: ['birddog'],
    cues: ['Face down on a mat, hands by the ears (or use a sturdy bench/hip-extension setup if adding a plate).', 'Lift chest and legs a few cm, squeeze the glutes, hold 2 s. Do not crank the neck.', 'Builds the back muscles that keep the spine stable under the belt.'] },
  birddog: { n: 'Bird dog', k: 'reps', lo: 8, hi: 12, g: ['core', 'lowback'], each: 1, alt: ['deadbug'],
    cues: ['On hands and knees, reach the opposite arm and leg long without rotating the hips.', 'Hold 3 s at full reach.'] },
  deadbug: { n: 'Dead bug', k: 'reps', lo: 8, hi: 12, g: ['core'], each: 1, alt: ['birddog'],
    cues: ['Lower back pressed into the floor the whole time.', 'Lower the opposite arm and leg slowly, breathe out. Straighten the legs to make it harder.'] },
  sideplank: { n: 'Side plank', k: 'hold', lo: 20, hi: 45, g: ['core'], each: 1, next: 'sideplankstar', alt: ['deadbug'],
    cues: ['Elbow under the shoulder, body in one line, hips high.', 'Hold each side for the target time.'] },
  sideplankstar: { n: 'Star side plank', k: 'hold', lo: 20, hi: 45, g: ['core'], each: 1, alt: ['sideplank'],
    cues: ['From a side plank, lift the top leg and arm toward the ceiling so the body forms a star.', 'Keep hips stacked and high without rolling backward.'] },
  glutebr: { n: 'Glute bridge', k: 'reps', lo: 12, hi: 20, g: ['glutes'], alt: [],
    cues: ['Feet flat, drive through the heels, squeeze at the top for 1 s.'] },
  ytw: { n: 'Prone Y-T-W raises', k: 'reps', lo: 6, hi: 10, g: ['reardelt'], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Face down. Raise the arms into a Y, then a T, then a W ("U"); that is one rep.', 'Thumbs up, shoulder blades down and back, hold each position 2 s.', 'Very light plates (1.25–2.5 kg) only once it feels easy.'] },
  passthru: { n: 'Bar pass-throughs', k: 'reps', lo: 10, hi: 15, g: [], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Hold a stick or band at the ends, very wide grip.', 'Arms straight, rotate it over the head to behind the back and return. Slow and pain-free.', 'Narrow the grip slowly over the weeks.'] },
  scappull: { n: 'Scapular pull-up', k: 'reps', lo: 8, hi: 12, g: ['back'], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Hang with straight arms. Pull the shoulder blades down without bending the elbows, then relax.'] },
  scappush: { n: 'Scapular push-up', k: 'reps', lo: 10, hi: 15, g: ['frontdelt'], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Push-up position, arms straight. Let the chest sink between the shoulder blades, then push the floor away.'] },
  chintuck: { n: 'Cervical chin tucks', k: 'reps', lo: 8, hi: 12, g: [], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Sit or stand tall. Gently glide the chin straight back (making a "double chin"), not tilting up or down.', 'Hold 3 s at the back, then relax. Strengthens deep neck flexors and eases upper-trap tension.'] },
  thorrot: { n: 'Open-book thoracic rotation', k: 'reps', lo: 6, hi: 10, g: [], prep: 1, mob: 1, noDemo: 1, each: 1, alt: [],
    cues: ['Lie on your side, top knee bent at 90° resting on the floor (or pillow).', 'Reach the top arm up and open across your chest toward the floor behind you, following your hand with your eyes.', 'Pause 2 s, breathe out, and return slowly. Frees upper-back rotation so the shoulder and neck compensate less.'] },
  wallslide: { n: 'Wall slides', k: 'reps', lo: 8, hi: 12, g: ['reardelt', 'latdelt'], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Stand with back and ribs flat against a wall, elbows and wrists touching the wall in a "W".', 'Slowly slide arms upward into a "Y" without shrugging or arching the lower back.', 'Builds serratus anterior and lower-trap upward rotation for pain-free overhead pressing.'] },
  extrot: { n: 'External rotation (slow)', k: 'reps', lo: 10, hi: 15, g: ['reardelt'], prep: 1, mob: 1, noDemo: 1, each: 1, alt: [],
    cues: ['Lie on your side with a rolled towel under the top elbow (or stand with a light band), elbow bent 90°.', 'Rotate the forearm smoothly upward without rolling the shoulder forward.', 'Lower in 3 s for rotator-cuff tendon resilience. Very light load only.'] },
  bandface: { n: 'Band pull-apart', k: 'reps', lo: 12, hi: 15, g: ['reardelt'], prep: 1, mob: 1, noDemo: 1, alt: ['revfly'],
    cues: ['Hold a light band (or do prone W-squeezes with hands empty) at chest height, arms straight.', 'Pull apart by drawing the shoulder blades together and down, pause 1 s, return slowly.'] },
  hangdead: { n: 'Dead hang (decompression)', k: 'hold', lo: 20, hi: 45, g: ['back'], prep: 1, mob: 1, noDemo: 1, alt: ['scappull'],
    cues: ['Hang gently from the bar with feet lightly supporting weight if needed.', 'Let the shoulders lengthen overhead while keeping breathing slow and relaxed.', 'Decompresses the subacromial space and stretches tight lats/pecs.'] },
  catcow: { n: 'Cat-cow (upper back)', k: 'reps', lo: 8, hi: 12, g: [], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['On hands and knees, hands under shoulders.', 'Exhale and gently round the upper back away from the floor; inhale and sink the chest softly.', 'Move slowly through the thoracic spine without cranking the lower back or neck.'] },
  necktilt: { n: 'Upper-trap & neck stretch', k: 'hold', lo: 20, hi: 30, g: [], prep: 1, mob: 1, noDemo: 1, each: 1, alt: [],
    cues: ['Sit tall, hold the edge of a chair or gently reach one hand down toward the floor.', 'Tilt your ear away from that shoulder until you feel a mild, comfortable stretch—never sharp pain.', 'Breathe slowly and relax the jaw and shoulders.'] },
  threadneedle: { n: 'Thread the needle', k: 'reps', lo: 6, hi: 10, g: [], prep: 1, mob: 1, noDemo: 1, each: 1, alt: [],
    cues: ['Start on hands and knees.', 'Slide one arm under your chest across the floor, resting the side of your shoulder/head lightly and pausing 2 s.', 'Push back up and optionally reach the same hand toward the ceiling to open the chest.'] },
  chiniso: { n: 'Isometric neck holds', k: 'hold', lo: 15, hi: 25, g: [], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Press your palm gently against your forehead, then the back of your head, then each side.', 'Resist lightly (about 30% effort) with the head staying completely still in neutral posture.', 'Builds deep neck stabilizer endurance to reduce upper-body tension.'] },
  scaption: { n: 'Scaption raise (light)', k: 'reps', lo: 10, hi: 15, g: ['latdelt', 'reardelt'], prep: 1, mob: 1, noDemo: 1, alt: [],
    cues: ['Use very light weight (empty hands or 1–2.5 kg plates), thumbs pointing slightly up.', 'Raise straight arms at a ~30–45° angle forward of your sides to just below shoulder height.', 'Lower in 3 s; stop immediately if the front of the shoulder pinches.'] },
  isohang: { n: 'Active hang (scapular hold)', k: 'hold', lo: 15, hi: 30, g: ['back'], prep: 1, mob: 1, noDemo: 1, alt: ['scappull'],
    cues: ['Hang from the bar with straight elbows and pull the shoulder blades firmly down away from the ears.', 'Hold steady with ribs tucked and breathing calm.', 'Builds active scapular depression strength for pull-ups and overhead stability.'] },
  doordec: { n: 'Doorway pec & anterior stretch', k: 'hold', lo: 20, hi: 35, g: [], prep: 1, mob: 1, noDemo: 1, each: 1, alt: [],
    cues: ['Place forearm against a doorway with elbow slightly below shoulder height.', 'Step forward gently until you feel a mild stretch across the front of the chest (not pinching the joint).', 'Keep ribs down and shoulder blade gently back.'] }
};

export const GROUPS = {
  back: 'Back', chest: 'Chest', frontdelt: 'Front delts', latdelt: 'Side delts', reardelt: 'Rear delts',
  triceps: 'Triceps', biceps: 'Biceps', quads: 'Quads', glutes: 'Glutes', hams: 'Hamstrings', calves: 'Calves', core: 'Core', lowback: 'Lower back'
};
// Weekly hard-set ranges where most growth happens (secondary muscles count half).
export const VOL_TARGET = { back: [10, 16], chest: [10, 16], latdelt: [6, 12], reardelt: [6, 12], quads: [6, 12], glutes: [6, 12], hams: [6, 12], triceps: [6, 12], biceps: [6, 12] };

export const TPL = {
  A: { name: 'Upper 1 · Pull focus', short: 'Upper 1', kind: 'str',
    prep: [['genwarm', 1], ['thorrot', 1], ['ytw', 2], ['passthru', 1], ['extrot', 1], ['scappull', 2]],
    main: [['pullup', 4], ['dip', 3], ['invrow', 3], ['pushup', 3], ['revfly', 2], ['curl', 2], ['hkr', 3]], fin: true,
    why: 'Weighted pull-ups lead. Adds direct rear-delt and biceps work to balance pressing and protect the shoulders.' },
  B: { name: 'Lower + Back', short: 'Lower', kind: 'str',
    prep: [['genwarm', 1], ['glutebr', 2], ['birddog', 1]],
    main: [['splitsq', 3], ['boxsq', 3], ['slrdl', 3], ['hipthrust', 3], ['slcurl', 3], ['calf', 2], ['backext', 3], ['sideplank', 2]], fin: false,
    why: 'Knee-friendly legs: balanced quad work (split squats + box squats) alongside hamstring and glute work that protects a knee without an ACL. Ends with back and core stability.' },
  C: { name: 'Upper 2 · Push focus', short: 'Upper 2', kind: 'str',
    prep: [['genwarm', 1], ['chintuck', 1], ['wallslide', 2], ['ytw', 1], ['passthru', 1], ['scappush', 2]],
    main: [['dip', 4], ['chinup', 3], ['pike', 3], ['invrow', 3], ['platelat', 3], ['triext', 2], ['hkr', 2]], fin: true,
    why: 'Weighted dips lead. Handstand push-ups and lateral raises build overhead strength and shoulder width; incline triceps extensions protect the front of the shoulder.' },
  D: { name: 'Run-walk + Back care', short: 'Run', kind: 'run',
    prep: [['thorrot', 1], ['ytw', 1], ['chintuck', 1]],
    main: [['backext', 2], ['deadbug', 2], ['birddog', 2], ['sideplank', 2]], fin: false, run: true,
    why: 'Main running session: build to 30 minutes of continuous easy running, then add time. Finish with spine and core work.' },
  S: { name: 'Shoulder + Neck Care', short: 'Mobility', kind: 'str', optional: true, fullMin: 45, shortMin: 20,
    prep: [['genwarm', 1]],
    main: [['chintuck', 2], ['thorrot', 2], ['passthru', 2], ['hangdead', 2], ['catcow', 2], ['necktilt', 2]],
    cycles: [
      { name: 'Day 1 · Decompress & Mobilize',
        main: [['chintuck', 2], ['thorrot', 2], ['passthru', 2], ['hangdead', 2], ['catcow', 2], ['necktilt', 2]] },
      { name: 'Day 2 · Scapular Control & Posture',
        main: [['wallslide', 2], ['ytw', 2], ['scappush', 2], ['scappull', 2], ['threadneedle', 2], ['chiniso', 2]] },
      { name: 'Day 3 · Rotator Cuff & Tendon Resilience',
        main: [['extrot', 2], ['bandface', 2], ['scaption', 2], ['isohang', 2], ['doordec', 2], ['thorrot', 2]] }
    ],
    fin: false,
    why: 'Three rotating rest-day sessions for shoulder mobility, scapular fixation, neck relief, and rotator-cuff tendon resilience. Uses Easy / Moderate / Hard effort instead of reps in reserve.' },
  T: { name: 'Test day', short: 'Test', kind: 'test',
    prep: [['genwarm', 1], ['passthru', 1], ['ytw', 1], ['scappull', 1]],
    tests: [['pullup', 'pull'], ['dip', 'dip'], ['pushup', 'push'], ['invrow', 'row']],
    why: 'Find your current numbers so the return ramp starts from where you are now, not from 6 months ago.' }
};
export const PROGRAM_TPLS = ['A', 'B', 'C', 'D', 'S'];

export const TESTS = [
  ['pull', 'Pull-ups', 'Strict, full hang to chin over the bar. Stop at the first rep with bad form.'],
  ['dip', 'Dips', 'Upper arm to parallel, full lockout.'],
  ['push', 'Push-ups', 'Chest to fist height, body straight.'],
  ['row', 'Inverted rows', 'Under the dip bars, heels on the floor.']
];

// Run-walk ladder: r = run s, w = walk s, n = repeats; c = continuous minutes.
export const RUN = [
  { r: 60, w: 90, n: 8 }, { r: 90, w: 90, n: 7 }, { r: 120, w: 60, n: 7 }, { r: 180, w: 60, n: 6 }, { r: 240, w: 60, n: 5 }, { r: 300, w: 60, n: 4 },
  { r: 420, w: 60, n: 3 }, { r: 600, w: 60, n: 3 }, { c: 15 }, { c: 20 }, { c: 25 }, { c: 30 }, { c: 35 }, { c: 40 }, { c: 45 }
];

export const RUN_ALTS = { run: 'Run-walk', walk: 'Brisk walk', free: 'Free run', test: 'Run test' };

export function demoUrl(x) {
  const e = EX[x];
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${e ? e.n : x} proper form calisthenics`);
}
