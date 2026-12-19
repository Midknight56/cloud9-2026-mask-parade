# Task 08: a sharpness check that follows the plate

Repo: Mask Parade, branch `task/arena-floor`. The arena picture `src/plates/MP-04.png` was reshaped: the floor now starts higher and is stretched (a higher camera). Everything passes (`npm test`, `npx tsc --noEmit`, `npm run build`, `npm run test:stage`, `npm run test:browser`, `npm run package`, `npm run test:e2e` with 36 PASS) except one line in `scripts/check-look.mjs`.

## Fault
The 1920x1080 floor sharpness check pins "Laplacian standard deviation above 45" (measured 56.8 on the old plate). A stretched floor is smoother by nature: the new plate measures 35.4. A fixed number does not follow the picture.

## Change
Make the check relative. In the same page, load the served plate file (`/MP-04.png`), draw it into an offscreen canvas at the size and position it has on the stage at 1920x1080 (the canvas CSS width times the device pixel ratio the stage uses), take the same crop of the floor, compute the same Laplacian standard deviation as `reference`, and assert that the live stage canvas keeps at least 80 percent of it (`sharpness >= 0.8 * reference`). Print both numbers and the ratio. Keep the old crop code; do not add a new helper file.

## Tests first
Show the new check fail when the stage back cloth is rendered soft: temporarily set the scenery cache scale in `src/dance/art.ts` back to 1 (the code that makes it 2 times the stage size), run `npm run test:look` and show the ratio below 0.8 and the failure, then restore the scale to 2 exactly (`git diff src/dance/art.ts` must be empty at the end). Then show the check pass.

## Done when
`npm run test:look` passes, and `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run test:stage`, `npm run test:browser` still pass. Do not commit, do not run git (the final `git diff src/dance/art.ts` shows nothing).
