# Snugglee 3.6 — Animated Entrance Store

- Adds three new animated entrance sequences: Infernal Rider, Thunder Hypercar, Dragon Sovereign.
- Entrances animate as one-shot transparent overlays over the existing live room; the room layout does not move or reflow.
- Purchases are server-authoritative: users can unlock by coin price or qualifying VIP tier.
- Owner, Super Admin, Admin and Official accounts receive eligible entrance cosmetics free.
- Acquisition can immediately equip the selected entrance.
- Coin deductions are atomic and recorded in wallet_ledger.
- Production Supabase migration applied: animated_entrance_store_and_acquisition.

Note: this milestone uses an SVGA-ready frame-sequence playback layer generated from transparent animation frames. It is not a native `.svga` binary decoder. A future motion-asset pass can swap each sequence to licensed/professional `.svga` assets without changing the store/ownership/equip rules.
