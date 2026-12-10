# Assemble filler clips (scratch, do not merge)

Two visible jumps in the merged clips (PR 108), found by scene detection:

- A1, assemble.mp4 at 6.542 s (frame 156 -> 157): legs-only core jumps to full torso, shoulders and forearms.
  Bridge: Runway Seedance first = A1-first-asm-f156.png, last = A1-last-asm-f157.png, ~4 s, 16:9 1280x720.
  Prompt: "Torso armour plates, white shoulder pads and glowing pink and teal forearms fly in from off-screen and lock onto the robot one after another, static camera, same lighting, deep starfield background, smooth continuous motion, no cuts."
  Splice: assemble frames 0-156 + bridge + frames 157-end.
- H1, hero.mp4 at ~1.0-1.9 s: flash and two jump cuts from full body to chest close-up.
  Bridge: first = H1-first-hero-f20.png, last = H1-last-hero-f45.png, ~4 s.
  Prompt: "Slow smooth camera push-in from the full robot to a chest close-up, chest light brightens, a faint violet energy shield starts to form around it, deep starfield, continuous single shot, no cuts."
  Splice: hero frames 0-20 + bridge + frames 45-end.
