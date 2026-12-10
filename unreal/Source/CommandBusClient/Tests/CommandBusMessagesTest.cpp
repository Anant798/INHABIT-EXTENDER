// Parsing the control server's messages (CommandBusMessages). Run headless (see unreal/README.md, Tests):
//   UnrealEditor-Cmd.exe Inhabit.uproject -ExecCmds="Automation RunTests Inhabit.CommandBus;Quit" -nullrhi -unattended
#include "CommandBusMessages.h"
#include "CommandBusMoves.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;
	using EType = ECommandBusMessageType;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseSetTest, "Inhabit.CommandBus.Messages.Set", Flags)
bool FCommandBusParseSetTest::RunTest(const FString&)
{
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"set","category":"tap","value":"B"})"));
	TestTrue(TEXT("a set"), M.Type == EType::Set);
	TestEqual(TEXT("category"), M.Set.Category, TEXT("tap"));
	TestEqual(TEXT("value"), M.Set.Value, TEXT("B"));
	TestTrue(TEXT("no value: nothing to do"), ParseCommandBusMessage(TEXT(R"({"type":"set","category":"tap"})")).Type == EType::None);
	// Unreal's Json reads a number where a string should be as its text (the server never sends one).
	TestEqual(TEXT("a number for a value: its text"), ParseCommandBusMessage(TEXT(R"({"type":"set","category":"tap","value":3})")).Set.Value,
		FString(TEXT("3")));
	TestTrue(TEXT("an object for a value: nothing to do"),
		ParseCommandBusMessage(TEXT(R"({"type":"set","category":"tap","value":{}})")).Type == EType::None);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseOtherTest, "Inhabit.CommandBus.Messages.BadAndUnknown", Flags)
bool FCommandBusParseOtherTest::RunTest(const FString&)
{
	TestTrue(TEXT("not JSON"), ParseCommandBusMessage(TEXT("{type")).Type == EType::BadJson);
	TestTrue(TEXT("not an object"), ParseCommandBusMessage(TEXT("[1,2]")).Type == EType::BadJson);
	TestTrue(TEXT("a message Unreal doesn't act on"), ParseCommandBusMessage(TEXT(R"({"type":"view","mode":"plan"})")).Type == EType::None);
	TestTrue(TEXT("a flush: only heard"), ParseCommandBusMessage(TEXT(R"({"type":"flush"})")).Type == EType::None);
	TestTrue(TEXT("no type"), ParseCommandBusMessage(TEXT(R"({"category":"tap","value":"B"})")).Type == EType::None);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseCameraTest, "Inhabit.CommandBus.Messages.Camera", Flags)
bool FCommandBusParseCameraTest::RunTest(const FString&)
{
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"camera","yaw":-170.5})"));
	TestTrue(TEXT("a camera"), M.Type == EType::Camera);
	TestEqual(TEXT("yaw"), M.Camera.Yaw.Get(0), -170.5);
	TestFalse(TEXT("pitch didn't come"), M.Camera.Pitch.IsSet());
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseHeadTest, "Inhabit.CommandBus.Messages.Head", Flags)
bool FCommandBusParseHeadTest::RunTest(const FString&)
{
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"head","x":1.5,"y":-2,"z":3})"));
	TestTrue(TEXT("a head"), M.Type == EType::Head);
	TestFalse(TEXT("a face"), M.Head.bLost);
	TestEqual(TEXT("x"), M.Head.X, 1.5);
	TestEqual(TEXT("y"), M.Head.Y, -2.0);
	TestEqual(TEXT("z"), M.Head.Z, 3.0);
	TestTrue(TEXT("lost"), ParseCommandBusMessage(TEXT(R"({"type":"head","lost":true})")).Head.bLost);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseLayoutTest, "Inhabit.CommandBus.Messages.Layout", Flags)
bool FCommandBusParseLayoutTest::RunTest(const FString&)
{
	const FCommandBusMessage M =
		ParseCommandBusMessage(TEXT(R"({"type":"layout","layout":{"tap":{"dx":5,"dy":0},"camera":{"dx":300,"dy":-120}}})"));
	TestTrue(TEXT("a layout"), M.Type == EType::Layout);
	TestEqual(TEXT("camera dx"), M.Layout.CameraDx, 300.0);
	TestEqual(TEXT("camera dy"), M.Layout.CameraDy, -120.0);
	const FCommandBusMessage Home = ParseCommandBusMessage(TEXT(R"({"type":"layout","layout":{}})"));
	TestTrue(TEXT("camera not moved: home"), Home.Type == EType::Layout && Home.Layout.CameraDx == 0 && Home.Layout.CameraDy == 0);
	TestTrue(TEXT("no layout: nothing to do"), ParseCommandBusMessage(TEXT(R"({"type":"layout"})")).Type == EType::None);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseMovesTest, "Inhabit.CommandBus.Messages.Moves", Flags)
