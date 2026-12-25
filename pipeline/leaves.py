"""Occasional step - plain leaf diagrams -> ../public/life/*.svg.

Run by hand (`python pipeline/leaves.py`). For the leaves that have no free picture, drawn from their diagnostic
features. Every other genus is shown by the pictures of pictures.py.
"""
import pathlib

LIFE = pathlib.Path(__file__).parent.parent / "public" / "life"


def leaf(length, width, widest, veins):
    """Leaf blade standing on its stalk; the veins are cut out of it."""
    half = lambda t: width * (t / widest) ** 0.75 if t < widest else width * max(0.0, 1 - ((t - widest) / (1 - widest)) ** 2.4) ** 0.5
    side = [(half(i / 60), length * (1 - i / 60)) for i in range(61)]
    points = [(100 + x, 8 + y) for x, y in side] + [(100 - x, 8 + y) for x, y in reversed(side)]
    edge = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points) + "Z"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{100 - width - 4:.0f} 4 {2 * width + 8:.0f} {length + 26:.0f}"><mask id="m"><path fill="#fff" d="{edge}"/>'
            f'<g fill="none" stroke="#000">{veins(length)}</g></mask><path mask="url(#m)" d="{edge}"/><path d="M98.4 {length - 22}h3.2v50h-3.2z"/></svg>')


DIAGRAMS = {
    # No midrib, unlike Glossopteris; the veins curve out to the edge.
    "Gangamopteris": lambda: leaf(180, 42, 0.62, lambda n: "".join(
        f'<path stroke-width="1" d="M{100 + s * (1 + k * 0.5):.1f} {n + 4}Q{100 + s * (3 + k * 2.4):.1f} {n * 0.62:.0f} {100 + s * (4 + k * 6.6):.1f} {n * (0.06 + 0.052 * k):.0f}"/>'
        for k in range(10) for s in (-1, 1))),
    # Strap-shaped leaf with parallel veins, as in all cordaitaleans.
    "Rufloria": lambda: leaf(210, 17, 0.6, lambda n: "".join(f'<path stroke-width="1" d="M{100 + k * 0.6:.1f} {n + 6}C{100 + k * 4:.1f} {n * 0.7:.0f} {100 + k * 4:.1f} {n * 0.4:.0f} {100 + k * 3.4:.1f} 10"/>' for k in range(-4, 5))),
}


def main():
    for genus, draw in DIAGRAMS.items():
        (LIFE / f"{genus.lower()}.svg").write_text(draw(), encoding="utf-8")


if __name__ == "__main__":
    main()
