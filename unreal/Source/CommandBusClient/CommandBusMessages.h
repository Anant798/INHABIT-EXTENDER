// The control server's messages that Unreal acts on (a flush is not one: it is only heard, on the TV page), as C++ structs mirroring schema/ (the JSON Schema contract, one
// file per message; docs/architecture/command-protocol.md). Unreal only reads: it never sends a message.
//
// Parsing is forgiving, as Unreal has always been: a field that is missing or of the wrong type keeps its default,
// and a message Unreal doesn't act on (or can't use) comes back as None. The server checks messages against the
// schema before it sends them, so that only matters for a bad message.
#pragma once

#include "CoreMinimal.h"

// schema/room/set.schema.json: show this option of an item. Category = a Variant Set's name, Value = a Variant's.
struct FCommandBusSet
{
	FString Category;
	FString Value;
};

// schema/view/camera.schema.json (and the state message's camera): degrees from the camera's placed view.
// Either may come alone.
struct FCommandBusCamera
{
	TOptional<double> Yaw; // turn, right +
	TOptional<double> Pitch; // tilt, up +
};

// schema/fixtures/angle.schema.json (and the state message's angle): the shower head's angle, degrees from how it was
// placed. Either may come alone.
struct FCommandBusAngle
{
	TOptional<double> Pitch; // tilt, up +
	TOptional<double> Yaw; // swivel about the vertical
};

// schema/tile/tile.schema.json (and the state message's tile): the Tile studio's custom wall tile. On: the picture at
// Image (with ?v=Version) repeated across every wall at W x H mm, with Grout mm of GroutColor and its finish. Off: the
// chosen catalogue tile. A number missing (or not a number) keeps the server's default.
struct FCommandBusTile
{
	bool bOn = false;
	int32 Version = 0; // the picture's version: a new one is fetched again
	FString Image = TEXT("/tile-image");
	double W = 600; // mm
	double H = 600;
	double Grout = 0; // mm; 0: none
	FString GroutColor = TEXT("#999999"); // sRGB
	double Roughness = 0.3;
	double Luster = 0; // metallic sheen
	double Brightness = 1;
};

// schema/headtrack/head.schema.json: cm of real head movement from the starting pose. bLost: no face, keep the view.
struct FCommandBusHead
{
	bool bLost = false;
	double X = 0; // right
	double Y = 0; // up
	double Z = 0; // nearer
};

// schema/layout/layout.schema.json: positions moved on the 2D plan. Only the "camera" entry is Unreal's (the 3D
// room is told by moves): how far the 3D view's spot moved, plan mm, x east, y north. Missing = back home.
struct FCommandBusLayout
{
	double CameraDx = 0;
	double CameraDy = 0;
};

// schema/layout/moves.schema.json#/$defs/move: where some objects stand after moves on the plan.
struct FCommandBusMove
{
	TArray<FString> Objects; // actor tags (build_level.py tags each mesh actor and light with its name)
	double X = 0; // cm, Unreal axes
	double Y = 0;
	double Yaw = 0; // degrees
	double Sx = 1; // stretch along
	double Sy = 1; // stretch across; < 0 = mirrored
	double Z = 0; // cm up; wall blocks only
	double Sz = 1; // stretch in height; wall blocks only
};

// schema/snapshot/state.schema.json: everything at once, right after connecting (and the HTTP GET /state backup,
// which has only the choices). Only the parts Unreal uses; each is applied only if it came.
struct FCommandBusState
{
	TOptional<FCommandBusCamera> Camera;
	TOptional<FCommandBusLayout> Layout;
	TOptional<TArray<FCommandBusMove>> Moves;
	TOptional<bool> Water; // the shower running
	TOptional<bool> Tap; // the basin tap running
	TOptional<FCommandBusAngle> Angle; // the shower head's angle
	TOptional<FCommandBusTile> Tile; // the custom wall tile
	TArray<FCommandBusSet> Choices; // schema/room/choices.schema.json: item -> option, in the message's order
};

enum class ECommandBusMessageType : uint8
{
	None, // a type Unreal doesn't act on, or one it can't use (a set without its value, say)
	BadJson,
	Set,
	Camera,
	Head,
	Layout,
	Moves,
	State,
	Water, // schema/fixtures/water.schema.json: the shower on or off (bOn)
	Tap, // schema/fixtures/tap.schema.json: the basin tap on or off (bOn)
	Angle, // schema/fixtures/angle.schema.json: the shower head's angle
	Tile, // schema/tile/tile.schema.json: the custom wall tile on or off
};

// One message; only the member named by Type is filled in.
struct FCommandBusMessage
{
	ECommandBusMessageType Type = ECommandBusMessageType::None;
	FCommandBusSet Set;
	FCommandBusCamera Camera;
	FCommandBusHead Head;
	FCommandBusLayout Layout;
	TArray<FCommandBusMove> Moves;
	FCommandBusState State;
	FCommandBusAngle Angle;
	FCommandBusTile Tile;
	bool bOn = false; // Water, Tap: running (missing or not a boolean: off)
};

COMMANDBUSCLIENT_API FCommandBusMessage ParseCommandBusMessage(const FString& Json);
