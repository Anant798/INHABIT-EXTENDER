"""Test helper: a drawn one-room test plan for the floor-plan tests. The drawing (grey) and what the segmenter
would label on it (mask), with the walls, door gap and room where the tests expect them."""

import numpy as np
from plan_shape import DOOR, ROOM

# Inside wall faces (px): the room is 288 x 188 px, so 7200 x 4700 mm at 25 mm per px.
X0, Y0, X1, Y1 = 56, 56, 344, 244
WALL_PX = 6
MM_PER_PX = 25.0


def drawn_plan(door=("S", 150, 190), door_pixels=True):
    """-> (grey drawing, label mask). door: (wall, start, end) in image px along it (x for S / N, y for W / E)."""
    gray = np.full((300, 400), 255, np.uint8)
    gray[Y0 - WALL_PX : Y0, X0 - WALL_PX : X1 + WALL_PX] = 0  # north
    gray[Y1 : Y1 + WALL_PX, X0 - WALL_PX : X1 + WALL_PX] = 0  # south
    gray[Y0 - WALL_PX : Y1 + WALL_PX, X0 - WALL_PX : X0] = 0  # west
    gray[Y0 - WALL_PX : Y1 + WALL_PX, X1 : X1 + WALL_PX] = 0  # east
    mask = np.zeros(gray.shape, np.uint8)
    mask[Y0 + 4 : Y1 - 4, X0 + 4 : X1 - 4] = ROOM  # the model's room stops short of the wall faces
    if door:
        wall, a, b = door
        if wall == "S":
            gray[Y1 : Y1 + WALL_PX, a:b] = 255
            if door_pixels:
                mask[Y1 - (b - a) : Y1, a:b] = DOOR  # the swing, inside the room
        elif wall == "N":
            gray[Y0 - WALL_PX : Y0, a:b] = 255
            if door_pixels:
                mask[Y0 : Y0 + (b - a), a:b] = DOOR
        elif wall == "W":
            gray[a:b, X0 - WALL_PX : X0] = 255
            if door_pixels:
                mask[a:b, X0 : X0 + (b - a)] = DOOR
        else:
            gray[a:b, X1 : X1 + WALL_PX] = 255
            if door_pixels:
                mask[a:b, X1 - (b - a) : X1] = DOOR
    return gray, mask
