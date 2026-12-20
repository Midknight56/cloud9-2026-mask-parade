// The browser tests start their fake clocks at the real time of day. A run that crosses local midnight rolls the
// daily board to a new day in the middle of a show and fails for no game reason (seen at 11:57 PM: the saved results
// read 0, expected 2). Wait the danger window out. Returns the milliseconds waited (0 when it is safe to start).
// `now`, `sleep` and `say` are only replaced by the unit test.
export async function waitOutMidnight(
  minutes = 15,
  now = new Date(),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  say = text => console.log(text),
) {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const left = midnight - now;
  if (left > minutes * 60000) return 0;
  const wait = left + 60000;
  say(`Local midnight is ${Math.round(left / 1000)} s away. The browser tests start their clocks at the real time, so wait ${Math.round(wait / 1000)} s.`);
  await sleep(wait);
  return wait;
}
