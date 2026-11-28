"""The course's rover, modelled with text-to-cad (build123d), in millimetres, +Z up.

    cad run cad/rover.py                  builds both models
    python3 tools/models.py               exports them and packs them into tools/assets/models.js

Two models, because the wheels turn on their own in the demos: the chassis (everything
that does not turn) and one wheel, which the page places four times. The sizes match
makeRover() in tools/assets/scenes.js, so either can stand in for the other.

Parts whose label starts with "accent" are painted in the site's accent colour by the page.
"""
import math

import build123d as bd
from cad import model

BODY_L, BODY_W, BODY_H, BODY_Z = 560, 360, 160, 90      # the body runs from z = 90 to z = 250
WHEEL_R, WHEEL_W = 100, 70
WHEEL_X, WHEEL_Y = 180, 215


def chassis_body():
    parts = []

    body = bd.Box(BODY_L, BODY_W, BODY_H, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    body = bd.fillet(body.edges().filter_by(bd.Axis.Z), 28)
    body = bd.fillet(body.edges().group_by(bd.Axis.Z)[-1], 12)
    # wheel arches: a groove each side where the wheels sit close to the body
    for x in (WHEEL_X, -WHEEL_X):
        for y in (1, -1):
            body -= bd.Pos(x, y * (BODY_W / 2), 0) * bd.Rot(90, 0, 0) * bd.Cylinder(WHEEL_R + 14, 40)
    body = bd.Pos(0, 0, BODY_Z) * body
    body.label = "body"
    body.color = "#2a2f36"
    parts.append(body)

    # the top deck plate, with four mounting holes near its corners
    deck = bd.Box(420, 290, 8, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    deck = bd.fillet(deck.edges().filter_by(bd.Axis.Z), 14)
    for x in (180, -180):
        for y in (115, -115):
            deck -= bd.Pos(x, y, 0) * bd.Cylinder(5, 30)
    deck = bd.Pos(-20, 0, BODY_Z + BODY_H) * deck
    deck.label = "deck"
    deck.color = "#3d434c"
    parts.append(deck)

    # the front bumper, in the accent colour
    bumper = bd.Box(40, 340, 60, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.CENTER))
    bumper = bd.fillet(bumper.edges().filter_by(bd.Axis.X), 14)
    bumper = bd.Pos(BODY_L / 2 - 8, 0, 150) * bumper
    bumper.label = "accent_bumper"
    bumper.color = "#0b7a5c"
    parts.append(bumper)

    # the lidar: a mast, a spinning head and its window
    top = BODY_Z + BODY_H + 8
    mast = bd.Pos(80, 0, top) * bd.Cylinder(32, 22, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    mast.label = "lidar_mast"
    mast.color = "#1b1d21"
    head = bd.Pos(80, 0, top + 22) * bd.Cylinder(56, 46, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    head = bd.fillet(head.edges().group_by(bd.Axis.Z)[-1], 8)
    head.label = "lidar_head"
    head.color = "#1b1d21"
    window = bd.Pos(80, 0, top + 34) * bd.Cylinder(57, 14, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    window.label = "accent_lidar_window"
    window.color = "#0b7a5c"
    parts += [mast, head, window]

    # a camera on the front of the deck, looking forward
    cam = bd.Box(30, 90, 34, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MIN))
    cam = bd.fillet(cam.edges(), 5)
    cam = bd.Pos(BODY_L / 2 - 70, 0, top) * cam
    cam.label = "camera"
    cam.color = "#202328"
    lens = bd.Pos(BODY_L / 2 - 40, 0, top + 17) * bd.Rot(0, 90, 0) * bd.Cylinder(11, 8, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    lens.label = "lens"
    lens.color = "#0d0f12"
    parts += [cam, lens]

    # the axles, showing between the body and each wheel
    for x in (WHEEL_X, -WHEEL_X):
        for y in (1, -1):
            a = bd.Pos(x, y * (BODY_W / 2 + 10), WHEEL_R) * bd.Rot(90, 0, 0) * bd.Cylinder(9, 40)
            a.label = "axle"
            a.color = "#8a9098"
            parts.append(a)

    return bd.Compound(children=parts, label="rover_chassis")


def wheel_body():
    """One wheel, its axle along Y and its centre at the origin."""
    tyre = bd.Cylinder(WHEEL_R, WHEEL_W)
    tyre = bd.fillet(tyre.edges(), 12)
    tyre -= bd.Cylinder(WHEEL_R - 26, WHEEL_W + 2)
    # tread: shallow grooves across the tyre, every 15 degrees
    for i in range(24):
        a = 360 / 24 * i
        groove = bd.Box(9, 9, WHEEL_W * 0.7)
        tyre -= bd.Rot(0, 0, a) * bd.Pos(WHEEL_R, 0, 0) * groove
    tyre = bd.Rot(90, 0, 0) * tyre
    tyre.label = "tyre"
    tyre.color = "#141518"

    # the hub: a rim, five spokes and a centre cap, slightly proud of the tyre's outer face
    rim = bd.Cylinder(WHEEL_R - 24, WHEEL_W - 12) - bd.Cylinder(WHEEL_R - 34, WHEEL_W)
    spokes = [bd.Rot(0, 0, 72 * i) * bd.Pos((WHEEL_R - 30) / 2, 0, 0) * bd.Box(WHEEL_R - 30, 12, WHEEL_W - 20) for i in range(5)]
    cap = bd.Cylinder(20, WHEEL_W - 4)
    hub = rim + cap
    for s in spokes:
        hub += s
    hub = bd.Rot(90, 0, 0) * hub
    hub.label = "hub"
    hub.color = "#b9bec5"

    return bd.Compound(children=[tyre, hub], label="rover_wheel")


@model
def rover_chassis():
    return chassis_body()


@model
def rover_wheel():
    return wheel_body()


if __name__ == "__main__":
    rover_chassis()
    rover_wheel()
