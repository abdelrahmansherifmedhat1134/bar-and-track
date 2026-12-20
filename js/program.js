// Training logic. Pure functions over a state snapshot; no DOM. Tested in tests/program.test.mjs.
import { EX, TPL, RUN, TESTS, VOL_TARGET, PROGRAM_TPLS } from './data.js';
import { activePaceFromRoute } from './gpsmath.js';
import { DAY, dayKey, fromKey, dayStart, daysBetween, addDays, clamp, mean, fmtDur, fmtDate, round1, MONTHS } from './util.js';

export const READY = { green: 3.5, yellow: 2.5 };

export function defaultProfile(now = Date.now()) {
  return {
    age: 21, height: 178, restHR: 65, restMain: 150, restAcc: 75, weekStart: 6,
    plan: { 6: 'A', 1: 'B', 3: 'C', 5: 'D' }, fastDays: [6, 1, 4], variant: {}, order: {}, programStart: null, restartedAt: null, deloadWeeks: [],
    trainTime: '18:00', morningTime: '08:00', updatedAt: 0, _ts: {}
  };
}

export function readinessScore(rd) {
  if (!rd || !rd.sleep || !rd.energy || !rd.sore || !rd.stress) return 0;
  return (rd.sleep + rd.energy + (6 - rd.sore) + (6 - rd.stress)) / 4;
}
export function readyZone(score) { if (!score) return 'green'; return score >= READY.green ? 'green' : score >= READY.yellow ? 'yellow' : 'red'; }

/** Ramp-up sets before a main lift: half reps at bodyweight, plus a lighter loaded set when the belt is on. */
export function rampUp(x, p) {
  const e = EX[x]; if (!e || !e.main || e.k !== 'reps') return [];
  const t = p.targets[0] || e.lo;
  if (!(p.load > 0)) return [{ t: Math.max(2, Math.ceil(t / 2)), l: 0 }];
  const half = Math.floor((p.load / 2) / 2.5) * 2.5;
  return half >= 2.5 ? [{ t: 5, l: 0 }, { t: 3, l: half }] : [{ t: 5, l: 0 }];
}

export function levelFromTest(min) {
  if (!min || min < 2) return 0; if (min < 3) return 2; if (min < 5) return 3; if (min < 8) return 5;
  if (min < 12) return 6; if (min < 15) return 7; if (min < 20) return 8; if (min < 25) return 9; return 10;
}
export function runDesc(L, full) {
  if (L.c) return full ? `${L.c} min continuous easy run` : `${Math.min(L.c, 12)} min easy run`;
  const n = full ? L.n : Math.max(2, Math.floor(720 / (L.r + L.w)));
  return `${n} × (${fmtDur(L.r)} run / ${fmtDur(L.w)} walk)`;
}
export function runPhases(L, full) {
  const ph = [{ n: 'Walk warm-up', s: 180, t: 'walk' }];
  if (L.c) ph.push({ n: 'Easy run', s: (full ? L.c : Math.min(L.c, 12)) * 60, t: 'run' });
  else {
    const n = full ? L.n : Math.max(2, Math.floor(720 / (L.r + L.w)));
    for (let i = 1; i <= n; i++) { ph.push({ n: `Run ${i}/${n}`, s: L.r, t: 'run' }); if (i < n) ph.push({ n: `Walk ${i}/${n}`, s: L.w, t: 'walk' }); }
  }
  ph.push({ n: 'Walk cool-down', s: 120, t: 'walk' });
  return ph;
}
/** Epley estimate of a one-rep max. */
export const epley = (load, reps) => load * (1 + reps / 30);