bool FCommandBusParseMovesTest::RunTest(const FString&)
{
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"moves","moves":[
		{"objects":["SM_Tap_A","SM_Tap_B"],"x":12.5,"y":-4,"yaw":90,"sx":1,"sy":-1},
		{"objects":["SM_WallPiece_S_H"],"x":0,"y":0,"yaw":0,"sx":2,"sy":1,"z":210,"sz":0.5},
		{"x":1},
		"not a move",
		{"objects":[7]}]})"));
	TestTrue(TEXT("moves"), M.Type == EType::Moves);
	if (!TestEqual(TEXT("entries without objects left out"), M.Moves.Num(), 3))
	{
		return false;
	}
	const FCommandBusMove& Tap = M.Moves[0];
	TestEqual(TEXT("objects"), Tap.Objects, TArray<FString>{TEXT("SM_Tap_A"), TEXT("SM_Tap_B")});
	TestEqual(TEXT("x"), Tap.X, 12.5);
	TestEqual(TEXT("y"), Tap.Y, -4.0);
	TestEqual(TEXT("yaw"), Tap.Yaw, 90.0);
	TestEqual(TEXT("sy"), Tap.Sy, -1.0);
	TestEqual(TEXT("z: on the floor"), Tap.Z, 0.0);
	TestEqual(TEXT("sz: its own height"), Tap.Sz, 1.0);
	TestEqual(TEXT("a wall block's z"), M.Moves[1].Z, 210.0);
	TestEqual(TEXT("a wall block's sz"), M.Moves[1].Sz, 0.5);
	TestEqual(TEXT("a number for a name: its text"), M.Moves[2].Objects, TArray<FString>{TEXT("7")});
	TestTrue(TEXT("no moves array: nothing to do"), ParseCommandBusMessage(TEXT(R"({"type":"moves"})")).Type == EType::None);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseWaterTest, "Inhabit.CommandBus.Messages.WaterAndTap", Flags)
bool FCommandBusParseWaterTest::RunTest(const FString&)
{
	const FCommandBusMessage Shower = ParseCommandBusMessage(TEXT(R"({"type":"water","on":true})"));
	TestTrue(TEXT("the shower"), Shower.Type == EType::Water);
	TestTrue(TEXT("on"), Shower.bOn);
	const FCommandBusMessage Tap = ParseCommandBusMessage(TEXT(R"({"type":"tap","on":false})"));
	TestTrue(TEXT("the tap"), Tap.Type == EType::Tap);
	TestFalse(TEXT("off"), Tap.bOn);
	// Forgiving, as Unreal has always been: no "on" (the server never sends that) is off.
	const FCommandBusMessage Bare = ParseCommandBusMessage(TEXT(R"({"type":"water"})"));
	TestTrue(TEXT("no on: still the shower"), Bare.Type == EType::Water);
	TestFalse(TEXT("no on: off"), Bare.bOn);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseAngleTest, "Inhabit.CommandBus.Messages.Angle", Flags)
bool FCommandBusParseAngleTest::RunTest(const FString&)
{
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"angle","pitch":12.5,"yaw":-30})"));
	TestTrue(TEXT("an angle"), M.Type == EType::Angle);
	TestEqual(TEXT("pitch"), M.Angle.Pitch.Get(0), 12.5);
	TestEqual(TEXT("yaw"), M.Angle.Yaw.Get(0), -30.0);
	const FCommandBusMessage Alone = ParseCommandBusMessage(TEXT(R"({"type":"angle","yaw":5})"));
	TestFalse(TEXT("pitch didn't come"), Alone.Angle.Pitch.IsSet());
	TestFalse(TEXT("text for a pitch: didn't come"), ParseCommandBusMessage(TEXT(R"({"type":"angle","pitch":"up"})")).Angle.Pitch.IsSet());
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseTileTest, "Inhabit.CommandBus.Messages.Tile", Flags)
bool FCommandBusParseTileTest::RunTest(const FString&)
{
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"tile","on":true,"v":4,"w":300,"h":150,"grout":2.5,
		"groutColor":"#A0B0C0","roughness":0.8,"luster":0.25,"brightness":1.4,"image":"/tile-image"})"));
	TestTrue(TEXT("a tile"), M.Type == EType::Tile);
	TestTrue(TEXT("on"), M.Tile.bOn);
	TestEqual(TEXT("version"), M.Tile.Version, 4);
	TestEqual(TEXT("where"), M.Tile.Image, FString(TEXT("/tile-image")));
	TestEqual(TEXT("w"), M.Tile.W, 300.0);
	TestEqual(TEXT("h"), M.Tile.H, 150.0);
	TestEqual(TEXT("grout"), M.Tile.Grout, 2.5);
	TestEqual(TEXT("grout colour"), M.Tile.GroutColor, FString(TEXT("#A0B0C0")));
	TestEqual(TEXT("roughness"), M.Tile.Roughness, 0.8);
	TestEqual(TEXT("luster"), M.Tile.Luster, 0.25);
	TestEqual(TEXT("brightness"), M.Tile.Brightness, 1.4);

	const FCommandBusMessage Off = ParseCommandBusMessage(TEXT(R"({"type":"tile","on":false,"image":"/tile-image"})"));
	TestTrue(TEXT("a tile, off"), Off.Type == EType::Tile && !Off.Tile.bOn);
	// Unreal's Json reads text as a boolean ("yes": true); the server never sends one. An object is no boolean.
	const FCommandBusMessage Bare = ParseCommandBusMessage(TEXT(R"({"type":"tile","on":{},"w":{}})"));
	TestFalse(TEXT("on not a boolean: off"), Bare.Tile.bOn);
	TestEqual(TEXT("w not a number: the default"), Bare.Tile.W, 600.0);
	TestFalse(TEXT("no on at all: off"), ParseCommandBusMessage(TEXT(R"({"type":"tile"})")).Tile.bOn);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusParseStateTest, "Inhabit.CommandBus.Messages.State", Flags)
