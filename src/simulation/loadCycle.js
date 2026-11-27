/**
 * Artillery Crew Load Drill & Firing State Machine
 * States: EMPTY -> SPONGING -> RAMMING_CHARGE -> RAMMING_SHOT -> PRIMING -> READY -> FIRING -> RECOILING -> RECOVERING
 */

export const LOAD_STATE_LABELS = {
  EMPTY: 'Bore Empty — Ready to Sponge',
  SPONGING: '1/4 Sponging Bore (Extinguish Embers)',
  RAMMING_CHARGE: '2/4 Ramming 2.5 lb Powder Cartridge',
  RAMMING_SHOT: '3/4 Seating Shot & Sabot',
  PRIMING: '4/4 Inserting Friction Primer & Lanyard',
  READY: 'Loaded & Primed — Ready to Fire',
  FIRING: 'Ignition — Interior Ballistic Burn',
  RECOILING: 'Recoil & Muzzle Jump',
  RECOVERING: 'Running Gun Up to Battery'
};

const PHASE_DURATIONS = {
  SPONGING: 1.25,
  RAMMING_CHARGE: 1.35,
  RAMMING_SHOT: 1.35,
  PRIMING: 0.65
};

export function createLoadCycleController({ onPhaseChange, onReady, onPrimerState }) {
  let state = 'READY'; // Start loaded & primed so user can fire immediately
  let phaseElapsed = 0;
  let autoChain = false;

  function setState(next) {
    state = next;
    phaseElapsed = 0;
    const hasPrimer = next === 'PRIMING' || next === 'READY' || next === 'FIRING';
    onPrimerState?.(hasPrimer);
    onPhaseChange?.(state, LOAD_STATE_LABELS[state] || state);
    if (next === 'READY') {
      autoChain = false;
      onReady?.();
    }
  }

  function startFullLoad() {
    if (state === 'FIRING' || state === 'RECOILING') return false;
    autoChain = true;
    setState('SPONGING');
    return true;
  }

  function advanceLoadStep() {
    if (state === 'FIRING' || state === 'RECOILING' || state === 'RECOVERING') return false;
    autoChain = false;
    if (state === 'EMPTY') setState('SPONGING');
    else if (state === 'SPONGING') setState('RAMMING_CHARGE');
    else if (state === 'RAMMING_CHARGE') setState('RAMMING_SHOT');
    else if (state === 'RAMMING_SHOT') setState('PRIMING');
    else if (state === 'PRIMING') setState('READY');
    return true;
  }

  function quickLoad() {
    if (state === 'FIRING' || state === 'RECOILING') return false;
    autoChain = false;
    setState('READY');
    return true;
  }

  function beginFiring() {
    if (state !== 'READY') return false;
    autoChain = false;
    setState('FIRING');
    return true;
  }

  function enterRecoiling() {
    setState('RECOILING');
  }

  function enterRecovering() {
    setState('RECOVERING');
  }

  function enterEmpty() {
    setState('EMPTY');
  }

  function update(dt) {
    const dur = PHASE_DURATIONS[state];
    if (!dur) return { state, progress: state === 'READY' ? 1 : 0 };

    phaseElapsed += dt;
    const progress = Math.min(1, phaseElapsed / dur);

    if (phaseElapsed >= dur) {
      if (autoChain) {
        if (state === 'SPONGING') setState('RAMMING_CHARGE');
        else if (state === 'RAMMING_CHARGE') setState('RAMMING_SHOT');
        else if (state === 'RAMMING_SHOT') setState('PRIMING');
        else if (state === 'PRIMING') setState('READY');
      } else {
        if (state === 'SPONGING') setState('RAMMING_CHARGE');
        else if (state === 'PRIMMING' || state === 'PRIMING') setState('READY');
      }
    }

    return { state, progress };
  }

  return {
    getState: () => state,
    getLabel: () => LOAD_STATE_LABELS[state] || state,
    getProgress: () => {
      const dur = PHASE_DURATIONS[state];
      return dur ? Math.min(1, phaseElapsed / dur) : 1;
    },
    startFullLoad,
    advanceLoadStep,
    quickLoad,
    beginFiring,
    enterRecoiling,
    enterRecovering,
    enterEmpty,
    update
  };
}
