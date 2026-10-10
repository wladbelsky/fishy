#!/usr/bin/env python3
"""Generate the fish sprites from assets/fish.json.

One shared prompt template for the whole set, so fifty species still look drawn by one hand:
same framing, same light, same palette discipline. Only `subject` changes per species.

  tools/genfish.py            generate every species, N seeds each, contact sheets per tier
  tools/genfish.py perch pike just those
  tools/genfish.py --seeds 6  more variants to pick from
  tools/genfish.py --pick perch:2004,pike:2002   commit variants as the sprites; the seed is
                                                 recorded in fish.json so the set regenerates exactly
"""
import argparse, json, pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen

ROOT = sdgen.ROOT
FISH = json.loads((ROOT / "assets/fish.json").read_text())
OUT = ROOT / "assets/fish"

# Tags, not prose — the checkpoint is Danbooru-trained (see CLAUDE.md).
# `fish` leads, and leads twice: this checkpoint will grow legs, wings and extra heads on any
# subject given room to, and the species phrase alone is not a strong enough anchor.
TEMPLATE = ("no humans, animal focus, fish, simple background, white background, solid background, "
            "a single whole fish, {subject}, fish with fins and a tail and no limbs, "
            "full body, from side, profile view, facing left, centered, "
            "pixel art, flat colors, limited palette")

# Everything the model keeps bolting onto a fish. The limb and bird families are not optional:
# without them a perch came back as a legged shark and a pike as a flightless bird.
NEGATIVE = ("legs, paws, claws, feet, arms, hands, limbs, standing, walking, quadruped, "
            "bird, beak, duck, wings, feathers, fur, furry, anthro, dragon, monster, creature, "
            "multiple heads, two heads, extra fins, extra tails, deformed, mutated, "
            "water, underwater, bubbles, waves, scenery, landscape, background detail, gradient, "
            "shadow, reflection, multiple views, multiple fish, school of fish, human, hand, "
            "fishing rod, hook, plate, dish, text, watermark, signature, speech bubble, "
            "blurry, photorealistic, 3d render, frame, border")

LORA = {"pixel-art-style-illustrious-by-skormino": 0.8}
PX = {"height": 72, "colors": 14, "alpha": "key", "tol": 105, "trim": True, "fill_holes": True}


JUNK_TEMPLATE = ("no humans, simple background, white background, solid background, {subject}, "
                 "a single object, full view, from side, centered, "
                 "pixel art, flat colors, limited palette")

JUNK_NEGATIVE = ("fish, animal, creature, legs, arms, face, eyes, person, character, "
                 "water, underwater, scenery, landscape, gradient, shadow, multiple objects, "
                 "text, watermark, blurry, photorealistic, 3d render, frame, border")


def recipe(sp, seeds):
    junk = sp["tier"] == "junk"
    return {
        "id": sp["id"],
        "prompt": (JUNK_TEMPLATE if junk else TEMPLATE).format(subject=sp["subject"]),
        "negative": (JUNK_NEGATIVE if junk else NEGATIVE) + (", " + sp["neg"] if sp.get("neg") else ""),
        "lora": LORA,
        "width": 1024, "height": 768, "steps": 26, "cfg": 5.0,
        "sampler": "Euler a", "scheduler": "normal",
        "seeds": seeds,
        # a species with real holes (net, key ring, horseshoe nail holes) keeps them: "holes": true
        "pixel": dict(PX, fill_holes=not sp.get("holes")),
        "out": f"assets/fish/{sp['id']}.png",
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ids", nargs="*", help="species ids; default: all")
    ap.add_argument("--seeds", type=int, default=4)
    ap.add_argument("--pick", help="id:seed[,id:seed...] — commit those variants")
    ap.add_argument("--sheets", action="store_true", help="also write a contact sheet per tier")
    a = ap.parse_args()

    by_id = {s["id"]: s for s in FISH["species"]}
    if a.pick:
        OUT.mkdir(parents=True, exist_ok=True)
        for pair in a.pick.split(","):
            sid, seed = pair.split(":")
            sp, seed = by_id[sid], int(seed)
            r = recipe(sp, [seed])
            raw, _ = sdgen.txt2img(sdgen.payload(r, seed))
            px = r["pixel"]
            img = sdgen.pixelate(raw, px["height"], px["colors"], px["alpha"], px["tol"], None, px["trim"], px["fill_holes"])
            img.save(OUT / f"{sid}.png")
            sp["seed"] = seed
            print(f"{sid} s={seed} -> assets/fish/{sid}.png ({img.width}x{img.height})")
        (ROOT / "assets/fish.json").write_text(json.dumps(FISH, indent=1, ensure_ascii=False) + "\n")
        return

    todo = [by_id[i] for i in a.ids] if a.ids else FISH["species"]
    seeds = list(range(2001, 2001 + a.seeds))
    tiers = {}
    for n, sp in enumerate(todo, 1):
        r = recipe(sp, seeds)
        print(f"[{n}/{len(todo)}] {sp['id']}", flush=True)
        vs = sdgen.variants(r)
        tiers.setdefault(sp["tier"], []).extend((f"{sp['id']} s{s}", px) for s, _, px in vs)
        # first seed is the provisional sprite; --pick overrides it after review
        OUT.mkdir(parents=True, exist_ok=True)
        vs[0][2].save(OUT / f"{sp['id']}.png")
    if a.sheets:
        for tier, tiles in tiers.items():
            sdgen.sheet(tiles, sdgen.RAW / f"_fish_{tier}.png", cols=a.seeds * 2, zoom=2)


if __name__ == "__main__":
    main()
