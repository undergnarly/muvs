# Mix and WAV quality

5590b7e and 1813cae. Beatmaker compares the synchronized voice and full beat with equal-power gains and independent full-source playback. Bar selection, repetition and tempo use the analysis grid as the time reference. The fader leaves exports and overdub accompaniment alone.

The sampled kit was intact. The previous monitor used a 16 kHz mono analysis copy. The previous bounce decoded at the hardware rate, interpolated fractional starts, and passed through the live compressor. Native source playback, a full-bandwidth compatibility path, fixed 44.1 kHz decoding, nearest-frame starts, transparent peak protection and a stereo 24-bit print replace those paths.

Built and linted the Beatmaker module. 95 checks, 92 passed, 3 platform skips. Desktop, 390 px and 320 px Chrome checks covered gains, loop continuity, recording, layers and exports. A recreated export matched across four simulated output rates and three fader positions. Its residual against direct sample summation was below −120 dB relative to the signal. No owner audio, pattern or kit is included in Git. The precise download and listening device that prompted the investigation were unavailable.
