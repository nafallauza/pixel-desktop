// Which monitor shows the board. Pure so node can test it.
// monitors: [{ index, builtin, width, height }]; choice: 'auto' | 'laptop' ('external' from older settings = 'auto')
// auto: an external monitor while one is plugged in (the largest if several), else the laptop.
export function pickMonitor(monitors, choice, primaryIndex) {
  const largest = list => [...list].sort((a, b) => b.width * b.height - a.width * a.height || (b.index === primaryIndex) - (a.index === primaryIndex))[0];
  const laptop = monitors.find(m => m.builtin), external = largest(monitors.filter(m => !m.builtin));
  const pick = choice === 'laptop' ? laptop : external ?? laptop;
  return (pick ?? monitors.find(m => m.index === primaryIndex) ?? monitors[0])?.index ?? primaryIndex;
}
