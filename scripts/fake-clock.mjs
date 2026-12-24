// The fake clock of the browser tests. A picture that the page asked for before the fake clock came can still arrive after
// it, with a real time stamp. The game takes that jump for a stall and stops the ranked show. So wait until two real
// pictures have passed, however slow the PC is, and only then stop the clock, `ahead` milliseconds later.
// The clock belongs to the whole browser context. A second page of that context has the fake clock from its first moment,
// so no real picture can come there, and there is nothing to wait for.
export async function stopClock(page, ahead = 250, time) {
  const real = await page.evaluate(() => {
    window.realPicture = window.requestAnimationFrame.bind(window);
    return window.requestAnimationFrame.toString().includes('[native code]');
  });
  await page.clock.install(time ? { time } : {});
  if (real) await page.evaluate(() => new Promise(done => {
    setTimeout(done, 3000);
    window.realPicture(() => window.realPicture(done));
  }));
  for (let turn = 1; ; turn++) {
    try {
      return await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + ahead));
    } catch (error) {
      // On a busy PC the clock can pass the chosen moment before the call arrives. It stands still by then, so ask again.
      if (turn === 3 || !error.message.includes('to the past')) throw error;
    }
  }
}