export function createModel(state, now = Date.now()) {
  const P = state.profile;
  const recs = Object.values(state.records || {}).filter((r) => r && !r.deleted);
  const sessions = recs.filter((r) => r.type === 'session').sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const real = sessions.filter((s) => !s.pending);
  const pending = sessions.filter((s) => s.pending);
  const weighins = recs.filter((r) => r.type === 'weigh' && r.kg > 0).sort((a, b) => a.d.localeCompare(b.d));
  const prehab = new Set(recs.filter((r) => r.type === 'prehab').map((r) => r.d));
  const tests = real.filter((s) => s.kind === 'test' && s.test).map((s) => ({ ...s.test, date: s.test.date || dayKey(s.date) })).sort((a, b) => a.date.localeCompare(b.date));
  const memo = new Map();
  const cached = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };

  const vx = (base) => (P.variant && P.variant[base] && EX[P.variant[base]] ? P.variant[base] : base);
  function bwAt(t) {
    const k = dayKey(t); let w = weighins.length ? weighins[0].kg : 67;
    for (const x of weighins) if (x.d <= k) w = x.kg; else break;
    return w;
  }
  const lastTest = () => (tests.length ? tests[tests.length - 1] : null);
  function testMax(x) { const e = EX[x], t = lastTest(); if (!e || !e.test || !t || !t[e.test]) return 0; return Math.round(t[e.test] * (e.tf || 1)); }

  /** The program starts on the first test after the last restart (robust even if the setting was lost in sync). */
  const programStart = P.programStart || (tests.find((x) => !P.restartedAt || x.date >= P.restartedAt) || {}).date || null;
  function phaseInfo(t = now) {
    if (!programStart) return { key: 'test', name: 'Test week', week: 0, rir: 3 };
    const week = Math.floor(daysBetween(fromKey(programStart), t) / 7) + 1;
    if (week <= 2) return { key: 'reentry', name: 'Re-entry', week, pct: 0.5, rir: 4, desc: 'About half your tested max per set with 4 reps in reserve. Tendons and joints catch up; you should finish feeling you could do much more.' };
    if (week <= 4) return { key: 'rebuild', name: 'Rebuild', week, pct: 0.65, rir: 3, desc: 'About two-thirds of your max with 3 reps in reserve. Full set counts return.' };
    const forced = new Set(P.deloadWeeks || []);
    let cw = 0, block = 1;
    for (let w = 5; w <= week; w++) {
      cw++;
      if (cw === 6 || forced.has(w)) {
        if (w === week) return { key: 'deload', name: `Deload · block ${block}`, week, rir: 4, block, cw, forced: forced.has(w) && cw !== 6, desc: 'Fewer sets, easier reps, no weight increases. Prioritize recovery; testing is optional.' };
        cw = 0; block++;
      }
    }
    return { key: 'build', name: `Build ${block} · week ${cw}/5`, week, rir: cw <= 2 ? 2 : 1, block, cw, desc: 'Double progression: add reps until every set hits the top of the range, then add weight with the belt.' };
  }

  function histOf(x) {
    return cached('h:' + x, () => {
      const out = [];
      for (const s of real) for (const it of (s.items || [])) if (it.x === x) {
        const sets = (it.sets || []).filter((z) => +z.r > 0);
        if (!sets.length) continue;
        const rirs = sets.map((z) => z.rir).filter((v) => v != null && v !== '').map(Number);
        out.push({
          reps: sets.map((z) => +z.r),
          kg: Math.max(...sets.map((z) => +z.kg || 0)),
          rir: rirs.length ? mean(rirs) : null,
          minRir: rirs.length ? Math.min(...rirs) : null,
          lastRir: rirs.length ? rirs[rirs.length - 1] : null,
          date: s.date, sid: s.id, phase: s.phase || null,
          zone: s.ready && s.ready.score ? readyZone(s.ready.score) : 'green'
        });
      }
      return out;
    });
  }

  /** Prescription for one exercise. ctx: {phase, zone, short} */
  function presc(x, n, ctx) {
    const e = EX[x], ph = ctx.phase, zone = ctx.zone || 'green';
    const inc0 = e.k === 'hold' ? 5 : 1;
    if (e.prep) {
      const sets = ctx.short ? 1 : n; const h = histOf(x)[0];
      const t = h ? clamp(Math.max(...h.reps), e.lo, e.hi) : e.lo;
      const isMob = !!e.mob;
      return { x, sets, targets: Array(sets).fill(t), load: 0, status: '', rir: 3, prep: !isMob, mob: isMob };
    }
    let sets = n;
    if (ph.key === 'reentry') sets = Math.max(2, n - 1);
    if (ph.key === 'deload') sets = Math.max(1, Math.round(n * 0.6));
    if (ctx.short) sets = Math.min(sets, 2);
    if (zone === 'red') sets = Math.max(1, sets - 1);
    const hist = histOf(x), last = hist[0], canLoad = !!e.wlo;
    const rirTarget = ph.rir ?? 2;
    let load = 0, targets, status = '';
    const allowInc = ph.key === 'build' && zone === 'green';
    if (ph.key === 'reentry' || ph.key === 'rebuild' || ph.key === 'test') {
      const m = testMax(x), pct = ph.pct || 0.5;
      let t = m ? Math.max(1, Math.round(m * pct)) : e.lo;
      if (last && m) {
        const prevMin = Math.min(...last.reps);
        t = Math.max(t, Math.min(prevMin + inc0, Math.round(m * (pct + 0.1))));
      } else if (last && !m) {
        // Non-tested exercises still progress conservatively during the 4-week ramp.
        const mid = Math.round((e.lo + e.hi) / 2);
        const cap = ph.key === 'reentry' ? mid : e.hi;
        const grind = last.minRir != null && last.minRir < Math.max(1, rirTarget - 1);
        t = grind ? Math.min(...last.reps) : Math.min(cap, Math.round(mean(last.reps)) + inc0);
      }
      targets = Array(sets).fill(clamp(t, 1, e.hi));
      load = e.always ? (last ? last.kg : (e.start || 0)) : 0; status = 'ramp';
    } else if (!last) {
      const m = testMax(x); const t = m ? clamp(Math.round(m * 0.7), e.lo, e.hi) : e.lo;
      targets = Array(sets).fill(t); load = e.always ? (e.start || 0) : 0; status = 'new';
    } else {
      load = last.kg;
      const rng = load > 0 && canLoad ? [e.wlo, e.whi] : [e.lo, e.hi];
      const top = last.reps.length >= sets && last.reps.every((v) => v >= rng[1]);
      const grinding = (last.rir != null && last.rir < 1) || (last.minRir != null && last.minRir < 1);
      const easy = last.rir != null && last.rir >= rirTarget + 2 && (last.minRir == null || last.minRir >= rirTarget + 1);
      if (top) {
        if (!allowInc || grinding) { targets = Array(sets).fill(rng[1]); status = grinding && allowInc ? 'grind' : 'hold'; }
        else if (canLoad) {
          const steps = easy ? 2 : 1;
          load = load > 0 ? load + e.step * steps : e.step * steps;
          const prevAvg = mean(last.reps);
          const scaled = Math.max(e.wlo, Math.round(prevAvg * (steps === 2 ? 0.7 : 0.78)));
          targets = Array(sets).fill(Math.min(e.whi, scaled));
          status = 'load+';
        }
        else if (e.always) { load = load + e.step; targets = Array(sets).fill(e.lo); status = 'load+'; }
        else if (e.next) { targets = Array(sets).fill(e.hi); status = 'upgrade'; }
        else { targets = Array(sets).fill(e.hi); status = 'top'; }
      } else {
        // Lagging-set double progression: add reps to the lowest set(s) first instead of demanding +1 on every set.
        const inc = easy && allowInc ? inc0 * 2 : (grinding ? 0 : inc0);
        const baseReps = Array.from({ length: sets }, (_, i) => last.reps[i] ?? last.reps[last.reps.length - 1]);
        if (inc === 0) {
          targets = baseReps.map((b) => clamp(b, rng[0], rng[1]));
          status = grinding && allowInc ? 'grind' : '';
        } else if (easy && allowInc) {
          targets = baseReps.map((b) => clamp(b + inc, rng[0], rng[1]));
        } else {
          const below = baseReps.map((b, i) => ({ b, i })).filter((x) => x.b < rng[1]);
          const minBelow = below.length ? Math.min(...below.map((x) => x.b)) : rng[1];
          let bumped = false;
          targets = baseReps.map((b) => {
            if (!bumped && b < rng[1] && b === minBelow) { bumped = true; return clamp(b + inc, rng[0], rng[1]); }
            return clamp(b, rng[0], rng[1]);
          });
        }
        if (load > 0 && hist.length >= 2 && hist.slice(0, 2).every((h) => mean(h.reps) < rng[0])) {
          load = Math.max(0, load - e.step);
          status = 'load-';
        } else if (load === 0 && hist.length >= 3 && hist.slice(0, 3).every((h) => h.kg === 0 && h.phase === 'build')) {
          const avgs = hist.slice(0, 3).map((h) => mean(h.reps));
          if (avgs[0] <= avgs[1] && avgs[1] <= avgs[2] && avgs[0] < rng[1]) status = 'stall';
        }
      }
      if (ph.key === 'deload') targets = targets.map((v) => Math.max(1, Math.round(v * 0.8)));
    }
    if (zone === 'yellow') targets = targets.map((v) => Math.max(1, v - inc0));
    if (zone === 'red') targets = targets.map((v) => Math.max(1, v - 2 * inc0));
    return { x, sets, targets, load, status, rir: rirTarget + (zone === 'green' ? 0 : 1) };
  }

  function runLevel() {
    return cached('runLevel', () => {
      const runs = real.filter((s) => s.run && s.run.full && s.run.alt === 'run' && s.run.completed);
      const t = lastTest(); const base = t ? levelFromTest(t.runMin) : 0;
      if (!runs.length) return { lvl: base, why: t ? 'Set from your test run.' : 'Starting level.' };
      const s = runs[0], r = s.run, eff = +r.effort || +(s.post && s.post.rpe) || 6, knee = s.post && s.post.kn;
      const lvl = clamp(+r.lvl || 0, 0, RUN.length - 1);
      if (r.completed === 'no' || knee === 'pain') return { lvl: Math.max(0, lvl - 1), why: 'Last run was cut short or the knee hurt, so one step back.' };
      if (r.completed === 'part' || eff >= 7) return { lvl, why: 'Repeat this level until it feels easy (effort 6 or less).' };
      return { lvl: Math.min(RUN.length - 1, lvl + 1), why: 'Last run felt comfortable, so you move up a level.' };
    });
  }

  /** Recommended easy-run pace (s/km) & progression from clean or gap-recovered GPS history. */
  function pacePlan(lvl = runLevel().lvl) {
    return cached('pace:' + lvl, () => {
      const round5 = (v) => Math.round(v / 5) * 5;
      const samples = [];
      for (const s of real) {
        const g = s.run && s.run.gps; if (!g) continue;
        let pace = null;
        if (g.km >= 1.5 && g.pace >= 210 && g.pace <= 630) pace = +g.pace;
        else if (g.route && g.route.length >= 2) {
          const rec = activePaceFromRoute(g.route);
          if (rec && rec >= 210 && rec <= 630) pace = rec;
        }
        if (pace) samples.push({ pace, eff: +(s.run.effort || (s.post && s.post.rpe) || 6), lvl: +(s.run.lvl || 0) });
      }
      if (!samples.length) return { target: 420, band: 20, baseline: null, stage: 'base', why: 'Default easy base pace (~7:00 /km) until a clean GPS run is logged.' };
      const recent = samples.slice(0, 4);
      const paces = recent.map((x) => x.pace).sort((a, b) => a - b);
      const med = paces[Math.floor(paces.length / 2)];
      const avgEff = mean(recent.map((x) => x.eff));
      // Below L12 (30 min continuous): prioritize building easy aerobic duration; slow target slightly if effort is high.
      if (lvl < 11) {
        const adj = avgEff >= 7 ? 20 : avgEff <= 5 ? -5 : 5;
        const target = clamp(round5(med + adj), 315, 510);
        const why = avgEff >= 7
          ? `Recent GPS median was ${Math.floor(med / 60)}:${String(Math.round(med % 60)).padStart(2, '0')}/km at ${avgEff.toFixed(1)}/10 effort. Ease to ~${Math.floor(target / 60)}:${String(Math.round(target % 60)).padStart(2, '0')}/km so breathing stays easy and duration advances.`
          : `Building aerobic base to 30 min nonstop around ${Math.floor(target / 60)}:${String(Math.round(target % 60)).padStart(2, '0')}/km.`;
        return { target, band: 20, baseline: Math.round(med), stage: 'base', why };
      }
      // At L12+: every 2 easy valid runs (effort <= 6) steps target pace faster by 10 s/km.
      const easyCount = samples.filter((x) => x.lvl >= 11 && x.eff <= 6).length;
      const steps = Math.floor(easyCount / 2);
      const target = clamp(round5(med - steps * 10), 300, 480);
      return { target, band: 20, baseline: Math.round(med), stage: 'pace', why: `Endurance base built (30+ min). Gradual pace progression: ${Math.floor(target / 60)}:${String(Math.round(target % 60)).padStart(2, '0')}/km target (easy effort ≤ 6/10).` };
    });
  }

  function planSession(tid, ctx) {
    const T = TPL[tid]; const items = [];
    let cycleIdx = null, cycleName = '';
    let baseMain = T.main || [];
    if (T.cycles && T.cycles.length) {
      cycleIdx = ctx.cycleIdx != null ? ctx.cycleIdx : (real.filter((s) => s.tpl === tid).length % T.cycles.length);
      const cyc = T.cycles[cycleIdx % T.cycles.length];
      cycleName = cyc.name; baseMain = cyc.main;
    }
    let prep = T.prep || []; if (ctx.short) prep = prep.slice(0, 2);
    for (const [b, n] of prep) items.push({ ...presc(b, n, ctx), sec: 'prep' });
    let main = baseMain.map(([b, n]) => [vx(b), n, b]);
    if (ctx.sh) {
      const used = new Set();
      main = main.map(([x, n, b]) => {
        if (!EX[x].sh) { used.add(x); return [x, n, b]; }
        let sub = x === 'diamond' ? 'triext' : x === 'dip' ? 'pushup' : 'wallslide';
        if (used.has(sub)) sub = sub === 'pushup' ? 'triext' : 'revfly';
        used.add(sub);
        return [sub, n, b];
      });
    }
    if (ctx.kn) {
      const hadKnee = main.some(([x]) => EX[x].knee);
      main = main.filter(([x]) => !EX[x].knee);
      if (hadKnee) main.push(['tke', 3, 'tke']);
    }
    if (ctx.short) main = main.slice(0, 3);
    const seen = new Set();
    for (const [x, n, b] of main) {
      if (seen.has(x)) continue; seen.add(x);
      const p = presc(x, n, ctx);
      if (ctx.sh && EX[b] && EX[b].sh && EX[x] && x === 'pushup') { p.load = 0; if (p.status === 'load+') p.status = 'hold'; }
      items.push({ ...p, sec: 'main', base: b, warm: rampUp(x, p) });
    }
    let run = null;
    if (T.run || (T.fin && !ctx.short && ctx.zone !== 'red')) {
      const full = !!T.run, rl = runLevel(), pp = pacePlan(rl.lvl);
      if (ctx.kn) run = { alt: 'walk', full, lvl: rl.lvl, desc: 'Brisk walk, 20 min (knee flagged today)', phases: [{ n: 'Brisk walk', s: 1200, t: 'run' }] };
      else { const L = RUN[rl.lvl]; run = { alt: 'run', full, lvl: rl.lvl, desc: runDesc(L, full), phases: runPhases(L, full), why: rl.why, paceTarget: pp.target, paceRecommended: pp.target, paceBand: pp.band, paceWhy: pp.why, paceStage: pp.stage }; }
    }
    // Apply custom per-template order if saved; default puts running first when present.
    const defaultOrder = [];
    if (run) defaultOrder.push('run');
    items.forEach((_, idx) => defaultOrder.push('i:' + idx));
    return { items, run, order: defaultOrder, cycleIdx, cycleName };
  }
  /** Guided test day: warm-up, one all-out set per test (3–4 min apart), then the run test. */
  function planTest(ctx) {
    const T = TPL.T, last = lastTest() || {};
    const items = T.prep.map(([b, n]) => ({ ...presc(b, n, { ...ctx, short: false }), sec: 'prep' }));
    for (const [x, key] of T.tests) items.push({ x, sec: 'test', testKey: key, sets: 1, targets: [last[key] || EX[x].lo], load: 0, status: '', rir: 0, warm: [], last: last[key] || null });
    return { items, run: { alt: 'test', full: false, lvl: 0, phases: null, desc: 'Easy talking pace on the track. Stop when you would need to walk, or at 20 minutes', why: '' } };
  }
  const ctxFor = (tid, extra = {}) => ({ tpl: tid, phase: phaseInfo(), zone: 'green', short: false, sh: false, kn: false, rd: null, fasted: isFastDay(now), ...extra });
  /** Days the user fasts (from Plan): sessions on them are tagged so time-of-day and fasting can be compared. */
  function isFastDay(t) { return (P.fastDays || []).includes(new Date(t).getDay()); }

  function weekStartOf(t) { const x = new Date(t); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() - P.weekStart + 7) % 7)); return x; }
  function weeks(n) {
    return cached('weeks:' + n, () => {
      const cur = weekStartOf(now), arr = [];
      for (let i = n - 1; i >= 0; i--) { const s = addDays(cur, -7 * i); const e = addDays(s, 7); arr.push({ s, e, strMin: 0, runMin: 0, count: 0, days: new Set(), vol: {}, km: 0 }); }
      for (const x of real) {
        const t = new Date(x.date); const w = arr.find((w) => t >= w.s && t < w.e); if (!w) continue;
        w.count++; w.days.add(dayKey(t)); const m = Math.min(180, Math.max(0, (x.dur || 0) / 60));
        if (x.kind === 'run') w.runMin += m; else w.strMin += m;
        if (x.run && x.run.gps && x.run.gps.km) w.km += x.run.gps.km;
        for (const it of (x.items || [])) {
          if (it.sec !== 'main' || !EX[it.x]) continue;
          const c = (it.sets || []).filter((z) => +z.r > 0).length;
          EX[it.x].g.forEach((g, i) => { w.vol[g] = (w.vol[g] || 0) + c * (i === 0 ? 1 : 0.5); });
        }
      }
      return arr;
    });
  }
  const plannedDays = () => Object.values(P.plan || {}).filter((id) => TPL[id]).length;
  function streak() {
    const need = Math.max(1, Math.min(3, plannedDays())); const ws = weeks(52).slice(); let n = 0;
    const cur = ws.pop(); if (cur.days.size >= need) n++;
    for (let i = ws.length - 1; i >= 0; i--) { if (ws[i].days.size >= need) n++; else break; }
    return { n, need };
  }
  function e1rm(x, includeRir = true) {
    return cached('e1:' + x + ':' + (includeRir ? 1 : 0), () => {
      const pts = [];
      const e = EX[x]; if (!e) return pts;
      const bwPct = e.bwPct ?? (e.wlo || ['pullup', 'chinup', 'dip', 'pushup'].includes(x) ? 1 : 0);
      for (const s of real.slice().reverse()) for (const it of (s.items || [])) if (it.x === x) {
        const bw = bwPct ? bwAt(s.date) * bwPct : 0;
        let best = 0;
        for (const z of it.sets || []) if (+z.r > 0) {
          const effReps = +z.r + (includeRir && z.rir != null && z.rir !== '' ? +z.rir : 0);
          best = Math.max(best, epley(bw + (+z.kg || 0), effReps));
        }
        if (best) pts.push({ x: +new Date(s.date), y: best, phase: s.phase || null, zone: s.ready && s.ready.score ? readyZone(s.ready.score) : 'green' });
      }
      return pts;
    });
  }

  /** Session training load (sRPE): caps unpaused outliers and uses working sets for strength. */
  const sessLoad = (s) => {
    const rpe = (s.post && +s.post.rpe) || (s.kind === 'test' ? 8 : 6);
    const cappedMin = Math.min(180, Math.max(0, (s.dur || 0) / 60));
    if (s.kind === 'str') {
      const wSets = (s.items || []).filter((i) => i.sec === 'main').reduce((a, i) => a + (i.sets || []).filter((z) => +z.r > 0).length, 0);
      return wSets > 0 ? wSets * rpe * 2.5 : rpe * cappedMin;
    }
    return rpe * cappedMin;
  };
  /** Bias-corrected Banister-style fitness (42 d) / fatigue (7 d) EWMAs of daily load. */
  function banister(days = 84) {
    return cached('ban:' + days, () => {
      const byDay = {};
      for (const s of real) { const k = dayKey(s.date); byDay[k] = (byDay[k] || 0) + sessLoad(s); }
      const first = real.length ? dayStart(real[real.length - 1].date) : dayStart(now);
      const start = Math.min(first, dayStart(addDays(now, -days)));
      const a1 = 1 - Math.exp(-1 / 42), a2 = 1 - Math.exp(-1 / 7);
      let fitRaw = 0, fatRaw = 0, w1 = 0, w2 = 0; const out = [];
      const total = daysBetween(start, now);
      for (let i = 0; i <= total; i++) {
        const d = addDays(start, i); const k = dayKey(d); const L = byDay[k] || 0;
        const active = d >= first;
        if (active) {
          fitRaw += a1 * (L - fitRaw); fatRaw += a2 * (L - fatRaw);
          w1 += a1 * (1 - w1); w2 += a2 * (1 - w2);
        }
        const fit = w1 > 0 ? fitRaw / w1 : 0;
        const fat = w2 > 0 ? fatRaw / w2 : 0;
        if (i > total - days) out.push({ x: +d, fit, fat, form: fit - fat });
      }
      const hist = real.length ? daysBetween(first, now) : 0;
      return { pts: out, last: out[out.length - 1] || { fit: 0, fat: 0, form: 0 }, historyDays: hist };
    });
  }
  /** True when fatigue has outrun fitness for 3+ days, or main-lift strength is dropping. */
  function fatigueSignal() {
    const b = banister(); const ph = phaseInfo();
    if (b.historyDays < 21 || ph.key !== 'build') return null;
    const recent = b.pts.slice(-3); const spike = recent.length === 3 && recent.every((p) => p.fit > 0 && p.fat / p.fit > 1.5);
    let drop = null;
    for (const x of ['pullup', 'dip', 'chinup']) {
      const pts = e1rm(x, true).filter((p) => p.phase !== 'deload' && p.zone !== 'red');
      if (pts.length < 4) continue;
      const lastP = pts[pts.length - 1].y, prev = mean(pts.slice(-4, -1).map((p) => p.y));
      if (prev && lastP < prev * 0.95) { drop = EX[x].n; break; }
    }
    if (!spike && !drop) return null;
    return { spike, drop };
  }

  function volumeTargetsMissed(w) {
    return Object.entries(VOL_TARGET).filter(([g, [a]]) => (w.vol[g] || 0) < a).map(([g]) => g);
  }

  function coachNotes() {
    const N = []; const ph = phaseInfo();
    for (const s of pending) N.push({ tone: 'warn', title: `Add details: ${s.title}`, body: `Saved as "fill in later" on ${fmtDate(s.date)}. Until you add the real numbers, the coach assumes you did the plan.`, btn: ['Add details', 'edit', s.id] });
    if (ph.key !== 'test') N.push({ tone: 'bar', title: `Week ${ph.week}: ${ph.name}`, body: ph.desc });
    if (ph.key === 'deload') N.push({ tone: 'info', title: 'Deload week · recovery focus', body: 'Cut sets and effort this week so fatigue drops. An optional test day is available if you want new benchmarks.', btn: ['Optional test', 'start', 'T'] });
    const fs = fatigueSignal();
    if (fs) N.push({ tone: 'warn', title: 'Fatigue is building up', body: (fs.drop ? `${fs.drop} strength dropped more than 5% versus your recent sessions. ` : '') + (fs.spike ? 'Your recent training load is well above what your body is used to. ' : '') + 'Taking the deload week now usually brings a rebound.', btn: ['Deload this week', 'deloadnow', ''] });
    const lastLeg = real.find((s) => s.tpl === 'B');
    if (ph.key !== 'test' && (!lastLeg || daysBetween(dayStart(lastLeg.date), now) >= 14)) {
      N.push({ tone: 'warn', title: 'Lower + Back overdue', body: lastLeg ? `It has been ${daysBetween(dayStart(lastLeg.date), now)} days since Lower + Back. Strong quads and hamstrings protect your knee.` : 'You have not logged a Lower + Back session yet. Strong quads and hamstrings protect your knee.', btn: ['Start Lower', 'start', 'B'] });
    }
    const ctx = { phase: ph, zone: 'green' }; const seen = new Set();
    for (const id of PROGRAM_TPLS) for (const [b, n] of (TPL[id].main || [])) {
      const x = vx(b); if (seen.has(x)) continue; seen.add(x); const p = presc(x, n, ctx);
      if (p.status === 'load+') N.push({ tone: 'good', title: `Add weight: ${EX[x].n}`, body: `Every set hit the top of the range. Next time: ${p.sets} × ${p.targets[0]} @ +${p.load} kg.` });
      if (p.status === 'upgrade') N.push({ tone: 'good', title: `Ready for ${EX[EX[x].next].n}`, body: `Every set of ${EX[x].n} hit ${EX[x].hi}. Switch to the harder version.`, btn: ['Switch', 'variant', `${b}:${EX[x].next}`] });
      if (p.status === 'load-') N.push({ tone: 'warn', title: `Lower the weight: ${EX[x].n}`, body: `Two sessions under ${EX[x].wlo} reps average. Next time: +${p.load} kg.` });
      if (p.status === 'grind') N.push({ tone: 'warn', title: `Hold weight: ${EX[x].n}`, body: 'You hit near failure (0 RIR). Repeat until it is smoother before adding reps or weight.' });
      if (p.status === 'stall') N.push({ tone: 'warn', title: `Plateau on ${EX[x].n}`, body: 'Three sessions without rep progress. Try adding a slow 3 s lowering, an extra set, or switching to a variation.' });
    }
    const rds = real.filter((s) => s.ready && s.ready.score).slice(0, 3);
    if (rds.length === 3 && rds.every((s) => s.ready.score < 2.8)) N.push({ tone: 'warn', title: 'Recovery is running low', body: 'Your last three readiness checks were low. Prioritise sleep and food this week, and use short mode until it improves.' });
    const posts = real.filter((s) => s.post).slice(0, 2);
    if (posts.length === 2 && posts.every((s) => s.post.sh === 'pain')) N.push({ tone: 'warn', title: 'Shoulder pain twice in a row', body: 'Drop dips and weighted pushing for a week, keep the morning shoulder routine daily, and see a physiotherapist if it continues.' });
    if (posts.length === 2 && posts.every((s) => s.post.kn === 'pain')) N.push({ tone: 'warn', title: 'Knee pain twice in a row', body: 'Use the knee flag before sessions (it removes knee-heavy work and turns runs into walks), and have the knee checked.' });
    const lw = weighins[weighins.length - 1];
    if (!lw || daysBetween(fromKey(lw.d), now) >= 7) N.push({ tone: 'info', title: 'Weekly weigh-in', body: 'Morning, after the toilet, before eating.', weigh: true });
    if (weighins.length >= 3) {
      const a = weighins[weighins.length - 1]; const b = weighins.find((w) => daysBetween(fromKey(w.d), fromKey(a.d)) <= 35) || weighins[0];
      const d = daysBetween(fromKey(b.d), fromKey(a.d));
      if (d >= 21) { const pm = ((a.kg - b.kg) / d) * 30;
        if (pm < 0.1) N.push({ tone: 'warn', title: 'Weight is not going up', body: `${pm >= 0 ? '+' : ''}${pm.toFixed(2)} kg a month. For muscle gain aim for +0.25–0.5 kg a month: one extra meal or a milk and peanut-butter shake a day.` });
        else if (pm > 0.8) N.push({ tone: 'warn', title: 'Gaining fast', body: `+${pm.toFixed(2)} kg a month. Above about 0.5 kg a month much of the gain is fat; trim portions slightly.` }); }
    }
    return N;
  }

  function weeklyReport(offset = 1) {
    const ws = weeks(offset + 1); const w = ws[0]; if (!w) return null;
    const start = w.s, end = w.e;
    const inWeek = real.filter((s) => { const t = new Date(s.date); return t >= start && t < end; });
    const planned = plannedDays();
    const lines = [];
    lines.push(`# Week of ${fmtDate(start)}`);
    const ph = phaseInfo(+start + 3 * DAY);
    lines.push(`Phase: ${ph.name}${ph.week ? ` (program week ${ph.week})` : ''}`);
    lines.push(`Sessions: ${w.days.size}/${planned} days · ${Math.round(w.strMin)} min strength · ${Math.round(w.runMin)} min running`);
    const vol = Object.keys(VOL_TARGET).map((g) => `${g} ${round1(w.vol[g] || 0)}`).join(', ');
    lines.push(`Hard sets: ${vol}`);
    const missed = volumeTargetsMissed(w); if (missed.length && w.count) lines.push(`Below growth range: ${missed.join(', ')}`);
    for (const x of ['pullup', 'dip', 'chinup', 'pushup']) {
      const pts = e1rm(x).filter((p) => p.x < +end); const inW = pts.filter((p) => p.x >= +start);
      if (inW.length) { const prev = pts.filter((p) => p.x < +start).slice(-1)[0]; const cur = Math.max(...inW.map((p) => p.y));
        lines.push(`${EX[x].n} est. 1RM: ${cur.toFixed(1)} kg${prev ? ` (${cur >= prev.y ? '+' : ''}${(cur - prev.y).toFixed(1)} vs before)` : ''}`); }
    }
    const runs = inWeek.filter((s) => s.run && s.run.alt !== 'walk');
    if (runs.length) lines.push(`Runs: ${runs.map((s) => `${s.run.alt === 'free' ? 'free run' : s.run.alt === 'test' ? 'run test' : 'L' + ((+s.run.lvl || 0) + 1)} ${s.run.completed || ''}${s.run.gps && s.run.gps.km ? ` ${s.run.gps.km.toFixed(2)} km` : ''}`).join('; ')}`);
    const rd = inWeek.filter((s) => s.ready && s.ready.score).map((s) => s.ready.score);
    if (rd.length) lines.push(`Readiness avg: ${mean(rd).toFixed(1)}/5`);
    const rp = inWeek.filter((s) => s.post && s.post.rpe).map((s) => +s.post.rpe);
    if (rp.length) lines.push(`Session effort avg: ${mean(rp).toFixed(1)}/10`);
    const pains = inWeek.filter((s) => s.post && (s.post.sh === 'pain' || s.post.kn === 'pain'));
    if (pains.length) lines.push(`Pain reported: ${pains.map((s) => `${fmtDate(s.date)} ${s.post.sh === 'pain' ? 'shoulder ' : ''}${s.post.kn === 'pain' ? 'knee' : ''}`).join('; ')}`);
    let pre = 0; for (let i = 0; i < 7; i++) if (prehab.has(dayKey(addDays(start, i)))) pre++;
    const mob = inWeek.filter((s) => s.tpl === 'S').length;
    lines.push(`Morning shoulder routine: ${pre}/7 days${mob ? ` · Mobility sessions: ${mob}` : ''}`);
    const wIn = weighins.filter((x) => x.d >= dayKey(start) && x.d < dayKey(end));
    if (wIn.length) lines.push(`Bodyweight: ${wIn[wIn.length - 1].kg} kg`);
    const notes = inWeek.filter((s) => s.post && s.post.notes).map((s) => `- ${fmtDate(s.date)}: ${s.post.notes}`);
    if (notes.length) { lines.push('Notes:'); lines.push(...notes); }
    return { start, end, count: w.count, days: w.days.size, planned, text: lines.join('\n') };
  }

  /** How well sessions went (reps done as a % of the planned reps on the main lifts) grouped by time of day,
   *  fasting and readiness, from live-logged sessions only (their start time and effort are real). */
  function trainingTimes() {
    const rows = [];
    for (const s of real) {
      if (s.mode !== 'live' || s.kind === 'test') continue;
      let done = 0, plan = 0;
      for (const it of s.items || []) {
        if (it.sec !== 'main' || !it.plan || !it.plan.targets) continue;
        it.sets.forEach((z, j) => { const t = it.plan.targets[j] ?? it.plan.targets[it.plan.targets.length - 1]; if (t > 0) { done += Math.min(+z.r || 0, t * 2); plan += t; } });
      }
      if (!plan) continue;
      const h = new Date(s.date).getHours();
      rows.push({ hit: (done / plan) * 100, tod: h < 8 ? 'early' : h < 16 ? 'day' : 'evening', fasted: !!s.fasted, ready: s.ready && s.ready.score ? s.ready.score : null, dur: s.dur ? s.dur / 60 : null });
    }
    const agg = (f) => { const g = rows.filter(f); const avg = (k) => { const v = g.map((r) => r[k]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }; return { n: g.length, hit: avg('hit'), ready: avg('ready'), dur: avg('dur') }; };
    return {
      total: rows.length,
      groups: [
        ['Early (before 8:00)', agg((r) => r.tod === 'early')], ['Daytime (8:00–16:00)', agg((r) => r.tod === 'day')], ['Evening (after 16:00)', agg((r) => r.tod === 'evening')],
        ['Fasting days', agg((r) => r.fasted)], ['Non-fasting days', agg((r) => !r.fasted)],
        ['Readiness 4+', agg((r) => r.ready >= 4)], ['Readiness under 3', agg((r) => r.ready != null && r.ready < 3)]
      ]
    };
  }

  return {
    P, programStart, sessions, real, trainingTimes, pending, weighins, prehab, tests, vx, bwAt, lastTest, testMax, phaseInfo, histOf, presc, runLevel, pacePlan,
    planSession, planTest, ctxFor, isFastDay, weekStartOf, weeks, plannedDays, streak, e1rm, banister, fatigueSignal, coachNotes, weeklyReport, sessLoad
  };
}
