# Builds /Game/Maps/Bathroom from the Blender export: textures, materials, meshes, lights,
# TV camera, Variant Sets (tap, commode, washbasin, showerhead, finishes, walltile, lighting) and the
# command-bus listener. Re-run it whenever the .blend changes; it replaces /Game/Inhabit and the map.
#   UnrealEditor.exe Inhabit.uproject -ExecutePythonScript=<abs path>/Scripts/build_level.py
# (full editor, it quits when done: the -run=pythonscript commandlet crashes in UE 5.7.4's FBX
# importer, and its legacy importer drops the towels as "degenerate".)
# Inputs: ../blender/export/room_shell.fbx (export it from room_shell.blend, see blender/README.md)
#         ../blender/textures/*.jpg
# Also writes ../tablet/assets/lights.json and lighting.json.
# The steps are in inhabit_level/ (build.py runs them in order).
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # the editor doesn't put this folder on the path

from inhabit_level import build  # noqa: E402

build.run()
