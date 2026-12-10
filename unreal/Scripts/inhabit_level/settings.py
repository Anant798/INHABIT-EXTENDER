"""Where the build reads from and writes to."""

import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))  # the repo
FBX = os.path.join(ROOT, "blender", "export", "room_shell.fbx")  # export it from room_shell.blend (blender/README.md)
TEX_DIR = os.path.join(ROOT, "blender", "textures")
LIGHTS_JSON = os.path.join(ROOT, "tablet", "assets", "lights.json")  # light positions for the floor-plan code
LIGHTING_JSON = os.path.join(ROOT, "tablet", "assets", "lighting.json")  # the lighting schedule for the phone
G = "/Game/Inhabit"  # replaced on every build, with the map
MAP = "/Game/Maps/Bathroom"
