# Foco — sound

- **Status:** prototype
- **Kind:** sound
- **Author:** Beltrán (with the studio's Claude)
- **Updated:** 2026-12-03

## Concept
Plays the performance's track (`track.mp3`, converted from Beltrán's WAV) on every wall, its low end on the sub, and listens to it: three bands, the level, onsets (spectral flux over an adaptive threshold) and big hits, ~30 times a second, sent to Foco over the BroadcastChannel `foco`. Foco reacts: short glitches on onsets, a white frame on a big hit (at most one in 2.5 s), a strobe while the track is loud and dense, the picture bending with the bass, more grain with the highs, the spots pulsing on the beat. With no track file, a 120 BPM test pattern.

## Solo path / Group path
Not interactive: the music leads; the hands drive Foco.

## Controls
Track volume, sub, loop, test pattern. In Foco: react, strobe, white frames on hits, warp.

## Audio
The track on `roomInput()` (every wall), low-passed (110 Hz) on `subInput()`.

## Status and tests
Lab: the visual receives the bands and onsets (test pattern). Not listened to in the room. The track is a recording, not synthesis: approved by Beltrán for this performance.

## Requests to the studio
None.
