export function getStepDurations<T>(steps: readonly T[], hasNote: (step: T) => boolean): number[] {
  const durations = new Array<number>(steps.length).fill(1);
  const firstNote = steps.findIndex(hasNote);
  if (firstNote < 0) {
    return durations;
  }
  let nextNote = firstNote + steps.length;
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    const distance = nextNote - index;
    if (distance < steps.length) {
      durations[index] = distance;
    }
    if (hasNote(steps[index])) {
      nextNote = index;
    }
  }
  return durations;
}

export function getNoteDurationSteps(baseSteps: number, lengthFactor: number, lengthOffset: number): number {
  return (baseSteps * lengthFactor) / 100 + lengthOffset;
}
