# Foco

- **Status:** prototype
- **Kind:** visual
- **Author:** Beltrán (with the studio's Claude)
- **Updated:** 2026-12-03

## Concept
A film spotlight for a dancer. Black room; a large soft follow-spot (2.6 m) opens on the walls and reveals a room behind them, the Ressonància square (its baked 3D render projected onto the four walls) in black and white. Film texture: grain, flicker, dust, gate weave. Now and then a glitch: a negative frame, a torn band, a hard threshold, a mirrored image, a gate slip, an echo of the spot, a hard cut to another room. Refs: B&W follow-spot on a dancer seen from above, «Life is a dream», the 1920s light-and-hand stage photo.

## Solo path
Mixed mode: the performer touches a wall and the spot opens there, big enough to light the body; dragging moves it; letting go keeps it `hold` s. With nobody touching for 6 s the room plays by itself.

## Group path
One spot per hand (up to 10 at once).

## Controls
Mode (mixed / by itself / lighthouse / hands only), spot diameter and height, edge softness, brightness, what the light reveals (a different room each time, the square, the square at night, the mosaic, only light), image strength, lighthouse turn time (constant speed) and direction, lighthouse shape (round spot / tall beam), how often a new spot opens by itself, share of lighthouse turns, hand hold, grain, flicker, glitches, tone.

## Audio
None (the performance brings its own sound).

## Status and tests
Lab: auto, lighthouse, beam and hands captured at scale 0.5; no console errors. One full-strip WebGL2 pass. Not measured at scale 1 in the room.

## Requests to the studio
None.
