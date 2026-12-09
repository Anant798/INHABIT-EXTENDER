"""The TV camera, the fixed exposure and camera-like finish, the mirror's reflection and the command-bus listener."""

import unreal

from .lights import ue

EXPOSURE = -11.6  # manual exposure compensation (EV), same for both lighting states so Warm reads dimmer than Daylight


def tv_camera(spawn):
    """Between the door and the middle of the room, eye height, looking diagonally across to the shower:
    ledge, shower and vanity in one view; the commode and the door a short turn away. It stays here and
    only turns and tilts (tablet sliders, or dragging on the /tv page -> CommandBus).
    (Blender's Camera is the straight-on still view from behind the south wall, used for the renders.)"""
    cam = spawn(unreal.CameraActor, ue(1.05, 0.70, 1.50), unreal.Rotator(roll=0, pitch=-12, yaw=-66), "Camera_TV")
    cc = cam.camera_component
    cc.set_editor_property("field_of_view", 100)  # wide, as the room is small; about 15 mm on full frame
    cc.set_editor_property("constrain_aspect_ratio", False)
    cam.set_editor_property("auto_activate_for_player", unreal.AutoReceiveInput.PLAYER0)


def post_process(spawn):
    ppv = spawn(unreal.PostProcessVolume, label="PostProcess")
    ppv.set_editor_property("unbound", True)
    pp = ppv.settings
    for k, v in dict(
        auto_exposure_method=unreal.AutoExposureMethod.AEM_MANUAL,
        auto_exposure_apply_physical_camera_exposure=False,
        auto_exposure_bias=EXPOSURE,
        vignette_intensity=0.25,
        bloom_intensity=0.4,
        lumen_final_gather_quality=2.0,
        lumen_reflection_quality=2.0,
        lumen_scene_lighting_quality=2.0,
        lumen_front_layer_translucency_reflections=True,  # shower glass reflects the room
        # Camera-like finish: white balance part-way to the warm lamps (warm, not yellow), a
        # touch more contrast, a little less saturation, faint film grain.
        white_temp=5800.0,
        color_contrast=unreal.Vector4(1.06, 1.06, 1.06, 1.0),
        color_saturation=unreal.Vector4(0.92, 0.92, 0.92, 1.0),
        film_grain_intensity=0.08,
    ).items():
        pp.set_editor_property("override_" + k, True)
        pp.set_editor_property(k, v)
    ppv.set_editor_property("settings", pp)


def mirror_reflection(spawn):
    """The mirror (east wall, faces west) gets a planar reflection: a true mirror image, where Lumen's
    traced reflection smeared and doubled the shower head. Fade distances keep it off the wall 2 cm behind."""
    mirror = spawn(
        unreal.PlanarReflection, ue(3.008, 1.05, 1.70), unreal.Rotator(roll=0, pitch=90, yaw=0), "MirrorReflection"
    )
    mirror.set_actor_scale3d(unreal.Vector(0.9, 0.9, 1))
    prc = mirror.get_component_by_class(unreal.PlanarReflectionComponent)
    prc.set_editor_property("distance_from_plane_fadeout_start", 0.5)
    prc.set_editor_property("distance_from_plane_fadeout_end", 1.5)
    prc.set_editor_property("normal_distortion_strength", 0)
    prc.set_editor_property("screen_percentage", 100)  # default 50 renders the mirror image soft


def command_bus(spawn):
    spawn(unreal.CommandBusActor, label="CommandBus")  # finds the Variant Sets actor by itself
