# Cinematic entrance artwork and textures

The main vehicle plates reuse the original Snugglee Classic Entrances artwork.
The standard Motorcycle plate is repacked at the same aspect as the new
stage. The closed Rosso Wings pose and four optical trails were made using
built-in image generation. The source art was registered to the 720 × 360
stage and split into transparent layers by
[scripts/pack-vehicle-entrance-textures.py](../scripts/pack-vehicle-entrance-textures.py).
The resulting PNGs are in [assets/entrances/motion](../assets/entrances/motion);
neither the prompt images nor the Cuddle recording are required at runtime.

**Trail atlas prompt.** Four isolated, horizontally flowing transparent racing
VFX sprites: warm molten-orange fire with fine sparks, blue ion arcs with a
white core, champagne-gold light with dust, and a silver drift vapor wake.
Place them in four separate horizontal cells with transparent gutters, with
a bright root on the right. Preserve delicate bloom and smoke on true alpha.
No vehicles, background, matte, logos, grid or text.

**Closed Rosso Wings prompt.** Use the original Snugglee open-door Rosso Wings
sprite as the edit target. Close both butterfly doors into their seats and
restore transparency where they used to be. Keep the wheels, stance, body,
bumper, red finish, perspective and studio lighting registered to the open
pose. No background, ground, branding, text, or frame.
