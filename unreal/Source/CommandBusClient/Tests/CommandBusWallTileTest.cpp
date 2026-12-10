// The custom wall tile (CommandBusWallTile): M_Inhabit's parameters from a tile, where its picture is, which walls show
// it. Run headless with the other tests (see unreal/README.md, Test).
#include "CommandBusWallTile.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusTileLookTest, "Inhabit.CommandBus.WallTile.Look", Flags)
bool FCommandBusTileLookTest::RunTest(const FString&)
{
	FCommandBusTile Tile; // the server's defaults
	FCommandBusTileLook Look = CommandBusTileLook(Tile);
	TestEqual(TEXT("600 mm: a 60 cm repeat"), Look.TileW, 60.f);
	TestEqual(TEXT("height too"), Look.TileH, 60.f);
	TestEqual(TEXT("no grout"), Look.GroutWidth, 0.f);
	TestTrue(TEXT("#999999 as linear"), Look.GroutColor.Equals(FLinearColor::FromSRGBColor(FColor(0x99, 0x99, 0x99)), 1e-4f));
	TestEqual(TEXT("roughness"), Look.Roughness, 0.3f);
	TestEqual(TEXT("no sheen"), Look.Metallic, 0.f);
	TestTrue(TEXT("the picture's own colour"), Look.Tint.Equals(FLinearColor::White));

	Tile.W = 300;
	Tile.H = 5000; // past the limit: kept to it, as the server does
	Tile.Grout = 40;
	Tile.GroutColor = TEXT("#FF0000");
	Tile.Roughness = -1;
	Tile.Luster = 0.5;
	Tile.Brightness = 1.5;
	Look = CommandBusTileLook(Tile);
	TestEqual(TEXT("300 mm: 30 cm"), Look.TileW, 30.f);
	TestEqual(TEXT("height kept to 2400 mm"), Look.TileH, 240.f);
	TestEqual(TEXT("grout kept to 30 mm"), Look.GroutWidth, 30.f);
	TestTrue(TEXT("red grout"), Look.GroutColor.Equals(FLinearColor(1, 0, 0, 1), 1e-4f));
	TestEqual(TEXT("roughness kept to 0"), Look.Roughness, 0.f);
	TestEqual(TEXT("luster: metallic"), Look.Metallic, 0.5f);
	TestTrue(TEXT("brighter"), Look.Tint.Equals(FLinearColor(1.5f, 1.5f, 1.5f, 1.f)));
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusTileUrlTest, "Inhabit.CommandBus.WallTile.Url", Flags)
bool FCommandBusTileUrlTest::RunTest(const FString&)
{
	TestEqual(TEXT("the WebSocket's server, over HTTP"), CommandBusTileUrl(TEXT("ws://localhost:8787"), TEXT("/tile-image"), 3),
		FString(TEXT("http://localhost:8787/tile-image?v=3")));
	TestEqual(TEXT("wss: https"), CommandBusTileUrl(TEXT("wss://room.example:443"), TEXT("/tile-image"), 12),
		FString(TEXT("https://room.example:443/tile-image?v=12")));
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusTileWallsTest, "Inhabit.CommandBus.WallTile.Walls", Flags)
bool FCommandBusTileWallsTest::RunTest(const FString&)
{
	const TArray<FString> Walls = CommandBusTileWalls();
	// The four walls and the ledge, and the 12 blocks around the door (inhabit_level/variant_values.py WALL_PIECES).
	TestEqual(TEXT("17 pieces"), Walls.Num(), 17);
	TestTrue(TEXT("a wall"), Walls.Contains(TEXT("SM_Room_Wall_East")));
	TestTrue(TEXT("the ledge"), Walls.Contains(TEXT("SM_Room_Ledge")));
	TestTrue(TEXT("the first door block"), Walls.Contains(TEXT("SM_WallPiece_S_L")));
	TestTrue(TEXT("the last door block"), Walls.Contains(TEXT("SM_WallPiece_E_H")));
	return true;
}

#endif
