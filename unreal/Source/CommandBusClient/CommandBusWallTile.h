// The Tile studio's custom wall tile ({"type":"tile"}): the picture is fetched over HTTP from the control server
// (ServerUrl's host, the same server as the WebSocket; GET /tile-image?v=N), made a texture, and put with the tile's size,
// grout and finish on one dynamic material (M_Inhabit's AutoAxis, TileW, TileH, GroutWidth, GroutColor; see
// unreal/Scripts/inhabit_level/materials.py) on every wall piece. Off: the walls get the chosen catalogue tile back
// (the walltile Variant Set) and the picture is let go, so a server started again can't be shown an old picture under
// a version it reuses.
#pragma once

#include "CoreMinimal.h"
#include "CommandBusMessages.h"
#include "UObject/StrongObjectPtr.h"

class ALevelVariantSetsActor;
class FCommandBusActors;
class UMaterialInstanceDynamic;
class UTexture2D;
class UWorld;

// M_Inhabit's parameters for a tile, kept to what the room can take (as the server keeps them).
struct FCommandBusTileLook
{
	float TileW = 60.f; // cm, one repeat
	float TileH = 60.f;
	float GroutWidth = 0.f; // mm
	FLinearColor GroutColor; // linear, from the sRGB #rrggbb
	float Roughness = 0.3f;
	float Metallic = 0.f;
	FLinearColor Tint = FLinearColor::White; // brightness, on the picture's colour
};

COMMANDBUSCLIENT_API FCommandBusTileLook CommandBusTileLook(const FCommandBusTile& Tile);

// Where the picture is: ws://host:port (or wss) as http(s)://host:port, then Image?v=Version.
COMMANDBUSCLIENT_API FString CommandBusTileUrl(const FString& ServerUrl, const FString& Image, int32 Version);

// The level's wall pieces that show the tile: the four walls, the ledge, and the blocks around the door.
COMMANDBUSCLIENT_API TArray<FString> CommandBusTileWalls();

class COMMANDBUSCLIENT_API FCommandBusWallTile
{
public:
	// The option now in the room for an item: the walls go back to the chosen catalogue tile.
	void Choose(const FCommandBusSet& Choice);
	// A tile message (or the state's tile). Owner: whose world and lifetime the fetch belongs to.
	void Set(UObject& Owner, FCommandBusActors& Actors, TSoftObjectPtr<ALevelVariantSetsActor>& VariantSets,
		const FString& ServerUrl, const FCommandBusTile& Tile);

private:
	TOptional<FCommandBusTile> Settings; // the latest, applied once its picture is here
	TStrongObjectPtr<UTexture2D> Texture;
	int32 TextureVersion = -1; // which picture Texture is
	int32 Fetching = -1; // the picture on its way
	TStrongObjectPtr<UMaterialInstanceDynamic> Material;
	FString Chosen = TEXT("Beige"); // the walltile option in the room; unset: Beige, the scene's default

	void Fetch(UObject& Owner, FCommandBusActors& Actors, const FString& Url, int32 Version);
	void Show(UWorld* World, FCommandBusActors& Actors);
};