bool FCommandBusParseStateTest::RunTest(const FString&)
{
	// As the server sends it on connect (schema/snapshot/state.schema.json).
	const FCommandBusMessage M = ParseCommandBusMessage(TEXT(R"({"type":"state",
		"state":{"tap":"B","lighting":"Daylight","bad":{},"none":null},
		"camera":{"yaw":10,"pitch":-5},"view":"3d","layout":{"camera":{"dx":100,"dy":0}},"room":null,"headtrack":false,"water":true,"tap":false,
		"angle":{"pitch":-10,"yaw":20},"tile":{"type":"tile","on":true,"v":2,"w":300},"moves":[{"objects":["SM_Commode_A"],"x":1,"y":2,"yaw":0,"sx":1,"sy":1}]})"));
	TestTrue(TEXT("a state"), M.Type == EType::State);
	const FCommandBusState& S = M.State;
	TestEqual(TEXT("camera yaw"), S.Camera.IsSet() ? S.Camera->Yaw.Get(0) : -1.0, 10.0);
	TestEqual(TEXT("layout"), S.Layout.IsSet() ? S.Layout->CameraDx : -1.0, 100.0);
	TestEqual(TEXT("moves"), S.Moves.IsSet() ? S.Moves->Num() : -1, 1);
	TestTrue(TEXT("the shower running"), S.Water.Get(false));
	TestTrue(TEXT("the tap not"), S.Tap.IsSet() && !S.Tap.GetValue());
	TestEqual(TEXT("the head's swivel"), S.Angle.IsSet() ? S.Angle->Yaw.Get(0) : -1.0, 20.0);
	TestTrue(TEXT("the custom tile on"), S.Tile.IsSet() && S.Tile->bOn && S.Tile->Version == 2 && S.Tile->W == 300.0);
	if (TestEqual(TEXT("text choices only: an object or null is left out"), S.Choices.Num(), 2))
	{
		TestEqual(TEXT("first choice"), S.Choices[0].Category + TEXT("=") + S.Choices[0].Value, FString(TEXT("tap=B")));
		TestEqual(TEXT("second choice"), S.Choices[1].Category + TEXT("=") + S.Choices[1].Value, FString(TEXT("lighting=Daylight")));
	}

	// The GET /state backup: the choices alone. Nothing moved means no moves to apply (not "put everything back").
	const FCommandBusMessage Http = ParseCommandBusMessage(TEXT(R"({"type":"state","state":{"tap":"A"}})"));
	TestFalse(TEXT("no camera"), Http.State.Camera.IsSet());
	TestFalse(TEXT("no layout"), Http.State.Layout.IsSet());
	TestFalse(TEXT("no moves"), Http.State.Moves.IsSet());
	TestFalse(TEXT("the water left as it is"), Http.State.Water.IsSet() || Http.State.Tap.IsSet());
	TestFalse(TEXT("the head left as it is"), Http.State.Angle.IsSet());
	TestFalse(TEXT("the tile left as it is"), Http.State.Tile.IsSet());
	TestEqual(TEXT("the choice"), Http.State.Choices.Num(), 1);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusPlacementTest, "Inhabit.CommandBus.Moves.Placement", Flags)
bool FCommandBusPlacementTest::RunTest(const FString&)
{
	FCommandBusMove Move;
	Move.X = 100;
	Move.Y = 50;
	Move.Yaw = 90;
	Move.Sy = -1; // mirrored across
	const FTransform T = CommandBusPlacement(Move);
	TestTrue(TEXT("along stays along, turned a quarter"), T.TransformPosition(FVector(10, 0, 0)).Equals(FVector(100, 60, 0), 1e-3));
	TestTrue(TEXT("across is mirrored, then turned"), T.TransformPosition(FVector(0, 10, 0)).Equals(FVector(110, 50, 0), 1e-3));
	TestTrue(TEXT("an unmoved object: the identity"), CommandBusPlacement(FCommandBusMove()).Equals(FTransform::Identity));
	return true;
}

#endif
